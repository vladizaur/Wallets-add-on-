// Golden ask G11: the owner dashboard, behind the owner PIN, shows customers,
// tickets today, items per product and rewards given, and its message box reaches
// every card (Apple push + NEWS field, Google addMessage).
// Usage: node --experimental-strip-types scripts/golden/dashboard.ts http://localhost:3000
//        (npm run golden runs it with the others)
//
// Numbers are checked as before/after differences, so this works on a shop that
// already has real customers. On a non-local URL the message box is checked for its
// refusals only: a real send would reach the shop's real customers.
import crypto from 'node:crypto';
import pg from 'pg';
import { loadEnv } from '../../supabase/env.mjs';
import { pgConfig } from '../../supabase/pg-config.mjs';
import { goldenLive, clearLocalRateHits } from './mode.ts';
import { readZip } from '../../lib/wallet/apple/zip.ts';
import { startMockApns } from './apns-mock.ts';
import { startMockIfConfigured } from './google.ts';

loadEnv();
const BASE = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '');
const LIVE = goldenLive(BASE);
const RUN = `${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`;
const STAFF_NAME = `golden-dash-staff-${RUN}`;
const OWNER_NAME = `golden-dash-owner-${RUN}`;
const EMAIL = (tag: string) => `golden+dash${tag}-${RUN}@example.test`;
const DEV = (tag: string) => `golden${RUN}${tag}`;
const MESSAGE = `Golden ${RUN}: strawberry matcha is back today`;
const PASS_TYPE = process.env.APPLE_PASS_TYPE_ID ?? '';

const db = new pg.Client(pgConfig(process.env.DATABASE_URL));
const results: { ok: boolean }[] = [];
const serials: string[] = [];

function check(name: string, ok: boolean, detail: unknown = '') {
  results.push({ ok });
  const d = typeof detail === 'string' ? detail : JSON.stringify(detail);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${d ? `  ->  ${d}` : ''}`);
}

type Res = { status: number; body: any; text: string; buf: Buffer };
class Client {
  jar = new Map<string, string>();
  async req(method: string, url: string, body?: unknown, headers: Record<string, string> = {}): Promise<Res> {
    const cookie = [...this.jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(url.startsWith('http') ? url : BASE + url, {
      method,
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'manual',
    });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [kv] = c.split(';'); const i = kv.indexOf('=');
      if (kv.startsWith('wallet_')) this.jar.set(kv.slice(0, i), kv.slice(i + 1));
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const text = buf.toString('utf8');
    let parsed: any = null;
    try { parsed = JSON.parse(text); } catch { /* html or binary */ }
    return { status: res.status, body: parsed, text, buf };
  }
}
const anon = new Client();

/** Visible text of a server-rendered page: tags out, one line per block. */
function pageText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<\/(div|section|header|h1|h2|p|tr|li|button|label|main|span)>/g, '\n').replace(/<\/t[dh]>/g, ' | ')
    .replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .split('\n').map((l) => l.replace(/\s+/g, ' ').replace(/\s*\|\s*$/, '').trim()).filter(Boolean).join('\n');
}

async function signUp(slug: string, tag: string) {
  const r = await anon.req('POST', `/api/join/${slug}`, { name: `Golden Dash ${tag}`, email: EMAIL(tag), consent: true });
  if (r.status !== 201) throw new Error(`sign-up ${slug} failed: ${r.status} ${r.text}`);
  serials.push(r.body.serial);
  return r.body.serial as string;
}

type Stats = { customers: number; customersToday: number; ticketsToday: number; ticketsTotal: number; rewardsToday: number; rewardsTotal: number;
  products: { name: string; today: number; total: number }[]; broadcasts: { message: string; result: any }[] };

async function main() {
  console.log(`dashboard golden run ${RUN} against ${BASE}${LIVE ? ' (live mode: message box refusals only)' : ''}\n`);
  await db.connect();
  const biz = Object.fromEntries((await db.query(`select id, slug, name from businesses where slug in ('luluz','snaq')`)).rows.map((r) => [r.slug, r]));
  const P = Object.fromEntries((await db.query('select id, name from products where business_id = $1', [biz.luluz.id])).rows.map((r) => [r.name, r.id]));
  const staffPin = String(crypto.randomInt(100000, 999999));
  let ownerPin = String(crypto.randomInt(100000, 999999));
  while (ownerPin === staffPin) ownerPin = String(crypto.randomInt(100000, 999999));
  await db.query(`insert into staff (business_id, name, pin_hash, role) values ($1, $2, crypt($3, gen_salt('bf')), 'staff'), ($1, $4, crypt($5, gen_salt('bf')), 'owner')`,
    [biz.luluz.id, STAFF_NAME, staffPin, OWNER_NAME, ownerPin]);

  console.log('G11 owner dashboard behind the owner PIN');
  const staff = new Client();
  check('staff logs in to the till with the staff PIN', (await staff.req('POST', '/api/staff/luluz/login', { pin: staffPin })).status === 200);
  const owner = new Client();
  const viaStaff = await owner.req('POST', '/api/dashboard/luluz/login', { pin: staffPin });
  const wrong = await owner.req('POST', '/api/dashboard/luluz/login', { pin: '000000' === ownerPin ? '000001' : '000000' });
  check('dashboard refuses the staff PIN and a wrong PIN (401, 401)', viaStaff.status === 401 && wrong.status === 401, [viaStaff.status, wrong.status]);
  const login = await owner.req('POST', '/api/dashboard/luluz/login', { pin: ownerPin });
  check('dashboard accepts the owner PIN (200, owner cookie set)', login.status === 200 && owner.jar.has('wallet_owner'), { status: login.status, body: login.body });

  const locked = await anon.req('GET', '/dashboard/luluz');
  check('without the owner cookie the page shows only the PIN form', locked.status === 200 && /Owner PIN|owner PIN/.test(locked.text) && !locked.text.includes('Items per product'));
  const refused = [
    (await anon.req('GET', '/api/dashboard/luluz/stats')).status,
    (await staff.req('GET', '/api/dashboard/luluz/stats')).status,
    (await owner.req('GET', '/api/dashboard/snaq/stats')).status,
  ];
  check('stats refused: no cookie, staff cookie, Luluz owner on SNAQ (401 x3)', refused.every((s) => s === 401), refused);

  const before = (await owner.req('GET', '/api/dashboard/luluz/stats')).body as Stats;
  const sa = await signUp('luluz', 'a');
  const sb = await signUp('luluz', 'b');
  const t1 = await staff.req('POST', '/api/staff/luluz/ticket', { code: sa, items: [{ productId: P['Matcha latte'], qty: 2 }, { productId: P['Cookie'], qty: 1 }] });
  const t2 = await staff.req('POST', '/api/staff/luluz/ticket', { code: sb, items: [{ productId: P['Iced matcha'], qty: 8 }] });
  const rd = await staff.req('POST', '/api/staff/luluz/redeem', { code: sb });
  check('setup: 2 sign-ups, tickets (2 matcha latte + 1 cookie; 8 iced matcha), 1 reward redeemed', t1.status === 201 && t2.status === 201 && rd.status === 201, [t1.status, t2.status, rd.status]);
  const after = (await owner.req('GET', '/api/dashboard/luluz/stats')).body as Stats;
  const d = (k: keyof Stats) => (after[k] as number) - (before[k] as number);
  const dp = (n: string) => {
    const a = after.products.find((p) => p.name === n), b = before.products.find((p) => p.name === n);
    return { today: (a?.today ?? 0) - (b?.today ?? 0), total: (a?.total ?? 0) - (b?.total ?? 0) };
  };
  const diff = { customers: d('customers'), customersToday: d('customersToday'), ticketsToday: d('ticketsToday'), ticketsTotal: d('ticketsTotal'), rewardsToday: d('rewardsToday'), rewardsTotal: d('rewardsTotal') };
  console.log(`        stats before: ${JSON.stringify({ ...before, broadcasts: before.broadcasts.length })}`);
  console.log(`        stats after:  ${JSON.stringify({ ...after, broadcasts: after.broadcasts.length })}`);
  check('stats moved by exactly what happened: +2 customers, +2 tickets today, +1 reward',
    JSON.stringify(diff) === JSON.stringify({ customers: 2, customersToday: 2, ticketsToday: 2, ticketsTotal: 2, rewardsToday: 1, rewardsTotal: 1 }), diff);
  const items = { 'Matcha latte': dp('Matcha latte'), 'Iced matcha': dp('Iced matcha'), Cookie: dp('Cookie'), 'Strawberry matcha': dp('Strawberry matcha') };
  check('items per product: +2 matcha latte, +8 iced matcha, +1 cookie, +0 strawberry (today and all time)',
    items['Matcha latte'].today === 2 && items['Matcha latte'].total === 2 && items['Iced matcha'].today === 8 && items.Cookie.today === 1 && items['Strawberry matcha'].total === 0, items);
  const snaqOnly = after.products.every((p) => Object.hasOwn(P, p.name));
  check('only Luluz products are listed', snaqOnly && after.products.length === Object.keys(P).length, after.products.map((p) => p.name));

  const page = await owner.req('GET', '/dashboard/luluz');
  const text = pageText(page.text.slice(page.text.indexOf('<main')));
  console.log('        ---- /dashboard/luluz as the owner sees it ----');
  for (const l of text.split('\n')) console.log(`        | ${l}`);
  console.log('        ----');
  const row = (n: string) => after.products.find((p) => p.name === n)!;
  check('page shows the same numbers: customers, tickets today, rewards, product rows',
    page.status === 200 && text.includes(`${after.customers}\nCustomers`) && text.includes(`${after.ticketsToday}\nTickets today`) &&
    text.includes(`${after.rewardsTotal}\nRewards given`) && text.includes(`Matcha latte | ${row('Matcha latte').today} | ${row('Matcha latte').total}`) &&
    text.includes(`Iced matcha | ${row('Iced matcha').today} | ${row('Iced matcha').total}`));

  console.log('\nG11 message to all cards');
  const empty = await owner.req('POST', '/api/dashboard/luluz/broadcast', { message: '   ' });
  const long = await owner.req('POST', '/api/dashboard/luluz/broadcast', { message: 'x'.repeat(201) });
  const asStaff = await staff.req('POST', '/api/dashboard/luluz/broadcast', { message: MESSAGE });
  const asOther = await owner.req('POST', '/api/dashboard/snaq/broadcast', { message: MESSAGE });
  check('refused: empty (400), over 200 chars (400), staff cookie (401), other shop (401)',
    empty.status === 400 && long.status === 400 && asStaff.status === 401 && asOther.status === 401, [empty.status, long.status, asStaff.status, asOther.status]);
  const stray = (await db.query('select count(*)::int as n from broadcasts where message like $1', [`%${RUN}%`])).rows[0].n;
  check('nothing was stored or sent for the refused tries', stray === 0, { rows: stray });
  if (LIVE) { console.log('  SKIP  real send: in live mode it would reach real customers'); return; }

  // Card A on a phone (Apple, registered device) and saved to Google Wallet.
  const certDir = process.env.APPLE_TEST_CERTS_DIR, mockPort = Number(process.env.APPLE_MOCK_APNS_PORT || 0);
  if (!PASS_TYPE || !certDir || !mockPort) throw new Error('local run needs the Apple test PKI and mock APNs (npm run apple:test-certs)');
  const apns = await startMockApns(certDir, mockPort);
  const google = await startMockIfConfigured();
  try {
    if (!google) throw new Error('local run needs the Google mock (GOOGLE_WALLET_API_BASE on localhost)');
    const tokA = (await db.query('select auth_token from customers where pass_serial = $1', [sa])).rows[0].auth_token;
    const ws = `${BASE}/api/wallet/apple/v1`;
    const pushTok = crypto.randomBytes(32).toString('hex');
    const reg = await anon.req('POST', `${ws}/devices/${DEV('a')}/registrations/${PASS_TYPE}/${sa}`, { pushToken: pushTok }, { authorization: `ApplePass ${tokA}` });
    const save = await anon.req('GET', `/api/wallet/google/save/${sa}`);
    const oid = `${process.env.GOOGLE_WALLET_ISSUER_ID}.${sa}`;
    check('card A: on a phone in Apple Wallet (201) and saved to Google Wallet (302, object made)', reg.status === 201 && save.status === 302 && google.store.loyaltyObject.has(oid), [reg.status, save.status]);
    const pushesBefore = apns.pushes.length;

    const sent = await owner.req('POST', '/api/dashboard/luluz/broadcast', { message: MESSAGE });
    console.log(`        answer: ${JSON.stringify(sent.body)}`);
    const r = sent.body?.result;
    check('owner sends the message (200): Apple delivered to every device, Google notified card A', sent.status === 200 &&
      r?.apple?.devices >= 1 && r.apple.delivered === r.apple.devices && r.google.notified >= 1 && r.google.failed === 0, r);
    const got = await apns.waitFor(pushTok, 1);
    check('mock APNs got the push for card A (topic = pass type, body {})', got.length === 1 && got[0].topic === PASS_TYPE && got[0].body === '{}',
      apns.pushes.slice(pushesBefore).map((p) => ({ path: p.path.slice(0, 20) + '…', topic: p.topic })));
    const passRes = await anon.req('GET', `${ws}/passes/${PASS_TYPE}/${sa}`, undefined, { authorization: `ApplePass ${tokA}` });
    const pass = JSON.parse(readZip(passRes.buf).get('pass.json')!.toString('utf8'));
    const news = (pass.storeCard?.backFields ?? []).find((f: any) => f.key === 'news');
    check('the pass the phone fetches has a NEWS field with the message and changeMessage (lock-screen note)',
      passRes.status === 200 && news?.value === MESSAGE && news?.changeMessage === '%@', news);
    const gmsg = (google.store.loyaltyObject.get(oid)?.messages ?? []).find((m: any) => m.body === MESSAGE);
    check('Google object A got the message as TEXT_AND_NOTIFY with the shop name as header', gmsg?.messageType === 'TEXT_AND_NOTIFY' && gmsg?.header === biz.luluz.name, gmsg);
    const stored = (await db.query('select message, result from broadcasts where message = $1', [MESSAGE])).rows;
    check('one broadcasts row with the result stored', stored.length === 1 && stored[0].result?.apple?.delivered >= 1, stored.map((s) => ({ message: s.message, apple: s.result?.apple, google: s.result?.google })));
    const later = pageText((await owner.req('GET', '/dashboard/luluz')).text);
    check('dashboard lists the sent message with its Apple and Google counts', later.includes(MESSAGE) && /Apple \d+\/\d+ · Google \d+\/\d+/.test(later));
    const out = await owner.req('POST', '/api/dashboard/luluz/logout');
    const gone = await owner.req('GET', '/api/dashboard/luluz/stats');
    check('log out ends the owner session (stats 401 after)', out.status === 200 && gone.status === 401, [out.status, gone.status]);
  } finally {
    await apns.close();
    await google?.close();
  }
}

async function cleanup() {
  try {
    const b = await db.query('delete from broadcasts where message like $1', [`%${RUN}%`]);
    const c = await db.query('delete from customers where email like $1', [`golden+dash%-${RUN}@example.test`]);
    await db.query('delete from apple_devices where device_library_id like $1', [`golden${RUN}%`]);
    await db.query('delete from apple_push_log where serial = any($1)', [serials]);
    const s = await db.query('delete from staff where name in ($1, $2)', [STAFF_NAME, OWNER_NAME]);
    const rh = await clearLocalRateHits(db, BASE);
    if (rh) console.log(`        cleared ${rh} local rate-limit counters, so golden can run again at once`);
    const left = (await db.query(`select
      (select count(*) from broadcasts where message like $1)::int as broadcasts,
      (select count(*) from customers where email like $2)::int as customers,
      (select count(*) from staff where name in ($3, $4))::int as staff`, [`%${RUN}%`, `golden+dash%-${RUN}@example.test`, STAFF_NAME, OWNER_NAME])).rows[0];
    console.log(`\ncleanup: removed ${b.rowCount} broadcasts, ${c.rowCount} test customers, ${s.rowCount} temporary staff/owner; left behind: ${JSON.stringify(left)}`);
  } catch (e) {
    console.log('\ncleanup failed:', e);
  } finally {
    await db.end().catch(() => {});
  }
}

let crashed: unknown = null;
try { await main(); } catch (e) { crashed = e; } finally { await cleanup(); }
const ok = !crashed && results.length > 0 && results.every((r) => r.ok);
console.log(`\nsummary (dashboard)\n  G11: ${ok ? 'PASS' : 'FAIL'} (${results.filter((r) => r.ok).length}/${results.length} checks)`);
if (crashed) console.log('  crashed:', crashed);
process.exit(ok ? 0 : 1);
