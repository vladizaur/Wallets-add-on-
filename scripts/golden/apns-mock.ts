// Mock APNs for the golden scripts: an HTTP/2 TLS server that asks for the pass
// certificate as a client cert and records every push. Push tokens starting with
// GONE_PREFIX answer 410 Unregistered, like a pass the user deleted.
// With { badToken: true } every push answers 400 BadDeviceToken, which is what the real
// APNs answers for the made-up push tokens of a live golden run: use it to test live mode
// on this machine (`node --experimental-strip-types scripts/golden/apns-mock.ts --bad-token`).
import crypto from 'node:crypto';
import fs from 'node:fs';
import http2 from 'node:http2';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export type Push = { path: string; topic: string; body: string; clientCert: string; at: number };
export const GONE_PREFIX = 'gone';

export async function startMockApns(certDir: string, port: number, opts: { badToken?: boolean } = {}) {
  const pushes: Push[] = [];
  const read = (n: string) => fs.readFileSync(path.join(certDir, n));
  const server = http2.createSecureServer({
    key: read('server.key'), cert: read('server.pem'),
    ca: [read('root.pem'), read('wwdr.pem')], requestCert: true, rejectUnauthorized: true,
  });
  server.on('stream', (stream, headers) => {
    let body = '';
    stream.setEncoding('utf8');
    stream.on('data', (c) => { body += c; });
    stream.on('end', () => {
      const sock = stream.session?.socket as unknown as { getPeerCertificate?: () => { subject?: { CN?: string } } };
      const p = String(headers[':path']);
      pushes.push({ path: p, topic: String(headers['apns-topic'] ?? ''), body, clientCert: sock?.getPeerCertificate?.()?.subject?.CN ?? '', at: Date.now() });
      const token = decodeURIComponent(p.split('/').pop() ?? '');
      if (opts.badToken) {
        stream.respond({ ':status': 400, 'apns-id': crypto.randomUUID() });
        stream.end(JSON.stringify({ reason: 'BadDeviceToken' }));
        return;
      }
      const gone = token.startsWith(GONE_PREFIX);
      stream.respond({ ':status': gone ? 410 : 200, 'apns-id': crypto.randomUUID() });
      stream.end(gone ? JSON.stringify({ reason: 'Unregistered', timestamp: Date.now() }) : '');
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve());
  });
  return {
    pushes,
    async waitFor(token: string, count: number, ms = 5000) {
      const end = Date.now() + ms;
      const mine = () => pushes.filter((x) => x.path === `/3/device/${token}`);
      while (mine().length < count && Date.now() < end) await new Promise((r) => setTimeout(r, 100));
      return mine();
    },
    close: () => new Promise<void>((r) => server.close(() => r())),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { loadEnv } = await import('../../supabase/env.mjs');
  loadEnv();
  const dir = process.env.APPLE_TEST_CERTS_DIR, port = Number(process.env.APPLE_MOCK_APNS_PORT || 0);
  if (!dir || !port) throw new Error('APPLE_TEST_CERTS_DIR / APPLE_MOCK_APNS_PORT not set');
  const badToken = process.argv.includes('--bad-token');
  await startMockApns(dir, port, { badToken });
  console.log(`mock APNs on https://localhost:${port}${badToken ? ' (every push -> 400 BadDeviceToken, like real APNs for made-up tokens)' : ''}`);
}
