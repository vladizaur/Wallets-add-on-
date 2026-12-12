import type { CSSProperties } from 'react';
import type { Brand } from '@/lib/card';
export function brandStyle(brand: Brand): CSSProperties {
  return {
    ['--bg' as string]: brand.bg ?? '#f4f4f4',
    ['--fg' as string]: brand.fg ?? '#111',
    ['--accent' as string]: brand.accent ?? '#333',
  };
}
