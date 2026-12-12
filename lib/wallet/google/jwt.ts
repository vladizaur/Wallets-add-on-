// RS256 JWTs with node:crypto only: the OAuth assertion and the "Save to Google Wallet" link.
import crypto from 'node:crypto';
import { SAVE_URL_BASE, WALLET_SCOPE, type GoogleConfig } from './config';

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url');

export function signJwt(payload: Record<string, unknown>, privateKeyPem: string, kid?: string): string {
  const header = { alg: 'RS256', typ: 'JWT', ...(kid ? { kid } : {}) };
  const input = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const sig = crypto.sign('RSA-SHA256', Buffer.from(input), privateKeyPem);
  return `${input}.${b64url(sig)}`;
}

/** Checks an RS256 JWT against a public (or private) key; returns the payload or null. */
export function verifyJwt(jwt: string, keyPem: string): Record<string, any> | null {
  const [h, p, s] = jwt.split('.');
  if (!h || !p || !s) return null;
  const pub = crypto.createPublicKey(keyPem);
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${h}.${p}`), pub, Buffer.from(s, 'base64url'));
  return ok ? JSON.parse(Buffer.from(p, 'base64url').toString('utf8')) : null;
}

/** OAuth 2.0 service-account assertion (RFC 7523) for the Wallet API scope. */
export function tokenAssertion(cfg: GoogleConfig, now = Math.floor(Date.now() / 1000)): string {
  return signJwt(
    { iss: cfg.sa.client_email, scope: WALLET_SCOPE, aud: cfg.tokenUri, iat: now, exp: now + 3600 },
    cfg.sa.private_key, cfg.sa.private_key_id,
  );
}

/**
 * "Save to Google Wallet" link. The object is inserted through the API first, so the
 * JWT only points at it by id (Google's recommended flow; keeps the link short).
 */
export function saveUrl(cfg: GoogleConfig, ids: { classId: string; objectId: string }, now = Math.floor(Date.now() / 1000)): string {
  const jwt = signJwt(
    {
      iss: cfg.sa.client_email,
      aud: 'google',
      typ: 'savetowallet',
      iat: now,
      origins: cfg.appUrl ? [cfg.appUrl] : [],
      payload: { loyaltyObjects: [{ id: ids.objectId, classId: ids.classId }] },
    },
    cfg.sa.private_key, cfg.sa.private_key_id,
  );
  return SAVE_URL_BASE + jwt;
}
