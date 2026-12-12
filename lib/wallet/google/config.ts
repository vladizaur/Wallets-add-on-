// Google Wallet settings. Everything secret comes from env vars only (see .env.example).
import { Buffer } from 'node:buffer';

export type ServiceAccount = {
  client_email: string;
  private_key: string;
  private_key_id?: string;
  token_uri?: string;
};

export type GoogleConfig = {
  issuerId: string;
  sa: ServiceAccount;
  apiBase: string;   // REST base; a local mock in tests
  tokenUri: string;  // OAuth token endpoint; the service account's token_uri
  appUrl: string | null; // public https base of this app, for image links and JWT origins
};

export const WALLET_SCOPE = 'https://www.googleapis.com/auth/wallet_object.issuer';
export const DEFAULT_API_BASE = 'https://walletobjects.googleapis.com/walletobjects/v1';
export const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';
export const SAVE_URL_BASE = 'https://pay.google.com/gp/v/save/';

/** Accepts the service-account key file's JSON as-is, or base64 of it (easier in some dashboards). */
export function parseServiceAccount(raw: string): ServiceAccount {
  const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw.trim(), 'base64').toString('utf8');
  const sa = JSON.parse(text) as ServiceAccount;
  if (!sa.client_email || !sa.private_key) throw new Error('GOOGLE_WALLET_SERVICE_ACCOUNT_JSON lacks client_email or private_key');
  sa.private_key = sa.private_key.replace(/\\n/g, '\n');
  return sa;
}

let cached: { key: string; cfg: GoogleConfig } | null = null;

/** null when Google Wallet is not set up (no issuer account yet): callers then do nothing. */
export function googleConfig(env: NodeJS.ProcessEnv = process.env): GoogleConfig | null {
  const issuerId = env.GOOGLE_WALLET_ISSUER_ID?.trim();
  const raw = env.GOOGLE_WALLET_SERVICE_ACCOUNT_JSON;
  if (!issuerId || !raw) return null;
  const key = `${issuerId}|${raw.length}|${env.GOOGLE_WALLET_API_BASE ?? ''}|${env.APP_URL ?? ''}`;
  if (cached?.key === key) return cached.cfg;
  const sa = parseServiceAccount(raw);
  const cfg: GoogleConfig = {
    issuerId,
    sa,
    apiBase: (env.GOOGLE_WALLET_API_BASE || DEFAULT_API_BASE).replace(/\/$/, ''),
    tokenUri: sa.token_uri || DEFAULT_TOKEN_URI,
    appUrl: env.APP_URL ? env.APP_URL.replace(/\/$/, '') : null,
  };
  cached = { key, cfg };
  return cfg;
}

/** Google ids are "<issuerId>.<suffix>", suffix only [A-Za-z0-9._-]. */
export const classId = (cfg: GoogleConfig, slug: string) => `${cfg.issuerId}.${slug.replace(/[^A-Za-z0-9_-]/g, '_')}_stamps`;
export const objectId = (cfg: GoogleConfig, serial: string) => `${cfg.issuerId}.${serial.replace(/[^A-Za-z0-9_-]/g, '_')}`;
