// Golden ask G13: lulu.z wears the chosen "2 Honeydew Kokoro" look everywhere.
// A real lulu.z card with 45 items had and 5 of 8 seals: the strip inside the real
// .pkpass is the Kokoro drawing (big "45 items from lulu.z", mascot, 8 seals, 5 filled),
// pass.json has the name "lulu.z", the Kokoro colours and the numbers in real text
// fields; the Google object and class carry the same hero and colour; the web card
// /c/<serial> uses the look. The owner then sets the goal to 10: the strip redraws
// with 10 seals. SNAQ keeps its own pass. Goal put back and test data removed at the end.
// Usage: node --experimental-strip-types scripts/golden/kokoro.ts http://localhost:3000
//        GOLDEN_STRIP_DIR=<dir> also writes the strips and side-by-side PNGs with the design.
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
const STAFF = { luluz: `golden-kk-staff-${RUN}`, snaq: `golden-kk-snaq-${RUN}`, owner: `golden-kk-owner-${RUN}` };
const EMAIL = (tag: string) => `golden+kk${tag}-${RUN}@example.test`;
const PASS_TYPE = process.env.APPLE_PASS_TYPE_ID ?? '';
const OUT_DIR = process.env.GOLDEN_STRIP_DIR;
const ROOT = path.join(import.meta.dirname, '..', '..');
const SPRUCE = 'rgb(27,86,50)', HONEYDEW = 'rgb(235,246,236)';

const db = new pg.Client(pgConfig(process.env.DATABASE_URL));
const results: { ok: boolean }[] = [];
type Goal = { id: string; stamps_needed: number; reward_text: string; goal_updated_at: Date | null };
let original: Goal | null = null;

function check(name: string, ok: boolean, detail: unknown = '') {
  results.push({ ok });
  const d = typeof detail === 'string' ? detail : JSON.stringify(detail);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${d ? `  ->  ${d}` : ''}`);
}

type Res = { status: number; body: any; text: string; buf: Buffer; type: string };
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
    return { status: res.status, body: parsed, text, buf, type: res.headers.get('content-type') ?? '' };
  }
}
const anon = new Client();

const goalOf = async (slug: string): Promise<Goal> =>
  (await db.query('select id, stamps_needed, reward_text, goal_updated_at from businesses where slug = $1', [slug])).rows[0];
const flat = (c: unknown) => String(c).replace(/\s/g, '');
const pngSize = (b?: Buffer) => (b && b.length > 24 ? { w: b.readUInt32BE(16), h: b.readUInt32BE(20) } : null);
const sealSlots = (svg: string) => (svg.match(/class="seal /g) ?? []).length;
const sealsFilled = (svg: string) => (svg.match(/class="seal filled"/g) ?? []).length;
const field = (pass: any, key: string) => {
  const sc = pass.storeCard ?? {};
  for (const g of ['headerFields', 'primaryFields', 'secondaryFields', 'auxiliaryFields', 'backFields']) {
    const f = (sc[g] ?? []).find((x: any) => x.key === key);
    if (f) return { ...f, group: g };
  }
  return undefined;
};

async function signUp(slug: string, tag: string) {
  const r = await anon.req('POST', `/api/join/${slug}`, { name: `Golden Kokoro ${tag}`, email: EMAIL(tag), consent: true });
  if (r.status !== 201) throw new Error(`sign-up ${slug} failed: ${r.status} ${r.text}`);
  return r.body.serial as string;
}

async function getPass(serial: string) {
  const tok = (await db.query('select auth_token from customers where pass_serial = $1', [serial])).rows[0].auth_token;
  const r = await anon.req('GET', `${BASE}/api/wallet/apple/v1/passes/${PASS_TYPE}/${serial}`, undefined, { authorization: `ApplePass ${tok}` });
  const zip = readZip(r.buf);
  return { status: r.status, zip, pass: JSON.parse(zip.get('pass.json')!.toString('utf8')) };
}

/** The design picture and the strip pulled out of the real .pkpass, side by side, as one PNG. */
async function sideBySide(designPng: string, strip: Buffer, title: string, out: string) {
  const { svgToPng } = await import('../../lib/wallet/apple/images.ts');
  const ref = fs.readFileSync(path.join(ROOT, designPng)).toString('base64');
  const W = 920, H = 1300, G = 60, sw = W, sh = Math.round(W * 144 / 375);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 2 + G * 3}" height="${H + 140}">
    <rect width="100%" height="100%" fill="#f4f4f0"/>
    <text x="${G}" y="60" font-family="JetBrains Mono" font-size="26" fill="#1b5632">design: ${designPng}</text>
    <text x="${G * 2 + W}" y="60" font-family="JetBrains Mono" font-size="26" fill="#1b5632">${title}</text>
    <image x="${G}" y="100" width="${W}" height="${H}" href="data:image/png;base64,${ref}"/>
    <image x="${G * 2 + W}" y="100" width="${sw}" height="${sh}" href="data:image/png;base64,${strip.toString('base64')}"/>
    <text x="${G * 2 + W}" y="${100 + sh + 50}" font-family="JetBrains Mono" font-size="22" fill="#555">strip@2x.png from the real .pkpass (750x288), shown at ${sw}px wide</text>
  </svg>`;
  fs.writeFileSync(out, svgToPng(svg, W * 2 + G * 3));
}

async function main() {
  console.log(`kokoro golden run ${RUN} against ${BASE}${LIVE ? ' (live mode: shop row only)' : ''}\n`);
  await db.connect();
  original = await goalOf('luluz');
  const row = (await db.query(`select slug, name, brand, nearby_message from businesses where slug in ('luluz','snaq') order by slug`)).rows;
  const lz = row.find((r) => r.slug === 'luluz'), sq = row.find((r) => r.slug === 'snaq');
  console.log('G13 the shop row (from the migration on a live database, the seed on a new one)');
  check('lulu.z row: name "lulu.z", Kokoro colours, nearby text says lulu.z',
    lz?.name === 'lulu.z' && lz.brand?.bg === '#ebf6ec' && lz.brand?.fg === '#1b5632' && lz.brand?.logoText === 'lulu.z' && /lulu\.z/.test(lz.nearby_message ?? ''),
    { name: lz?.name, brand: lz?.brand, nearby: lz?.nearby_message });
  check('SNAQ row untouched: SNAQ Bar, #1B1B1B / #FF6A1A', sq?.name === 'SNAQ Bar' && sq.brand?.bg === '#1B1B1B' && sq.brand?.accent === '#FF6A1A', { name: sq?.name, brand: sq?.brand });
  if (LIVE) { console.log('  SKIP  cards and goal change: in live mode they would touch real cards'); return; }

  const certDir = process.env.APPLE_TEST_CERTS_DIR, mockPort = Number(process.env.APPLE_MOCK_APNS_PORT || 0);
  if (!PASS_TYPE || !certDir || !mockPort) throw new Error('local run needs the Apple test PKI and mock APNs (npm run apple:test-certs)');
  const apns = await startMockApns(certDir, mockPort);
  const google = await startMockIfConfigured();
  try {
    if (!google) throw new Error('local run needs the Google mock (GOOGLE_WALLET_API_BASE on localhost)');
    if (original.stamps_needed !== 8) throw new Error(`lulu.z goal is ${original.stamps_needed}, G13 expects the seed's 8`);
    const P = Object.fromEntries((await db.query('select id, name from products where business_id = $1', [original.id])).rows.map((r) => [r.name, r.id]));
    const snaqId = (await goalOf('snaq')).id;
    const pins = [111111, 222222, 333333].map(() => String(crypto.randomInt(100000, 999999)));
    while (new Set(pins).size < 3) pins[2] = String(crypto.randomInt(100000, 999999));
    await db.query(`insert into staff (business_id, name, pin_hash, role) values
      ($1, $2, crypt($3, gen_salt('bf')), 'staff'), ($1, $4, crypt($5, gen_salt('bf')), 'owner'), ($6, $7, crypt($8, gen_salt('bf')), 'staff')`,
      [original.id, STAFF.luluz, pins[0], STAFF.owner, pins[1], snaqId, STAFF.snaq, pins[2]]);
    const staff = new Client(), owner = new Client();
    check('setup: lulu.z staff and owner log in (200)',
      (await staff.req('POST', '/api/staff/luluz/login', { pin: pins[0] })).status === 200 &&
      (await owner.req('POST', '/api/dashboard/luluz/login', { pin: pins[1] })).status === 200);

    console.log('\nG13 a lulu.z card with 45 items had and 5 of 8 seals');
    const sk = await signUp('luluz', 'a');
    // 40 cookies (no seal) + 5 matcha (a seal each): 45 items had, 5 seals.
    const t = await staff.req('POST', '/api/staff/luluz/ticket', { code: sk, items: [{ productId: P['Cookie'], qty: 40 }, { productId: P['Matcha latte'], qty: 5 }] });
    const save = await anon.req('GET', `/api/wallet/google/save/${sk}`);
    check('setup: ticket saved (201) and the card is in Google Wallet (302)', t.status === 201 && save.status === 302, [t.status, save.status]);

    const a = await getPass(sk);
    const p = a.pass;
    console.log(`        pass.json: ${JSON.stringify({ org: p.organizationName, bg: p.backgroundColor, fg: p.foregroundColor, label: p.labelColor, logoText: p.logoText,
      header: p.storeCard?.headerFields?.map((f: any) => `${f.label}=${f.value}`), secondary: p.storeCard?.secondaryFields?.map((f: any) => `${f.label}=${f.value}`), alt: p.barcodes?.[0]?.altText })}`);
    check('pass.json: organizationName "lulu.z", honeydew background, spruce text and labels, no logoText (the logo image carries the name)',
      a.status === 200 && p.organizationName === 'lulu.z' && flat(p.backgroundColor) === HONEYDEW && flat(p.foregroundColor) === SPRUCE &&
      flat(p.labelColor) === SPRUCE && p.logoText === undefined);
    const tk = field(p, 'ticket'), left = field(p, 'toReward'), had = field(p, 'had'), st = field(p, 'stamps');
    check('header fields for screen readers: TICKET 45, LEFT 3',
      tk?.group === 'headerFields' && tk.label === 'TICKET' && String(tk.value) === '45' && left?.group === 'headerFields' && left.label === 'LEFT' && String(left.value) === '3', { tk, left });
    check('text fields: ITEMS FROM LULU.Z 45; "3 MORE TO A FREE MATCHA" = "5 of 8 seals"',
      had?.label === 'ITEMS FROM LULU.Z' && String(had.value) === '45' && st?.label === '3 MORE TO A FREE MATCHA' && st.value === '5 of 8 seals', { had, st });
    check('QR text under the code: "Scan at the counter · <serial>"', /^Scan at the counter · /.test(p.barcodes?.[0]?.altText ?? ''), p.barcodes?.[0]?.altText);
    const logo2 = pngSize(a.zip.get('logo@2x.png')), strip2 = a.zip.get('strip@2x.png');
    check('logo is the lulu.z wordmark (98x50 pt -> logo@2x 196x100); strip 375x144 pt (@2x 750x288)',
      logo2?.w === 196 && logo2?.h === 100 && pngSize(strip2)?.w === 750 && pngSize(strip2)?.h === 288, { logo2, strip2: pngSize(strip2) });

    const { designFor, STRIP_W } = await import('../../lib/wallet/apple/designs.ts');
    const { svgToPng } = await import('../../lib/wallet/apple/images.ts');
    const { kokoroStripSvg } = await import('../../lib/wallet/apple/kokoro.ts');
    const state8 = { lifetimeItems: 45, lastTicketItems: 45, stamps: 5, stampsNeeded: 8, toReward: 3, rewardReady: false, rewardText: original.reward_text,
      stampItemLabel: 'matcha', rewardsRedeemed: 0, lastTicketAt: new Date().toISOString() };
    const svg8 = kokoroStripSvg(state8);
    const same8 = !!strip2 && svgToPng(svg8, STRIP_W * 2).equals(strip2);
    check('strip in the .pkpass is the Kokoro drawing: "45" items from lulu.z, mascot, 8 seals with 5 filled, the last a rose reward seal',
      same8 && sealSlots(svg8) === 8 && sealsFilled(svg8) === 5 && svg8.includes('>45<') && svg8.includes('items from') && svg8.includes('lulu.z, so far') &&
      svg8.includes('class="seal reward') && svg8.includes('MADE WITH CARE · 8 SEALS = 1 MATCHA'),
      { samePng: same8, seals: sealSlots(svg8), filled: sealsFilled(svg8) });

    const oid = `${process.env.GOOGLE_WALLET_ISSUER_ID}.${sk}`;
    const gobj = google.store.loyaltyObject.get(oid), gcls = google.store.loyaltyClass.get(gobj?.classId ?? `${process.env.GOOGLE_WALLET_ISSUER_ID}.luluz_stamps`);
    const hero8 = gobj?.heroImage?.sourceUri?.uri ?? '';
    console.log(`        google: ${JSON.stringify({ issuer: gcls?.issuerName, bg: gcls?.hexBackgroundColor, program: gcls?.programName, hero: hero8.replace(/^.*\?/, '?'),
      modules: gobj?.textModulesData?.map((m: any) => `${m.header}=${m.body}`), alt: gobj?.heroImage?.contentDescription?.defaultValue?.value })}`);
    check('Google class: issuer "lulu.z", background #ebf6ec, program "Matcha seals"',
      gcls?.issuerName === 'lulu.z' && gcls?.hexBackgroundColor === '#ebf6ec' && gcls?.programName === 'Matcha seals');
    check('Google object: Kokoro hero for 45 items, 5 of 8 seals; ITEMS 45 / TICKET 45 / LEFT 3; hero described for screen readers',
      /[?&]v=k2\b/.test(hero8) && /[?&]n=8\b/.test(hero8) && /[?&]s=5\b/.test(hero8) && /[?&]h=45\b/.test(hero8) &&
      JSON.stringify(gobj?.textModulesData?.map((m: any) => [m.id, m.header, m.body])) === JSON.stringify([['had', 'ITEMS', '45'], ['ticket', 'TICKET', '45'], ['to_free', 'LEFT', '3']]) &&
      gobj?.heroImage?.contentDescription?.defaultValue?.value?.startsWith('45 items from lulu.z so far. 5 of 8 seals.'));
    const heroRes = await anon.req('GET', BASE + new URL(hero8).pathname + new URL(hero8).search);
    const { kokoroHeroSvg } = await import('../../lib/wallet/apple/kokoro.ts');
    check('Google hero URL serves the Kokoro strip as a 1032x336 PNG (same drawing as the pass)',
      heroRes.status === 200 && heroRes.type.startsWith('image/png') && pngSize(heroRes.buf)?.w === 1032 && pngSize(heroRes.buf)?.h === 336 &&
      svgToPng(kokoroHeroSvg(state8), 1032).equals(heroRes.buf), { status: heroRes.status, type: heroRes.type, size: pngSize(heroRes.buf) });
    const logoRes = await anon.req('GET', '/api/wallet/google/img/logo/luluz');
    check('Google logo: the mascot badge PNG (660x660)', logoRes.status === 200 && pngSize(logoRes.buf)?.w === 660, pngSize(logoRes.buf));

    const html = (await anon.req('GET', `/c/${sk}`)).text;
    const num = (id: string) => html.match(new RegExp(`data-testid="${id}"[^>]*>(\\d+)<`))?.[1];
    check('web card /c/<serial>: Kokoro card with wordmark, strip image and the same numbers (45 / 45 / 3) and words as the pass',
      html.includes('kk-card') && html.includes('class="kk-wordmark"') && html.includes('class="kk-strip"') && html.includes('ITEMS FROM LULU.Z') &&
      html.includes('3 MORE TO A FREE MATCHA') &&
      html.includes('Scan at the counter') && num('lifetime') === '45' && num('last-ticket') === '45' && num('to-reward') === '3',
      { lifetime: num('lifetime'), ticket: num('last-ticket'), left: num('to-reward') });

    console.log('\nG13 the owner sets the goal to 10: the strip redraws with 10 seals');
    const g = await owner.req('POST', '/dashboard/luluz/goal', { stampsNeeded: 10, rewardText: original.reward_text });
    check('owner saves 10 (200), Google patched', g.status === 200 && g.body?.result?.stampsNeeded === 10 && g.body?.result?.google?.failed === 0, g.body?.result);
    const b = await getPass(sk);
    const strip10 = b.zip.get('strip@2x.png');
    const st10 = field(b.pass, 'stamps');
    const svg10 = kokoroStripSvg({ ...state8, stampsNeeded: 10, toReward: 5 });
    const same10 = !!strip10 && svgToPng(svg10, STRIP_W * 2).equals(strip10);
    check('pass after the change: LEFT 5, "5 MORE TO A FREE MATCHA" = "5 of 10 seals"; strip: 10 seals, 5 filled, still 45 items',
      String(field(b.pass, 'toReward')?.value) === '5' && st10?.label === '5 MORE TO A FREE MATCHA' && st10?.value === '5 of 10 seals' &&
      same10 && sealSlots(svg10) === 10 && sealsFilled(svg10) === 5 && svg10.includes('>45<'), { st10, samePng: same10 });
    const hero10 = google.store.loyaltyObject.get(oid)?.heroImage?.sourceUri?.uri ?? '';
    check('Google object hero now n=10', /[?&]n=10\b/.test(hero10), hero10.replace(/^.*\?/, '?'));

    if (OUT_DIR && strip2 && strip10) {
      fs.mkdirSync(OUT_DIR, { recursive: true });
      fs.writeFileSync(path.join(OUT_DIR, 'g13-luluz-45-items-5-of-8@2x.png'), strip2);
      fs.writeFileSync(path.join(OUT_DIR, 'g13-luluz-45-items-5-of-10@2x.png'), strip10);
      await sideBySide('design/luluz-brand/luluz-brand-2-8.png', strip2, 'real .pkpass: 45 items, 5 of 8', path.join(OUT_DIR, 'g13-side-by-side-8.png'));
      await sideBySide('design/luluz-brand/luluz-brand-2-10.png', strip10, 'real .pkpass: goal 10, 5 of 10', path.join(OUT_DIR, 'g13-side-by-side-10.png'));
      console.log(`        wrote strips and side-by-side PNGs to ${OUT_DIR}`);
    }

    console.log('\nG13 SNAQ keeps its own pass');
    const ss = await signUp('snaq', 's');
    const sp = await getPass(ss);
    const sd = designFor('snaq');
    const snaqStrip = sp.zip.get('strip@2x.png');
    check('SNAQ pass: SNAQ Bar, logoText "SNAQ BAR", its own colours, no Kokoro fields, its own strip',
      sp.status === 200 && sp.pass.organizationName === 'SNAQ Bar' && sp.pass.logoText === 'SNAQ BAR' && flat(sp.pass.backgroundColor) === flat(sd.colors.background) && flat(sp.pass.foregroundColor) === flat(sd.colors.foreground) &&
      field(sp.pass, 'stamps')?.label === 'NEXT REWARD' && !JSON.stringify(sp.pass).toLowerCase().includes('lulu') && !!snaqStrip && !snaqStrip.equals(strip2!) && pngSize(snaqStrip)?.w === 750,
      { org: sp.pass.organizationName, logoText: sp.pass.logoText, bg: sp.pass.backgroundColor, design: sd.id });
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
    const serials = (await db.query('select pass_serial from customers where email like $1', [`golden+kk%-${RUN}@example.test`])).rows.map((r) => r.pass_serial);
    await db.query('delete from apple_push_log where serial = any($1)', [serials]);
    const c = await db.query('delete from customers where email like $1', [`golden+kk%-${RUN}@example.test`]);
    const s = await db.query('delete from staff where name = any($1)', [Object.values(STAFF)]);
    const rh = await clearLocalRateHits(db, BASE);
    if (rh) console.log(`        cleared ${rh} local rate-limit counters, so golden can run again at once`);
    const back = original ? await goalOf('luluz') : null;
    console.log(`\ncleanup: lulu.z goal put back to ${back?.stamps_needed} = ${back?.reward_text}; removed ${c.rowCount} test customers, ${s.rowCount} temporary staff/owner`);
  } catch (e) {
    console.log('\ncleanup failed:', e);
  } finally {
    await db.end().catch(() => {});
  }
}

let crashed: unknown = null;
try { await main(); } catch (e) { crashed = e; } finally { await cleanup(); }
const ok = !crashed && results.length > 0 && results.every((r) => r.ok);
console.log(`\nsummary (kokoro)\n  G13: ${ok ? 'PASS' : 'FAIL'} (${results.filter((r) => r.ok).length}/${results.length} checks)`);
if (crashed) console.log('  crashed:', crashed);
process.exit(ok ? 0 : 1);
