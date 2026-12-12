// The Google card's pictures. Hero = the stamp row (1032x336, Google's hero size),
// re-drawn for each stamp count; logo = 660x660 round mark.
import { Canvas, hex, textWidth, type RGB } from './png';
import type { GoogleLook } from './design';

const W = 1032, H = 336;

function grid(n: number, top: number) {
  const cols = Math.min(n, 10), rows = Math.ceil(n / cols), gap = 16;
  const size = Math.floor(Math.min((W - 72 - (cols - 1) * gap) / cols, (H - top - 28 - (rows - 1) * gap) / rows));
  const x0 = Math.round((W - (cols * size + (cols - 1) * gap)) / 2);
  return Array.from({ length: n }, (_, k) => ({
    x: x0 + (k % cols) * (size + gap),
    y: top + Math.floor(k / cols) * (size + gap),
    size,
  }));
}

export function heroPng(kind: GoogleLook['hero'], stamps: number, needed: number, bg = '#333333', fg = '#FFFFFF'): Buffer {
  const n = Math.max(1, Math.min(50, needed));
  const s = Math.max(0, Math.min(n, stamps));
  const label = `${s} / ${n}`;
  if (kind === 'hanko') {
    // A3 Hanko Seals: washi paper, numbered boxes, red round seals.
    const ink = hex('#2B2B2B'), red = hex('#C8251D'), paper = hex('#F4EEDF');
    const c = new Canvas(W, H, paper);
    c.text(label, 36, 36, 7, ink);
    for (const [k, b] of grid(n, 120).entries()) {
      c.frame(b.x, b.y, b.size, b.size, 3, ink);
      const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
      if (k < s) {
        c.circle(cx, cy, b.size * 0.4, red);
        c.circle(cx, cy, b.size * 0.33, paper, b.size * 0.3);
      } else {
        const d = String(k + 1), sc = Math.max(2, Math.floor(b.size / 24));
        c.text(d, Math.round(cx - textWidth(d, sc) / 2), Math.round(cy - 3.5 * sc), sc, hex('#B9B2A3'));
      }
    }
    return c.png();
  }
  if (kind === 'board') {
    // B3 Counter Board: red card, yellow board, dark counter tiles.
    const red = hex('#C8251D'), yellow = hex('#F2C230'), dark = hex('#1B1B1B');
    const c = new Canvas(W, H, red);
    c.rect(20, 20, W - 40, H - 40, yellow);
    c.frame(20, 20, W - 40, H - 40, 6, dark);
    c.text(label, 48, 44, 7, dark);
    for (const [k, b] of grid(n, 124).entries()) {
      const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
      if (k < s) {
        c.circle(cx, cy, b.size * 0.46, dark);
        c.circle(cx, cy, b.size * 0.16, yellow);
      } else {
        c.circle(cx, cy, b.size * 0.46, dark, b.size * 0.4);
      }
    }
    return c.png();
  }
  const back = hex(bg), front = hex(fg);
  const c = new Canvas(W, H, back);
  c.text(label, 36, 36, 7, front);
  for (const [k, b] of grid(n, 120).entries())
    c.circle(b.x + b.size / 2, b.y + b.size / 2, b.size * 0.42, front, k < s ? 0 : b.size * 0.36);
  return c.png();
}

export function logoPng(slug: string, letter: string, bg = '#333333', fg = '#FFFFFF'): Buffer {
  const S = 660;
  const [back, ring, ink]: [RGB, RGB, RGB] =
    slug === 'luluz' ? [hex('#F4EEDF'), hex('#C8251D'), hex('#C8251D')]
    : slug === 'snaq' ? [hex('#C8251D'), hex('#F2C230'), hex('#F2C230')]
    : [hex(bg), hex(fg), hex(fg)];
  const c = new Canvas(S, S, back);
  c.circle(S / 2, S / 2, 280, ring, 250);
  const ch = letter.toUpperCase().slice(0, 1) || '?', sc = 40;
  c.text(ch, Math.round(S / 2 - textWidth(ch, sc) / 2), Math.round(S / 2 - 3.5 * sc), sc, ink);
  return c.png();
}
