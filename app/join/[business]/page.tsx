import { notFound } from 'next/navigation';
import { getPublicBusiness } from '@/lib/card';
import { brandStyle } from '@/app/_components/brand';
import { JoinForm } from './JoinForm';

export const dynamic = 'force-dynamic';

export default async function JoinPage({ params }: { params: Promise<{ business: string }> }) {
  const { business: slug } = await params;
  const b = await getPublicBusiness(slug);
  if (!b) notFound();
  return (
    <main className="page narrow branded" style={brandStyle(b.brand)}>
      <div className="join-head">
        <div className="logo-text big">{b.brand.logoText ?? b.name}</div>
        {b.brand.tagline && <div className="tagline">{b.brand.tagline}</div>}
      </div>
      <h1>Get your {b.name} stamp card</h1>
      <p className="lead">
        Buy {b.stamps_needed} {b.stamp_item_label}s, get a {b.reward_text}. Your card lives in Apple Wallet or Google Wallet.
      </p>
      <JoinForm slug={b.slug} businessName={b.name} />
      {b.rules_are_placeholder && <p className="placeholder-note">Reward rules are placeholders until the shop confirms them.</p>}
    </main>
  );
}
