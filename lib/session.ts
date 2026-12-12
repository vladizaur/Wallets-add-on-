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

// Owner session (dashboard): a separate cookie, 8 hours. The signed body carries
// kind: 'owner', so a staff cookie can never pass as an owner cookie.
const OWNER_COOKIE = 'wallet_owner';
type OwnerSession = StaffSession & { kind: 'owner' };

export async function setOwnerCookie(s: StaffSession) {
  const o: OwnerSession = { ...s, kind: 'owner' };
  (await cookies()).set(OWNER_COOKIE, encodeSession(o), {
    httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 8 * 3600,
  });
}

export async function clearOwnerCookie() {
  (await cookies()).delete(OWNER_COOKIE);
}

/** The owner session, only if it is an owner cookie for the business in the URL. */
export async function ownerFor(slug: string): Promise<StaffSession | null> {
  const s = decodeSession((await cookies()).get(OWNER_COOKIE)?.value) as OwnerSession | null;
  return s && s.kind === 'owner' && s.slug === slug ? s : null;
}
