// Golden asks G2, G4, G6 and G7 for Apple Wallet, run against a live app.
// Usage: npm run golden:apple -- http://localhost:3000   (npm run golden runs core + Apple)
//
// Needs the Apple settings in .env.local. Before the real Apple certificate exists, make a
// throwaway test PKI with `npm run apple:test-certs`; the app must be started AFTER that so it
// pushes to the mock APNs this script runs on APPLE_MOCK_APNS_PORT.
//
// What this proves: the pass is built, signed (signature verified with openssl against the
// test root), served by the pass web service, and a push goes out after each ticket and
// redemption. What it cannot prove: that Apple accepts the real signature, that APNs delivers
// to a real iPhone, and how the pass looks / pops up on the lock screen. Those need the real
// certificate and a phone.
//
// Live mode (GOLDEN_MODE=live, or any non-localhost URL; see mode.ts): no mock APNs. The app
// pushes to the real APNs with the real Pass Type ID certificate. The test devices carry
// made-up push tokens, so a working setup gets 400 BadDeviceToken back: that answer proves
// APNs took the TLS client certificate and the topic (a bad cert gives 403, a network fault 0).
// The bad token also unregisters the device, so the script registers it again where a later
// check needs it, and the 410 test is skipped. The signature is checked against the WWDR cert
// from env (openssl -partial_chain), because the Apple root is not kept in this repo.
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';
import { loadEnv } from '../../supabase/env.mjs';
import { readZip } from '../../lib/wallet/apple/zip.ts';
import { readPem } from '../../lib/wallet/apple/config.ts';
import { pgConfig } from '../../supabase/pg-config.mjs';
import { startMockApns, GONE_PREFIX, type Push } from './apns-mock.ts';
import { goldenLive, clearLocalRateHits } from './mode.ts';

loadEnv();
const BASE = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '');
const RUN = `${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`;
const STAFF_NAME = `golden-apple-${RUN}`;
const EMAIL = (tag: string) => `golden+apple${tag}-${RUN}@example.test`;
const DEV = (tag: string) => `golden${RUN}${tag}`; // device library ids
const PASS_TYPE = process.env.APPLE_PASS_TYPE_ID ?? '';
const WS = `${BASE}/api/wallet/apple/v1`;
const LIVE = goldenLive(BASE);
// The app's own public URL, which it writes into pass.json.
const APP_URL = (LIVE ? BASE : process.env.APP_URL ?? '').replace(/\/$/, '');

const db = new pg.Client(pgConfig(process.env.DATABASE_URL));
const results: { ask: string; name: string; ok: boolean }[] = [];
let ask = '';
const serials: string[] = [];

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

// ---------- mock APNs (scripts/golden/apns-mock.ts records every push it gets) ----------
let pushes: Push[] = [];
let waitForPushes: (token: string, count: number, ms?: number) => Promise<Push[]>;

/** Live mode: the app writes each APNs answer to apple_push_log; wait for `count` rows. */
async function waitForLog(serial: string, count: number, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) {
    const r = (await db.query(`select reason, status, error from apple_push_log where serial = $1 order by created_at, status`, [serial])).rows;
    if (r.length >= count || Date.now() > end) return r;
    await new Promise((res) => setTimeout(res, 500));
  }
}
/** What real APNs answers for a made-up token once the cert and topic are accepted. */
const badToken = (l: any) => l?.status === 400 && /BadDeviceToken/.test(l?.error ?? '');

// ---------- HTTP helpers ----------
type Res = { status: number; body: any; text: string; headers: Headers; buf: Buffer };
class Client {
  cookie = '';
  async req(method: string, url: string, body?: unknown, headers: Record<string, string> = {}): Promise<Res> {
    const res = await fetch(url.startsWith('http') ? url : BASE + url, {
      method,
      headers: { 'content-type': 'application/json', ...(this.cookie ? { cookie: this.cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'manual',
    });
    for (const c of res.headers.getSetCookie?.() ?? []) if (c.startsWith('wallet_staff=')) this.cookie = c.split(';')[0];
    const buf = Buffer.from(await res.arrayBuffer());
    const text = buf.toString('utf8');
    let parsed: any = null;
    try { parsed = JSON.parse(text); } catch { /* binary or html */ }
    return { status: res.status, body: parsed, text, headers: res.headers, buf };
  }
}
const anon = new Client();
const auth = (token: string) => ({ authorization: `ApplePass ${token}` });

async function signUp(slug: string, tag: string) {
  const r = await anon.req('POST', `/api/join/${slug}`, { name: `Golden Apple ${tag}`, email: EMAIL(tag), consent: true });
  if (r.status !== 201) throw new Error(`sign-up ${slug} failed: ${r.status} ${r.text}`);
  serials.push(r.body.serial);
  return r.body.serial as string;
}

type Pass = { files: Map<string, Buffer>; json: any };
function openPass(buf: Buffer): Pass {
  const files = readZip(buf);
  return { files, json: JSON.parse(files.get('pass.json')!.toString('utf8')) };
}
/** Finds a field by key in any field group of the storeCard (front or back). */
function field(p: Pass, key: string): any {
  const sc = p.json.storeCard ?? {};
  for (const g of ['headerFields', 'primaryFields', 'secondaryFields', 'auxiliaryFields', 'backFields']) {
    const f = (sc[g] ?? []).find((x: any) => x.key === key);
    if (f) return f;
  }
  return undefined;
}
function numbers(p: Pass) {
  return { had: field(p, 'had')?.value, ticket: field(p, 'ticket')?.value, toReward: field(p, 'toReward')?.value };
}
function pngSize(b: Buffer | undefined) {
  if (!b || b.readUInt32BE(0) !== 0x89504e47) return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}
async function getPass(serial: string, token: string, extra: Record<string, string> = {}) {
  return anon.req('GET', `${WS}/passes/${PASS_TYPE}/${serial}`, undefined, { ...auth(token), ...extra });
}
async function tokenOf(serial: string): Promise<string> {
  return (await db.query('select auth_token from customers where pass_serial = $1', [serial])).rows[0].auth_token;
}

// ---------- the asks ----------
async function main() {
  const certDir = process.env.APPLE_TEST_CERTS_DIR ?? '';
  const mockPort = Number(process.env.APPLE_MOCK_APNS_PORT || 0);
  const wwdr = readPem(process.env.APPLE_WWDR_CERT_PEM);
  let mock: Awaited<ReturnType<typeof startMockApns>> | null = null;
  if (LIVE) {
    if (!PASS_TYPE || !process.env.APPLE_TEAM_ID || !wwdr) throw new Error('live mode needs APPLE_PASS_TYPE_ID, APPLE_TEAM_ID and APPLE_WWDR_CERT_PEM, the same values the deployed app has');
    console.log(`apple golden run ${RUN} against ${BASE}; live mode: real APNs, made-up push tokens (pass type ${PASS_TYPE})\n`);
  } else {
    if (!PASS_TYPE || !process.env.APPLE_SIGNER_CERT_PEM) throw new Error('Apple is not configured in .env.local (run `npm run apple:test-certs`, then restart the app)');
    if (!certDir || !mockPort) throw new Error('APPLE_TEST_CERTS_DIR / APPLE_MOCK_APNS_PORT missing: the golden needs the test PKI and the mock APNs');
    mock = await startMockApns(certDir, mockPort);
    pushes = mock.pushes; waitForPushes = mock.waitFor;
    console.log(`apple golden run ${RUN} against ${BASE}; mock APNs on https://localhost:${mockPort} (pass type ${PASS_TYPE})\n`);
  }

  try {
    await db.connect();
    const biz = Object.fromEntries((await db.query(
      `select id, slug, name, latitude, longitude, max_distance_m, nearby_message from businesses where slug in ('luluz','snaq')`)).rows.map((r) => [r.slug, r]));
    const P = Object.fromEntries((await db.query('select id, name from products where business_id = $1', [biz.luluz.id])).rows.map((r) => [r.name, r.id]));
    const pin = String(crypto.randomInt(100000, 999999));
    await db.query(`insert into staff (business_id, name, pin_hash) values ($1, $2, crypt($3, gen_salt('bf')))`, [biz.luluz.id, STAFF_NAME, pin]);
    const staff = new Client();
    if ((await staff.req('POST', '/api/staff/luluz/login', { pin })).status !== 200) throw new Error('temporary staff login failed');

    // ===== G2 =====
    ask = 'G2'; console.log('G2  sign up, get a customer row and a signed .pkpass that verifies');
    const s2 = await signUp('luluz', 'g2');
    const row = (await db.query(
      `select c.pass_serial, c.name, c.email, b.slug as business, length(c.auth_token) as token_len, c.auth_token
       from customers c join businesses b on b.id = c.business_id where c.pass_serial = $1`, [s2])).rows;
    rows('customer', row.map(({ auth_token, ...r }) => r));
    check('one customer row for Luluz with a pass serial and a 48-char auth token', row.length === 1 && row[0].business === 'luluz' && row[0].token_len === 48);
    const page = await anon.req('GET', `/c/${s2}`);
    check('card page shows a live "Add to Apple Wallet" link', page.status === 200 && page.text.includes(`href="/wallet/apple/${s2}"`));
    const dl = await anon.req('GET', `/wallet/apple/${s2}`);
    check('download is a .pkpass (200, application/vnd.apple.pkpass)', dl.status === 200 && dl.headers.get('content-type') === 'application/vnd.apple.pkpass',
      { status: dl.status, type: dl.headers.get('content-type'), bytes: dl.buf.length });
    const p2 = openPass(dl.buf);
    const names = [...p2.files.keys()].sort();
    console.log(`        files: ${names.join(', ')}`);
    const need = ['pass.json', 'manifest.json', 'signature', 'icon.png', 'icon@2x.png', 'logo.png', 'logo@2x.png', 'strip.png', 'strip@2x.png', 'strip@3x.png'];
    check('has pass.json, manifest, signature, icon, logo and strip images', need.every((n) => p2.files.has(n)));
    const manifest = JSON.parse(p2.files.get('manifest.json')!.toString('utf8'));
    const hashed = names.filter((n) => n !== 'manifest.json' && n !== 'signature');
    const badHash = hashed.filter((n) => manifest[n] !== crypto.createHash('sha1').update(p2.files.get(n)!).digest('hex'));
    check('manifest lists every file with its correct SHA-1', badHash.length === 0 && Object.keys(manifest).length === hashed.length, badHash);
    // Change one hash digit of pass.json, so the manifest no longer matches what was signed.
    const tamper = (m: string) => {
      const t = m.replace(/("pass\.json"\s*:\s*")(.)/, (_x, a, c) => a + (c === '0' ? '1' : '0'));
      if (t === m) throw new Error('tamper did not change the manifest');
      return t;
    };
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pkpass-'));
    try {
      fs.writeFileSync(path.join(tmp, 'manifest.json'), p2.files.get('manifest.json')!);
      fs.writeFileSync(path.join(tmp, 'signature'), p2.files.get('signature')!);
      fs.writeFileSync(path.join(tmp, 'tampered.json'), tamper(p2.files.get('manifest.json')!.toString()));
      // Mock mode checks the whole chain up to the test root. Live mode has no Apple root here
      // (and macOS LibreSSL has no -partial_chain), so openssl checks only the signature and
      // the chain to the WWDR cert from env is checked below with Node's X509Certificate.
      const trust = LIVE ? ['-noverify'] : ['-CAfile', path.join(certDir, 'root.pem')];
      const verify = (content: string) => {
        try {
          const out = execFileSync('openssl', ['smime', '-verify', '-binary', '-inform', 'DER', '-in', path.join(tmp, 'signature'),
            '-content', path.join(tmp, content), ...trust, '-purpose', 'any', '-out', '/dev/null'],
            { stdio: ['ignore', 'pipe', 'pipe'] });
          return { ok: true, msg: out.toString().trim() || 'Verification successful' };
        } catch (e: any) { return { ok: false, msg: String(e.stderr ?? e).split('\n')[0] }; }
      };
      const good = verify('manifest.json');
      check(`signature verifies (openssl smime -verify${LIVE ? ' -noverify: signature over the manifest' : ' against the test root'})`, good.ok, good.msg);
      const bad = verify('tampered.json');
      check('a changed manifest fails verification', !bad.ok, bad.msg);
      const signers = execFileSync('openssl', ['pkcs7', '-inform', 'DER', '-in', path.join(tmp, 'signature'), '-print_certs', '-noout'])
        .toString().split('\n').filter((l) => l.startsWith('subject=')).map((l) => l.replace('subject=', '').trim());
      if (LIVE) {
        const pems = execFileSync('openssl', ['pkcs7', '-inform', 'DER', '-in', path.join(tmp, 'signature'), '-print_certs'])
          .toString().match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? [];
        const certs = pems.map((p) => new crypto.X509Certificate(p));
        const anchor = new crypto.X509Certificate(wwdr!);
        const signer = certs.find((c) => c.subject.includes(`Pass Type ID: ${PASS_TYPE}`));
        const now = Date.now();
        check('signer cert is issued and signed by the WWDR cert from env, and is in date',
          !!signer && signer.checkIssued(anchor) && signer.verify(anchor.publicKey) &&
          Date.parse(signer.validFrom) < now && now < Date.parse(signer.validTo) && certs.some((c) => c.fingerprint256 === anchor.fingerprint256),
          { signerValidTo: signer?.validTo, wwdrInSignature: certs.some((c) => c.fingerprint256 === anchor.fingerprint256) });
      }
      check('signature carries the Pass Type ID cert and the WWDR cert', signers.some((s) => s.includes(`Pass Type ID: ${PASS_TYPE}`)) && signers.some((s) => /WWDR|Worldwide Developer Relations/.test(s)), signers);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    const j2 = p2.json;
    check('pass.json ids match the env and the DB row',
      j2.passTypeIdentifier === PASS_TYPE && j2.teamIdentifier === process.env.APPLE_TEAM_ID && j2.serialNumber === s2 &&
      j2.authenticationToken === row[0].auth_token && j2.webServiceURL === `${APP_URL}/api/wallet/apple` &&
      j2.barcodes?.[0]?.message === s2 && j2.storeCard,
      { passTypeIdentifier: j2.passTypeIdentifier, teamIdentifier: j2.teamIdentifier, serialNumber: j2.serialNumber, webServiceURL: j2.webServiceURL, barcode: j2.barcodes?.[0]?.message });
    check('lulu.z pass is in the 2 Honeydew Kokoro colours, named "lulu.z", logo image only', String(j2.backgroundColor).replace(/\s/g, '') === 'rgb(235,246,236)' &&
      String(j2.foregroundColor).replace(/\s/g, '') === 'rgb(27,86,50)' && String(j2.labelColor).replace(/\s/g, '') === 'rgb(27,86,50)' &&
      j2.organizationName === 'lulu.z' && j2.logoText === undefined,
      { bg: j2.backgroundColor, fg: j2.foregroundColor, label: j2.labelColor, org: j2.organizationName, logoText: j2.logoText });
    const sz = [pngSize(p2.files.get('strip.png')), pngSize(p2.files.get('strip@2x.png')), pngSize(p2.files.get('strip@3x.png'))];
    check('strip image drawn in Node at 375x144 (@1x/@2x/@3x)', sz[0]?.w === 375 && sz[0]?.h === 144 && sz[1]?.w === 750 && sz[2]?.w === 1125, sz);
    check('new card: had 0 / ticket 0 / 8 to reward in real text fields', JSON.stringify(numbers(p2)) === JSON.stringify({ had: 0, ticket: 0, toReward: 8 }), numbers(p2));

    // ===== G4 =====
    ask = 'G4'; console.log('\nG4  a ticket with 2 matcha + 1 cookie updates the pass and pushes to the phone');
    const s4 = await signUp('luluz', 'g4');
    const tok4 = await tokenOf(s4);
    const dev4 = DEV('a'); const push4 = crypto.randomBytes(32).toString('hex');
    const regUrl = (dev: string, s: string) => `${WS}/devices/${dev}/registrations/${PASS_TYPE}/${s}`;
    const r1 = await anon.req('POST', regUrl(dev4, s4), { pushToken: push4 }, auth(tok4));
    const r2 = await anon.req('POST', regUrl(dev4, s4), { pushToken: push4 }, auth(tok4));
    const r3 = await anon.req('POST', regUrl(DEV('x'), s4), { pushToken: push4 }, auth('0'.repeat(48)));
    check('device registers (201), again (200), wrong token refused (401)', r1.status === 201 && r2.status === 200 && r3.status === 401, [r1.status, r2.status, r3.status]);
    const list0 = await anon.req('GET', `${WS}/devices/${dev4}/registrations/${PASS_TYPE}`);
    const tag0 = list0.body?.lastUpdated;
    check('device lists its pass', list0.status === 200 && list0.body.serialNumbers.includes(s4), list0.body);
    const none = await anon.req('GET', `${WS}/devices/${dev4}/registrations/${PASS_TYPE}?passesUpdatedSince=${tag0}`);
    check('nothing new since that tag (204)', none.status === 204, none.status);
    const before = await getPass(s4, tok4);
    const lm0 = before.headers.get('last-modified') ?? '';
    check('web service serves the pass with Last-Modified', before.status === 200 && !!lm0, { status: before.status, lastModified: lm0 });
    const nb = pushes.length;
    const t4 = await staff.req('POST', '/api/staff/luluz/ticket', { code: s4, items: [{ productId: P['Matcha latte'], qty: 2 }, { productId: P['Cookie'], qty: 1 }] });
    check('staff saves the ticket (201)', t4.status === 201, t4.body?.state);
    if (LIVE) {
      const log4 = await waitForLog(s4, 1);
      rows('apple_push_log', log4);
      check('real APNs answered the push: 400 BadDeviceToken (cert and topic accepted; 403 = bad cert, 0 = no connection)',
        log4.length === 1 && log4[0].reason === 'ticket' && badToken(log4[0]), log4[0]);
      const dropped = (await db.query('select count(*)::int as n from apple_devices where device_library_id = $1', [dev4])).rows[0].n;
      const again = await anon.req('POST', regUrl(dev4, s4), { pushToken: push4 }, auth(tok4));
      check('the dead test token unregistered the device; it registers again (201)', dropped === 0 && again.status === 201, { deviceLeft: dropped, reRegister: again.status });
    } else {
      const got4 = await waitForPushes(push4, 1);
      const g = got4[0];
      console.log(`        mock APNs got: ${JSON.stringify(pushes.slice(nb).map((p) => ({ path: p.path.slice(0, 24) + '…', topic: p.topic, body: p.body, clientCert: p.clientCert })))}`);
      check('mock APNs got POST /3/device/<pushToken>, topic = pass type, body {}, client cert = pass cert',
        got4.length === 1 && g.topic === PASS_TYPE && g.body === '{}' && g.clientCert === `Pass Type ID: ${PASS_TYPE}`);
      const log4 = (await db.query(`select reason, status, error from apple_push_log where serial = $1 order by created_at`, [s4])).rows;
      rows('apple_push_log', log4);
      check('push recorded with APNs status 200', log4.length === 1 && log4[0].status === 200 && log4[0].reason === 'ticket');
    }
    const list1 = await anon.req('GET', `${WS}/devices/${dev4}/registrations/${PASS_TYPE}?passesUpdatedSince=${tag0}`);
    check('device asks what changed: this pass, with a newer tag', list1.status === 200 && list1.body.serialNumbers.includes(s4) && BigInt(list1.body.lastUpdated) > BigInt(tag0), list1.body);
    const after = await getPass(s4, tok4, { 'if-modified-since': lm0 });
    check('phone fetches the new pass (200 even with the old If-Modified-Since)', after.status === 200, after.status);
    const p4 = openPass(after.buf);
    const n4 = numbers(p4);
    check('served pass JSON: had 3 / ticket 3 / 6 to reward', n4.had === 3 && n4.ticket === 3 && n4.toReward === 6, n4);
    const st = field(p4, 'stamps');
    check('stamps field changed and carries a changeMessage', /6 MORE/.test(st?.label) && /^2 of 8 seals$/.test(st?.value) && /%@/.test(st?.changeMessage ?? ''), st);
    check('strip image redrawn for the new state', p4.files.get('strip@2x.png')!.compare(openPass(before.buf).files.get('strip@2x.png')!) !== 0);
    const lm1 = after.headers.get('last-modified') ?? '';
    const later = new Date(Date.parse(lm1) + 60_000).toUTCString();
    const n304 = await getPass(s4, tok4, { 'if-modified-since': later });
    const n401 = await getPass(s4, '0'.repeat(48));
    check('unchanged since a later date -> 304; wrong token -> 401', n304.status === 304 && n401.status === 401, [n304.status, n401.status]);
    const lg = await anon.req('POST', `${WS}/log`, { logs: [`golden ${RUN} test log line`] });
    const lgRows = (await db.query(`select count(*)::int as n from apple_device_log where message like $1`, [`%${RUN}%`])).rows[0].n;
    check('device log endpoint stores messages', lg.status === 200 && lgRows === 1, { status: lg.status, rows: lgRows });
    const un = await anon.req('DELETE', regUrl(dev4, s4), undefined, auth(tok4));
    const list2 = await anon.req('GET', `${WS}/devices/${dev4}/registrations/${PASS_TYPE}`);
    const devLeft = (await db.query('select count(*)::int as n from apple_devices where device_library_id = $1', [dev4])).rows[0].n;
    check('unregister (200) -> device has no passes (204) and is removed', un.status === 200 && list2.status === 204 && devLeft === 0, [un.status, list2.status, devLeft]);

    // ===== G6 =====
    ask = 'G6'; console.log('\nG6  pass holds the shop coordinates, maxDistance 100 and the nearby text');
    const s6 = await signUp('snaq', 'g6');
    const p6 = { luluz: p2, snaq: openPass((await getPass(s6, await tokenOf(s6))).buf) };
    for (const slug of ['luluz', 'snaq'] as const) {
      const b = biz[slug]; const j = p6[slug].json; const loc = j.locations?.[0];
      console.log(`        ${slug}: DB ${JSON.stringify({ lat: Number(b.latitude), lon: Number(b.longitude), max: b.max_distance_m, text: b.nearby_message })}`);
      console.log(`        ${slug}: pass ${JSON.stringify({ locations: j.locations, maxDistance: j.maxDistance })}`);
      check(`${slug}: coordinates match the businesses row, maxDistance 100, text from the DB`,
        j.locations?.length === 1 && loc.latitude === Number(b.latitude) && loc.longitude === Number(b.longitude) &&
        j.maxDistance === 100 && b.max_distance_m === 100 && loc.relevantText === b.nearby_message);
    }
    check('Luluz text is about matcha, SNAQ text about burgers',
      /matcha/i.test(p6.luluz.json.locations[0].relevantText) && /burger/i.test(p6.snaq.json.locations[0].relevantText),
      [p6.luluz.json.locations[0].relevantText, p6.snaq.json.locations[0].relevantText]);
    check('SNAQ pass is in the B3 Counter Board colours with the same three number fields',
      String(p6.snaq.json.backgroundColor).replace(/\s/g, '') === 'rgb(229,62,47)' && p6.snaq.json.logoText === 'SNAQ BAR' && numbers(p6.snaq).toReward === 8,
      { bg: p6.snaq.json.backgroundColor, logoText: p6.snaq.json.logoText, numbers: numbers(p6.snaq) });

    // ===== G7 (Apple) =====
    ask = 'G7'; console.log('\nG7  at 8 stamps the pass says the reward is ready; after Redeem the stamps are 0');
    const s7 = await signUp('luluz', 'g7');
    const tok7 = await tokenOf(s7);
    const push7 = crypto.randomBytes(32).toString('hex'); const pushGone = `${GONE_PREFIX}${crypto.randomBytes(30).toString('hex')}`;
    const reg7 = await anon.req('POST', regUrl(DEV('b'), s7), { pushToken: push7 }, auth(tok7));
    if (LIVE) {
      // Only the mock can answer 410 on request, so live mode has one device and no 410 test.
      check('a device holds the pass', reg7.status === 201, reg7.status);
    } else {
      const regG = await anon.req('POST', regUrl(DEV('c'), s7), { pushToken: pushGone }, auth(tok7));
      check('two devices hold the pass (one will answer 410 like a deleted pass)', reg7.status === 201 && regG.status === 201, [reg7.status, regG.status]);
    }
    const t7 = await staff.req('POST', '/api/staff/luluz/ticket', { code: s7, items: [{ productId: P['Iced matcha'], qty: 8 }] });
    check('ticket of 8 matcha (201)', t7.status === 201 && t7.body.state.rewardReady === true, t7.body?.state);
    let g7a: unknown[] = [];
    if (LIVE) {
      const l = await waitForLog(s7, 1);
      check('push sent: real APNs answered 400 BadDeviceToken', l.length === 1 && badToken(l[0]), l[0]);
      const again = await anon.req('POST', regUrl(DEV('b'), s7), { pushToken: push7 }, auth(tok7));
      check('device registers again after the dead-token drop (201)', again.status === 201, again.status);
    } else {
      g7a = await waitForPushes(push7, 1); await waitForPushes(pushGone, 1);
      const goneLeft = (await db.query('select count(*)::int as n from apple_devices where device_library_id = $1', [DEV('c')])).rows[0].n;
      check('push sent; the 410 device was dropped', g7a.length === 1 && goneLeft === 0, { pushes: g7a.length, goneDeviceLeft: goneLeft });
    }
    const p7a = openPass((await getPass(s7, tok7)).buf);
    const st7a = field(p7a, 'stamps');
    check('pass says FREE MATCHA READY, 0 to reward', st7a?.label === 'FREE MATCHA READY' && numbers(p7a).toReward === 0, { stamps: st7a, numbers: numbers(p7a) });
    const r7 = await staff.req('POST', '/api/staff/luluz/redeem', { code: s7 });
    check('staff taps Redeem (201)', r7.status === 201, r7.body?.state);
    const red = (await db.query(`select r.stamps_used from redemptions r join customers c on c.id = r.customer_id where c.pass_serial = $1`, [s7])).rows;
    rows('redemptions', red);
    if (LIVE) {
      const log7 = await waitForLog(s7, 2);
      rows('apple_push_log', log7);
      check('redemption row (8 stamps) and a second push for the redemption (real APNs: 400 BadDeviceToken)', red.length === 1 && red[0].stamps_used === 8 &&
        log7.some((l) => l.reason === 'redemption' && badToken(l)));
    } else {
      const g7b = await waitForPushes(push7, 2);
      const log7 = (await db.query(`select reason, status, error from apple_push_log where serial = $1 order by created_at, status`, [s7])).rows;
      rows('apple_push_log', log7);
      check('redemption row (8 stamps) and a second push for the redemption', red.length === 1 && red[0].stamps_used === 8 && g7b.length === 2 &&
        log7.some((l) => l.reason === 'redemption' && l.status === 200) && log7.some((l) => l.status === 410));
    }
    const p7b = openPass((await getPass(s7, tok7)).buf);
    const st7b = field(p7b, 'stamps');
    check('after Redeem: stamps 0, had still 8, 8 to the next reward', /^0 of 8 seals$/.test(st7b?.value) && numbers(p7b).had === 8 && numbers(p7b).toReward === 8,
      { stamps: st7b, numbers: numbers(p7b) });
  } finally {
    await mock?.close();
  }
}

async function cleanup() {
  try {
    const c = await db.query(`delete from customers where email like $1 returning pass_serial`, [`golden+apple%-${RUN}@example.test`]);
    const d = await db.query(`delete from apple_devices where device_library_id like $1`, [`golden${RUN}%`]);
    const l = await db.query(`delete from apple_push_log where serial = any($1)`, [serials]);
    const m = await db.query(`delete from apple_device_log where message like $1`, [`%${RUN}%`]);
    const s = await db.query('delete from staff where name = $1', [STAFF_NAME]);
    await clearLocalRateHits(db, BASE);
    const left = (await db.query(`select
      (select count(*) from customers where email like $1)::int as customers,
      (select count(*) from apple_registrations where serial = any($2))::int as registrations,
      (select count(*) from apple_devices where device_library_id like $3)::int as devices,
      (select count(*) from apple_push_log where serial = any($2))::int as push_log,
      (select count(*) from staff where name = $4)::int as staff`,
      [`golden+apple%-${RUN}@example.test`, serials, `golden${RUN}%`, STAFF_NAME])).rows[0];
    console.log(`\ncleanup: removed ${c.rowCount} test customers, ${d.rowCount} devices, ${l.rowCount} push log rows, ${m.rowCount} device log rows, ${s.rowCount} temporary staff; left behind: ${JSON.stringify(left)}`);
  } catch (e) {
    console.log('\ncleanup failed:', e);
  } finally {
    await db.end().catch(() => {});
  }
}

let crashed: unknown = null;
try { await main(); } catch (e) { crashed = e; } finally { await cleanup(); }

const ASKS = ['G2', 'G4', 'G6', 'G7'];
console.log('\nsummary (Apple Wallet)');
for (const a of ASKS) {
  const mine = results.filter((r) => r.ask === a);
  const ok = mine.length > 0 && mine.every((r) => r.ok);
  console.log(`  ${a}: ${ok ? 'PASS' : 'FAIL'} (${mine.filter((r) => r.ok).length}/${mine.length} checks)`);
}
if (crashed) console.log('  crashed:', crashed);
const allOk = !crashed && results.every((r) => r.ok) && ASKS.every((a) => results.some((r) => r.ask === a));
process.exit(allOk ? 0 : 1);
