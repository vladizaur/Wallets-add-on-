import { notFound } from 'next/navigation';
import { loadCard } from '@/lib/card';
import { qrSvg } from '@/lib/qr';
import { CardView } from '@/app/_components/CardView';
import { KokoroCardView } from '@/app/_components/KokoroCardView';
import { AutoRefresh } from '@/app/_components/AutoRefresh';
import { AppleWalletButton } from '@/app/wallet/apple/AppleWalletButton';
import { GoogleWalletButton } from '@/app/wallet/google/GoogleWalletButton';

export const dynamic = 'force-dynamic';

export default async function CardPage({ params }: { params: Promise<{ serial: string }> }) {
  const { serial } = await params;
  const card = await loadCard(serial);
  if (!card) notFound();
  const { business, customer, state } = card;
  const qr = await qrSvg(customer.pass_serial);
  return (
    <main className="page narrow">
      {business.slug === 'luluz'
        ? <KokoroCardView businessName={business.name} customerName={customer.name}
            serial={customer.pass_serial} state={state} qr={qr} placeholder={business.rules_are_placeholder} />
        : <CardView brand={business.brand} businessName={business.name} customerName={customer.name}
            serial={customer.pass_serial} state={state} qr={qr} placeholder={business.rules_are_placeholder} />}
      <div className="wallet-buttons">
        <AppleWalletButton serial={customer.pass_serial} />
        <GoogleWalletButton serial={customer.pass_serial} />
      </div>
      <p className="hint">Show the QR code at the counter. Keep this page: it is your card until it is in your wallet.</p>
      <AutoRefresh seconds={8} />
    </main>
  );
}
