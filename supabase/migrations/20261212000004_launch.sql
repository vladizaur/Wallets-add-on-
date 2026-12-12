-- WALLET stage 6: owner dashboard + launch-ready.
--  1. staff.role: 'staff' or 'owner'. Owners open the dashboard; both can use the scanner.
--  2. rate_hits: rate limits and PIN lockouts in the database (serverless
--     instances share no memory), used only through rate_hit / rate_blocked.
--  3. broadcasts: "message to all cards" sent from the dashboard. Apple passes
--     show the latest one in a NEWS field (changeMessage -> lock-screen note),
--     so a pass counts as changed when a newer broadcast exists.
--  4. Supabase API roles (anon, authenticated) lose every grant in schema
--     public, including the default execute grant Supabase gives them on new
--     functions (otherwise PostgREST could call staff_login and skip the limits).

-- 1. Owner role -----------------------------------------------------------
alter table staff add column if not exists role text not null default 'staff'
  check (role in ('staff', 'owner'));

-- Owner login: like staff_login but owners only.
create or replace function owner_login(p_slug text, p_pin text)
returns table (staff_id uuid, business_id uuid, staff_name text)
language sql stable security definer set search_path = public, extensions as $$
  select s.id, s.business_id, s.name
  from staff s join businesses b on b.id = s.business_id
  where b.slug = p_slug and s.active and s.role = 'owner' and s.pin_hash = crypt(p_pin, s.pin_hash)
  limit 1
$$;

-- 2. Rate limits ------------------------------------------------------------
create table rate_hits (
  key text primary key check (length(key) between 1 and 200),
  window_start timestamptz not null default now(),
  hits int not null default 0
);
alter table rate_hits enable row level security; -- no policies, no grants: functions only

-- Count one hit for p_key in a fixed window of p_window_s seconds.
-- Returns true while the key is at or under p_max hits in the current window.
create or replace function rate_hit(p_key text, p_max int, p_window_s int)
returns boolean
language plpgsql volatile security definer set search_path = public, extensions as $$
declare n int;
begin
  insert into rate_hits as r (key, window_start, hits) values (left(p_key, 200), now(), 1)
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => p_window_s) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_window_s) then now() else r.window_start end
  returning hits into n;
  if random() < 0.02 then
    delete from rate_hits where window_start < now() - interval '1 day';
  end if;
  return n <= p_max;
end $$;

-- True when p_key already used up p_max hits in the current window (does not count a hit).
create or replace function rate_blocked(p_key text, p_max int, p_window_s int)
returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select coalesce((select hits >= p_max from rate_hits
                   where key = left(p_key, 200) and window_start >= now() - make_interval(secs => p_window_s)), false)
$$;

-- 3. Broadcasts -------------------------------------------------------------
create table broadcasts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  message text not null check (length(message) between 1 and 200),
  sent_by uuid references staff(id) on delete set null,
  result jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index broadcasts_business_time on broadcasts (business_id, created_at desc);
alter table broadcasts enable row level security;
create policy broadcasts_own_business on broadcasts to wallet_app
  using (business_id = app_business_id()) with check (business_id = app_business_id());
grant select, insert, update on broadcasts to wallet_app;

-- A pass also changes when its business sends a newer broadcast.
create or replace function apple_pass_updated_at(p_customer uuid)
returns timestamptz
language sql stable security definer set search_path = public, extensions as $$
  select greatest(
    (select created_at from customers where id = p_customer),
    (select max(created_at) from tickets where customer_id = p_customer),
    (select max(created_at) from redemptions where customer_id = p_customer),
    (select max(b.created_at) from broadcasts b join customers c on c.business_id = b.business_id
      where c.id = p_customer and b.created_at > c.created_at))
$$;

-- Every registered Apple device of one business (for a broadcast push).
create or replace function apple_business_push_targets(p_business uuid, p_pass_type text)
returns table (serial text, device_library_id text, push_token text)
language sql stable security definer set search_path = public, extensions as $$
  select r.serial, d.device_library_id, d.push_token
  from apple_registrations r join apple_devices d using (device_library_id)
  where r.business_id = p_business and r.pass_type_id = p_pass_type
$$;

revoke all on function owner_login(text, text), rate_hit(text, int, int), rate_blocked(text, int, int),
  apple_business_push_targets(uuid, text) from public;
grant execute on function owner_login(text, text), rate_hit(text, int, int), rate_blocked(text, int, int),
  apple_business_push_targets(uuid, text) to wallet_app;

-- 4. Supabase API roles: nothing in schema public --------------------------
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on all tables in schema public from %I', r);
      execute format('revoke all on all sequences in schema public from %I', r);
      execute format('revoke all on all functions in schema public from %I', r);
      execute format('alter default privileges in schema public revoke all on tables from %I', r);
      execute format('alter default privileges in schema public revoke all on sequences from %I', r);
      execute format('alter default privileges in schema public revoke all on functions from %I', r);
    end if;
  end loop;
end $$;
-- (Each function above revokes PUBLIC itself; per-schema default privileges
-- cannot take away the global PUBLIC execute default.)
