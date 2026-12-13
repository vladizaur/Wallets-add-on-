import 'server-only';
import { withBusiness } from '@/lib/db';
import { parseGoal } from '@/lib/cardState';
import { pushAppleBroadcast } from '@/lib/wallet/apple/push';
import { notifyGoogle } from '@/lib/wallet/google/notify';

export type GoalResult = {
  stampsNeeded: number;
  rewardText: string;
  cards: number;
  apple: Awaited<ReturnType<typeof pushAppleBroadcast>>;
  google: { patched: number; notSaved: number; failed: number; skipped?: 'not_configured' };
};

export class GoalError extends Error {}

/**
 * Saves the owner's goal on their own business row (RLS: wallet_app + app.business_id),
 * then redraws every card: one Apple push per registered device (the pass tag moves with
 * goal_updated_at, so the device fetches the new strip) and one Google object patch per card.
 */
export async function saveGoal(businessId: string, raw: { stampsNeeded?: unknown; rewardText?: unknown }): Promise<GoalResult> {
  const goal = parseGoal(raw);
  if ('error' in goal) throw new GoalError(goal.error);

  const customers = await withBusiness(businessId, async (db) => {
    const r = await db.query(
      `update businesses set stamps_needed = $2, reward_text = $3, goal_updated_at = now()
       where id = $1 returning id`, [businessId, goal.stampsNeeded, goal.rewardText]);
    if (r.rowCount !== 1) throw new Error('goal update touched no row');
    return (await db.query('select id from customers order by created_at')).rows.map((x) => x.id as string);
  });

  const google: GoalResult['google'] = { patched: 0, notSaved: 0, failed: 0 };
  const one = async (customerId: string) => {
    const g = await notifyGoogle(customerId);
    if (g.done === 'patched') google.patched++;
    else if (g.done === 'failed') google.failed++;
    else if ('why' in g && g.why === 'not_configured') google.skipped = 'not_configured';
    else google.notSaved++;
  };
  const googleAll = (async () => {
    for (let i = 0; i < customers.length; i += 10) await Promise.all(customers.slice(i, i + 10).map(one));
  })();
  const [apple] = await Promise.all([pushAppleBroadcast(businessId), googleAll]);
  return { ...goal, cards: customers.length, apple, google };
}
