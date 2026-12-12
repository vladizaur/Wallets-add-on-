import { NextResponse } from 'next/server';
import { clearOwnerCookie } from '@/lib/session';
export async function POST() {
  await clearOwnerCookie();
  return NextResponse.json({ ok: true });
}
