import type { CardState } from '../cardState';
import { pushApple } from './apple/push';
import { notifyGoogle } from './google/notify';

export type CardChange = {
  reason: 'signup' | 'ticket' | 'redemption';
  businessId: string;
  customerId: string;
  serial: string;
  state: CardState;
};

/**
 * Called after every committed change to a card (sign-up, ticket, redemption).
 * Stage 4 (Apple: APNs push to the pass's devices) and stage 5 (Google: PATCH the
 * loyalty object) plug in here. Must never throw into the caller.
 */
export async function notifyCardChanged(change: CardChange): Promise<void> {
  if (process.env.WALLET_NOTIFY_LOG === '1') {
    console.log('[wallet notify]', change.reason, change.serial, JSON.stringify(change.state));
  }

  // ---- Apple Wallet (stage 4): APNs push so phones fetch the new pass ----
  try {
    await pushApple(change);
  } catch (e) {
    console.error('[wallet notify] apple failed', e);
  }
  // ---- end Apple Wallet ----

  // ---- Google Wallet (stage 5): PATCH the loyalty object (notifyGoogle never throws) ----
  try {
    const g = await notifyGoogle(change.customerId);
    if (g.done === 'failed') console.error('[wallet notify] google failed', g.error);
  } catch (e) {
    console.error('[wallet notify] google failed', e);
  }
  // ---- end Google Wallet ----
}
