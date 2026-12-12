// "Add to Apple Wallet": the signed .pkpass for one card.
import { normalizeSerial } from '@/lib/serial';
import { configOr503, pkpassForSerial } from '@/lib/wallet/apple/service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(_req: Request, { params }: { params: Promise<{ serial: string }> }) {
  const cfg = configOr503();
  if (cfg instanceof Response) return cfg;
  const serial = normalizeSerial((await params).serial);
  try {
    const data = await pkpassForSerial(cfg, serial);
    if (!data) return new Response('Card not found', { status: 404 });
    return new Response(new Uint8Array(data), {
      headers: {
        'content-type': 'application/vnd.apple.pkpass',
        'content-disposition': `attachment; filename="card-${serial}.pkpass"`,
        'cache-control': 'no-store',
      },
    });
  } catch (e) {
    console.error('[apple pass] build failed', e);
    return new Response('Could not build the pass', { status: 500 });
  }
}
