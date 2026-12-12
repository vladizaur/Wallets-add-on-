-- WALLET stage 3: core tables for stamp cards.
-- Access model: the app server connects as the database owner and, for every
-- request, runs `set local role wallet_app` plus
-- `set_config('app.business_id', <uuid>, true)`. Row-level security on every
-- table then limits wallet_app to that one business. Cross-business lookups
-- (sign-up page by slug, card page by serial, staff PIN login) go only through
-- the narrow security-definer functions at the end of this file.
-- Supabase API roles (anon, authenticated) get no grants and no policies.

create extension if not exists pgcrypto;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'wallet_app') then
    create role wallet_app nologin;
  end if;
end $$;
do $$ begin
  execute format('grant wallet_app to %I', current_user);
exception when others then null; -- already a member / superuser
end $$;

create or replace function app_business_id() returns uuid
language sql stable as $$
  select nullif(current_setting('app.business_id', true), '')::uuid
$$;

create table businesses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  brand jsonb not null default '{}'::jsonb,       -- colours, logo text, etc.
  stamps_needed int not null check (stamps_needed between 1 and 50),
  reward_text text not null,                       -- e.g. 'free matcha'
  stamp_item_label text not null,                  -- e.g. 'matcha'
  latitude double precision,
  longitude double precision,
  max_distance_m int not null default 100,
  nearby_message text,
  rules_are_placeholder boolean not null default true,
  created_at timestamptz not null default now()
);

create table products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null,
  counts_for_stamp boolean not null default false,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  unique (business_id, name)
);

create table customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  email text not null check (position('@' in email) > 1),
  consent_at timestamptz not null,
  pass_serial text not null unique,
  auth_token text not null,
  created_at timestamptz not null default now()
);
create unique index customers_business_email on customers (business_id, lower(email));

create table staff (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null,
  pin_hash text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table tickets (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  customer_id uuid not null references customers(id) on delete cascade,
  staff_id uuid references staff(id) on delete set null,
  created_at timestamptz not null default now()
);
create index tickets_customer_time on tickets (customer_id, created_at desc);

create table ticket_items (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references tickets(id) on delete cascade,
  business_id uuid not null references businesses(id) on delete cascade,
  product_id uuid not null references products(id),
  qty int not null check (qty between 1 and 50),
  counts_for_stamp boolean not null  -- copied from the product at sale time
);
create index ticket_items_ticket on ticket_items (ticket_id);

create table redemptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  customer_id uuid not null references customers(id) on delete cascade,
  staff_id uuid references staff(id) on delete set null,
  stamps_used int not null,
  created_at timestamptz not null default now()
);
create index redemptions_customer_time on redemptions (customer_id, created_at desc);

-- Row-level security: one business only, chosen per transaction.
do $$
declare t text;
begin
  foreach t in array array['products','customers','staff','tickets','ticket_items','redemptions'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I on %I to wallet_app using (business_id = app_business_id()) with check (business_id = app_business_id())', t || '_own_business', t);
  end loop;
end $$;
alter table businesses enable row level security;
create policy businesses_own_business on businesses to wallet_app
  using (id = app_business_id());

grant usage on schema public to wallet_app;
grant select on businesses to wallet_app;
grant select on products to wallet_app;
grant select, insert, update on customers to wallet_app;
grant select on staff to wallet_app;
grant select, insert on tickets, ticket_items, redemptions to wallet_app;
grant execute on function app_business_id() to wallet_app;

-- Keep Supabase's public API roles out entirely.
do $$
declare r text;
begin
  foreach r in array array['anon','authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on businesses, products, customers, staff, tickets, ticket_items, redemptions from %I', r);
    end if;
  end loop;
end $$;

-- Narrow cross-business lookups -------------------------------------------

-- Public sign-up page: the brand of one business by slug.
create or replace function public_business(p_slug text)
returns table (id uuid, slug text, name text, brand jsonb, stamps_needed int,
               reward_text text, stamp_item_label text, rules_are_placeholder boolean)
language sql stable security definer set search_path = public, extensions as $$
  select id, slug, name, brand, stamps_needed, reward_text, stamp_item_label, rules_are_placeholder
  from businesses where businesses.slug = p_slug
$$;

-- Card page: which business a pass serial belongs to (nothing else).
create or replace function business_for_serial(p_serial text)
returns uuid
language sql stable security definer set search_path = public, extensions as $$
  select business_id from customers where pass_serial = p_serial
$$;

-- Staff login: check a PIN for one business; returns the staff row or nothing.
create or replace function staff_login(p_slug text, p_pin text)
returns table (staff_id uuid, business_id uuid, staff_name text)
language sql stable security definer set search_path = public, extensions as $$
  select s.id, s.business_id, s.name
  from staff s join businesses b on b.id = s.business_id
  where b.slug = p_slug and s.active and s.pin_hash = crypt(p_pin, s.pin_hash)
  limit 1
$$;

revoke all on function public_business(text), business_for_serial(text), staff_login(text, text) from public;
grant execute on function public_business(text), business_for_serial(text), staff_login(text, text) to wallet_app;
