import { googleConfig } from '@/lib/wallet/google/config';

function googleConfigured(): boolean {
  try { return googleConfig() !== null; } catch { return false; }
}

/** "Add to Google Wallet": a link to the save route once Google is set up, else a disabled button. */
export function GoogleWalletButton({ serial }: { serial: string }) {
  if (!googleConfigured()) {
    return <button className="btn wallet google" disabled title="Coming soon">Add to Google Wallet</button>;
  }
  return <a className="btn wallet google" href={`/api/wallet/google/save/${serial}`}>Add to Google Wallet</a>;
}
