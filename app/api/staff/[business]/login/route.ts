import { NextResponse } from 'next/server';
import { withPublic } from '@/lib/db';
import { setStaffCookie } from '@/lib/session';
import { allow } from '@/lib/rateLimit';

export async function POST(req: Request, { params }: { params: Promise<{ business: string }> }) {
  const { business: slug } = await params;
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  if (!allow(`pin:${slug}:${ip}`, 8, 5 * 60_000)) {
    return NextResponse.json({ error: 'slow_down', message: 'Too many tries. Wait 5 minutes.' }, { status: 429 });
  }
  const { pin } = await req.json().catch(() => ({ pin: '' }));
  if (typeof pin !== 'string' || !/^\d{4,8}$/.test(pin)) {
    return NextResponse.json({ error: 'bad_pin', message: 'Wrong PIN.' }, { status: 401 });
  }
  const row = await withPublic(async (db) => (await db.query('select * from staff_login($1, $2)', [slug, pin])).rows[0]);
  if (!row) return NextResponse.json({ error: 'bad_pin', message: 'Wrong PIN.' }, { status: 401 });
  await setStaffCookie({ staffId: row.staff_id, businessId: row.business_id, slug, name: row.staff_name, exp: Date.now() + 12 * 3600_000 });
  return NextResponse.json({ ok: true, staff: row.staff_name });
}
