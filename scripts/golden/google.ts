// Golden asks G5 (Google object shows the same numbers after the ticket) and the
// Google half of G6 (class holds merchantLocations = shop coordinates).
// Runs inside scripts/golden/run.ts against the app.
//   mock mode: the Google REST API is scripts/golden/google-mock.ts (the app's
//     GOOGLE_WALLET_API_BASE must point at it; make the env lines with `google-mock.ts --env`),
//     so every body the app sends is read exactly.
//   live mode: the app talks to the real Google Wallet API; this script signs in with the same
//     service account, reads the objects and classes back from Google, and at the end marks
//     its test objects EXPIRED (Google has no delete for loyalty objects).
import crypto from 'node:crypto';
import type pg from 'pg';
import { startGoogleMock, type Mock } from './google-mock.ts';

type Ctx = {
  base: string;
  db: pg.Client;
  check: (name: string, ok: boolean, detail?: unknown) => void;
  setAsk: (a: string) => void;
  signUp: (slug: string, tag: string) => Promise<string>;
  cardPage: (serial: string) => Promise<{ lifetime: number; lastTicket: number; toReward: number }>;
  staff: Record<'luluz' | 'snaq', { req: (m: string, p: string, b?: unknown) => Promise<{ status: number; body: any }> }>;
  products: Record<'luluz' | 'snaq', Record<string, string>>;
};

const env = process.env;

/** Start the mock when the app is set to talk to a local one. */
export async function startMockIfConfigured(): Promise<Mock | null> {
  const base = env.GOOGLE_WALLET_API_BASE ?? '';
  const m = base.match(/^http:\/\/(localhost|127\.0\.0\.1):(\d+)\//);
  if (!m || !env.GOOGLE_WALLET_SERVICE_ACCOUNT_JSON || !env.GOOGLE_WALLET_ISSUER_ID) return null;
  return startGoogleMock(Number(m[2]), env.GOOGLE_WALLET_SERVICE_ACCOUNT_JSON);
}

function serviceAccount() {
  const raw = env.GOOGLE_WALLET_SERVICE_ACCOUNT_JSON ?? '';
  return JSON.parse(raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString());
}

function verifyJwt(jwt: string, privatePem: string) {
  const [h, p, s] = jwt.split('.');
  const pub = crypto.createPublicKey(privatePem.replace(/\\n/g, '\n'));
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${h}.${p}`), pub, Buffer.from(s ?? '', 'base64url'));
  return { ok, header: JSON.parse(Buffer.from(h, 'base64url').toString()), payload: JSON.parse(Buffer.from(p, 'base64url').toString()) };
}

const text = (o: any, id: string) => o?.textModulesData?.find((t: any) => t.id === id)?.body;
const numbers = (o: any) => ({
  had: Number(text(o, 'had')), ticket: Number(text(o, 'ticket')), toFree: Number(text(o, 'to_free')),
  stamps: o?.loyaltyPoints?.balance?.string, next: o?.secondaryLoyaltyPoints?.balance?.string,
});

export async function googleAsks(c: Ctx, mock: Mock | null, live = false) {
  if (live) return googleLiveAsks(c);
  const issuer = env.GOOGLE_WALLET_ISSUER_ID ?? '';
  // ---------------------------------------------------------------- G5
  c.setAsk('G5'); console.log('\nG5  Google loyalty object shows the same numbers after the ticket (REST API = local mock)');
  if (!mock) {
    c.check('Google Wallet points at a local mock (GOOGLE_WALLET_* in .env.local)', false,
      'not set: run `node --experimental-strip-types scripts/golden/google-mock.ts --env 4011` and add the lines to .env.local');
    c.setAsk('G6'); c.check('G6 Google needs the mock too', false, 'see G5');
    return;
  }
  const sa = serviceAccount();
  const serial = await c.signUp('luluz', 'g5');
  const objId = `${issuer}.${serial}`, luluzClass = `${issuer}.luluz_stamps`;

  // Save link: object made, signed JWT handed to Google's save page.
  const save = await fetch(`${c.base}/api/wallet/google/save/${serial}`, { redirect: 'manual' });
  const loc = save.headers.get('location') ?? '';
  c.check('save link answers 302 to https://pay.google.com/gp/v/save/<jwt>', save.status === 302 && loc.startsWith('https://pay.google.com/gp/v/save/'), `${save.status} ${loc.slice(0, 60)}...`);
  const jwt = verifyJwt(loc.split('/').pop() ?? '', sa.private_key);
  c.check('save JWT is RS256-signed by the service-account key (throwaway key, verified)', jwt.ok && jwt.header.alg === 'RS256', jwt.header);
  c.check('save JWT claims: iss = service account, aud google, typ savetowallet, object + class ids',
    jwt.payload.iss === sa.client_email && jwt.payload.aud === 'google' && jwt.payload.typ === 'savetowallet'
      && jwt.payload.payload?.loyaltyObjects?.[0]?.id === objId && jwt.payload.payload?.loyaltyObjects?.[0]?.classId === luluzClass,
    { iss: jwt.payload.iss, aud: jwt.payload.aud, typ: jwt.payload.typ, origins: jwt.payload.origins, payload: jwt.payload.payload });
  c.check('API calls used an OAuth token from a signed assertion the mock verified', mock.tokens.length > 0 && mock.tokens.every((t) => t.verified),
    mock.tokens.map((t) => ({ verified: t.verified, scope: t.claims?.scope })));
  const insert = mock.requests.find((r) => r.method === 'POST' && r.path === '/walletobjects/v1/loyaltyObject' && r.body?.id === objId);
  c.check('object created at save: had 0 / ticket 0 / 8 to reward, QR = serial', !!insert && numbers(insert.body).had === 0
    && numbers(insert.body).toFree === 8 && insert.body.barcode?.type === 'QR_CODE' && insert.body.barcode?.value === serial, insert && numbers(insert.body));

  // The ticket: 2 matcha + 1 cookie.
  const before = mock.requests.length;
  const t = await c.staff.luluz.req('POST', '/api/staff/luluz/ticket', {
    code: serial, items: [{ productId: c.products.luluz['Matcha latte'], qty: 2 }, { productId: c.products.luluz['Cookie'], qty: 1 }],
  });
  c.check('ticket 2 Matcha latte + 1 Cookie saved (201)', t.status === 201, t.status);
  const patches = mock.requests.slice(before).filter((r) => r.method === 'PATCH' && r.path === `/walletobjects/v1/loyaltyObject/${encodeURIComponent(objId)}`);
  const sent = patches.at(-1)?.body;
  console.log('        PATCH body the app sent to the mock:');
  console.log(`          ${JSON.stringify({ id: sent?.id, loyaltyPoints: sent?.loyaltyPoints, secondaryLoyaltyPoints: sent?.secondaryLoyaltyPoints, textModulesData: sent?.textModulesData, barcode: sent?.barcode })}`);
  const n = numbers(sent);
  c.check('after the ticket the app PATCHed the object: had 3 / ticket 3 / 6 to reward', patches.length === 1 && n.had === 3 && n.ticket === 3 && n.toFree === 6, n);
  c.check('stamps "2 / 8", next reward "6 more to a free matcha"', n.stamps === '2 / 8' && n.next === '6 more to a free matcha', { stamps: n.stamps, next: n.next });
  const web = await c.cardPage(serial);
  c.check('same numbers as the web card', web.lifetime === n.had && web.lastTicket === n.ticket && web.toReward === n.toFree, { had: web.lifetime, ticket: web.lastTicket, toFree: web.toReward });
  c.check('stored object (GET from mock) holds the same numbers', JSON.stringify(numbers(mock.store.loyaltyObject.get(objId))) === JSON.stringify(n));
  c.check('no notification for an ordinary ticket', !mock.requests.slice(before).some((r) => r.path.endsWith('/addMessage')));

  const hero = await fetch(sent?.heroImage?.sourceUri?.uri ?? 'http://invalid');
  const png = Buffer.from(await hero.arrayBuffer());
  c.check('hero picture URL serves a PNG of the stamp row', hero.ok && hero.headers.get('content-type') === 'image/png' && png.subarray(1, 4).toString() === 'PNG',
    `${sent?.heroImage?.sourceUri?.uri} -> ${hero.status} ${png.length} bytes`);

  // A card that was never saved to Google: nothing is sent for it.
  const unsaved = await c.signUp('luluz', 'g5-unsaved');
  const b2 = mock.requests.length;
  await c.staff.luluz.req('POST', '/api/staff/luluz/ticket', { code: unsaved, items: [{ productId: c.products.luluz['Iced matcha'], qty: 1 }] });
  c.check('card never saved to Google: no PATCH, no object made', !mock.requests.slice(b2).some((r) => r.method !== 'GET') && !mock.store.loyaltyObject.has(`${issuer}.${unsaved}`));

  // Free item ready -> one TEXT_AND_NOTIFY; redemption -> numbers reset.
  const rs = await c.signUp('luluz', 'g5-reward');
  const rId = `${issuer}.${rs}`;
  await fetch(`${c.base}/api/wallet/google/save/${rs}`, { redirect: 'manual' });
  const b3 = mock.requests.length;
  const t8 = await c.staff.luluz.req('POST', '/api/staff/luluz/ticket', { code: rs, items: [{ productId: c.products.luluz['Matcha latte'], qty: 8 }] });
  const msgs = mock.requests.slice(b3).filter((r) => r.path === `/walletobjects/v1/loyaltyObject/${encodeURIComponent(rId)}/addMessage`);
  c.check('8 matcha -> one TEXT_AND_NOTIFY "free matcha ready" message', t8.status === 201 && msgs.length === 1 && msgs[0].body.message.messageType === 'TEXT_AND_NOTIFY',
    msgs.map((m) => ({ header: m.body.message.header, body: m.body.message.body, type: m.body.message.messageType })));
  const red = await c.staff.luluz.req('POST', '/api/staff/luluz/redeem', { code: rs });
  const after = numbers(mock.store.loyaltyObject.get(rId));
  c.check('after redemption the object shows 0 / 8 and 8 to reward, items had still 8', red.status === 201 && after.stamps === '0 / 8' && after.toFree === 8 && after.had === 8, after);

  // ---------------------------------------------------------------- G6 (Google half)
  c.setAsk('G6'); console.log('\nG6  Google: each shop\'s class holds merchantLocations = the shop coordinates');
  const snaqSerial = await c.signUp('snaq', 'g6');
  await fetch(`${c.base}/api/wallet/google/save/${snaqSerial}`, { redirect: 'manual' });
  const shops = (await c.db.query(`select slug, latitude, longitude, nearby_message from businesses where slug in ('luluz','snaq') order by slug`)).rows;
  for (const s of shops) {
    const cls = mock.store.loyaltyClass.get(`${issuer}.${s.slug}_stamps`);
    const ml = cls?.merchantLocations;
    console.log(`        ${s.slug} class sent: ${JSON.stringify({ merchantLocations: ml, locations: cls?.locations, messages: cls?.messages })}`);
    c.check(`${s.slug}: merchantLocations = [${s.latitude}, ${s.longitude}] from the businesses table`,
      Array.isArray(ml) && ml.length === 1 && ml[0].latitude === s.latitude && ml[0].longitude === s.longitude, ml);
    c.check(`${s.slug}: no deprecated "locations" field`, !!cls && cls.locations === undefined);
    c.check(`${s.slug}: class carries the nearby line "${s.nearby_message}"`, cls?.messages?.some((m: any) => m.body === s.nearby_message));
  }
}

// ======================================================================= live mode
const WALLET_SCOPE = 'https://www.googleapis.com/auth/wallet_object.issuer';

/** A small Wallet API client for the golden run (same service account as the app). */
function liveClient() {
  const sa = serviceAccount();
  const apiBase = (env.GOOGLE_WALLET_API_BASE || 'https://walletobjects.googleapis.com/walletobjects/v1').replace(/\/$/, '');
  const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
  const key = String(sa.private_key).replace(/\\n/g, '\n');
  let token: string | null = null;
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  async function signIn() {
    if (token) return token;
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${b64({ alg: 'RS256', typ: 'JWT', kid: sa.private_key_id })}.${b64({ iss: sa.client_email, scope: WALLET_SCOPE, aud: tokenUri, iat: now, exp: now + 3600 })}`;
    const sig = crypto.sign('RSA-SHA256', Buffer.from(unsigned), key).toString('base64url');
    const res = await fetch(tokenUri, {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.access_token) throw new Error(`Google sign-in failed: ${res.status} ${JSON.stringify(body)}`);
    return (token = body.access_token as string);
  }
  async function call(method: string, path: string, body?: unknown) {
    const res = await fetch(apiBase + path, {
      method, headers: { authorization: `Bearer ${await signIn()}`, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { /* empty */ }
    return { status: res.status, body: json };
  }
  return {
    sa, apiBase, signIn,
    object: (id: string) => call('GET', `/loyaltyObject/${encodeURIComponent(id)}`),
    klass: (id: string) => call('GET', `/loyaltyClass/${encodeURIComponent(id)}`),
    expire: (id: string) => call('PATCH', `/loyaltyObject/${encodeURIComponent(id)}`, { state: 'EXPIRED' }),
  };
}

/** Reads the object until `done` holds (Google is read back, not the request). */
async function waitObject(g: ReturnType<typeof liveClient>, id: string, done: (o: any) => boolean, ms = 10_000) {
  const end = Date.now() + ms;
  let r = await g.object(id);
  while (!(r.status === 200 && done(r.body)) && Date.now() < end) {
    await new Promise((res) => setTimeout(res, 700));
    r = await g.object(id);
  }
  return r;
}

async function googleLiveAsks(c: Ctx) {
  const issuer = env.GOOGLE_WALLET_ISSUER_ID ?? '';
  c.setAsk('G5'); console.log('\nG5  Google loyalty object shows the same numbers after the ticket (live: read back from the Google Wallet API)');
  if (!issuer || !env.GOOGLE_WALLET_SERVICE_ACCOUNT_JSON) {
    c.check('Google Wallet is configured (GOOGLE_WALLET_ISSUER_ID, GOOGLE_WALLET_SERVICE_ACCOUNT_JSON)', false, 'not set');
    c.setAsk('G6'); c.check('G6 Google needs the same settings', false, 'see G5');
    return;
  }
  const g = liveClient();
  const made: string[] = []; // objects to mark EXPIRED at the end
  try {
    let signedIn = '';
    try { await g.signIn(); signedIn = 'ok'; } catch (e: any) { signedIn = e.message; }
    c.check(`the service account signs in to Google (${g.apiBase})`, signedIn === 'ok', signedIn);
    if (signedIn !== 'ok') { c.setAsk('G6'); c.check('G6 needs a working Google sign-in', false, 'see G5'); return; }

    const serial = await c.signUp('luluz', 'g5');
    const objId = `${issuer}.${serial}`, luluzClass = `${issuer}.luluz_stamps`;
    const save = await fetch(`${c.base}/api/wallet/google/save/${serial}`, { redirect: 'manual' });
    const loc = save.headers.get('location') ?? '';
    made.push(objId);
    c.check('save link answers 302 to https://pay.google.com/gp/v/save/<jwt>', save.status === 302 && loc.startsWith('https://pay.google.com/gp/v/save/'), `${save.status} ${loc.slice(0, 60)}...`);
    const jwt = verifyJwt(loc.split('/').pop() ?? '', g.sa.private_key);
    c.check('save JWT is RS256-signed by the service-account key', jwt.ok && jwt.header.alg === 'RS256', jwt.header);
    c.check('save JWT claims: iss = service account, aud google, typ savetowallet, object + class ids',
      jwt.payload.iss === g.sa.client_email && jwt.payload.aud === 'google' && jwt.payload.typ === 'savetowallet'
        && jwt.payload.payload?.loyaltyObjects?.[0]?.id === objId && jwt.payload.payload?.loyaltyObjects?.[0]?.classId === luluzClass,
      { iss: jwt.payload.iss, aud: jwt.payload.aud, typ: jwt.payload.typ, origins: jwt.payload.origins });
    const o0 = await waitObject(g, objId, () => true);
    const n0 = numbers(o0.body);
    c.check('Google holds the object after save: had 0 / ticket 0 / 8 to reward, QR = serial', o0.status === 200 && n0.had === 0 && n0.toFree === 8
      && o0.body.barcode?.type === 'QR_CODE' && o0.body.barcode?.value === serial && o0.body.classId === luluzClass, { status: o0.status, ...n0 });
    const msgs0 = (o0.body?.messages ?? []).length;

    const t = await c.staff.luluz.req('POST', '/api/staff/luluz/ticket', {
      code: serial, items: [{ productId: c.products.luluz['Matcha latte'], qty: 2 }, { productId: c.products.luluz['Cookie'], qty: 1 }],
    });
    c.check('ticket 2 Matcha latte + 1 Cookie saved (201)', t.status === 201, t.status);
    const o1 = await waitObject(g, objId, (o) => numbers(o).had === 3);
    const n = numbers(o1.body);
    console.log(`        object read back from Google: ${JSON.stringify({ id: o1.body?.id, state: o1.body?.state, loyaltyPoints: o1.body?.loyaltyPoints, textModulesData: o1.body?.textModulesData })}`);
    c.check('Google object now shows had 3 / ticket 3 / 6 to reward', n.had === 3 && n.ticket === 3 && n.toFree === 6, n);
    c.check('stamps "2 / 8", next reward "6 more to a free matcha"', n.stamps === '2 / 8' && n.next === '6 more to a free matcha', { stamps: n.stamps, next: n.next });
    const web = await c.cardPage(serial);
    c.check('same numbers as the web card', web.lifetime === n.had && web.lastTicket === n.ticket && web.toReward === n.toFree, { had: web.lifetime, ticket: web.lastTicket, toFree: web.toReward });
    c.check('no notification for an ordinary ticket', (o1.body?.messages ?? []).length === msgs0, `${msgs0} -> ${(o1.body?.messages ?? []).length} messages`);
    const heroUri = o1.body?.heroImage?.sourceUri?.uri ?? 'http://invalid';
    const hero = await fetch(heroUri).catch(() => null);
    const png = hero ? Buffer.from(await hero.arrayBuffer()) : Buffer.alloc(0);
    c.check('hero picture URL serves a PNG of the stamp row', !!hero?.ok && hero.headers.get('content-type') === 'image/png' && png.subarray(1, 4).toString() === 'PNG',
      `${heroUri} -> ${hero?.status} ${png.length} bytes`);

    const unsaved = await c.signUp('luluz', 'g5-unsaved');
    await c.staff.luluz.req('POST', '/api/staff/luluz/ticket', { code: unsaved, items: [{ productId: c.products.luluz['Iced matcha'], qty: 1 }] });
    const u = await g.object(`${issuer}.${unsaved}`);
    c.check('card never saved to Google: Google has no object for it (404)', u.status === 404, u.status);
    if (u.status === 200) made.push(`${issuer}.${unsaved}`);

    const rs = await c.signUp('luluz', 'g5-reward');
    const rId = `${issuer}.${rs}`;
    await fetch(`${c.base}/api/wallet/google/save/${rs}`, { redirect: 'manual' });
    made.push(rId);
    const r0 = await waitObject(g, rId, () => true);
    const rMsgs0 = (r0.body?.messages ?? []).length;
    const t8 = await c.staff.luluz.req('POST', '/api/staff/luluz/ticket', { code: rs, items: [{ productId: c.products.luluz['Matcha latte'], qty: 8 }] });
    const r1 = await waitObject(g, rId, (o) => (o.messages ?? []).length > rMsgs0);
    const added = (r1.body?.messages ?? []).slice(rMsgs0);
    c.check('8 matcha -> one "free matcha ready" message on the Google object', t8.status === 201 && added.length === 1,
      added.map((m: any) => ({ header: m.header, body: m.body, type: m.messageType })));
    const red = await c.staff.luluz.req('POST', '/api/staff/luluz/redeem', { code: rs });
    const r2 = await waitObject(g, rId, (o) => numbers(o).stamps === '0 / 8');
    const after = numbers(r2.body);
    c.check('after redemption the object shows 0 / 8 and 8 to reward, items had still 8', red.status === 201 && after.stamps === '0 / 8' && after.toFree === 8 && after.had === 8, after);

    c.setAsk('G6'); console.log('\nG6  Google: each shop\'s class holds merchantLocations = the shop coordinates (read back from Google)');
    const snaqSerial = await c.signUp('snaq', 'g6');
    await fetch(`${c.base}/api/wallet/google/save/${snaqSerial}`, { redirect: 'manual' });
    made.push(`${issuer}.${snaqSerial}`);
    const shops = (await c.db.query(`select slug, latitude, longitude, nearby_message from businesses where slug in ('luluz','snaq') order by slug`)).rows;
    for (const s of shops) {
      const k = await g.klass(`${issuer}.${s.slug}_stamps`);
      const cls = k.body;
      const ml = cls?.merchantLocations;
      console.log(`        ${s.slug} class at Google (${k.status}): ${JSON.stringify({ merchantLocations: ml, locations: cls?.locations, messages: cls?.messages?.map((m: any) => m.body) })}`);
      c.check(`${s.slug}: merchantLocations = [${s.latitude}, ${s.longitude}] from the businesses table`,
        Array.isArray(ml) && ml.length === 1 && Number(ml[0].latitude) === Number(s.latitude) && Number(ml[0].longitude) === Number(s.longitude), ml);
      c.check(`${s.slug}: no deprecated "locations" field`, k.status === 200 && cls.locations === undefined);
      c.check(`${s.slug}: class carries the nearby line "${s.nearby_message}"`, cls?.messages?.some((m: any) => m.body === s.nearby_message));
    }
  } finally {
    const res = await Promise.all(made.map((id) => g.expire(id).then((r) => r.status, () => 0)));
    console.log(`        cleanup at Google: marked ${res.filter((s) => s === 200).length}/${made.length} test objects EXPIRED (Google has no delete)`);
  }
}
