import 'server-only';
import http2 from 'node:http2';
import { withPublic } from '@/lib/db';
import type { CardChange } from '../notify';
import { appleConfig } from './config';

type Target = { device_library_id: string; push_token: string };
type Result = { device: string; status: number; apnsId: string | null; error: string | null };

const TIMEOUT_MS = 4000;

/**
 * Tells every device that holds this pass to fetch the new version.
 * Apple's pass push: HTTP/2 POST /3/device/<pushToken>, topic = pass type id,
 * empty JSON body, TLS client cert = the pass signing cert.
 * Skips quietly when Apple is not configured. Never throws.
 */
export async function pushApple(change: CardChange): Promise<void> {
  if (change.reason === 'signup') return; // no device can hold the pass yet
  const cfg = appleConfig();
  if (!cfg) return;

  const targets: Target[] = await withPublic(async (db) =>
    (await db.query('select device_library_id, push_token from apple_push_targets($1, $2)', [change.serial, cfg.passTypeId])).rows,
  );
  if (targets.length === 0) return;

  let session: http2.ClientHttp2Session | null = null;
  const results: Result[] = [];
  try {
    session = http2.connect(cfg.apnsHost, {
      cert: cfg.signerCertPem,
      key: cfg.signerKeyPem,
      passphrase: cfg.signerKeyPassphrase,
      ...(cfg.apnsCaPem ? { ca: cfg.apnsCaPem } : {}),
    });
    session.on('error', () => {}); // per-request errors are recorded below
    const s = session;
    results.push(...(await Promise.all(targets.map((t) => sendOne(s, cfg.passTypeId, t)))));
  } catch (e) {
    for (const t of targets) results.push({ device: t.device_library_id, status: 0, apnsId: null, error: String(e) });
  } finally {
    session?.close();
  }

  await withPublic(async (db) => {
    for (const r of results) {
      await db.query('select apple_record_push($1, $2, $3, $4, $5, $6, $7)', [
        change.businessId, change.serial, r.device, change.reason, r.status, r.apnsId, r.error,
      ]);
    }
  });
  const bad = results.filter((r) => r.status !== 200);
  if (bad.length) console.warn('[apple push] not delivered', bad.map((r) => `${r.status} ${r.error ?? ''}`).join('; '));
}

function sendOne(session: http2.ClientHttp2Session, topic: string, t: Target): Promise<Result> {
  return new Promise((resolve) => {
    const base = { device: t.device_library_id };
    let done = false;
    const finish = (r: Omit<Result, 'device'>) => { if (!done) { done = true; resolve({ ...base, ...r }); } };
    try {
      const req = session.request({
        ':method': 'POST',
        ':path': `/3/device/${encodeURIComponent(t.push_token)}`,
        'apns-topic': topic,
        'content-type': 'application/json',
      });
      let status = 0;
      let apnsId: string | null = null;
      let body = '';
      req.setTimeout(TIMEOUT_MS, () => { req.close(); finish({ status: 0, apnsId: null, error: 'timeout' }); });
      req.on('response', (h) => { status = Number(h[':status']) || 0; apnsId = (h['apns-id'] as string) ?? null; });
      req.setEncoding('utf8');
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        let reason: string | null = null;
        if (body) { try { reason = JSON.parse(body).reason ?? body; } catch { reason = body; } }
        finish({ status, apnsId, error: status === 200 ? null : reason });
      });
      req.on('error', (e) => finish({ status: 0, apnsId: null, error: String(e) }));
      req.end('{}');
    } catch (e) {
      finish({ status: 0, apnsId: null, error: String(e) });
    }
  });
}

/**
 * Dashboard broadcast: push every registered device of one business, so each
 * fetches its pass (now carrying the new NEWS field -> lock-screen message).
 * Returns counts. Skips when Apple is not configured. Never throws.
 */
export async function pushAppleBroadcast(businessId: string): Promise<{ devices: number; delivered: number; failed: number; skipped?: 'not_configured' }> {
  const cfg = appleConfig();
  if (!cfg) return { devices: 0, delivered: 0, failed: 0, skipped: 'not_configured' };
  try {
    const targets: (Target & { serial: string })[] = await withPublic(async (db) =>
      (await db.query('select serial, device_library_id, push_token from apple_business_push_targets($1, $2)', [businessId, cfg.passTypeId])).rows);
    if (targets.length === 0) return { devices: 0, delivered: 0, failed: 0 };
    const results: (Result & { serial: string })[] = [];
    let session: http2.ClientHttp2Session | null = null;
    try {
      session = http2.connect(cfg.apnsHost, {
        cert: cfg.signerCertPem, key: cfg.signerKeyPem, passphrase: cfg.signerKeyPassphrase,
        ...(cfg.apnsCaPem ? { ca: cfg.apnsCaPem } : {}),
      });
      session.on('error', () => {});
      const s = session;
      // Small batches keep one HTTP/2 connection busy without flooding it.
      for (let i = 0; i < targets.length; i += 50) {
        const batch = targets.slice(i, i + 50);
        const out = await Promise.all(batch.map((t) => sendOne(s, cfg.passTypeId, t)));
        out.forEach((r, k) => results.push({ ...r, serial: batch[k].serial }));
      }
    } catch (e) {
      for (const t of targets.slice(results.length)) results.push({ device: t.device_library_id, serial: t.serial, status: 0, apnsId: null, error: String(e) });
    } finally {
      session?.close();
    }
    await withPublic(async (db) => {
      for (const r of results) {
        await db.query('select apple_record_push($1, $2, $3, $4, $5, $6, $7)', [businessId, r.serial, r.device, 'broadcast', r.status, r.apnsId, r.error]);
      }
    });
    const delivered = results.filter((r) => r.status === 200).length;
    return { devices: results.length, delivered, failed: results.length - delivered };
  } catch (e) {
    console.error('[apple push] broadcast failed', e);
    return { devices: 0, delivered: 0, failed: 0 };
  }
}
