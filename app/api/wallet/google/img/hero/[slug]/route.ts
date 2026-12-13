import { getPublicBusiness } from '@/lib/card';
import { lookFor, type GoogleBusiness } from '@/lib/wallet/google/design';
import { heroPng } from '@/lib/wallet/google/images';
import { kokoroHeroSvg } from '@/lib/wallet/apple/kokoro';
import { svgToPng } from '@/lib/wallet/apple/images';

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
  let png: Buffer;
  if (look.hero === 'kokoro') {
    // lulu.z: the same drawing as the Apple strip, on a 1032x336 band (lib/wallet/apple/kokoro.ts).
    // The reward wording comes from the database; the query's r only makes the URL change with it.
    const h = Number(q.get('h')) || 0;
    png = svgToPng(kokoroHeroSvg({
      lifetimeItems: h, lastTicketItems: Number(q.get('t')) || 0, stamps: s, stampsNeeded: n,
      toReward: Math.max(0, n - s), rewardReady: s >= n, rewardText: b.reward_text,
      rewardsRedeemed: 0, lastTicketAt: null, stampItemLabel: b.stamp_item_label,
    }), 1032);
  } else {
    png = heroPng(look.hero, s, n, b.brand.bg, b.brand.fg);
  }
  return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=31536000, immutable' } });
}
