// npm run golden -- http://localhost:3000
// Runs every golden script in turn against the same live app and fails if any fails.
// run.ts also runs the Google asks (G5, G6 Google half) via google.ts.
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const BASE = process.argv[2] ?? 'http://localhost:3000';
const SCRIPTS = ['run.ts', 'apple-golden.ts', 'dashboard.ts', 'goal.ts', 'kokoro.ts'];

const outcome: [string, boolean][] = [];
for (const s of SCRIPTS) {
  console.log(`\n===== ${s} =====\n`);
  const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', path.join(import.meta.dirname, s), BASE], { stdio: 'inherit' });
  outcome.push([s, r.status === 0]);
}
console.log('\n===== golden =====');
for (const [s, ok] of outcome) console.log(`  ${s}: ${ok ? 'PASS' : 'FAIL'}`);
process.exit(outcome.every(([, ok]) => ok) ? 0 : 1);
