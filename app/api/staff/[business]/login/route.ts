import { NextResponse } from 'next/server';
import { withPublic } from '@/lib/db';
import { setStaffCookie } from '@/lib/session';
import { clientIp, pinFailed, pinGate } from '@/lib/rateLimit';

export async function POST(req: Request, { params }: { params: Promise<{ business: string }> }) {
  const { business: slug } = await params;
  const gate = await pinGate('pin', slug, clientIp(req));
  if (gate) return gate;
  const { pin } = await req.json().catch(() => ({ pin: '' }));
  if (typeof pin !== 'string' || !/^\d{4,8}$/.test(pin)) {
    return NextResponse.json({ error: 'bad_pin', message: 'Wrong PIN.' }, { status: 401 });
  }
  const row = await withPublic(async (db) => (await db.query('select * from staff_login($1, $2)', [slug, pin])).rows[0]);
  if (!row) {
    await pinFailed(slug);
    return NextResponse.json({ error: 'bad_pin', message: 'Wrong PIN.' }, { status: 401 });
  }
  await setStaffCookie({ staffId: row.staff_id, businessId: row.business_id, slug, name: row.staff_name, exp: Date.now() + 12 * 3600_000 });
  return NextResponse.json({ ok: true, staff: row.staff_name });
}
