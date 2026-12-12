import 'server-only';
import { withBusiness, withPublic, type Db } from './db';
import { getCardState, type CardState } from './cardState';
import { newAuthToken, newSerial, normalizeSerial } from './serial';
import { notifyCardChanged } from './wallet/notify';

export const TICKET_COOLDOWN_SECONDS = 120;

export class CardError extends Error {
  constructor(public code: 'not_found' | 'cooldown' | 'bad_items' | 'not_ready' | 'bad_input', message: string, public status = 400) {
    super(message);
  }
}

export type PublicBusiness = {
  id: string; slug: string; name: string; brand: Brand; stamps_needed: number;
  reward_text: string; stamp_item_label: string; rules_are_placeholder: boolean;
};
export type Brand = { bg?: string; fg?: string; accent?: string; logoText?: string; tagline?: string };
export type Product = { id: string; name: string; counts_for_stamp: boolean };
export type Customer = { id: string; business_id: string; name: string; email: string; pass_serial: string; created_at: string };

export async function getPublicBusiness(slug: string): Promise<PublicBusiness | null> {
  return withPublic(async (db) => (await db.query('select * from public_business($1)', [slug])).rows[0] ?? null);
}

async function businessForSerial(serial: string): Promise<string | null> {
  return withPublic(async (db) => (await db.query('select business_for_serial($1) as id', [serial])).rows[0]?.id ?? null);
}

async function customerBySerial(db: Db, serial: string): Promise<Customer | null> {
  const { rows } = await db.query(
    'select id, business_id, name, email, pass_serial, created_at from customers where pass_serial = $1',
    [serial],
  );
  return rows[0] ?? null;
}

/** Public card page: anyone with the serial (it is the QR on the card). */
export async function loadCard(serialInput: string) {
  const serial = normalizeSerial(serialInput);
  const businessId = await businessForSerial(serial);
  if (!businessId) return null;
  return withBusiness(businessId, async (db) => {
    const customer = await customerBySerial(db, serial);
    if (!customer) return null;
    const business = (await db.query('select * from businesses where id = $1', [businessId])).rows[0];
    const state = await getCardState(db, customer.id);
    return { customer, business, state };
  });
}

export async function signUp(slug: string, input: { name: string; email: string; consent: boolean }) {
  const name = input.name.trim().slice(0, 80);
  const email = input.email.trim().toLowerCase();
  if (!name) throw new CardError('bad_input', 'Please type your name.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new CardError('bad_input', 'Please type a valid email.');
  if (!input.consent) throw new CardError('bad_input', 'Please tick the consent box.');
  const business = await getPublicBusiness(slug);
  if (!business) throw new CardError('not_found', 'Unknown shop.', 404);

  const result = await withBusiness(business.id, async (db) => {
    const existing = (await db.query('select pass_serial, id from customers where lower(email) = $1', [email])).rows[0];
    if (existing) return { serial: existing.pass_serial as string, customerId: existing.id as string, existed: true };
    const serial = newSerial();
    const { rows } = await db.query(
      `insert into customers (business_id, name, email, consent_at, pass_serial, auth_token)
       values ($1, $2, $3, now(), $4, $5) returning id`,
      [business.id, name, email, serial, newAuthToken()],
    );
    const state = await getCardState(db, rows[0].id);
    return { serial, customerId: rows[0].id as string, existed: false, state };
  });
  if (!result.existed && result.state) {
    await notifyCardChanged({ reason: 'signup', businessId: business.id, customerId: result.customerId, serial: result.serial, state: result.state });
  }
  return result;
}

// ---- Staff side: every call is limited to the staff member's own business ----

export async function staffProducts(businessId: string): Promise<Product[]> {
  return withBusiness(businessId, async (db) =>
    (await db.query('select id, name, counts_for_stamp from products where active order by sort, name')).rows);
}

export async function staffLookup(businessId: string, serialInput: string) {
  const serial = normalizeSerial(serialInput);
  return withBusiness(businessId, async (db) => {
    const customer = await customerBySerial(db, serial); // RLS: other businesses' customers are invisible
    if (!customer) throw new CardError('not_found', 'No card with that code at this shop.', 404);
    return { customer: { name: customer.name, serial: customer.pass_serial }, state: await getCardState(db, customer.id) };
  });
}

export async function recordTicket(
  staff: { staffId: string; businessId: string },
  serialInput: string,
  items: { productId: string; qty: number }[],
) {
  const serial = normalizeSerial(serialInput);
  const clean = items
    .map((i) => ({ productId: String(i.productId), qty: Math.floor(Number(i.qty)) }))
    .filter((i) => i.qty > 0);
  if (clean.length === 0) throw new CardError('bad_items', 'Pick at least one product.');
  if (clean.some((i) => !/^[0-9a-f-]{36}$/i.test(i.productId))) throw new CardError('bad_items', 'Unknown product for this shop.');
  if (clean.some((i) => i.qty > 50)) throw new CardError('bad_items', 'At most 50 of one product per ticket.');

  const out = await withBusiness(staff.businessId, async (db) => {
    const customer = (await db.query('select id, pass_serial from customers where pass_serial = $1 for update', [serial])).rows[0];
    if (!customer) throw new CardError('not_found', 'No card with that code at this shop.', 404);

    const recent = (await db.query(
      `select ceil(extract(epoch from (created_at + make_interval(secs => $2) - now())))::int as wait
       from tickets where customer_id = $1 and created_at > now() - make_interval(secs => $2)
       order by created_at desc limit 1`,
      [customer.id, TICKET_COOLDOWN_SECONDS],
    )).rows[0];
    if (recent) throw new CardError('cooldown', `This card already got a ticket. Try again in ${recent.wait}s.`, 429);

    const ids = [...new Set(clean.map((i) => i.productId))];
    const prods = (await db.query('select id, counts_for_stamp from products where active and id = any($1::uuid[])', [ids])).rows;
    if (prods.length !== ids.length) throw new CardError('bad_items', 'Unknown product for this shop.');
    const counts = new Map(prods.map((p) => [p.id, p.counts_for_stamp as boolean]));

    const ticket = (await db.query(
      'insert into tickets (business_id, customer_id, staff_id) values ($1, $2, $3) returning id, created_at',
      [staff.businessId, customer.id, staff.staffId],
    )).rows[0];
    for (const i of clean) {
      await db.query(
        'insert into ticket_items (ticket_id, business_id, product_id, qty, counts_for_stamp) values ($1, $2, $3, $4, $5)',
        [ticket.id, staff.businessId, i.productId, i.qty, counts.get(i.productId)],
      );
    }
    return { ticketId: ticket.id as string, customerId: customer.id as string, serial: customer.pass_serial as string, state: await getCardState(db, customer.id) };
  });
  await notifyCardChanged({ reason: 'ticket', businessId: staff.businessId, customerId: out.customerId, serial: out.serial, state: out.state });
  return out;
}

export async function redeem(staff: { staffId: string; businessId: string }, serialInput: string) {
  const serial = normalizeSerial(serialInput);
  const out = await withBusiness(staff.businessId, async (db) => {
    const customer = (await db.query('select id, pass_serial from customers where pass_serial = $1 for update', [serial])).rows[0];
    if (!customer) throw new CardError('not_found', 'No card with that code at this shop.', 404);
    const before: CardState = await getCardState(db, customer.id);
    if (!before.rewardReady) throw new CardError('not_ready', `Not yet: ${before.toReward} more to go.`, 409);
    const red = (await db.query(
      'insert into redemptions (business_id, customer_id, staff_id, stamps_used) values ($1, $2, $3, $4) returning id',
      [staff.businessId, customer.id, staff.staffId, before.stamps],
    )).rows[0];
    return { redemptionId: red.id as string, customerId: customer.id as string, serial: customer.pass_serial as string, state: await getCardState(db, customer.id) };
  });
  await notifyCardChanged({ reason: 'redemption', businessId: staff.businessId, customerId: out.customerId, serial: out.serial, state: out.state });
  return out;
}
