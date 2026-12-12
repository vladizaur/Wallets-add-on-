import type { CardState } from '../cardState';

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
  try {
    if (process.env.WALLET_NOTIFY_LOG === '1') {
      console.log('[wallet notify]', change.reason, change.serial, JSON.stringify(change.state));
    }
    // Stage 4: await pushApple(change)
    // Stage 5: await updateGoogle(change)
  } catch (e) {
    console.error('[wallet notify] failed', e);
  }
}
