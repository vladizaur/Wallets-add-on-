'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function GoalForm({ slug, stampsNeeded, rewardText, min, max, textMax }:
  { slug: string; stampsNeeded: number; rewardText: string; min: number; max: number; textMax: number }) {
  const router = useRouter();
  const [n, setN] = useState(String(stampsNeeded));
  const [text, setText] = useState(rewardText);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = Number(n) !== stampsNeeded || text.trim() !== rewardText;
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!confirm(`Every card will change to: ${n} stamps = 1 ${text.trim()}.\nCards that already have ${n} or more can claim it now. Save?`)) return;
    setBusy(true); setNote(null);
    try {
      const res = await fetch(`/dashboard/${slug}/goal`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ stampsNeeded: Number(n), rewardText: text }),
      });
      const j = await res.json();
      if (res.ok) {
        const a = j.result.apple, g = j.result.google;
        setNote({ ok: true, text: `Saved. ${j.result.cards} cards redrawn. Apple: ${a.delivered} of ${a.devices} phones. Google: ${g.patched} cards.` });
        router.refresh();
      } else setNote({ ok: false, text: j.message ?? 'Could not save.' });
    } catch { setNote({ ok: false, text: 'Could not save. Check the connection.' }); }
    setBusy(false);
  }
  return (
    <form className="form" onSubmit={save}>
      <label>Stamps needed ({min} to {max})
        <input type="number" inputMode="numeric" min={min} max={max} step={1} required value={n}
          onChange={(e) => setN(e.target.value)} aria-label="Stamps needed" />
      </label>
      <label>Reward
        <input type="text" required maxLength={textMax} value={text}
          onChange={(e) => setText(e.target.value)} placeholder="free matcha" aria-label="Reward" />
      </label>
      <div className="row"><span className="muted">{text.length}/{textMax}</span>
        <button className="btn primary" disabled={busy || !changed || !text.trim()}>{busy ? 'Saving…' : 'Save reward goal'}</button>
      </div>
      {note && <p className={note.ok ? 'notice' : 'error'} role="status">{note.text}</p>}
    </form>
  );
}
