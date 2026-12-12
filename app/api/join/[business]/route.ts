import { NextResponse } from 'next/server';
import { signUp } from '@/lib/card';
import { fail } from '@/lib/http';
import { allow } from '@/lib/rateLimit';

export async function POST(req: Request, { params }: { params: Promise<{ business: string }> }) {
  const { business } = await params;
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  if (!allow(`join:${ip}`, 20, 60_000)) return NextResponse.json({ error: 'slow_down', message: 'Too many sign-ups, wait a minute.' }, { status: 429 });
  try {
    const body = await req.json();
    const r = await signUp(business, { name: String(body.name ?? ''), email: String(body.email ?? ''), consent: body.consent === true });
    return NextResponse.json({ serial: r.serial, existed: r.existed }, { status: r.existed ? 200 : 201 });
  } catch (e) {
    return fail(e);
  }
}
