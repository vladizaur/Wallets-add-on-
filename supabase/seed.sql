-- WALLET stage 3 seed. EVERYTHING BELOW IS A PLACEHOLDER until the owners confirm:
-- reward rules, product lists, colours, coordinates (SNAQ Bar address unknown)
-- and the dev staff PINs (replace before going live).
insert into businesses (slug, name, brand, stamps_needed, reward_text, stamp_item_label,
                        latitude, longitude, max_distance_m, nearby_message, rules_are_placeholder)
values
  ('luluz', 'Luluz',
   '{"bg":"#E9F0DF","fg":"#1F3B1C","accent":"#5E8C31","logoText":"Luluz","tagline":"matcha · Amzei"}',
   8, 'free matcha', 'matcha',
   44.4447, 26.0975, 100, 'Come try a matcha at Luluz', true),
  ('snaq', 'SNAQ Bar',
   '{"bg":"#1B1B1B","fg":"#FFF4E0","accent":"#FF6A1A","logoText":"SNAQ","tagline":"burgers · Bucharest"}',
   8, 'free burger', 'burger',
   44.4378, 26.0969, 100, 'Hungry? Grab a burger at SNAQ Bar', true)
on conflict (slug) do nothing;

insert into products (business_id, name, counts_for_stamp, sort)
select b.id, p.name, p.counts, p.sort
from businesses b
join (values
  ('luluz', 'Matcha latte', true, 1),
  ('luluz', 'Iced matcha', true, 2),
  ('luluz', 'Strawberry matcha', true, 3),
  ('luluz', 'Cookie', false, 4),
  ('snaq', 'Classic burger', true, 1),
  ('snaq', 'Cheeseburger', true, 2),
  ('snaq', 'Chicken burger', true, 3),
  ('snaq', 'Fries', false, 4),
  ('snaq', 'Soft drink', false, 5)
) as p(slug, name, counts, sort) on p.slug = b.slug
on conflict (business_id, name) do nothing;

-- Dev-only staff PINs (placeholder): Luluz 111111, SNAQ 222222.
insert into staff (business_id, name, pin_hash)
select b.id, 'Dev staff', crypt(s.pin, gen_salt('bf'))
from businesses b
join (values ('luluz', '111111'), ('snaq', '222222')) as s(slug, pin) on s.slug = b.slug
where not exists (select 1 from staff x where x.business_id = b.id and x.name = 'Dev staff');
