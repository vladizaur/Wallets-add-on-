// The two chosen Apple Wallet designs (design/CHOSEN.md):
//   lulu.z = 2 "Honeydew Kokoro" (design/luluz-brand)   SNAQ Bar = B3 "Counter Board"
// Each design gives pass colours, the text fields, and SVGs for the strip,
// logo and icon. The strip is redrawn for every card state (stamps can only be
// drawn into an image in Apple Wallet), so the same numbers are ALSO put in real
// text fields for screen readers.
import type { CardState } from '@/lib/cardState';
import { K, kokoroStripSvg, kokoroLogoSvg, kokoroBadgeSvg, KOKORO_LOGO_W } from './kokoro.ts';

export type PassField = {
  key: string; label?: string; value: string | number;
  changeMessage?: string; textAlignment?: string; attributedValue?: string;
};
export type DesignInput = {
  businessName: string;
  state: CardState;
  serial: string;        // raw serial
  serialLabel: string;   // formatted, e.g. ABCDE-12345
  customerName: string;
  cardUrl: string;
};
export type Design = {
  id: string;
  colors: { background: string; foreground: string; label: string };
  logoText?: string; // omitted when the logo image already carries the name
  description: string;
  fields(i: DesignInput): {
    headerFields: PassField[]; primaryFields: PassField[]; secondaryFields: PassField[];
    auxiliaryFields: PassField[]; backFields: PassField[];
  };
  stripSvg(i: DesignInput): string;
  logoSvg(): string; // 50 pt high, logoWidth pt wide (default 50)
  logoWidth?: number;
  altText?(i: DesignInput): string; // barcode caption; default the card number
  iconSvg(): string; // 29x29 viewBox
};

export const STRIP_W = 375;
export const STRIP_H = 144;
const FONT = `font-family="JetBrains Mono"`;

export function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
/** The owner picks 4..12 stamps (lib/cardState.ts GOAL_MIN/GOAL_MAX); strips draw up to 12. */
const STRIP_MAX_SEALS = 12;
const seals = (needed: number) => Math.max(1, Math.min(STRIP_MAX_SEALS, needed));
const REWARD = (s: CardState) => s.rewardText.toUpperCase();
/** Back of the pass: plain sentences, read in full by VoiceOver. */
function backFields(i: DesignInput, itemWord: string, itemsWord: string): PassField[] {
  const s = i.state;
  return [
    { key: 'backNumbers', label: 'Your card in words',
      value: `${s.lifetimeItems} ${plural(s.lifetimeItems, 'item', 'items')} had in total. ` +
        `${s.lastTicketItems} on your last ticket. ` +
        (s.rewardReady
          ? `Your ${s.rewardText} is ready: show this card at the counter.`
          : `${s.toReward} more ${plural(s.toReward, itemWord, itemsWord)} to a ${s.rewardText}.`) },
    { key: 'backStamps', label: 'Stamps', value: `${Math.min(s.stamps, s.stampsNeeded)} of ${s.stampsNeeded}` },
    { key: 'backRule', label: 'How it works', value: `Every ${itemWord} gives one stamp. ${s.stampsNeeded} stamps = 1 ${s.rewardText}.` },
    { key: 'backCard', label: 'Card number', value: i.serialLabel },
    { key: 'backName', label: 'Name', value: i.customerName },
    { key: 'backLink', label: 'Your card on the web', value: i.cardUrl },
  ];
}

// ---------------------------------------------------------------- lulu.z 2 Honeydew Kokoro
// design/luluz-brand/STYLE.md + luluz-brand-2-*.png. Drawing lives in kokoro.ts so the
// Google hero and the web card use the very same picture.
const luluz: Design = {
  id: 'luluz-2-honeydew-kokoro',
  colors: { background: rgb(K.honeydew), foreground: rgb(K.spruce), label: rgb(K.spruce) },
  // No logoText: the wordmark image is the logo (STYLE.md: the logo slot carries the name).
  description: 'lulu.z matcha card',
  fields(i) {
    const s = i.state;
    const n = seals(s.stampsNeeded);
    return {
      headerFields: [
        { key: 'ticket', label: 'TICKET', value: s.lastTicketItems },
        { key: 'toReward', label: 'LEFT', value: s.toReward },
      ],
      primaryFields: [],
      secondaryFields: [
        { key: 'had', label: 'ITEMS FROM LULU.Z', value: s.lifetimeItems, changeMessage: 'Items had: %@' },
        {
          key: 'stamps',
          label: s.rewardReady ? `${REWARD(s)} READY` : `${s.toReward} MORE TO A ${REWARD(s)}`,
          value: s.rewardReady ? 'Show this at the counter' : `${Math.min(s.stamps, n)} of ${n} seals`,
          textAlignment: 'PKTextAlignmentRight',
          changeMessage: 'lulu.z: %@',
        },
      ],
      auxiliaryFields: [],
      backFields: backFields(i, 'matcha', 'matchas'),
    };
  },
  stripSvg(i) { return kokoroStripSvg(i.state); },
  logoWidth: KOKORO_LOGO_W,
  logoSvg() { return kokoroLogoSvg(); },
  iconSvg() { return kokoroBadgeSvg(29); },
  altText(i) { return `Scan at the counter · ${i.serialLabel}`; },
};

// ---------------------------------------------------------------- SNAQ B3
const S = { red: '#E53E2F', yellow: '#FFD23F', dot: '#E9B526', black: '#141414', pale: '#FFD6AA', white: '#FFFFFF' };

function tile(x: number, fill: string, numFill: string, labelFill: string, num: number | string, label: string) {
  return `<rect x="${x}" y="16" width="76" height="66" rx="6" fill="${fill}"/>` +
    `<text x="${x + 38}" y="55" ${FONT} font-weight="700" font-size="30" fill="${numFill}" text-anchor="middle">${esc(String(num))}</text>` +
    `<text x="${x + 38}" y="73" ${FONT} font-weight="700" font-size="7.5" fill="${labelFill}" text-anchor="middle">${esc(label)}</text>`;
}

const snaq: Design = {
  id: 'snaq-b3-counter-board',
  colors: { background: rgb(S.red), foreground: rgb(S.white), label: rgb(S.pale) },
  logoText: 'SNAQ BAR',
  description: 'SNAQ Bar burger card',
  fields(i) {
    const s = i.state;
    return {
      headerFields: [{ key: 'tagline', label: 'BURGERS', value: '& SNAQS' }],
      primaryFields: [],
      secondaryFields: [{
        key: 'stamps',
        label: 'NEXT REWARD',
        value: s.rewardReady ? `${REWARD(s)} READY` : `${s.toReward} MORE TO A ${REWARD(s)}`,
        changeMessage: 'SNAQ Bar: %@',
      }],
      auxiliaryFields: [{ key: 'member', label: 'MEMBER', value: `#${i.serial.slice(-4)}`, textAlignment: 'PKTextAlignmentRight' }],
      // The strip tiles are pixels; these three are the same numbers as text.
      backFields: [
        { key: 'had', label: 'Had in total', value: s.lifetimeItems, changeMessage: 'Items had: %@' },
        { key: 'ticket', label: 'This ticket', value: s.lastTicketItems },
        { key: 'toReward', label: 'To your free burger', value: s.toReward },
        ...backFields(i, 'burger', 'burgers'),
      ],
    };
  },
  stripSvg(i) {
    const s = i.state;
    const n = seals(s.stampsNeeded);
    const filled = Math.min(s.stamps, n);
    const cell = (STRIP_W - 24) / n; // 12 stamps: 29 px cells for 26 px stamps
    let stamps = '';
    for (let k = 0; k < n; k++) {
      const cx = (12 + cell * (k + 0.5)).toFixed(1);
      stamps += k < filled
        ? `<circle cx="${cx}" cy="121" r="13" fill="${S.black}"/><text x="${cx}" y="126" ${FONT} font-weight="700" font-size="14" fill="${S.yellow}" text-anchor="middle">S</text>`
        : `<circle cx="${cx}" cy="121" r="12.5" fill="none" stroke="${S.pale}" stroke-width="1.5" stroke-dasharray="3 3"/>`;
    }
    const burger =
      `<circle cx="314" cy="49" r="33" fill="${S.black}"/>` +
      `<path d="M292 46 C292 31 336 31 336 46 Z" fill="#F2A33A"/>` +
      `<circle cx="305" cy="39" r="1.3" fill="#FFF1C9"/><circle cx="315" cy="36" r="1.3" fill="#FFF1C9"/><circle cx="324" cy="40" r="1.3" fill="#FFF1C9"/>` +
      `<path d="M290 49 Q295 45 300 49 T310 49 T320 49 T330 49 T338 49 L338 52 L290 52 Z" fill="#5BB54A"/>` +
      `<rect x="291" y="52" width="46" height="7" rx="3.5" fill="#7A3B1E"/>` +
      `<path d="M292 61 L336 61 C336 67 292 67 292 61 Z" fill="#F2A33A"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${STRIP_W}" height="${STRIP_H}" viewBox="0 0 ${STRIP_W} ${STRIP_H}">` +
      `<defs><pattern id="dots" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1.1" fill="${S.dot}"/></pattern></defs>` +
      `<rect width="${STRIP_W}" height="${STRIP_H}" fill="${S.red}"/>` +
      `<rect x="8" y="8" width="${STRIP_W - 16}" height="82" rx="8" fill="${S.yellow}"/>` +
      `<rect x="8" y="8" width="${STRIP_W - 16}" height="82" rx="8" fill="url(#dots)"/>` +
      tile(16, S.black, S.yellow, S.pale, s.lifetimeItems, 'HAD IN TOTAL') +
      tile(98, S.black, S.white, S.pale, s.lastTicketItems, 'THIS TICKET') +
      tile(180, S.red, S.white, S.white, s.rewardReady ? '0' : s.toReward, s.rewardReady ? 'BONUS READY' : 'TO BONUS') +
      burger +
      `<line x1="12" y1="99" x2="${STRIP_W - 12}" y2="99" stroke="${S.pale}" stroke-opacity="0.6"/>` +
      stamps + `</svg>`;
  },
  logoSvg() {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50" viewBox="0 0 50 50">` +
      `<circle cx="25" cy="25" r="22" fill="${S.yellow}"/>` +
      `<text x="25" y="31" ${FONT} font-weight="700" font-size="17" fill="${S.black}" text-anchor="middle">SQ</text></svg>`;
  },
  iconSvg() {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="29" height="29" viewBox="0 0 50 50">` +
      `<rect width="50" height="50" fill="${S.red}"/><circle cx="25" cy="25" r="20" fill="${S.yellow}"/>` +
      `<text x="25" y="31" ${FONT} font-weight="700" font-size="16" fill="${S.black}" text-anchor="middle">SQ</text></svg>`;
  },
};

export function designFor(slug: string): Design {
  return slug === 'snaq' ? snaq : luluz;
}
