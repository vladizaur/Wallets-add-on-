import { NextResponse } from 'next/server';
import { loadCard } from '@/lib/card';

// Public read of one card's numbers (the serial is the QR on the card).
export async function GET(_req: Request, { params }: { params: Promise<{ serial: string }> }) {
  const { serial } = await params;
  const card = await loadCard(serial);
  if (!card) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ business: card.business.slug, name: card.customer.name, serial: card.customer.pass_serial, state: card.state });
}
