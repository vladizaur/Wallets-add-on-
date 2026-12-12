// Local stand-in for Google's OAuth token endpoint and the Wallet REST API
// (loyaltyClass / loyaltyObject: get, insert, patch, addMessage). It checks the
// service-account JWT signature like Google would, stores what it is sent, and
// records every request body so the golden asks can read exactly what the app sent.
//
//   node --experimental-strip-types scripts/golden/google-mock.ts --env [port]
//     prints .env.local lines with a fresh THROWAWAY key (never commit them)
//   node --experimental-strip-types scripts/golden/google-mock.ts [port]
//     runs the mock on its own (the golden run starts it by itself)
import { pathToFileURL } from 'node:url';
import crypto from 'node:crypto';
import http from 'node:http';

export type MockRequest = { method: string; path: string; body: any; at: number };
export type Mock = {
  port: number;
  requests: MockRequest[];
  store: { loyaltyClass: Map<string, any>; loyaltyObject: Map<string, any> };
  tokens: { verified: boolean; claims: any }[];
  close: () => Promise<void>;
};

function verifyRs256(jwt: string, publicKey: crypto.KeyObject): any | null {
  const [h, p, s] = jwt.split('.');
  if (!h || !p || !s) return null;
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${h}.${p}`), publicKey, Buffer.from(s, 'base64url'));
  return ok ? JSON.parse(Buffer.from(p, 'base64url').toString()) : null;
}

export function startGoogleMock(port: number, serviceAccountJson: string): Promise<Mock> {
  const sa = JSON.parse(serviceAccountJson.trim().startsWith('{') ? serviceAccountJson : Buffer.from(serviceAccountJson, 'base64').toString());
  const publicKey = crypto.createPublicKey(String(sa.private_key).replace(/\\n/g, '\n'));
  const issued = new Set<string>();
  const mock: Mock = {
    port, requests: [], tokens: [],
    store: { loyaltyClass: new Map(), loyaltyObject: new Map() },
    close: () => new Promise((r) => server.close(() => r())),
  };

  const server = http.createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const raw = Buffer.concat(chunks).toString();
    const url = new URL(req.url ?? '/', `http://localhost:${port}`);
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    let body: any = null;
    try { body = raw ? JSON.parse(raw) : null; } catch { body = Object.fromEntries(new URLSearchParams(raw)); }
    mock.requests.push({ method: req.method ?? '', path: url.pathname, body, at: Date.now() });

    if (url.pathname === '/__requests') return send(200, mock.requests);

    if (url.pathname === '/token' && req.method === 'POST') {
      const claims = verifyRs256(String(body?.assertion ?? ''), publicKey);
      const good = !!claims && claims.iss === sa.client_email && claims.aud === sa.token_uri
        && String(claims.scope).includes('wallet_object.issuer') && claims.exp > Date.now() / 1000;
      mock.tokens.push({ verified: good, claims });
      if (!good) return send(401, { error: 'invalid_grant' });
      const t = `mock-${crypto.randomBytes(12).toString('hex')}`;
      issued.add(t);
      return send(200, { access_token: t, token_type: 'Bearer', expires_in: 3600 });
    }

    const m = url.pathname.match(/^\/walletobjects\/v1\/(loyaltyClass|loyaltyObject)(?:\/([^/]+))?(\/addMessage)?$/);
    if (!m) return send(404, { error: { code: 404, message: 'no such path' } });
    const auth = String(req.headers.authorization ?? '').replace(/^Bearer /, '');
    if (!issued.has(auth)) return send(401, { error: { code: 401, message: 'bad token' } });
    const kind = m[1] as 'loyaltyClass' | 'loyaltyObject';
    const id = m[2] ? decodeURIComponent(m[2]) : null;
    const table = mock.store[kind];

    if (!id && req.method === 'POST') {
      if (!body?.id) return send(400, { error: { code: 400, message: 'id required' } });
      if (table.has(body.id)) return send(409, { error: { code: 409, message: 'exists' } });
      if (kind === 'loyaltyObject' && !mock.store.loyaltyClass.has(body.classId))
        return send(404, { error: { code: 404, message: 'class not found' } });
      table.set(body.id, structuredClone(body));
      return send(200, body);
    }
    if (!id) return send(405, {});
    const cur = table.get(id);
    if (!cur) return send(404, { error: { code: 404, message: `${kind} ${id} not found` } });
    if (m[3] && req.method === 'POST') {
      cur.messages = [...(cur.messages ?? []), body.message];
      return send(200, { resource: cur });
    }
    if (req.method === 'GET') return send(200, cur);
    if (req.method === 'PATCH') {
      Object.assign(cur, structuredClone(body)); // PATCH: listed fields replace, others stay
      return send(200, cur);
    }
    return send(405, {});
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(mock));
  });
}

/** .env.local lines for a throwaway service account whose token_uri is the mock. */
export function throwawayEnv(port: number) {
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const sa = {
    type: 'service_account',
    client_email: 'golden-mock@throwaway.invalid',
    private_key_id: crypto.randomBytes(8).toString('hex'),
    private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    token_uri: `http://localhost:${port}/token`,
  };
  return [
    '# Google Wallet -> local mock (THROWAWAY key, made by scripts/golden/google-mock.ts --env)',
    'GOOGLE_WALLET_ISSUER_ID=3388000000000000000',
    `GOOGLE_WALLET_SERVICE_ACCOUNT_JSON=${Buffer.from(JSON.stringify(sa)).toString('base64')}`,
    `GOOGLE_WALLET_API_BASE=http://localhost:${port}/walletobjects/v1`,
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args[0] === '--env') console.log(throwawayEnv(Number(args[1] ?? 4011)));
  else {
    const json = process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_JSON;
    if (!json) throw new Error('GOOGLE_WALLET_SERVICE_ACCOUNT_JSON not set');
    const mock = await startGoogleMock(Number(args[0] ?? 4011), json);
    console.log(`google wallet mock on http://localhost:${mock.port}  (requests: /__requests)`);
  }
}
