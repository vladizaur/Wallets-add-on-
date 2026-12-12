import 'server-only';
import { pool } from '../../db';
import { api } from './api';
import { googleConfig } from './config';
import { buildObject, nearbyMessage, notifiesInLastDay, NOTIFY_LIMIT_PER_DAY, rewardReadyMessage } from './design';
import { cardForSerial, ensureClass } from './service';

export type GoogleNotifyResult =
  | { done: 'skipped'; why: 'not_configured' | 'no_customer' | 'not_saved' }
  | { done: 'patched'; notified: 'reward_ready' | 'capped' | null };

async function serialOf(customerId: string): Promise<string | null> {
  // Owner pool: only to find which card this is; numbers are read under RLS below.
  return (await pool.query('select pass_serial from customers where id = $1', [customerId])).rows[0]?.pass_serial ?? null;
}

/**
 * Bring this customer's Google Wallet object up to date. Call after every ticket
 * and redemption (and sign-up). Silent when Google is not configured or the
 * customer never saved the card. Sends one TEXT_AND_NOTIFY "free item ready" per
 * reward, within Google's 3-per-24h cap. Never throws.
 */
export async function notifyGoogle(customerId: string): Promise<GoogleNotifyResult | { done: 'failed'; error: string }> {
  try {
    const cfg = googleConfig();
    if (!cfg) return { done: 'skipped', why: 'not_configured' };
    const serial = await serialOf(customerId);
    const card = serial ? await cardForSerial(serial) : null;
    if (!card) return { done: 'skipped', why: 'no_customer' };
    const body = buildObject(cfg, card.business, card.customer, card.state);
    const existing = await api.get(cfg, 'loyaltyObject', body.id);
    if (!existing) return { done: 'skipped', why: 'not_saved' };
    await ensureClass(cfg, card.business);
    await api.patch(cfg, 'loyaltyObject', body.id, body);

    let notified: 'reward_ready' | 'capped' | null = null;
    const s = card.state;
    if (s.rewardReady) {
      const msgs = (existing.messages ?? []) as { id?: string; messageType?: string }[];
      const already = msgs.some((m) => m.id?.startsWith(`ready-${s.rewardsRedeemed + 1}-`));
      if (!already) {
        if (notifiesInLastDay(msgs) >= NOTIFY_LIMIT_PER_DAY) notified = 'capped';
        else {
          await api.addMessage(cfg, 'loyaltyObject', body.id, rewardReadyMessage(s));
          notified = 'reward_ready';
        }
      }
    }
    return { done: 'patched', notified };
  } catch (e) {
    console.error('[google wallet] update failed', e);
    return { done: 'failed', error: String(e instanceof Error ? e.message : e) };
  }
}

/**
 * Push the shop's nearby line ("Come try a matcha at Luluz") to one card as a
 * TEXT_AND_NOTIFY message, within the 3-per-day cap. Google's own location
 * notification comes from the class's merchantLocations; this is for a shop that
 * wants to nudge a customer on purpose (e.g. from a staff tool). Not called automatically.
 */
export async function sendNearbyNudge(customerId: string): Promise<'sent' | 'capped' | 'skipped' | 'failed'> {
  try {
    const cfg = googleConfig();
    const serial = cfg ? await serialOf(customerId) : null;
    const card = serial ? await cardForSerial(serial) : null;
    if (!cfg || !card || !card.business.nearby_message) return 'skipped';
    const id = buildObject(cfg, card.business, card.customer, card.state).id;
    const existing = await api.get(cfg, 'loyaltyObject', id);
    if (!existing) return 'skipped';
    if (notifiesInLastDay(existing.messages) >= NOTIFY_LIMIT_PER_DAY) return 'capped';
    await api.addMessage(cfg, 'loyaltyObject', id, nearbyMessage(card.business));
    return 'sent';
  } catch (e) {
    console.error('[google wallet] nudge failed', e);
    return 'failed';
  }
}
