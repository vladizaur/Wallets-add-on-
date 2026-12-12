-- WALLET stage 4: Apple Wallet pass web service.
-- Devices register for pass updates; after each ticket or redemption the app
-- pushes (APNs) to every registered device of that pass, and the device then
-- fetches the latest pass. These tables have RLS on and NO grants to wallet_app:
-- the app touches them only through the security-definer functions below, which
-- check the pass's authenticationToken (customers.auth_token) themselves.

create table apple_devices (
  device_library_id text primary key check (length(device_library_id) between 1 and 128),
  push_token text not null check (length(push_token) between 1 and 256),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table apple_registrations (
  device_library_id text not null references apple_devices(device_library_id) on delete cascade,
  pass_type_id text not null,
  serial text not null,
  business_id uuid not null,
  customer_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (device_library_id, pass_type_id, serial),
  foreign key (customer_id, business_id) references customers (id, business_id) on delete cascade
);
create index apple_registrations_serial on apple_registrations (serial);

create table apple_push_log (
  id bigserial primary key,
  business_id uuid,
  serial text not null,
  device_library_id text,
  reason text,
  status int,
  apns_id text,
  error text,
  created_at timestamptz not null default now()
);
create index apple_push_log_serial on apple_push_log (serial, created_at desc);

create table apple_device_log (
  id bigserial primary key,
  message text not null,
  created_at timestamptz not null default now()
);

alter table apple_devices enable row level security;
alter table apple_registrations enable row level security;
alter table apple_push_log enable row level security;
alter table apple_device_log enable row level security;

do $$
declare r text;
begin
  foreach r in array array['anon','authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on apple_devices, apple_registrations, apple_push_log, apple_device_log from %I', r);
    end if;
  end loop;
end $$;

-- When a pass last changed: sign-up, last ticket or last redemption.
create or replace function apple_pass_updated_at(p_customer uuid)
returns timestamptz
language sql stable security definer set search_path = public, extensions as $$
  select greatest(
    (select created_at from customers where id = p_customer),
    (select max(created_at) from tickets where customer_id = p_customer),
    (select max(created_at) from redemptions where customer_id = p_customer))
$$;

-- The pass a web-service request is about, only if its token matches.
create or replace function apple_pass_auth(p_serial text, p_token text)
returns table (business_id uuid, customer_id uuid, updated_at timestamptz)
language sql stable security definer set search_path = public, extensions as $$
  select c.business_id, c.id, apple_pass_updated_at(c.id)
  from customers c
  where c.pass_serial = p_serial and p_token is not null and length(p_token) >= 16 and c.auth_token = p_token
$$;

-- Register a device for a pass. Returns 201 (new), 200 (already), 401 (bad token).
create or replace function apple_register(p_device text, p_push_token text, p_pass_type text, p_serial text, p_token text)
returns int
language plpgsql security definer set search_path = public, extensions as $$
declare c record; n int;
begin
  select a.business_id, a.customer_id into c from apple_pass_auth(p_serial, p_token) a;
  if not found then return 401; end if;
  insert into apple_devices (device_library_id, push_token) values (p_device, p_push_token)
  on conflict (device_library_id) do update set push_token = excluded.push_token, updated_at = now();
  insert into apple_registrations (device_library_id, pass_type_id, serial, business_id, customer_id)
  values (p_device, p_pass_type, p_serial, c.business_id, c.customer_id)
  on conflict do nothing;
  get diagnostics n = row_count;
  return case when n = 1 then 201 else 200 end;
end $$;

-- Unregister. Returns 200 or 401. Drops the device once it has no passes left.
create or replace function apple_unregister(p_device text, p_pass_type text, p_serial text, p_token text)
returns int
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform 1 from apple_pass_auth(p_serial, p_token);
  if not found then return 401; end if;
  delete from apple_registrations where device_library_id = p_device and pass_type_id = p_pass_type and serial = p_serial;
  delete from apple_devices d where d.device_library_id = p_device
    and not exists (select 1 from apple_registrations r where r.device_library_id = p_device);
  return 200;
end $$;

-- Passes on a device changed after p_since (null = all), with when each changed.
create or replace function apple_updated_serials(p_device text, p_pass_type text, p_since timestamptz)
returns table (serial text, updated_at timestamptz)
language sql stable security definer set search_path = public, extensions as $$
  select r.serial, apple_pass_updated_at(r.customer_id)
  from apple_registrations r
  where r.device_library_id = p_device and r.pass_type_id = p_pass_type
    and (p_since is null or apple_pass_updated_at(r.customer_id) > p_since)
$$;

-- Devices to push to after a pass changed.
create or replace function apple_push_targets(p_serial text, p_pass_type text)
returns table (device_library_id text, push_token text)
language sql stable security definer set search_path = public, extensions as $$
  select d.device_library_id, d.push_token
  from apple_registrations r join apple_devices d using (device_library_id)
  where r.serial = p_serial and r.pass_type_id = p_pass_type
$$;

-- Record one push result; a dead token (410, or 400 BadDeviceToken) unregisters the device.
create or replace function apple_record_push(p_business uuid, p_serial text, p_device text, p_reason text,
                                             p_status int, p_apns_id text, p_error text)
returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  insert into apple_push_log (business_id, serial, device_library_id, reason, status, apns_id, error)
  values (p_business, p_serial, p_device, left(p_reason, 40), p_status, left(p_apns_id, 64), left(p_error, 500));
  if p_status = 410 or (p_status = 400 and p_error like '%BadDeviceToken%') then
    delete from apple_devices where device_library_id = p_device;
  end if;
end $$;

-- Errors devices report to POST /v1/log.
create or replace function apple_write_log(p_messages text[])
returns void
language sql security definer set search_path = public, extensions as $$
  insert into apple_device_log (message)
  select left(m, 2000) from unnest(p_messages[1:50]) m
$$;

revoke all on function apple_pass_updated_at(uuid), apple_pass_auth(text, text),
  apple_register(text, text, text, text, text), apple_unregister(text, text, text, text),
  apple_updated_serials(text, text, timestamptz), apple_push_targets(text, text),
  apple_record_push(uuid, text, text, text, int, text, text), apple_write_log(text[]) from public;
-- apple_pass_updated_at stays internal (only the functions above call it).
grant execute on function apple_pass_auth(text, text),
  apple_register(text, text, text, text, text), apple_unregister(text, text, text, text),
  apple_updated_serials(text, text, timestamptz), apple_push_targets(text, text),
  apple_record_push(uuid, text, text, text, int, text, text), apple_write_log(text[]) to wallet_app;
