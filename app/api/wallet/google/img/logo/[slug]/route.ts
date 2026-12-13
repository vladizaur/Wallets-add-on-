import { getPublicBusiness } from '@/lib/card';
import { logoPng } from '@/lib/wallet/google/images';
import { kokoroBadgeSvg } from '@/lib/wallet/apple/kokoro';
import { svgToPng } from '@/lib/wallet/apple/images';

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const b = await getPublicBusiness(slug);
  if (!b) return new Response('not found', { status: 404 });
  // lulu.z: the spruce Kokoro mascot on honeydew (design/luluz-brand STYLE.md), 660x660.
  const png = b.slug === 'luluz'
    ? svgToPng(kokoroBadgeSvg(660), 660)
    : logoPng(b.slug, b.brand.logoText ?? b.name, b.brand.bg, b.brand.fg);
  return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' } });
}
