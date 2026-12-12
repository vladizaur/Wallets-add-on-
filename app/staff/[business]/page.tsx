import { notFound } from 'next/navigation';
import { getPublicBusiness, staffProducts } from '@/lib/card';
import { staffFor } from '@/lib/session';
import { brandStyle } from '@/app/_components/brand';
import { PinLogin } from './PinLogin';
import { Scanner } from './Scanner';

export const dynamic = 'force-dynamic';

export default async function StaffPage({ params }: { params: Promise<{ business: string }> }) {
  const { business: slug } = await params;
  const b = await getPublicBusiness(slug);
  if (!b) notFound();
  const s = await staffFor(slug);
  return (
    <main className="page staff branded" style={brandStyle(b.brand)}>
      <header className="staff-head">
        <div className="logo-text">{b.brand.logoText ?? b.name}</div>
        <div className="muted">Staff scanner{s ? ` · ${s.name}` : ''}</div>
      </header>
      {s
        ? <Scanner slug={slug} products={await staffProducts(s.businessId)} stampLabel={b.stamp_item_label} />
        : <PinLogin slug={slug} />}
    </main>
  );
}
