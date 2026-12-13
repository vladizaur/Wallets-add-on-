// lulu.z design 2 "Honeydew Kokoro" (design/luluz-brand/STYLE.md, picked 2026-12-13).
// One drawing for every place the card shows: the Apple strip, the Google hero and the
// web card all use kokoroSvg(). Fonts are the free stand-ins bundled in assets/fonts
// (Fraunces SOFT 100 / opsz 144 / 600, Urbanist, Josefin Sans; all SIL OFL).
// Layout copied from design/luluz-brand/src/make_luluz_brand.py strip_2().
import fs from 'node:fs';
import path from 'node:path';
import type { CardState } from '@/lib/cardState';

export const K = { spruce: '#1b5632', celadon: '#8ecb97', tea: '#cefac8', honeydew: '#ebf6ec', rose: '#f3c2bc' };
const W = 375, H = 144;
const TITLE = `font-family="Fraunces 144pt SuperSoft" font-weight="600"`; // the static SOFT 100 / opsz 144 instance names itself so
const BODY = `font-family="Urbanist" font-weight="700"`;
const CTA = `font-family="Josefin Sans" font-weight="400"`;
const MAX_SEALS = 12;

const ASSET_DIR = path.join(process.cwd(), 'lib', 'wallet', 'apple', 'assets', 'luluz');
const uriCache = new Map<string, string>();
/** Brand PNG (shrunk copy of design/luluz-brand/assets) as a data URI for <image>. */
export function brandImage(name: 'mascot-spruce' | 'wordmark-spruce'): string {
  let v = uriCache.get(name);
  if (!v) {
    v = 'data:image/png;base64,' + fs.readFileSync(path.join(ASSET_DIR, `${name}.png`)).toString('base64');
    uriCache.set(name, v);
  }
  return v;
}

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
const f1 = (n: number) => String(Math.round(n * 100) / 100);

/** "free matcha" -> "MATCHA" (the strip says "8 SEALS = 1 MATCHA"); other rewards stay whole. */
export function rewardWord(rewardText: string) {
  return rewardText.replace(/^\s*free\s+/i, '').toUpperCase();
}

/** Paw print like the dot in the LULU.Z wordmark. s = overall size in pt. */
function paw(cx: number, cy: number, s: number, fill: string) {
  const k = s / 20;
  return `<g transform="translate(${f1(cx)} ${f1(cy)}) scale(${f1(k)})" fill="${fill}">` +
    '<ellipse cx="0" cy="4" rx="6.2" ry="5"/>' +
    '<ellipse cx="-7.2" cy="-2.6" rx="2.5" ry="3.2" transform="rotate(-20 -7.2 -2.6)"/>' +
    '<ellipse cx="-2.6" cy="-7" rx="2.5" ry="3.3" transform="rotate(-6 -2.6 -7)"/>' +
    '<ellipse cx="2.6" cy="-7" rx="2.5" ry="3.3" transform="rotate(6 2.6 -7)"/>' +
    '<ellipse cx="7.2" cy="-2.6" rx="2.5" ry="3.2" transform="rotate(20 7.2 -2.6)"/>' +
    '</g>';
}

/** Josefin Sans caps at size s with tracking t: ~0.57 em a glyph (the mockup caption is ~248 pt for 35). */
const ctaWidth = (text: string, size: number, track: number) => text.length * (0.57 * size + track);

/** The seal row: one seal per stamp of the owner's goal (4..12), the last one the rose paw. */
export function sealRow(state: CardState) {
  const n = Math.max(1, Math.min(MAX_SEALS, state.stampsNeeded));
  const filled = Math.min(state.stamps, n);
  const gap = (W - 28) / n;
  const r = Math.min(12.5, gap / 2 - 3);
  const y = 118;
  let out = '';
  for (let i = 0; i < n; i++) {
    const cx = 14 + gap * (i + 0.5);
    if (i === n - 1) {
      // The reward seal: rose with a spruce paw; earned = a spruce ring round it.
      const earned = filled >= n;
      out += `<g class="seal reward${earned ? ' earned' : ''}"><circle cx="${f1(cx)}" cy="${y}" r="${f1(r)}" fill="${K.rose}"` +
        (earned ? ` stroke="${K.spruce}" stroke-width="2"` : '') + '/>' + paw(cx, y + 0.5, r * 1.15, K.spruce) + '</g>';
    } else if (i < filled) {
      out += `<g class="seal filled"><circle cx="${f1(cx)}" cy="${y}" r="${f1(r)}" fill="${K.spruce}"/>` +
        `<circle cx="${f1(cx)}" cy="${y}" r="${f1(r * 0.55)}" fill="${K.celadon}"/></g>`;
    } else {
      out += `<g class="seal empty"><circle cx="${f1(cx)}" cy="${y}" r="${f1(r - 0.5)}" fill="${K.honeydew}" stroke="${K.celadon}" stroke-width="1"/></g>`;
    }
  }
  return out;
}

/** Strip content in the 375x144 frame (no <svg> wrapper). */
function stripBody(state: CardState) {
  const life = String(state.lifetimeItems);
  // 66 pt digits advance ~38 pt (as in the brand script); 4+ digits shrink so the words clear the mascot.
  const size = life.length <= 3 ? 66 : Math.floor((66 * 3) / life.length);
  const wordsX = 16 + life.length * 38 * (size / 66) + 8;
  const n = Math.max(1, Math.min(MAX_SEALS, state.stampsNeeded));
  const reward = rewardWord(state.rewardText);
  // As in the mockup the caption may run a little under the mascot, but stops before its chin
  // (x ~280): a long reward shortens the caption first, then shrinks it.
  const room = 264;
  let cap = state.rewardReady ? `${reward} READY · SHOW THIS CARD` : `MADE WITH CARE · ${n} SEALS = 1 ${reward}`;
  if (ctaWidth(cap, 8.6, 2.2) > room) cap = state.rewardReady ? `${reward} READY` : `${n} SEALS = 1 ${reward}`;
  let capSize = 8.6, track = 2.2;
  while (ctaWidth(cap, capSize, track) > room && capSize > 5) { capSize -= 0.2; track = Math.max(0.8, track - 0.1); }
  return `<rect width="${W}" height="${H}" fill="${K.tea}"/>` +
    `<image href="${brandImage('mascot-spruce')}" x="252" y="6" width="110" height="94" opacity=".95"/>` +
    `<text x="16" y="70" ${TITLE} font-size="${size}" letter-spacing="-1.5" fill="${K.spruce}">${esc(life)}</text>` +
    `<text x="${f1(wordsX)}" y="40" ${BODY} font-size="12.5" fill="${K.spruce}">items from</text>` +
    `<text x="${f1(wordsX)}" y="57" ${BODY} font-size="12.5" fill="${K.spruce}">lulu.z, so far</text>` +
    `<text x="16" y="94" ${CTA} font-size="${f1(capSize)}" letter-spacing="${f1(track)}" fill="${K.spruce}">${esc(cap)}</text>` +
    sealRow(state);
}

/** Apple strip, 375x144 pt. */
export function kokoroStripSvg(state: CardState) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${stripBody(state)}</svg>`;
}

/** Google hero, 1032x336 px: the same strip, centred on a tea-green band. */
export function kokoroHeroSvg(state: CardState) {
  const hw = 1032, hh = 336;
  const vw = (H * hw) / hh; // 442.3 pt wide frame at strip height
  const x0 = -(vw - W) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${hw}" height="${hh}" viewBox="${f1(x0)} 0 ${f1(vw)} ${H}">` +
    `<rect x="${f1(x0)}" width="${f1(vw)}" height="${H}" fill="${K.tea}"/>${stripBody(state)}</svg>`;
}

/** Apple logo: the spruce wordmark, 92x23 pt (paw dot included), in a 98x50 pt image. */
export const KOKORO_LOGO_W = 98;
export function kokoroLogoSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${KOKORO_LOGO_W}" height="50" viewBox="0 0 ${KOKORO_LOGO_W} 50">` +
    `<image href="${brandImage('wordmark-spruce')}" x="3" y="13.5" width="92" height="23"/></svg>`;
}

/** Apple icon (29x29) and Google programme logo: spruce mascot on honeydew (STYLE.md: light ground). */
export function kokoroBadgeSvg(px: number) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 100 100">` +
    `<rect width="100" height="100" fill="${K.honeydew}"/>` +
    `<image href="${brandImage('mascot-spruce')}" x="12" y="17" width="76" height="65"/></svg>`;
}
