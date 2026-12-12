// Sets the real staff and owner PINs from env, and turns off the dev PINs.
// For every business slug, reads (all optional, at least one needed):
//   <SLUG>_STAFF_PIN   e.g. LULUZ_STAFF_PIN, SNAQ_STAFF_PIN   (scanner)
//   <SLUG>_OWNER_PIN   e.g. LULUZ_OWNER_PIN, SNAQ_OWNER_PIN   (dashboard + scanner)
// PINs: 6-8 digits, not one repeated digit, not a run like 123456, not a dev PIN.
// Writes rows named "Staff" / "Owner" (bcrypt hash only), deactivates "Dev staff" /
// "Dev owner" of that business. Prints no PIN. Safe to run again (rotates PINs).
// Usage: DATABASE_URL=... LULUZ_STAFF_PIN=... node supabase/set-pins.mjs
import pg from 'pg';
import { loadEnv } from './env.mjs';
import { pgConfig } from './pg-config.mjs';

const DEV = new Set(['111111', '222222', '333333', '444444']);
function weak(pin) {
  if (!/^\d{6,8}$/.test(pin)) return 'must be 6 to 8 digits';
  if (DEV.has(pin)) return 'is a dev PIN';
  if (/^(\d)\1+$/.test(pin)) return 'is one repeated digit';
  const d = [...pin].map(Number);
  const step = d[1] - d[0];
  if (Math.abs(step) === 1 && d.every((x, i) => i === 0 || x - d[i - 1] === step)) return 'is a run of digits';
  return null;
}

export async function setPins(url, env = process.env) {
  const client = new pg.Client(pgConfig(url));
  await client.connect();
  const done = [];
  try {
    const { rows: businesses } = await client.query('select id, slug from businesses order by slug');
    const plan = [];
    for (const b of businesses) {
      for (const role of ['staff', 'owner']) {
        const name = `${b.slug.toUpperCase().replace(/[^A-Z0-9]/g, '_')}_${role.toUpperCase()}_PIN`;
        const pin = env[name];
        if (pin === undefined || pin === '') continue;
        const why = weak(pin);
        if (why) throw new Error(`${name} ${why}`);
        plan.push({ b, role, name, pin });
      }
    }
    if (!plan.length) throw new Error('no PINs given: set e.g. LULUZ_STAFF_PIN and LULUZ_OWNER_PIN');
    const pins = plan.map((p) => p.pin);
    if (new Set(pins).size !== pins.length) throw new Error('every PIN must be different');
    await client.query('begin');
    for (const { b, role, name, pin } of plan) {
      const label = role === 'owner' ? 'Owner' : 'Staff';
      const upd = await client.query(
        `update staff set pin_hash = crypt($3, gen_salt('bf')), active = true
         where business_id = $1 and name = $2 and role = $4`, [b.id, label, pin, role]);
      if (upd.rowCount === 0) {
        await client.query(
          `insert into staff (business_id, name, pin_hash, role) values ($1, $2, crypt($3, gen_salt('bf')), $4)`,
          [b.id, label, pin, role]);
      }
      await client.query(`update staff set active = false where business_id = $1 and name in ('Dev staff', 'Dev owner')`, [b.id]);
      done.push(`${b.slug} ${role} PIN set (${name})`);
    }
    await client.query('commit');
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    await client.end();
  }
  return done;
}

if (process.argv[1] === import.meta.filename) {
  loadEnv();
  try {
    for (const line of await setPins(process.env.DATABASE_URL)) console.log(line);
    console.log('dev PINs turned off for those businesses');
  } catch (e) {
    console.error('set-pins failed:', e.message);
    process.exit(1);
  }
}
