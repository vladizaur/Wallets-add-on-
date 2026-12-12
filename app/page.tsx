import Link from 'next/link';
import { pool } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const { rows } = await pool.query('select slug, name from businesses order by name');
  return (
    <main className="page narrow">
      <h1>Stamp cards</h1>
      <ul className="links">
        {rows.map((b) => (
          <li key={b.slug}>
            <strong>{b.name}</strong> · <Link href={`/join/${b.slug}`}>sign-up page</Link> ·{' '}
            <Link href={`/staff/${b.slug}`}>staff scanner</Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
