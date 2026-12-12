// Small Google Wallet REST client (loyaltyClass / loyaltyObject). No SDK: fetch + our own JWT.
import { tokenAssertion } from './jwt';
import type { GoogleConfig } from './config';

export class GoogleApiError extends Error {
  constructor(public status: number, public body: string, what: string) {
    super(`Google Wallet ${what} -> ${status}: ${body.slice(0, 300)}`);
  }
}

const tokens = new Map<string, { token: string; exp: number }>();

async function accessToken(cfg: GoogleConfig): Promise<string> {
  const key = `${cfg.tokenUri}|${cfg.sa.client_email}`;
  const hit = tokens.get(key);
  if (hit && hit.exp > Date.now() + 60_000) return hit.token;
  const res = await fetch(cfg.tokenUri, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: tokenAssertion(cfg) }),
  });
  const text = await res.text();
  if (!res.ok) throw new GoogleApiError(res.status, text, 'token');
  const j = JSON.parse(text) as { access_token: string; expires_in?: number };
  tokens.set(key, { token: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 });
  return j.access_token;
}

/** Returns parsed JSON, or null on 404 (when allow404). Throws GoogleApiError otherwise. */
async function call<T = any>(cfg: GoogleConfig, method: string, path: string, body?: unknown, allow404 = false): Promise<T | null> {
  const send = async () =>
    fetch(`${cfg.apiBase}${path}`, {
      method,
      headers: { authorization: `Bearer ${await accessToken(cfg)}`, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  let res = await send();
  if (res.status === 401) {
    // Cached token revoked or no longer known: drop it and try once with a fresh one.
    tokens.delete(`${cfg.tokenUri}|${cfg.sa.client_email}`);
    res = await send();
  }
  const text = await res.text();
  if (res.status === 404 && allow404) return null;
  if (!res.ok) throw new GoogleApiError(res.status, text, `${method} ${path}`);
  return text ? (JSON.parse(text) as T) : ({} as T);
}

const enc = encodeURIComponent;
type Kind = 'loyaltyClass' | 'loyaltyObject';

export const api = {
  get: (cfg: GoogleConfig, kind: Kind, id: string) => call(cfg, 'GET', `/${kind}/${enc(id)}`, undefined, true),
  insert: (cfg: GoogleConfig, kind: Kind, body: { id: string }) => call(cfg, 'POST', `/${kind}`, body),
  patch: (cfg: GoogleConfig, kind: Kind, id: string, body: object) => call(cfg, 'PATCH', `/${kind}/${enc(id)}`, body),
  addMessage: (cfg: GoogleConfig, kind: Kind, id: string, message: object) =>
    call(cfg, 'POST', `/${kind}/${enc(id)}/addMessage`, { message }),

  /** Insert, or PATCH when it already exists. Returns what happened. */
  async upsert(cfg: GoogleConfig, kind: Kind, body: { id: string }): Promise<'inserted' | 'patched'> {
    const existing = await api.get(cfg, kind, body.id);
    if (!existing) {
      try {
        await api.insert(cfg, kind, body);
        return 'inserted';
      } catch (e) {
        if (!(e instanceof GoogleApiError && e.status === 409)) throw e; // raced with another request
      }
    }
    await api.patch(cfg, kind, body.id, body);
    return 'patched';
  },
};
