// Tiny .env.local reader (no dependency). Real env vars win.
import fs from 'node:fs';
import path from 'node:path';
export function loadEnv(file = path.join(import.meta.dirname, '..', '.env.local')) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
  }
}
