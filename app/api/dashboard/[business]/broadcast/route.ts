import { NextResponse } from 'next/server';
import { ownerFor } from '@/lib/session';
import { BroadcastError, sendBroadcast } from '@/lib/dashboard';

// One push per device and one Google call per card: give it time on Vercel.
export const maxDuration = 60;

export async function POST(req: Request, { params }: { params: Promise<{ business: string }> }) {
  const { business: slug } = await params;
  const o = await ownerFor(slug);
  if (!o) return NextResponse.json({ error: 'unauthorized', message: 'Log in with the owner PIN.' }, { status: 401 });
  const { message } = await req.json().catch(() => ({ message: '' }));
  try {
    const result = await sendBroadcast(o.businessId, o.staffId, typeof message === 'string' ? message : '');
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    if (e instanceof BroadcastError) {
      return NextResponse.json({ error: e.code, message: e.message }, { status: e.code === 'daily_limit' ? 429 : 400 });
    }
    console.error('[dashboard] broadcast failed', e);
    return NextResponse.json({ error: 'failed', message: 'Could not send. Try again.' }, { status: 500 });
  }
}
