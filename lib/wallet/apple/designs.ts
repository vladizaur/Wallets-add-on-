// The two chosen Apple Wallet designs (design/CHOSEN.md):
//   Luluz = A3 "Hanko Seals"   SNAQ Bar = B3 "Counter Board"
// Each design gives pass colours, the text fields, and SVGs for the strip,
// logo and icon. The strip is redrawn for every card state (stamps can only be
// drawn into an image in Apple Wallet), so the same numbers are ALSO put in real
// text fields for screen readers.
import type { CardState } from '@/lib/cardState';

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
  logoText: string;
  description: string;
  fields(i: DesignInput): {
    headerFields: PassField[]; primaryFields: PassField[]; secondaryFields: PassField[];
    auxiliaryFields: PassField[]; backFields: PassField[];
  };
  stripSvg(i: DesignInput): string;
  logoSvg(): string; // 50x50 viewBox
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
/** JetBrains Mono: every glyph advances 0.6 em. Largest size <= max that fits `width`. */
function fitFont(text: string, width: number, max: number) {
  return Math.min(max, Math.floor((width / (0.6 * Math.max(1, text.length))) * 10) / 10);
}

function lastVisit(state: CardState) {
  if (!state.lastTicketAt) return 'New card';
  return new Date(state.lastTicketAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/Bucharest' });
}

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

// ---------------------------------------------------------------- Luluz A3
const L = { bg: '#E6EDDC', ink: '#1F2E1C', red: '#C8483A', paper: '#EEF3E6', seal: '#F6EFE6' };

const luluz: Design = {
  id: 'luluz-a3-hanko-seals',
  colors: { background: rgb(L.bg), foreground: rgb(L.ink), label: rgb(L.red) },
  logoText: 'LULUZ',
  description: 'Luluz matcha card',
  fields(i) {
    const s = i.state;
    return {
      headerFields: [
        { key: 'had', label: 'HAD', value: s.lifetimeItems, changeMessage: 'Items had: %@' },
        { key: 'ticket', label: 'TICKET', value: s.lastTicketItems },
        { key: 'toReward', label: 'TO FREE', value: s.toReward },
      ],
      primaryFields: [],
      secondaryFields: [{
        key: 'stamps',
        label: s.rewardReady ? `${REWARD(s)} READY` : `${s.toReward} MORE TO A ${REWARD(s)}`,
        value: s.rewardReady ? 'Show this at the counter' : `${s.stamps} ${plural(s.stamps, 'seal', 'seals')} so far`,
        changeMessage: 'Luluz: %@',
      }],
      auxiliaryFields: [{ key: 'lastVisit', label: 'LAST VISIT', value: lastVisit(s), textAlignment: 'PKTextAlignmentRight' }],
      backFields: backFields(i, 'matcha', 'matchas'),
    };
  },
  stripSvg(i) {
    const s = i.state;
    const n = seals(s.stampsNeeded);
    const filled = Math.min(s.stamps, n);
    const x0 = 12, w = STRIP_W - 24, gap = 4;
    const cell = (w - gap * (n - 1)) / n;
    // The seal is 15 px at up to 10 boxes and shrinks with the box after that (12 boxes: ~11 px).
    const r = Math.min(15, cell / 2 - 1.5);
    const ring = r - 3, lz = Math.round((11 * r) / 15 * 10) / 10;
    let boxes = '';
    for (let k = 0; k < n; k++) {
      const x = x0 + k * (cell + gap);
      const cx = x + cell / 2, cy = 62;
      boxes += `<rect x="${x.toFixed(1)}" y="32" width="${cell.toFixed(1)}" height="58" rx="3" fill="${L.paper}" stroke="${L.ink}" stroke-opacity="0.45" stroke-width="1"/>`;
      boxes += `<text x="${(x + 4).toFixed(1)}" y="43" ${FONT} font-size="8" fill="${L.ink}" fill-opacity="0.6">${String(k + 1).padStart(2, '0')}</text>`;
      if (k < filled) {
        const rot = ((k * 37) % 17) - 8; // fixed, hand-stamped tilt
        boxes += `<g transform="rotate(${rot} ${cx.toFixed(1)} ${cy})">` +
          `<circle cx="${cx.toFixed(1)}" cy="${cy}" r="${r.toFixed(1)}" fill="${L.red}"/>` +
          `<circle cx="${cx.toFixed(1)}" cy="${cy}" r="${ring.toFixed(1)}" fill="none" stroke="${L.seal}" stroke-opacity="0.55" stroke-width="1"/>` +
          `<text x="${cx.toFixed(1)}" y="${(cy + lz * 0.36).toFixed(1)}" ${FONT} font-weight="700" font-size="${lz}" fill="${L.seal}" text-anchor="middle">Lz</text></g>`;
      }
    }
    let lines = '';
    for (let y = 104; y <= 142; y += 9) lines += `<line x1="0" y1="${y}" x2="${STRIP_W}" y2="${y}" stroke="${L.ink}" stroke-opacity="0.07"/>`;
    // The foot shares its line with the "filled/n" counter on the right: shrink to fit, never clip.
    const counter = `${filled}/${n}`;
    const room = w - 0.6 * 11 * counter.length - 10;
    let footText = s.rewardReady ? `${REWARD(s)} READY · SHOW AT COUNTER` : `${n} SEALS = ${REWARD(s)}`;
    if (s.rewardReady && fitFont(footText, room, 11) < 8) footText = `${REWARD(s)} READY`;
    const footSize = fitFont(footText, room, 11);
    const foot = `<text x="12" y="122" ${FONT} font-weight="700" font-size="${footSize}" fill="${s.rewardReady ? L.red : L.ink}">${esc(footText)}</text>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${STRIP_W}" height="${STRIP_H}" viewBox="0 0 ${STRIP_W} ${STRIP_H}">` +
      `<rect width="${STRIP_W}" height="${STRIP_H}" fill="${L.bg}"/>${lines}` +
      `<text x="12" y="17" ${FONT} font-size="9" letter-spacing="1" fill="${L.ink}" fill-opacity="0.75">LULUZ · PIATA AMZEI · MATCHA CARD</text>` +
      `<line x1="12" y1="24" x2="${STRIP_W - 12}" y2="24" stroke="${L.red}" stroke-width="1" stroke-dasharray="3 3"/>` +
      boxes + foot +
      `<text x="${STRIP_W - 12}" y="122" ${FONT} font-weight="700" font-size="11" fill="${L.red}" text-anchor="end">${counter}</text>` +
      `</svg>`;
  },
  logoSvg() {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50" viewBox="0 0 50 50">` +
      `<rect x="3" y="3" width="44" height="44" rx="10" fill="${L.ink}"/>` +
      `<path d="M15 35 C15 22 24 14 37 13 C37 27 29 35 15 35 Z" fill="#CFE3B4"/>` +
      `<path d="M15 35 C21 28 27 23 33 18" stroke="${L.ink}" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>`;
  },
  iconSvg() {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="29" height="29" viewBox="0 0 50 50">` +
      `<rect width="50" height="50" fill="${L.ink}"/>` +
      `<path d="M13 37 C13 22 23 13 38 12 C38 28 29 37 13 37 Z" fill="#CFE3B4"/></svg>`;
  },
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
