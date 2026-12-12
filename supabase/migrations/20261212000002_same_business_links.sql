-- A row may only point at rows of its own business. RLS checks business_id on the
-- row itself, but plain foreign keys skip RLS, so without these a ticket for shop A
-- could name a customer or product of shop B. Composite keys close that.
alter table customers add constraint customers_id_business unique (id, business_id);
alter table products  add constraint products_id_business  unique (id, business_id);
alter table tickets   add constraint tickets_id_business   unique (id, business_id);
alter table staff     add constraint staff_id_business     unique (id, business_id);

alter table tickets add constraint tickets_customer_same_business
  foreign key (customer_id, business_id) references customers (id, business_id) on delete cascade;
alter table ticket_items add constraint ticket_items_ticket_same_business
  foreign key (ticket_id, business_id) references tickets (id, business_id) on delete cascade;
alter table ticket_items add constraint ticket_items_product_same_business
  foreign key (product_id, business_id) references products (id, business_id);
alter table redemptions add constraint redemptions_customer_same_business
  foreign key (customer_id, business_id) references customers (id, business_id) on delete cascade;
