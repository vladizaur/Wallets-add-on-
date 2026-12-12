import { NextResponse } from 'next/server';
import { ownerFor } from '@/lib/session';
import { getStats } from '@/lib/dashboard';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ business: string }> }) {
  const { business: slug } = await params;
  const o = await ownerFor(slug);
  if (!o) return NextResponse.json({ error: 'unauthorized', message: 'Log in with the owner PIN.' }, { status: 401 });
  return NextResponse.json(await getStats(o.businessId));
}
