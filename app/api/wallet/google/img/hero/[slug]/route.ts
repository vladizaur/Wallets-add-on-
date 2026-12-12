import { getPublicBusiness } from '@/lib/card';
import { lookFor, type GoogleBusiness } from '@/lib/wallet/google/design';
import { heroPng } from '@/lib/wallet/google/images';

// Hero picture of the stamp row. Numbers come from the query (they are already on the
// card; the URL changes with them so Google fetches a fresh picture).
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const b = await getPublicBusiness(slug);
  if (!b) return new Response('not found', { status: 404 });
  const q = new URL(req.url).searchParams;
  const n = Number(q.get('n')) || b.stamps_needed;
  const s = Number(q.get('s')) || 0;
  const look = lookFor({ ...b, latitude: null, longitude: null, nearby_message: null } as GoogleBusiness);
  const png = heroPng(look.hero, s, n, b.brand.bg, b.brand.fg);
  return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=31536000, immutable' } });
}
