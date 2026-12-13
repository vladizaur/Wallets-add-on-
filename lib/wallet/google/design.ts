// What the Google Wallet card holds, built from the chosen designs (design/CHOSEN.md):
// lulu.z = 2 Honeydew Kokoro (design/luluz-brand: honeydew card, the Apple strip drawing as
// the hero), SNAQ = B3 Counter Board (red card, yellow board with counter tiles). Mapping per design/google-luluz-map.png and
// design/set-b/snaq-google.png. Pure functions: no I/O, easy to test.
import type { CardState } from '../../cardState';
import { classId, objectId, type GoogleConfig } from './config';

export type GoogleBusiness = {
  slug: string;
  name: string;
  brand: { bg?: string; fg?: string; accent?: string; logoText?: string; tagline?: string };
  stamps_needed: number;
  reward_text: string;
  stamp_item_label: string;
  latitude: number | null;
  longitude: number | null;
  nearby_message: string | null;
};
export type GoogleCustomer = { name: string; pass_serial: string };

/** Per-brand look. Unknown shops fall back to their brand colours. */
export type GoogleLook = {
  programName: string;
  background: string;   // hexBackgroundColor (Google picks the text colour)
  hero: 'kokoro' | 'hanko' | 'board' | 'dots';
  headers?: { had: string; ticket: string; to_free: string }; // textModulesData headers
};
const LOOKS: Record<string, GoogleLook> = {
  luluz: { programName: 'Matcha seals', background: '#ebf6ec', hero: 'kokoro', // 2 Honeydew Kokoro
    headers: { had: 'ITEMS', ticket: 'TICKET', to_free: 'LEFT' } },
  snaq: { programName: 'SNAQ Points', background: '#C8251D', hero: 'board' },    // B3 red card
};
export const lookFor = (b: GoogleBusiness): GoogleLook =>
  LOOKS[b.slug] ?? { programName: `${cap(b.stamp_item_label)} stamps`, background: b.brand.bg ?? '#333333', hero: 'dots' };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const formatSerial = (s: string) => s.replace(/(.{5})(?=.)/g, '$1-');
const base = (cfg: GoogleConfig) => cfg.appUrl ?? 'http://localhost:3000';

export function nextRewardLine(state: CardState): string {
  return state.rewardReady ? `${cap(state.rewardText)} ready!` : `${state.toReward} more to a ${state.rewardText}`;
}

export function heroUrl(cfg: GoogleConfig, b: GoogleBusiness, s: CardState): string {
  const q = new URLSearchParams({ s: String(s.stamps), n: String(s.stampsNeeded), h: String(s.lifetimeItems), t: String(s.lastTicketItems) });
  // The Kokoro hero also prints the reward; v names the drawing so pictures cached for a
  // year under an older look are never reused.
  if (lookFor(b).hero === 'kokoro') { q.set('r', s.rewardText); q.set('v', 'k2'); }
  return `${base(cfg)}/api/wallet/google/img/hero/${b.slug}?${q}`;
}

export function buildClass(cfg: GoogleConfig, b: GoogleBusiness) {
  const look = lookFor(b);
  const cell = (id: string) => ({ firstValue: { fields: [{ fieldPath: `object.textModulesData['${id}']` }] } });
  return {
    id: classId(cfg, b.slug),
    issuerName: b.name,
    programName: look.programName,
    programLogo: {
      sourceUri: { uri: `${base(cfg)}/api/wallet/google/img/logo/${b.slug}` },
      contentDescription: { defaultValue: { language: 'en', value: `${b.name} logo` } },
    },
    hexBackgroundColor: look.background,
    countryCode: 'RO',
    reviewStatus: 'UNDER_REVIEW',
    multipleDevicesAndHoldersAllowedStatus: 'ONE_USER_ALL_DEVICES',
    // HAD · TICKET · TO FREE in one row near the top, as drawn in the designs.
    classTemplateInfo: {
      cardTemplateOverride: {
        cardRowTemplateInfos: [{ threeItems: { startItem: cell('had'), middleItem: cell('ticket'), endItem: cell('to_free') } }],
      },
    },
    // Nearby: Google shows its own notification within a Google-set radius of these points
    // (the old `locations` field is deprecated and triggers nothing).
    merchantLocations: b.latitude != null && b.longitude != null ? [{ latitude: b.latitude, longitude: b.longitude }] : [],
    // Our nearby line ("Come try a matcha") shown on every card of this shop.
    messages: b.nearby_message
      ? [{ id: 'nearby', header: b.name, body: b.nearby_message, messageType: 'TEXT' }]
      : [],
  };
}

const H = (b: GoogleBusiness) => lookFor(b).headers ?? { had: 'HAD', ticket: 'TICKET', to_free: 'TO FREE' };

export function buildObject(cfg: GoogleConfig, b: GoogleBusiness, c: GoogleCustomer, s: CardState) {
  return {
    id: objectId(cfg, c.pass_serial),
    classId: classId(cfg, b.slug),
    state: 'ACTIVE',
    accountId: c.pass_serial,
    accountName: c.name,
    loyaltyPoints: { label: 'Stamps', balance: { string: `${s.stamps} / ${s.stampsNeeded}` } },
    secondaryLoyaltyPoints: { label: 'Next reward', balance: { string: nextRewardLine(s) } },
    textModulesData: [
      { id: 'had', header: H(b).had, body: String(s.lifetimeItems) },
      { id: 'ticket', header: H(b).ticket, body: String(s.lastTicketItems) },
      { id: 'to_free', header: H(b).to_free, body: String(s.toReward) },
    ],
    barcode: { type: 'QR_CODE', value: c.pass_serial, alternateText: formatSerial(c.pass_serial) },
    heroImage: {
      sourceUri: { uri: heroUrl(cfg, b, s) },
      contentDescription: {
        defaultValue: { language: 'en', value: lookFor(b).hero === 'kokoro'
          ? `${s.lifetimeItems} items from ${b.name} so far. ${Math.min(s.stamps, s.stampsNeeded)} of ${s.stampsNeeded} seals. ${nextRewardLine(s)}.`
          : `${s.stamps} of ${s.stampsNeeded} stamps. ${nextRewardLine(s)}.` },
      },
    },
    linksModuleData: {
      uris: [{ id: 'card', uri: `${base(cfg)}/c/${c.pass_serial}`, description: 'Your card online' }],
    },
  };
}

/** Push message for "free item ready". One per reward: the id carries the reward number. */
export function rewardReadyMessage(s: CardState, now = new Date()) {
  return {
    id: `ready-${s.rewardsRedeemed + 1}-${Math.floor(now.getTime() / 1000)}`,
    header: `${cap(s.rewardText)} ready`,
    body: `You have ${s.stampsNeeded} stamps. Show this card at the counter for your ${s.rewardText}.`,
    messageType: 'TEXT_AND_NOTIFY',
    displayInterval: { start: { date: now.toISOString() } },
  };
}

export function nearbyMessage(b: GoogleBusiness, now = new Date()) {
  return {
    id: `nearby-${Math.floor(now.getTime() / 1000)}`,
    header: b.name,
    body: b.nearby_message ?? `Come by ${b.name}`,
    messageType: 'TEXT_AND_NOTIFY',
    displayInterval: { start: { date: now.toISOString() } },
  };
}

/** Google allows at most 3 notifying messages per pass per 24 h. Our ids end in the send time. */
export const NOTIFY_LIMIT_PER_DAY = 3;
export function notifiesInLastDay(messages: { id?: string; messageType?: string }[] | undefined, now = new Date()): number {
  const since = now.getTime() / 1000 - 86400;
  return (messages ?? []).filter((m) => {
    if (m.messageType !== 'TEXT_AND_NOTIFY') return false;
    const t = Number(m.id?.split('-').pop());
    return Number.isFinite(t) && t > since;
  }).length;
}
