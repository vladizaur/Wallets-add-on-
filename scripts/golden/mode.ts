// Which way the golden scripts run.
//   mock: the app on this machine talks to local stand-ins for Apple's APNs and Google's API,
//         so every message the app sends can be read back exactly.
//   live: the app talks to the real Apple and Google services (a deployed URL), so the
//         scripts read the effect back from those services and never contact real customers.
// Default: mock for localhost, live for any other host. GOLDEN_MODE=live|mock forces one.
export function goldenLive(base: string): boolean {
  const m = process.env.GOLDEN_MODE;
  if (m === 'live') return true;
  if (m === 'mock') return false;
  return !['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname);
}

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
export const isLocalUrl = (base: string) => LOCAL_HOSTS.includes(new URL(base).hostname);

/**
 * Sign-up and PIN rate limits live in the DB (rate_hits) and outlast a run, so a second local
 * run within 5 minutes would be refused. Against a local app the golden clears the counters of
 * the local IPs and the business-wide PIN-fail counters it fed. Against a live URL it touches
 * nothing: one run fits inside the limits; wait 5 minutes before the next one.
 */
export async function clearLocalRateHits(db: { query: (q: string) => Promise<{ rowCount: number | null }> }, base: string): Promise<number> {
  if (!isLocalUrl(base)) return 0;
  const r = await db.query(`delete from rate_hits where key ~ ':(local|::1|127\\.0\\.0\\.1|::ffff:127\\.0\\.0\\.1)$' or key in ('pinfail:luluz', 'pinfail:snaq')`);
  return r.rowCount ?? 0;
}
