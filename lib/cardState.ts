import type { Db } from './db';

/** The numbers the web card, the Apple pass and the Google object all show. */
export type CardState = {
  lifetimeItems: number;   // every item ever bought from this business
  lastTicketItems: number; // all items on the most recent ticket
  stamps: number;          // stamp-counting items since the last redemption
  stampsNeeded: number;
  toReward: number;        // how many more stamps to the reward (0 when ready)
  rewardReady: boolean;
  rewardText: string;      // e.g. 'free matcha'
  stampItemLabel: string;  // e.g. 'matcha'
  rewardsRedeemed: number;
  lastTicketAt: string | null;
};

export type CardFacts = {
  lifetimeItems: number;
  lastTicketItems: number;
  stampsSinceRedemption: number;
  stampsNeeded: number;
  rewardText: string;
  stampItemLabel: string;
  rewardsRedeemed: number;
  lastTicketAt: string | null;
};

/** Pure rule: raw facts -> card numbers. */
export function computeCardState(f: CardFacts): CardState {
  const stamps = Math.max(0, f.stampsSinceRedemption);
  return {
    lifetimeItems: f.lifetimeItems,
    lastTicketItems: f.lastTicketItems,
    stamps,
    stampsNeeded: f.stampsNeeded,
    toReward: Math.max(0, f.stampsNeeded - stamps),
    rewardReady: stamps >= f.stampsNeeded,
    rewardText: f.rewardText,
    stampItemLabel: f.stampItemLabel,
    rewardsRedeemed: f.rewardsRedeemed,
    lastTicketAt: f.lastTicketAt,
  };
}

/**
 * The one place card numbers come from. Call inside withBusiness(); RLS limits it
 * to that business. Stamps are derived (counting items on tickets after the last
 * redemption), so a redemption sets stamps to 0 while lifetime keeps counting.
 */
export async function getCardState(db: Db, customerId: string): Promise<CardState> {
  const { rows } = await db.query(
    `with c as (
       select c.id, b.stamps_needed, b.reward_text, b.stamp_item_label
       from customers c join businesses b on b.id = c.business_id
       where c.id = $1
     ),
     last_red as (
       select max(created_at) as at, count(*)::int as n from redemptions where customer_id = $1
     ),
     last_ticket as (
       select id, created_at from tickets where customer_id = $1
       order by created_at desc, id desc limit 1
     )
     select c.stamps_needed, c.reward_text, c.stamp_item_label,
       (select coalesce(sum(i.qty), 0)::int from ticket_items i join tickets t on t.id = i.ticket_id
          where t.customer_id = $1) as lifetime_items,
       (select coalesce(sum(i.qty), 0)::int from ticket_items i
          where i.ticket_id = (select id from last_ticket)) as last_ticket_items,
       (select coalesce(sum(i.qty), 0)::int from ticket_items i join tickets t on t.id = i.ticket_id
          where t.customer_id = $1 and i.counts_for_stamp
            and t.created_at > coalesce((select at from last_red), '-infinity')) as stamps,
       (select n from last_red) as rewards_redeemed,
       (select created_at from last_ticket) as last_ticket_at
     from c`,
    [customerId],
  );
  if (!rows[0]) throw new Error('customer not found');
  const r = rows[0];
  return computeCardState({
    lifetimeItems: r.lifetime_items,
    lastTicketItems: r.last_ticket_items,
    stampsSinceRedemption: r.stamps,
    stampsNeeded: r.stamps_needed,
    rewardText: r.reward_text,
    stampItemLabel: r.stamp_item_label,
    rewardsRedeemed: r.rewards_redeemed,
    lastTicketAt: r.last_ticket_at ? new Date(r.last_ticket_at).toISOString() : null,
  });
}
