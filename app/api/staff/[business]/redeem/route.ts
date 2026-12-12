import { NextResponse } from 'next/server';
import { redeem } from '@/lib/card';
import { staffFor } from '@/lib/session';
import { fail, unauthorized } from '@/lib/http';

export async function POST(req: Request, { params }: { params: Promise<{ business: string }> }) {
  const { business } = await params;
  const s = await staffFor(business);
  if (!s) return unauthorized();
  try {
    const body = await req.json();
    return NextResponse.json(await redeem(s, String(body.code ?? '')), { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
