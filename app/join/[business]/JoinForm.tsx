'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function JoinForm({ slug, businessName }: { slug: string; businessName: string }) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    const res = await fetch(`/api/join/${slug}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: f.get('name'), email: f.get('email'), consent: f.get('consent') === 'on' }),
    });
    const data = await res.json();
    if (!res.ok) { setError(data.message ?? 'Could not sign up.'); setBusy(false); return; }
    router.push(`/c/${data.serial}`);
  }

  return (
    <form className="form" onSubmit={submit}>
      <label>Your name<input name="name" autoComplete="name" required maxLength={80} /></label>
      <label>Email<input name="email" type="email" autoComplete="email" required /></label>
      <label className="check">
        <input name="consent" type="checkbox" required />
        <span>I agree that {businessName} keeps my name, email and what I buy for this stamp card, and may update the card in my wallet. I can ask for it to be deleted at any time.</span>
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary" disabled={busy}>{busy ? 'Making your card…' : 'Get my card'}</button>
    </form>
  );
}
