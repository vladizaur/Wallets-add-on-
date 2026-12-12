import { NextResponse } from 'next/server';
import { saveLink } from '@/lib/wallet/google/service';

// "Add to Google Wallet": creates/updates the loyalty object, then sends the
// customer to Google's save page with a signed JWT. Anyone with the serial may
// ask (same rule as the card page: the serial is the QR on the card).
export async function GET(_req: Request, { params }: { params: Promise<{ serial: string }> }) {
  const { serial } = await params;
  try {
    const r = await saveLink(serial);
    if ('url' in r) return NextResponse.redirect(r.url, 302);
    if (r.error === 'not_found') return NextResponse.json({ error: 'not_found' }, { status: 404 });
    return NextResponse.json({ error: 'not_configured', message: 'Google Wallet is not set up yet.' }, { status: 503 });
  } catch (e) {
    console.error('[google wallet] save failed', e);
    return NextResponse.json({ error: 'google', message: 'Google Wallet is not answering. Try again soon.' }, { status: 502 });
  }
}
