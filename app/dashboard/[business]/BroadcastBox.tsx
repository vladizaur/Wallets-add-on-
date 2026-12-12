'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function BroadcastBox({ slug, max, left }: { slug: string; max: number; left: number }) {
  const router = useRouter();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!confirm(`Send this to every card?\n\n${text}`)) return;
    setBusy(true); setNote(null);
    try {
      const res = await fetch(`/api/dashboard/${slug}/broadcast`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: text }),
      });
      const j = await res.json();
      if (res.ok) {
        const a = j.result.apple, g = j.result.google;
        setNote({ ok: true, text: `Sent. Apple: ${a.delivered} of ${a.devices} phones. Google: ${g.notified} pinged, ${g.quiet} on card only.` });
        setText('');
        router.refresh();
      } else setNote({ ok: false, text: j.message ?? 'Could not send.' });
    } catch { setNote({ ok: false, text: 'Could not send. Check the connection.' }); }
    setBusy(false);
  }
  return (
    <form className="form" onSubmit={send}>
      <label>Message
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={max} rows={3}
          placeholder="New flavour today: strawberry matcha" aria-label="Message to all cards" />
      </label>
      <div className="row"><span className="muted">{text.length}/{max} · {left} left today</span>
        <button className="btn primary" disabled={busy || !text.trim() || left === 0}>{busy ? 'Sending…' : 'Send to all cards'}</button>
      </div>
      {note && <p className={note.ok ? 'notice' : 'error'} role="status">{note.text}</p>}
    </form>
  );
}
