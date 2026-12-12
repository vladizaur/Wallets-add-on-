import 'server-only';
import { withBusiness } from '@/lib/db';
import { pushAppleBroadcast } from '@/lib/wallet/apple/push';
import { api } from '@/lib/wallet/google/api';
import { googleConfig, objectId } from '@/lib/wallet/google/config';
import { notifiesInLastDay, NOTIFY_LIMIT_PER_DAY } from '@/lib/wallet/google/design';

// "Today" is the shop's day in Bucharest, not the server's (Vercel runs in UTC).
const TZ = 'Europe/Bucharest';
const TODAY = `(now() at time zone '${TZ}')::date`;
const isToday = (col: string) => `(${col} at time zone '${TZ}')::date = ${TODAY}`;

export type ProductStat = { name: string; today: number; total: number };
export type Broadcast = { message: string; created_at: string; result: BroadcastResult | null };
export type DashboardStats = {
  customers: number;
  customersToday: number;
  ticketsToday: number;
  ticketsTotal: number;
  rewardsToday: number;
  rewardsTotal: number;
  products: ProductStat[];
  broadcasts: Broadcast[];
};

/** Everything the owner dashboard shows. Read under RLS: one business only. */
export async function getStats(businessId: string): Promise<DashboardStats> {
  return withBusiness(businessId, async (db) => {
    const c = (await db.query(
      `select count(*)::int as total, count(*) filter (where ${isToday('created_at')})::int as today from customers`)).rows[0];
    const t = (await db.query(
      `select count(*)::int as total, count(*) filter (where ${isToday('created_at')})::int as today from tickets`)).rows[0];
    const r = (await db.query(
      `select count(*)::int as total, count(*) filter (where ${isToday('created_at')})::int as today from redemptions`)).rows[0];
    const products = (await db.query(
      `select p.name,
              coalesce(sum(ti.qty) filter (where ${isToday('tk.created_at')}), 0)::int as today,
              coalesce(sum(ti.qty), 0)::int as total
         from products p
         left join ticket_items ti on ti.product_id = p.id
         left join tickets tk on tk.id = ti.ticket_id
        where p.active or ti.product_id is not null
        group by p.id, p.name, p.sort
        order by p.sort, p.name`)).rows as ProductStat[];
    const broadcasts = (await db.query(
      `select message, created_at, result from broadcasts order by created_at desc limit 5`)).rows as Broadcast[];
    return {
      customers: c.total, customersToday: c.today,
      ticketsToday: t.today, ticketsTotal: t.total,
      rewardsToday: r.today, rewardsTotal: r.total,
      products, broadcasts,
    };
  });
}

export type BroadcastResult = {
  apple: { devices: number; delivered: number; failed: number; skipped?: string };
  google: { cards: number; notified: number; quiet: number; notSaved: number; failed: number; skipped?: string };
};

export const BROADCAST_MAX = 200;
/** At most this many broadcasts per business per day: each one is a lock-screen ping. */
export const BROADCASTS_PER_DAY = 3;

export class BroadcastError extends Error {
  constructor(public code: 'empty' | 'too_long' | 'daily_limit', message: string) { super(message); }
}

/**
 * Send one message to every card of a business.
 * Apple: the pass gets a NEWS back field with changeMessage, then every device is
 * pushed, fetches the new pass and shows the message on the lock screen.
 * Google: an addMessage on every saved object, TEXT_AND_NOTIFY while that card is
 * under Google's 3-per-24h cap, otherwise TEXT (shown on the card, no ping).
 */
export async function sendBroadcast(businessId: string, staffId: string, raw: string, now = new Date()): Promise<BroadcastResult> {
  const message = raw.replace(/\s+/g, ' ').trim();
  if (!message) throw new BroadcastError('empty', 'Write a message first.');
  if (message.length > BROADCAST_MAX) throw new BroadcastError('too_long', `Keep it under ${BROADCAST_MAX} characters.`);

  const { id, name, serials } = await withBusiness(businessId, async (db) => {
    const sent = (await db.query(`select count(*)::int as n from broadcasts where created_at > now() - interval '24 hours'`)).rows[0].n;
    if (sent >= BROADCASTS_PER_DAY) throw new BroadcastError('daily_limit', `You can send ${BROADCASTS_PER_DAY} messages a day. Try again tomorrow.`);
    const row = (await db.query(
      `insert into broadcasts (business_id, message, sent_by) values ($1, $2, $3) returning id`, [businessId, message, staffId])).rows[0];
    const biz = (await db.query('select name from businesses where id = $1', [businessId])).rows[0];
    const serials = (await db.query('select pass_serial from customers order by created_at')).rows.map((r) => r.pass_serial as string);
    return { id: row.id as string, name: biz.name as string, serials };
  });

  const [apple, google] = await Promise.all([pushAppleBroadcast(businessId), googleBroadcast(serials, name, message, now)]);
  const result: BroadcastResult = { apple, google };
  await withBusiness(businessId, (db) => db.query('update broadcasts set result = $2 where id = $1', [id, result]));
  return result;
}

async function googleBroadcast(serials: string[], header: string, body: string, now: Date): Promise<BroadcastResult['google']> {
  const out = { cards: serials.length, notified: 0, quiet: 0, notSaved: 0, failed: 0 };
  const cfg = googleConfig();
  if (!cfg) return { ...out, skipped: 'not_configured' };
  const ts = Math.floor(now.getTime() / 1000);
  const one = async (serial: string) => {
    try {
      const oid = objectId(cfg, serial);
      const existing = await api.get(cfg, 'loyaltyObject', oid);
      if (!existing) { out.notSaved++; return; }
      const notify = notifiesInLastDay(existing.messages, now) < NOTIFY_LIMIT_PER_DAY;
      await api.addMessage(cfg, 'loyaltyObject', oid, {
        id: `news-${ts}`, header, body,
        messageType: notify ? 'TEXT_AND_NOTIFY' : 'TEXT',
        displayInterval: { start: { date: now.toISOString() } },
      });
      if (notify) out.notified++; else out.quiet++;
    } catch (e) {
      out.failed++;
      console.error('[google wallet] broadcast failed for one card', e);
    }
  };
  for (let i = 0; i < serials.length; i += 10) await Promise.all(serials.slice(i, i + 10).map(one));
  return out;
}
