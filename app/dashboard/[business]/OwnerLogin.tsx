'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function OwnerLogin({ slug }: { slug: string }) {
  const router = useRouter();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const res = await fetch(`/api/dashboard/${slug}/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin }),
    });
    if (res.ok) router.refresh();
    else { setError((await res.json()).message ?? 'Wrong PIN.'); setPin(''); }
  }
  return (
    <form className="form pin" onSubmit={submit}>
      <label>Owner PIN
        <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} inputMode="numeric"
          type="password" autoComplete="off" maxLength={8} autoFocus aria-label="Owner PIN" />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary" disabled={pin.length < 4}>Open dashboard</button>
    </form>
  );
}
