// Golden ask G12: the owner sets the Luluz reward goal (stamps needed 4..12 and
// the reward text) on the dashboard, behind the owner PIN. Every card of that shop
// redraws: the strip shows the new number of seals, "N more to a ..." uses the new
// goal, the Apple push goes to registered phones and the Google objects are patched.
// A card already at or past a lowered goal shows the reward as ready and redeems.
// SNAQ is not touched.
// Usage: node --experimental-strip-types scripts/golden/goal.ts http://localhost:3000
//        (npm run golden runs it with the others)
//
// The shop's goal is put back exactly as it was at the end. On a non-local URL only
// the refusals are checked: a real change would redraw the shop's real cards.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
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
const STAFF_NAME = `golden-goal-staff-${RUN}`;
const OWNER_NAME = `golden-goal-owner-${RUN}`;
const EMAIL = (tag: string) => `golden+goal${tag}-${RUN}@example.test`;
const DEV = (tag: string) => `golden${RUN}${tag}`;
const NEW_REWARD = 'matcha + cookie';
const PASS_TYPE = process.env.APPLE_PASS_TYPE_ID ?? '';
const OUT_DIR = process.env.GOLDEN_STRIP_DIR; // optional: save the strip PNG the phone gets

const db = new pg.Client(pgConfig(process.env.DATABASE_URL));
const results: { ok: boolean }[] = [];
const serials: string[] = [];
type Goal = { id: string; stamps_needed: number; reward_text: string; goal_updated_at: Date | null };
let original: Goal | null = null;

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

function pageText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<\/(div|section|header|h1|h2|p|tr|li|button|label|main|span)>/g, '\n')
    .replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"')
    .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}

async function signUp(slug: string, tag: string) {
  const r = await anon.req('POST', `/api/join/${slug}`, { name: `Golden Goal ${tag}`, email: EMAIL(tag), consent: true });
  if (r.status !== 201) throw new Error(`sign-up ${slug} failed: ${r.status} ${r.text}`);
  serials.push(r.body.serial);
  return r.body.serial as string;
}

const goalOf = async (slug: string): Promise<Goal> =>
  (await db.query('select id, stamps_needed, reward_text, goal_updated_at from businesses where slug = $1', [slug])).rows[0];

/** Seal boxes drawn on the Luluz strip (one 58 px tall paper box per seal) and the red seals stamped in them. */
const sealSlots = (svg: string) => (svg.match(/<rect [^>]*height="58"/g) ?? []).length;
const sealsStamped = (svg: string) => (svg.match(/<g transform="rotate/g) ?? []).length;

async function main() {
  console.log(`goal golden run ${RUN} against ${BASE}${LIVE ? ' (live mode: refusals only)' : ''}\n`);
  await db.connect();
  original = await goalOf('luluz');
  const snaqBefore = await goalOf('snaq');
  console.log(`        Luluz goal now: ${original.stamps_needed} stamps = ${original.reward_text}; SNAQ: ${snaqBefore.stamps_needed} = ${snaqBefore.reward_text}`);
  const P = Object.fromEntries((await db.query('select id, name from products where business_id = $1', [original.id])).rows.map((r) => [r.name, r.id]));
  const staffPin = String(crypto.randomInt(100000, 999999));
  let ownerPin = String(crypto.randomInt(100000, 999999));
  while (ownerPin === staffPin) ownerPin = String(crypto.randomInt(100000, 999999));
  await db.query(`insert into staff (business_id, name, pin_hash, role) values ($1, $2, crypt($3, gen_salt('bf')), 'staff'), ($1, $4, crypt($5, gen_salt('bf')), 'owner')`,
    [original.id, STAFF_NAME, staffPin, OWNER_NAME, ownerPin]);

  console.log('G12 owner sets the reward goal: who may');
  const staff = new Client();
  const owner = new Client();
  check('staff logs in to the till (200)', (await staff.req('POST', '/api/staff/luluz/login', { pin: staffPin })).status === 200);
  const wrong = await owner.req('POST', '/api/dashboard/luluz/login', { pin: '000000' === ownerPin ? '000001' : '000000' });
  check('a wrong owner PIN is refused (401, no owner cookie)', wrong.status === 401 && !owner.jar.has('wallet_owner'), wrong.status);
  const login = await owner.req('POST', '/api/dashboard/luluz/login', { pin: ownerPin });
  check('the owner PIN opens the dashboard (200)', login.status === 200 && owner.jar.has('wallet_owner'), login.status);
  const want = { stampsNeeded: 10, rewardText: NEW_REWARD };
  const refused = [
    (await anon.req('POST', '/dashboard/luluz/goal', want)).status,
    (await staff.req('POST', '/dashboard/luluz/goal', want)).status,
    (await owner.req('POST', '/dashboard/snaq/goal', want)).status,
  ];
  check('goal save refused: no cookie, staff cookie, Luluz owner on SNAQ (401 x3)', refused.every((s) => s === 401), refused);
  const bad = [
    { stampsNeeded: 3, rewardText: NEW_REWARD }, { stampsNeeded: 13, rewardText: NEW_REWARD }, { stampsNeeded: 4.5, rewardText: NEW_REWARD },
    { stampsNeeded: 'ten', rewardText: NEW_REWARD }, { stampsNeeded: 10, rewardText: '   ' }, { stampsNeeded: 10, rewardText: 'x'.repeat(25) },
  ];
  const badStatus = [];
  for (const b of bad) badStatus.push((await owner.req('POST', '/dashboard/luluz/goal', b)).status);
  check('bad values refused: 3, 13, 4.5, "ten", empty text, 25 chars (400 x6)', badStatus.every((s) => s === 400), badStatus);
  const still = await goalOf('luluz');
  check('the refused tries changed nothing on the Luluz row', still.stamps_needed === original.stamps_needed && still.reward_text === original.reward_text,
    { stamps_needed: still.stamps_needed, reward_text: still.reward_text });
  if (LIVE) { console.log('  SKIP  real goal change: in live mode it would redraw real cards'); return; }

  const certDir = process.env.APPLE_TEST_CERTS_DIR, mockPort = Number(process.env.APPLE_MOCK_APNS_PORT || 0);
  if (!PASS_TYPE || !certDir || !mockPort) throw new Error('local run needs the Apple test PKI and mock APNs (npm run apple:test-certs)');
  const apns = await startMockApns(certDir, mockPort);
  const google = await startMockIfConfigured();
  try {
    if (!google) throw new Error('local run needs the Google mock (GOOGLE_WALLET_API_BASE on localhost)');
    console.log(`\nG12 the owner changes Luluz from ${original.stamps_needed} to 10 stamps = ${NEW_REWARD}`);
    // Card A: 7 matcha, on a phone and in Google Wallet. Card B: 5 matcha, for the lowered goal later.
    const sa = await signUp('luluz', 'a');
    const sb = await signUp('luluz', 'b');
    const t1 = await staff.req('POST', '/api/staff/luluz/ticket', { code: sa, items: [{ productId: P['Matcha latte'], qty: 7 }] });
    const t2 = await staff.req('POST', '/api/staff/luluz/ticket', { code: sb, items: [{ productId: P['Iced matcha'], qty: 5 }] });
    const tokA = (await db.query('select auth_token from customers where pass_serial = $1', [sa])).rows[0].auth_token;
    const ws = `${BASE}/api/wallet/apple/v1`;
    const pushTok = crypto.randomBytes(32).toString('hex');
    const reg = await anon.req('POST', `${ws}/devices/${DEV('a')}/registrations/${PASS_TYPE}/${sa}`, { pushToken: pushTok }, { authorization: `ApplePass ${tokA}` });
    const save = await anon.req('GET', `/api/wallet/google/save/${sa}`);
    const oid = `${process.env.GOOGLE_WALLET_ISSUER_ID}.${sa}`;
    check('setup: card A has 7 matcha, on a phone (201) and in Google Wallet (302); card B has 5',
      t1.status === 201 && t2.status === 201 && reg.status === 201 && save.status === 302 && google.store.loyaltyObject.has(oid), [t1.status, t2.status, reg.status, save.status]);
    const since = Math.floor(Date.now() / 1000) - 2;
    const listBefore = await anon.req('GET', `${ws}/devices/${DEV('a')}/registrations/${PASS_TYPE}`);
    const tagBefore = listBefore.body?.lastUpdated;
    const pushesBefore = apns.pushes.length;

    const saved = await owner.req('POST', '/dashboard/luluz/goal', want);
    console.log(`        answer: ${JSON.stringify(saved.body)}`);
    const r = saved.body?.result;
    check('owner saves 10 / new reward (200): every card counted, Apple delivered to every phone, Google patched',
      saved.status === 200 && r?.stampsNeeded === 10 && r.rewardText === NEW_REWARD && r.cards >= 2 &&
      r.apple.devices >= 1 && r.apple.delivered === r.apple.devices && r.google.patched >= 1 && r.google.failed === 0, r);

    const row = await goalOf('luluz');
    check('DB row: Luluz stamps_needed = 10, reward_text = the new text, goal_updated_at set',
      row.stamps_needed === 10 && row.reward_text === NEW_REWARD && row.goal_updated_at !== null,
      { stamps_needed: row.stamps_needed, reward_text: row.reward_text, goal_updated_at: row.goal_updated_at });
    const snaq = await goalOf('snaq');
    check('SNAQ row unchanged', snaq.stamps_needed === snaqBefore.stamps_needed && snaq.reward_text === snaqBefore.reward_text &&
      String(snaq.goal_updated_at) === String(snaqBefore.goal_updated_at), { stamps_needed: snaq.stamps_needed, reward_text: snaq.reward_text });

    const got = await apns.waitFor(pushTok, 1);
    check('mock APNs got the push for card A (topic = pass type)', got.length === 1 && got[0].topic === PASS_TYPE,
      apns.pushes.slice(pushesBefore).map((p) => ({ path: p.path.slice(0, 20) + '…', topic: p.topic })));
    const list = await anon.req('GET', `${ws}/devices/${DEV('a')}/registrations/${PASS_TYPE}?passesUpdatedSince=${tagBefore ?? since}`);
    check('the phone asks what changed and gets card A back (Apple will refetch it)',
      list.status === 200 && (list.body?.serialNumbers ?? []).includes(sa), { status: list.status, body: list.body });

    const passRes = await anon.req('GET', `${ws}/passes/${PASS_TYPE}/${sa}`, undefined, { authorization: `ApplePass ${tokA}` });
    const zip = readZip(passRes.buf);
    const pass = JSON.parse(zip.get('pass.json')!.toString('utf8'));
    const sec = pass.storeCard?.secondaryFields?.find((f: any) => f.key === 'stamps');
    const back = Object.fromEntries((pass.storeCard?.backFields ?? []).map((f: any) => [f.key, f.value]));
    const toFree = pass.storeCard?.headerFields?.find((f: any) => f.key === 'toReward');
    console.log(`        pass.json: secondary ${JSON.stringify({ label: sec?.label, value: sec?.value })}, TO FREE ${toFree?.value}, back ${JSON.stringify({ backStamps: back.backStamps, backRule: back.backRule })}`);
    check('card A pass.json: "3 MORE TO A MATCHA + COOKIE", TO FREE 3, back "7 of 10" and "10 stamps = 1 matcha + cookie"',
      passRes.status === 200 && sec?.label === `3 MORE TO A ${NEW_REWARD.toUpperCase()}` && String(toFree?.value) === '3' &&
      back.backStamps === '7 of 10' && String(back.backRule).includes(`10 stamps = 1 ${NEW_REWARD}.`));
    const strip = zip.get('strip@2x.png');
    if (OUT_DIR && strip) { fs.mkdirSync(OUT_DIR, { recursive: true }); fs.writeFileSync(path.join(OUT_DIR, 'g12-luluz-card-a-7-of-10@2x.png'), strip); }
    const { designFor, STRIP_W } = await import('../../lib/wallet/apple/designs.ts');
    const { svgToPng } = await import('../../lib/wallet/apple/images.ts');
    const state = { lifetimeItems: 7, lastTicketItems: 7, stamps: 7, stampsNeeded: 10, toReward: 3, rewardReady: false, rewardText: NEW_REWARD,
      stampItemLabel: 'matcha', rewardsRedeemed: 0, lastTicketAt: new Date().toISOString() };
    const svg = designFor('luluz').stripSvg({ businessName: 'Luluz', state, serial: sa, serialLabel: sa, customerName: 'Golden Goal a', cardUrl: '' });
    const same = !!strip && svgToPng(svg, STRIP_W * 2).equals(strip);
    check('card A strip: the PNG in the pass is this drawing: 10 seal boxes, 7 stamped, "7/10", "10 SEALS = MATCHA + COOKIE"',
      same && sealSlots(svg) === 10 && sealsStamped(svg) === 7 && svg.includes('7/10') && svg.includes('10 SEALS = MATCHA + COOKIE'),
      { stripBytes: strip?.length, samePng: same, sealSlots: sealSlots(svg), stamped: sealsStamped(svg) });

    const gobj = google.store.loyaltyObject.get(oid);
    const hero = gobj?.heroImage?.sourceUri?.uri ?? '';
    console.log(`        google object: ${JSON.stringify({ stamps: gobj?.loyaltyPoints?.balance?.string, next: gobj?.secondaryLoyaltyPoints?.balance?.string, hero: hero.replace(/^.*\?/, '?') })}`);
    check('Google object A patched: "7 / 10", "3 more to a matcha + cookie", hero image n=10',
      gobj?.loyaltyPoints?.balance?.string === '7 / 10' && gobj?.secondaryLoyaltyPoints?.balance?.string === `3 more to a ${NEW_REWARD}` && /[?&]n=10\b/.test(hero));

    const page = pageText((await owner.req('GET', '/dashboard/luluz')).text);
    check('dashboard shows "Now: 10 stamps = 1 matcha + cookie"', page.includes(`Now: 10 stamps = 1 ${NEW_REWARD}`),
      page.split('\n').find((l) => l.startsWith('Now:')));

    console.log('\nG12 a lowered goal: a card already past it shows the reward ready and redeems');
    const low = await owner.req('POST', '/dashboard/luluz/goal', { stampsNeeded: 4, rewardText: NEW_REWARD });
    const tokB = (await db.query('select auth_token from customers where pass_serial = $1', [sb])).rows[0].auth_token;
    const passB = JSON.parse(readZip((await anon.req('GET', `${ws}/passes/${PASS_TYPE}/${sb}`, undefined, { authorization: `ApplePass ${tokB}` })).buf).get('pass.json')!.toString('utf8'));
    const secB = passB.storeCard?.secondaryFields?.find((f: any) => f.key === 'stamps');
    check('card B (5 stamps) after the goal drops to 4: pass says "MATCHA + COOKIE READY"',
      low.status === 200 && secB?.label === `${NEW_REWARD.toUpperCase()} READY`, { save: low.status, label: secB?.label, value: secB?.value });
    const rd = await staff.req('POST', '/api/staff/luluz/redeem', { code: sb });
    const rdA = await staff.req('POST', '/api/staff/luluz/redeem', { code: sa });
    check('Redeem works for card B (201); card A at 7 of 4 also ready (201)', rd.status === 201 && rdA.status === 201, [rd.status, rdA.status]);
    const after = (await db.query(`select c.pass_serial, (select count(*) from redemptions r where r.customer_id = c.id)::int as n from customers c where c.pass_serial = any($1)`, [[sa, sb]])).rows;
    check('one redemption stored for each card', after.length === 2 && after.every((x) => x.n === 1), after);
  } finally {
    await apns.close();
    await google?.close();
  }
}

async function cleanup() {
  try {
    if (original) {
      await db.query('update businesses set stamps_needed = $2, reward_text = $3, goal_updated_at = $4 where id = $1',
        [original.id, original.stamps_needed, original.reward_text, original.goal_updated_at]);
    }
    const c = await db.query('delete from customers where email like $1', [`golden+goal%-${RUN}@example.test`]);
    await db.query('delete from apple_devices where device_library_id like $1', [`golden${RUN}%`]);
    await db.query('delete from apple_push_log where serial = any($1)', [serials]);
    const s = await db.query('delete from staff where name in ($1, $2)', [STAFF_NAME, OWNER_NAME]);
    const rh = await clearLocalRateHits(db, BASE);
    if (rh) console.log(`        cleared ${rh} local rate-limit counters, so golden can run again at once`);
    const back = original ? await goalOf('luluz') : null;
    console.log(`\ncleanup: Luluz goal put back to ${back?.stamps_needed} = ${back?.reward_text}; removed ${c.rowCount} test customers, ${s.rowCount} temporary staff/owner`);
  } catch (e) {
    console.log('\ncleanup failed:', e);
  } finally {
    await db.end().catch(() => {});
  }
}

let crashed: unknown = null;
try { await main(); } catch (e) { crashed = e; } finally { await cleanup(); }
const ok = !crashed && results.length > 0 && results.every((r) => r.ok);
console.log(`\nsummary (goal)\n  G12: ${ok ? 'PASS' : 'FAIL'} (${results.filter((r) => r.ok).length}/${results.length} checks)`);
if (crashed) console.log('  crashed:', crashed);
process.exit(ok ? 0 : 1);
