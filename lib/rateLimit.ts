import 'server-only';
import { withPublic } from '@/lib/db';

// Rate limits and PIN lockouts live in the database (table rate_hits, functions
// rate_hit / rate_blocked), because serverless instances share no memory.

/** Counts one hit; true while `key` is within `max` hits per `windowMs`. */
export async function allow(key: string, max: number, windowMs: number): Promise<boolean> {
  return withPublic(async (db) =>
    (await db.query('select rate_hit($1, $2, $3) as ok', [key, max, Math.ceil(windowMs / 1000)])).rows[0].ok === true);
}

/** True when `key` already used up `max` hits in the window (counts nothing). */
export async function blocked(key: string, max: number, windowMs: number): Promise<boolean> {
  return withPublic(async (db) =>
    (await db.query('select rate_blocked($1, $2, $3) as b', [key, max, Math.ceil(windowMs / 1000)])).rows[0].b === true);
}

/** The caller's IP as Vercel passes it (first x-forwarded-for entry). */
export function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'local';
}

// PIN guessing: 8 tries per IP per 5 minutes, and a business-wide lockout after
// 40 wrong PINs in 15 minutes (stops guessing spread over many IPs).
export const PIN_PER_IP = { max: 8, windowMs: 5 * 60_000 };
export const PIN_FAILS_PER_BUSINESS = { max: 40, windowMs: 15 * 60_000 };

/** Shared PIN gate for staff and owner logins. Returns an error response or null. */
export async function pinGate(kind: 'pin' | 'owner', slug: string, ip: string): Promise<Response | null> {
  const slow = (message: string) =>
    Response.json({ error: 'slow_down', message }, { status: 429 });
  if (await blocked(`pinfail:${slug}`, PIN_FAILS_PER_BUSINESS.max, PIN_FAILS_PER_BUSINESS.windowMs)) {
    return slow('Too many wrong PINs for this shop. Wait 15 minutes.');
  }
  if (!(await allow(`${kind}:${slug}:${ip}`, PIN_PER_IP.max, PIN_PER_IP.windowMs))) {
    return slow('Too many tries. Wait 5 minutes.');
  }
  return null;
}

/** Call after a wrong PIN. */
export async function pinFailed(slug: string): Promise<void> {
  await allow(`pinfail:${slug}`, PIN_FAILS_PER_BUSINESS.max, PIN_FAILS_PER_BUSINESS.windowMs);
}
