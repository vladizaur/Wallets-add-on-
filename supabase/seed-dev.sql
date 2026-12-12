-- Local development only (migrate.mjs applies it only with devSeed on a localhost database).
-- Dev-only staff PINs (placeholder): Luluz 111111, SNAQ 222222.
insert into staff (business_id, name, pin_hash)
select b.id, 'Dev staff', crypt(s.pin, gen_salt('bf'))
from businesses b
join (values ('luluz', '111111'), ('snaq', '222222')) as s(slug, pin) on s.slug = b.slug
where not exists (select 1 from staff x where x.business_id = b.id and x.name = 'Dev staff');

-- Dev-only owner PINs (dashboard): Luluz 333333, SNAQ 444444.
insert into staff (business_id, name, pin_hash, role)
select b.id, 'Dev owner', crypt(s.pin, gen_salt('bf')), 'owner'
from businesses b
join (values ('luluz', '333333'), ('snaq', '444444')) as s(slug, pin) on s.slug = b.slug
where not exists (select 1 from staff x where x.business_id = b.id and x.name = 'Dev owner');
