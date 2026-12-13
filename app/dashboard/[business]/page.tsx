import { notFound } from 'next/navigation';
import { getPublicBusiness } from '@/lib/card';
import { ownerFor } from '@/lib/session';
import { getStats, BROADCAST_MAX, BROADCASTS_PER_DAY } from '@/lib/dashboard';
import { brandStyle } from '@/app/_components/brand';
import { OwnerLogin } from './OwnerLogin';
import { BroadcastBox } from './BroadcastBox';
import { LogoutButton } from './LogoutButton';
import { GoalForm } from './GoalForm';
import { GOAL_MIN, GOAL_MAX, REWARD_TEXT_MAX } from '@/lib/cardState';

export const dynamic = 'force-dynamic';

const when = (d: string | Date) =>
  new Date(d).toLocaleString('en-GB', { timeZone: 'Europe/Bucharest', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default async function DashboardPage({ params }: { params: Promise<{ business: string }> }) {
  const { business: slug } = await params;
  const b = await getPublicBusiness(slug);
  if (!b) notFound();
  const o = await ownerFor(slug);
  const head = (
    <header className="staff-head">
      <div className="logo-text">{b.brand.logoText ?? b.name}</div>
      <div className="muted">Owner dashboard{o ? ` · ${o.name}` : ''}</div>
    </header>
  );
  if (!o) {
    return (
      <main className="page staff branded" style={brandStyle(b.brand)}>
        {head}
        <OwnerLogin slug={slug} />
      </main>
    );
  }
  const s = await getStats(o.businessId);
  const sentToday = s.broadcasts.filter((x) => Date.now() - new Date(x.created_at).getTime() < 86_400_000).length;
  return (
    <main className="page dash branded" style={brandStyle(b.brand)}>
      {head}
      <section className="tiles" aria-label="Today">
        <div className="tile"><span className="num">{s.customers}</span><span className="lbl">Customers</span><span className="sub">+{s.customersToday} today</span></div>
        <div className="tile"><span className="num">{s.ticketsToday}</span><span className="lbl">Tickets today</span><span className="sub">{s.ticketsTotal} all time</span></div>
        <div className="tile"><span className="num">{s.rewardsTotal}</span><span className="lbl">Rewards given</span><span className="sub">{s.rewardsToday} today</span></div>
      </section>

      <section className="panel">
        <h2>Items per product</h2>
        <table className="stats">
          <thead><tr><th>Product</th><th>Today</th><th>All time</th></tr></thead>
          <tbody>
            {s.products.map((p) => <tr key={p.name}><td>{p.name}</td><td>{p.today}</td><td>{p.total}</td></tr>)}
          </tbody>
        </table>
      </section>

      <section className="panel">
        <h2>Reward goal</h2>
        <p className="muted">Now: {b.stamps_needed} stamps = 1 {b.reward_text}. A change redraws every card in
          Apple Wallet and Google Wallet. Cards that already have enough stamps can claim the reward at once.</p>
        <GoalForm slug={slug} stampsNeeded={b.stamps_needed} rewardText={b.reward_text}
          min={GOAL_MIN} max={GOAL_MAX} textMax={REWARD_TEXT_MAX} />
      </section>

      <section className="panel">
        <h2>Message to all cards</h2>
        <p className="muted">Shows on every card in Apple Wallet and Google Wallet, with a lock-screen note.
          Up to {BROADCASTS_PER_DAY} a day; Google pings each card at most 3 times a day, after that the message
          shows on the card without a ping.</p>
        <BroadcastBox slug={slug} max={BROADCAST_MAX} left={Math.max(0, BROADCASTS_PER_DAY - sentToday)} />
        {s.broadcasts.length > 0 && (
          <ul className="sent">
            {s.broadcasts.map((x, i) => (
              <li key={i}><span>{x.message}</span><span className="muted">{when(x.created_at)}{x.result?.apple
                ? ` · Apple ${x.result.apple.delivered}/${x.result.apple.devices} · Google ${x.result.google.notified + x.result.google.quiet}/${x.result.google.cards}`
                : ''}</span></li>
            ))}
          </ul>
        )}
      </section>
      <LogoutButton slug={slug} />
    </main>
  );
}
