// Golden asks G3, G7 (web part), G8 (data part), G5 and G6 (Google half), run against a live app.
// Usage: npm run golden -- http://localhost:3000
// Needs DATABASE_URL (read from .env.local) pointing at the same database the app uses.
// It adds a throwaway staff PIN per shop and test customers (emails golden+...@example.test),
// prints PASS/FAIL with the rows it checked, and removes everything it added at the end.
import crypto from 'node:crypto';
import pg from 'pg';
import { loadEnv } from '../../supabase/env.mjs';
import { pgConfig } from '../../supabase/pg-config.mjs';
import { googleAsks, startMockIfConfigured } from './google.ts';
import { goldenLive, clearLocalRateHits } from './mode.ts';

loadEnv();
const BASE = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '');
const RUN = `${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`;
const STAFF_NAME = `golden-${RUN}`;
const EMAIL = (tag: string) => `golden+${tag}-${RUN}@example.test`;

const LIVE = goldenLive(BASE);
const db = new pg.Client(pgConfig(process.env.DATABASE_URL));
const googleMock = LIVE ? null : await startMockIfConfigured();
const results: { ask: string; name: string; ok: boolean }[] = [];
let ask = '';

function check(name: string, ok: boolean, detail: unknown = '') {
  results.push({ ask, name, ok });
  const d = typeof detail === 'string' ? detail : JSON.stringify(detail);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${d ? `  ->  ${d}` : ''}`);
}
function rows(label: string, r: unknown[]) {
  console.log(`        rows ${label}:`);
  for (const x of r) console.log(`          ${JSON.stringify(x)}`);
  if (r.length === 0) console.log('          (none)');
}

type Res = { status: number; body: any; text: string };
class Client {
  cookie = '';
  async req(method: string, path: string, body?: unknown): Promise<Res> {
    const res = await fetch(BASE + path, {
      method,
      headers: { 'content-type': 'application/json', ...(this.cookie ? { cookie: this.cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'manual',
    });
    const set = res.headers.getSetCookie?.() ?? [];
    for (const c of set) if (c.startsWith('wallet_staff=')) this.cookie = c.split(';')[0];
    const text = await res.text();
    let parsed: any = null;
    try { parsed = JSON.parse(text); } catch { /* html */ }
    return { status: res.status, body: parsed, text };
  }
}

/** Numbers as the customer sees them on /c/<serial>. */
async function cardPage(serial: string) {
  const res = await fetch(`${BASE}/c/${serial}`);
  const html = await res.text();
  const num = (id: string) => Number(html.match(new RegExp(`data-testid="${id}"[^>]*>(\\d+)<`))?.[1] ?? NaN);
  const status = (html.match(/data-testid="status"[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '')
    .replace(/<!--.*?-->/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  return { http: res.status, html, lifetime: num('lifetime'), lastTicket: num('last-ticket'), toReward: num('to-reward'), status };
}

async function signUp(slug: string, tag: string) {
  const r = await new Client().req('POST', `/api/join/${slug}`, { name: `Golden ${tag}`, email: EMAIL(tag), consent: true });
  if (r.status !== 201) throw new Error(`sign-up ${slug} failed: ${r.status} ${r.text}`);
  return r.body.serial as string;
}

async function main() {
  await db.connect();
  const biz = Object.fromEntries((await db.query(`select id, slug from businesses where slug in ('luluz','snaq')`)).rows.map((r) => [r.slug, r.id]));
  if (!biz.luluz || !biz.snaq) throw new Error('seed missing: need businesses luluz and snaq');
  const prod = async (slug: string) => Object.fromEntries(
    (await db.query('select id, name from products where business_id = $1', [biz[slug]])).rows.map((r) => [r.name, r.id]));
  const P = { luluz: await prod('luluz'), snaq: await prod('snaq') };

  const pins: Record<string, string> = {};
  for (const slug of ['luluz', 'snaq']) {
    pins[slug] = String(crypto.randomInt(100000, 999999));
    await db.query(`insert into staff (business_id, name, pin_hash) values ($1, $2, crypt($3, gen_salt('bf')))`, [biz[slug], STAFF_NAME, pins[slug]]);
  }
  console.log(`golden run ${RUN} against ${BASE}, ${LIVE ? 'live mode (real Google API)' : 'mock mode'} (temporary staff "${STAFF_NAME}" added to both shops)\n`);

  const luluz = new Client();
  const snaq = new Client();
  check('setup: Luluz staff logs in with PIN', (await luluz.req('POST', '/api/staff/luluz/login', { pin: pins.luluz })).status === 200);
  check('setup: SNAQ staff logs in with PIN', (await snaq.req('POST', '/api/staff/snaq/login', { pin: pins.snaq })).status === 200);

  // ---------------------------------------------------------------- G3
  ask = 'G3'; console.log('\nG3  staff scans the card, picks 2 matcha + 1 cookie, saves one ticket');
  const s3 = await signUp('luluz', 'g3');
  const typed = `${s3.slice(0, 5)}-${s3.slice(5)}`.toLowerCase();
  const look = await luluz.req('GET', `/api/staff/luluz/lookup?code=${encodeURIComponent(typed)}`);
  check(`lookup by hand-typed code "${typed}" finds the card`, look.status === 200 && look.body.customer.serial === s3, look.body?.state);
  const t3 = await luluz.req('POST', '/api/staff/luluz/ticket', {
    code: s3, items: [{ productId: P.luluz['Matcha latte'], qty: 2 }, { productId: P.luluz['Cookie'], qty: 1 }],
  });
  check('save ticket returns 201', t3.status === 201, t3.status);
  const st3 = t3.body?.state ?? {};
  check('stamps +2 (cookie does not count)', st3.stamps === 2 && st3.toReward === 6, { stamps: st3.stamps, toReward: st3.toReward });
  const tk3 = (await db.query(
    `select t.id as ticket, t.business_id = $2 as luluz from tickets t join customers c on c.id = t.customer_id where c.pass_serial = $1`, [s3, biz.luluz])).rows;
  rows('tickets for this card', tk3);
  check('exactly one ticket row', tk3.length === 1 && tk3[0].luluz);
  const it3 = (await db.query(
    `select p.name as product, i.qty, i.counts_for_stamp from ticket_items i join products p on p.id = i.product_id
     where i.ticket_id = $1 order by p.name`, [tk3[0]?.ticket])).rows;
  rows('ticket_items on that ticket', it3);
  const qty = it3.reduce((n, r) => n + r.qty, 0);
  check('that one ticket holds 3 items (2 Matcha latte + 1 Cookie)', qty === 3
    && it3.some((r) => r.product === 'Matcha latte' && r.qty === 2 && r.counts_for_stamp)
    && it3.some((r) => r.product === 'Cookie' && r.qty === 1 && !r.counts_for_stamp), `${qty} items`);
  const c3 = await cardPage(s3);
  check('card page shows 3 had, 3 on this ticket, 6 to reward', c3.lifetime === 3 && c3.lastTicket === 3 && c3.toReward === 6,
    { lifetime: c3.lifetime, lastTicket: c3.lastTicket, toReward: c3.toReward, status: c3.status });

  // ---------------------------------------------------------------- G7
  ask = 'G7'; console.log('\nG7  reach 8 stamps, staff taps Redeem, stamps go to 0, lifetime keeps counting');
  const s7 = await signUp('luluz', 'g7');
  const early = await luluz.req('POST', '/api/staff/luluz/redeem', { code: s7 });
  check('redeem before 8 stamps is refused (409)', early.status === 409, early.body?.message);
  const t7 = await luluz.req('POST', '/api/staff/luluz/ticket', { code: s7, items: [{ productId: P.luluz['Iced matcha'], qty: 8 }] });
  check('ticket of 8 matcha -> 8 stamps, reward ready', t7.status === 201 && t7.body.state.stamps === 8 && t7.body.state.rewardReady === true, t7.body?.state);
  const c7a = await cardPage(s7);
  check('card page says the free item is ready', /free matcha is ready/i.test(c7a.status) && c7a.toReward === 0, c7a.status);
  const again = await luluz.req('POST', '/api/staff/luluz/ticket', { code: s7, items: [{ productId: P.luluz['Iced matcha'], qty: 1 }] });
  check('second ticket inside 2 minutes is refused (429)', again.status === 429, again.body?.message);
  const r7 = await luluz.req('POST', '/api/staff/luluz/redeem', { code: s7 });
  check('Redeem succeeds (201)', r7.status === 201, r7.body?.state);
  check('after redeem: stamps 0, items-had still 8', r7.body?.state?.stamps === 0 && r7.body?.state?.lifetimeItems === 8, r7.body?.state);
  const red7 = (await db.query(
    `select r.stamps_used, s.name as staff from redemptions r join customers c on c.id = r.customer_id
     left join staff s on s.id = r.staff_id where c.pass_serial = $1`, [s7])).rows;
  rows('redemptions for this card', red7);
  check('one redemption row, 8 stamps used, by the staff member', red7.length === 1 && red7[0].stamps_used === 8 && red7[0].staff === STAFF_NAME);
  const twice = await luluz.req('POST', '/api/staff/luluz/redeem', { code: s7 });
  check('redeeming again straight away is refused (409)', twice.status === 409, twice.body?.message);
  const c7b = await cardPage(s7);
  check('card page: 8 had, 8 to reward, not ready', c7b.lifetime === 8 && c7b.toReward === 8 && !/ready/i.test(c7b.status), { lifetime: c7b.lifetime, toReward: c7b.toReward, status: c7b.status });
  // Skip the 2-minute wait: move this test card's ticket 3 minutes into the past (test data only).
  await db.query(`update tickets set created_at = created_at - interval '3 minutes' where customer_id = (select id from customers where pass_serial = $1)`, [s7]);
  console.log('        (moved this test card\'s ticket 3 minutes back to pass the cooldown)');
  const t7c = await luluz.req('POST', '/api/staff/luluz/ticket', { code: s7, items: [{ productId: P.luluz['Strawberry matcha'], qty: 1 }] });
  check('next visit: 1 matcha -> stamps 1, items-had 9', t7c.status === 201 && t7c.body.state.stamps === 1 && t7c.body.state.lifetimeItems === 9, t7c.body?.state);
  const c7c = await cardPage(s7);
  check('card page: 9 had, 1 on this ticket, 7 to reward', c7c.lifetime === 9 && c7c.lastTicket === 1 && c7c.toReward === 7, { lifetime: c7c.lifetime, lastTicket: c7c.lastTicket, toReward: c7c.toReward });

  // ---------------------------------------------------------------- G8
  ask = 'G8'; console.log('\nG8  SNAQ has its own brand, products and rule; SNAQ staff cannot see Luluz customers');
  const s8 = await signUp('snaq', 'g8');
  const c8 = await cardPage(s8);
  check('SNAQ card page is SNAQ-branded (name, #FF6A1A accent, free burger)', c8.http === 200 && c8.html.includes('SNAQ Bar')
    && /#ff6a1a/i.test(c8.html) && c8.html.includes('free burger') && !c8.html.includes('Luluz') && !c8.html.includes('matcha'));
  const mixed = await snaq.req('POST', '/api/staff/snaq/ticket', { code: s8, items: [{ productId: P.luluz['Matcha latte'], qty: 1 }] });
  check('SNAQ ticket with a Luluz product is refused (400)', mixed.status === 400, mixed.body?.message);
  const t8 = await snaq.req('POST', '/api/staff/snaq/ticket', {
    code: s8, items: [{ productId: P.snaq['Classic burger'], qty: 1 }, { productId: P.snaq['Fries'], qty: 2 }],
  });
  check('SNAQ ticket 1 burger + 2 fries -> 1 stamp, 3 had, 7 to reward', t8.status === 201 && t8.body.state.stamps === 1
    && t8.body.state.lifetimeItems === 3 && t8.body.state.toReward === 7 && t8.body.state.rewardText === 'free burger', t8.body?.state);
  const sp = (await db.query('select name, counts_for_stamp from products where business_id = $1 order by sort, name', [biz.snaq])).rows;
  rows('SNAQ products', sp);
  check('SNAQ has its own products; fries do not count', sp.length > 0 && sp.every((p) => p.counts_for_stamp === /burger/i.test(p.name)));

  const denied = [
    ['SNAQ staff looks up a Luluz card', await snaq.req('GET', `/api/staff/snaq/lookup?code=${s3}`), 404],
    ['SNAQ staff saves a ticket on a Luluz card', await snaq.req('POST', '/api/staff/snaq/ticket', { code: s3, items: [{ productId: P.snaq['Classic burger'], qty: 1 }] }), 404],
    ['SNAQ staff redeems a Luluz card', await snaq.req('POST', '/api/staff/snaq/redeem', { code: s7 }), 404],
    ['SNAQ staff session used on Luluz endpoints', await snaq.req('GET', `/api/staff/luluz/lookup?code=${s3}`), 401],
    ['Luluz PIN typed into SNAQ login', await new Client().req('POST', '/api/staff/snaq/login', { pin: pins.luluz }), 401],
  ] as const;
  for (const [name, r, want] of denied) check(`${name} -> refused (${want})`, r.status === want, `${r.status} ${r.body?.message ?? ''}`);
  const luluzTickets = (await db.query(`select count(*)::int as n from tickets where business_id = $1 and customer_id in
    (select id from customers where pass_serial = any($2))`, [biz.snaq, [s3, s7]])).rows[0].n;
  check('no SNAQ ticket was written onto a Luluz card', luluzTickets === 0, `${luluzTickets} rows`);

  // Database layer, as the app role with SNAQ's business set (what every SNAQ request runs as).
  await db.query('begin');
  try {
    await db.query('set local role wallet_app');
    await db.query(`select set_config('app.business_id', $1, true)`, [biz.snaq]);
    const seen = (await db.query(`select business_id = $1 as snaq, count(*)::int as n from customers group by 1`, [biz.snaq])).rows;
    rows('customers visible to SNAQ (grouped by "is SNAQ")', seen);
    check('SNAQ sees only SNAQ customers', seen.every((r) => r.snaq));
    const byId = (await db.query('select id from customers where pass_serial = any($1)', [[s3, s7]])).rows;
    check('SNAQ cannot read the two Luluz test customers', byId.length === 0, `${byId.length} rows`);
    for (const t of ['tickets', 'ticket_items', 'redemptions', 'products', 'staff']) {
      const n = (await db.query(`select count(*)::int as n from ${t} where business_id <> $1`, [biz.snaq])).rows[0].n;
      check(`SNAQ sees 0 Luluz rows in ${t}`, n === 0, `${n} rows`);
    }
    const write = async (sql: string, args: unknown[]) => {
      await db.query('savepoint w');
      try { await db.query(sql, args); await db.query('release savepoint w'); return 'written'; }
      catch (e: any) { await db.query('rollback to savepoint w'); return e.message as string; }
    };
    const w1 = await write('insert into tickets (business_id, customer_id) values ($1, (select id from customers limit 1))', [biz.luluz]);
    check('SNAQ cannot write a row tagged as Luluz', w1 !== 'written', w1);
    const l3 = (await db.query('select id from customers where pass_serial = $1', [s3])).rows; // invisible, so look it up as owner below
    check('(Luluz customer id is hidden from SNAQ)', l3.length === 0);
  } finally {
    await db.query('rollback');
  }
  const l3id = (await db.query('select id from customers where pass_serial = $1', [s3])).rows[0].id;
  await db.query('begin');
  try {
    await db.query('set local role wallet_app');
    await db.query(`select set_config('app.business_id', $1, true)`, [biz.snaq]);
    let msg = 'written';
    try { await db.query('insert into tickets (business_id, customer_id) values ($1, $2)', [biz.snaq, l3id]); }
    catch (e: any) { msg = e.message; }
    check('SNAQ cannot attach a ticket to a Luluz customer id, even knowing it', msg !== 'written', msg);
  } finally {
    await db.query('rollback');
  }

  // ---------------------------------------------------------------- G5, G6 (Google)
  await googleAsks({ base: BASE, db, check, setAsk: (a) => { ask = a; }, signUp, cardPage, staff: { luluz, snaq }, products: P }, googleMock, LIVE);
}

async function cleanup() {
  try {
    const c = await db.query(`delete from customers where email like $1 returning pass_serial`, [`golden+%-${RUN}@example.test`]);
    const s = await db.query('delete from staff where name = $1 returning id', [STAFF_NAME]);
    await clearLocalRateHits(db, BASE);
    const left = (await db.query(`select (select count(*) from customers where email like $1)::int as customers,
      (select count(*) from staff where name = $2)::int as staff`, [`golden+%-${RUN}@example.test`, STAFF_NAME])).rows[0];
    console.log(`\ncleanup: removed ${c.rowCount} test customers (with their tickets, items, redemptions) and ${s.rowCount} temporary staff; left behind: ${JSON.stringify(left)}`);
  } catch (e) {
    console.log('\ncleanup FAILED:', e);
  }
  await db.end().catch(() => {});
}

let crashed: unknown = null;
try { await main(); } catch (e) { crashed = e; } finally { await cleanup(); await googleMock?.close(); }

console.log('\nsummary');
const ASKS = ['G3', 'G5', 'G6', 'G7', 'G8'];
for (const a of ASKS) {
  const mine = results.filter((r) => r.ask === a);
  const ok = mine.length > 0 && mine.every((r) => r.ok) && !(crashed && mine.length === 0);
  console.log(`  ${a}: ${ok ? 'PASS' : 'FAIL'} (${mine.filter((r) => r.ok).length}/${mine.length} checks)`);
}
if (crashed) console.log('  crashed:', crashed);
const allOk = !crashed && results.every((r) => r.ok) && ASKS.every((a) => results.some((r) => r.ask === a));
process.exit(allOk ? 0 : 1);
