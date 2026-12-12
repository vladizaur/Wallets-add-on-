import { appleConfigured } from '@/lib/wallet/apple/config';

/** "Add to Apple Wallet": a link to the signed pass once Apple is set up, else a disabled button. */
export function AppleWalletButton({ serial }: { serial: string }) {
  if (!appleConfigured()) {
    return <button className="btn wallet apple" disabled title="Coming soon">Add to Apple Wallet</button>;
  }
  return <a className="btn wallet apple" href={`/wallet/apple/${serial}`}>Add to Apple Wallet</a>;
}
