import { notFound } from 'next/navigation';
import { loadCard } from '@/lib/card';
import { qrSvg } from '@/lib/qr';
import { CardView } from '@/app/_components/CardView';
import { AutoRefresh } from '@/app/_components/AutoRefresh';
import { AppleWalletButton } from '@/app/wallet/apple/AppleWalletButton';

export const dynamic = 'force-dynamic';

export default async function CardPage({ params }: { params: Promise<{ serial: string }> }) {
  const { serial } = await params;
  const card = await loadCard(serial);
  if (!card) notFound();
  const { business, customer, state } = card;
  const qr = await qrSvg(customer.pass_serial);
  return (
    <main className="page narrow">
      <CardView brand={business.brand} businessName={business.name} customerName={customer.name}
        serial={customer.pass_serial} state={state} qr={qr} placeholder={business.rules_are_placeholder} />
      <div className="wallet-buttons">
        <AppleWalletButton serial={customer.pass_serial} />
        <button className="btn wallet google" disabled title="Coming soon">Add to Google Wallet</button>
      </div>
      <p className="hint">Show the QR code at the counter. Keep this page: it is your card until it is in your wallet.</p>
      <AutoRefresh seconds={8} />
    </main>
  );
}
