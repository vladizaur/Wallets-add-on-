import 'server-only';
import { NextResponse } from 'next/server';
import { CardError } from './card';

export function fail(e: unknown) {
  if (e instanceof CardError) return NextResponse.json({ error: e.code, message: e.message }, { status: e.status });
  console.error(e);
  return NextResponse.json({ error: 'server', message: 'Something went wrong.' }, { status: 500 });
}
export const unauthorized = () =>
  NextResponse.json({ error: 'unauthorized', message: 'Log in with the staff PIN for this shop.' }, { status: 401 });
