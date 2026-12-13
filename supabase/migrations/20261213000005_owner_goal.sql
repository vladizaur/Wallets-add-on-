-- WALLET stage 7 (A1): the owner sets the reward goal from /dashboard/<shop>.
-- The owner may change only stamps_needed and reward_text, and only on their own row:
-- the UPDATE runs as wallet_app with app.business_id set, and the businesses_own_business
-- policy (no FOR clause, so it covers UPDATE too) keeps it to that one row.

alter table businesses add column if not exists goal_updated_at timestamptz;

-- The dashboard form takes 4..12. The wider check in core (1..50) stays for seeds.
grant update (stamps_needed, reward_text, goal_updated_at) on businesses to wallet_app;

-- Apple asks "what changed since tag X?" after a push. A goal change must move every
-- card of that business forward, or devices keep the old strip.
create or replace function apple_pass_updated_at(p_customer uuid)
returns timestamptz
language sql stable security definer set search_path = public, extensions as $$
  select greatest(
    (select created_at from customers where id = p_customer),
    (select max(created_at) from tickets where customer_id = p_customer),
    (select max(created_at) from redemptions where customer_id = p_customer),
    (select max(b.created_at) from broadcasts b join customers c on c.business_id = b.business_id
      where c.id = p_customer and b.created_at > c.created_at),
    (select b.goal_updated_at from businesses b join customers c on c.business_id = b.id
      where c.id = p_customer and b.goal_updated_at > c.created_at))
$$;
