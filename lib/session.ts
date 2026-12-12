import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

// Staff session: a signed cookie, no table. 12 hours.
export type StaffSession = { staffId: string; businessId: string; slug: string; name: string; exp: number };
const COOKIE = 'wallet_staff';

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error('SESSION_SECRET missing');
  return s;
}
const sign = (body: string) => createHmac('sha256', secret()).update(body).digest('base64url');

export function encodeSession(s: StaffSession): string {
  const body = Buffer.from(JSON.stringify(s)).toString('base64url');
  return `${body}.${sign(body)}`;
}

export function decodeSession(token: string | undefined): StaffSession | null {
  if (!token) return null;
  const [body, mac] = token.split('.');
  if (!body || !mac) return null;
  const want = Buffer.from(sign(body));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  const s = JSON.parse(Buffer.from(body, 'base64url').toString()) as StaffSession;
  return s.exp > Date.now() ? s : null;
}

export async function setStaffCookie(s: StaffSession) {
  (await cookies()).set(COOKIE, encodeSession(s), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 12 * 3600,
  });
}

export async function clearStaffCookie() {
  (await cookies()).delete(COOKIE);
}

/** The staff session, only if it belongs to the business in the URL. */
export async function staffFor(slug: string): Promise<StaffSession | null> {
  const s = decodeSession((await cookies()).get(COOKIE)?.value);
  return s && s.slug === slug ? s : null;
}
