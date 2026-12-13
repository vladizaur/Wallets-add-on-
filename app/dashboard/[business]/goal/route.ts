import { NextResponse } from 'next/server';
import { ownerFor } from '@/lib/session';
import { GoalError, saveGoal } from './save';

// One push per device and one Google call per card: give it time on Vercel.
export const maxDuration = 60;

/** POST /dashboard/<shop>/goal {stampsNeeded, rewardText}: owner cookie only. */
export async function POST(req: Request, { params }: { params: Promise<{ business: string }> }) {
  const { business: slug } = await params;
  const o = await ownerFor(slug);
  if (!o) return NextResponse.json({ error: 'unauthorized', message: 'Log in with the owner PIN.' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  try {
    const result = await saveGoal(o.businessId, body && typeof body === 'object' ? body : {});
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    if (e instanceof GoalError) return NextResponse.json({ error: 'invalid', message: e.message }, { status: 400 });
    console.error('[dashboard] goal save failed', e);
    return NextResponse.json({ error: 'failed', message: 'Could not save. Try again.' }, { status: 500 });
  }
}
