import { NextResponse } from 'next/server';
import { staffLookup } from '@/lib/card';
import { staffFor } from '@/lib/session';
import { fail, unauthorized } from '@/lib/http';

export async function GET(req: Request, { params }: { params: Promise<{ business: string }> }) {
  const { business } = await params;
  const s = await staffFor(business);
  if (!s) return unauthorized();
  const code = new URL(req.url).searchParams.get('code') ?? '';
  try {
    return NextResponse.json(await staffLookup(s.businessId, code));
  } catch (e) {
    return fail(e);
  }
}
