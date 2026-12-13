import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';

// Renders the design SVGs to PNG in Node (no Python, works on Vercel serverless).
// Bundled fonts (all SIL OFL, licences beside them in assets/fonts): JetBrains Mono
// (OFL.txt) for SNAQ; Fraunces, Urbanist and Josefin Sans for lulu.z (OFL-*.txt).
const FONT_DIR = path.join(process.cwd(), 'lib', 'wallet', 'apple', 'assets', 'fonts');
const FONT_FILES = [
  'JetBrainsMono_400Regular.ttf', 'JetBrainsMono_700Bold.ttf',
  'Fraunces_600_SOFT100_opsz144.ttf',
  'Urbanist_400Regular.ttf', 'Urbanist_600SemiBold.ttf', 'Urbanist_700Bold.ttf',
  'JosefinSans_400Regular.ttf', 'JosefinSans_600SemiBold.ttf',
].map((f) => path.join(FONT_DIR, f));
let checked = false;
function fonts(): string[] {
  if (!checked) {
    for (const f of FONT_FILES) if (!fs.existsSync(f)) throw new Error(`Apple pass font missing: ${f}`);
    checked = true;
  }
  return FONT_FILES;
}

export function svgToPng(svg: string, width: number): Buffer {
  const r = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    font: { fontFiles: fonts(), loadSystemFonts: false, defaultFontFamily: 'JetBrains Mono', monospaceFamily: 'JetBrains Mono' },
  });
  return Buffer.from(r.render().asPng());
}

/** name.png, name@2x.png, name@3x.png from one SVG of base width w. */
export function pngSet(name: string, svg: string, w: number): [string, Buffer][] {
  return [1, 2, 3].map((k) => [`${name}${k === 1 ? '' : `@${k}x`}.png`, svgToPng(svg, w * k)]);
}

const staticCache = new Map<string, [string, Buffer][]>();
/** Logo and icon never change: render once per process. */
export function cachedPngSet(cacheKey: string, name: string, svg: string, w: number): [string, Buffer][] {
  const k = `${cacheKey}:${name}`;
  let v = staticCache.get(k);
  if (!v) { v = pngSet(name, svg, w); staticCache.set(k, v); }
  return v;
}
