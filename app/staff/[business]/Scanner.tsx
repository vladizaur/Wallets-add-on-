'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { CardState } from '@/lib/cardState';
import type { Product } from '@/lib/card';

type Loaded = { customer: { name: string; serial: string }; state: CardState };
type Detector = { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> };

export function Scanner({ slug, products, stampLabel }: { slug: string; products: Product[]; stampLabel: string }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [card, setCard] = useState<Loaded | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [camera, setCamera] = useState(false);

  const api = useCallback(async (path: string, init?: RequestInit) => {
    const res = await fetch(`/api/staff/${slug}/${path}`, { ...init, headers: { 'content-type': 'application/json' } });
    const data = await res.json();
    if (res.status === 401) router.refresh();
    return { ok: res.ok, data };
  }, [slug, router]);

  const lookup = useCallback(async (raw: string) => {
    const c = raw.trim();
    if (!c) return;
    setBusy(true); setMsg(null);
    const { ok, data } = await api(`lookup?code=${encodeURIComponent(c)}`);
    setBusy(false);
    if (!ok) { setMsg({ kind: 'error', text: data.message }); return; }
    setCard(data); setQty({}); setCode(data.customer.serial);
  }, [api]);

  async function save() {
    if (!card) return;
    const items = Object.entries(qty).filter(([, n]) => n > 0).map(([productId, n]) => ({ productId, qty: n }));
    setBusy(true); setMsg(null);
    const { ok, data } = await api('ticket', { method: 'POST', body: JSON.stringify({ code: card.customer.serial, items }) });
    setBusy(false);
    if (!ok) { setMsg({ kind: 'error', text: data.message }); return; }
    const n = items.reduce((a, i) => a + i.qty, 0);
    setCard({ ...card, state: data.state }); setQty({});
    setMsg({ kind: 'ok', text: `Saved: 1 ticket, ${n} item${n === 1 ? '' : 's'}.` });
  }

  async function doRedeem() {
    if (!card) return;
    setBusy(true); setMsg(null);
    const { ok, data } = await api('redeem', { method: 'POST', body: JSON.stringify({ code: card.customer.serial }) });
    setBusy(false);
    if (!ok) { setMsg({ kind: 'error', text: data.message }); return; }
    setCard({ ...card, state: data.state });
    setMsg({ kind: 'ok', text: `Redeemed: hand over the ${card.state.rewardText}. Stamps are back to 0.` });
  }

  function reset() { setCard(null); setCode(''); setQty({}); setMsg(null); }
  async function logout() { await api('logout', { method: 'POST' }); router.refresh(); }

  const total = Object.values(qty).reduce((a, b) => a + b, 0);
  const stampsOnTicket = products.reduce((a, p) => a + (p.counts_for_stamp ? qty[p.id] ?? 0 : 0), 0);

  return (
    <div className="scanner">
      {!card && (
        <section className="panel">
          {camera ? <Camera onCode={(c) => { setCamera(false); lookup(c); }} onClose={() => setCamera(false)} />
            : <button className="btn primary big" onClick={() => setCamera(true)}>Scan QR code</button>}
          <form className="code-form" onSubmit={(e) => { e.preventDefault(); lookup(code); }}>
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="or type the code, e.g. 7K3M9-QX2AB"
              aria-label="Card code" autoCapitalize="characters" autoComplete="off" />
            <button className="btn" disabled={busy || !code.trim()}>Find</button>
          </form>
        </section>
      )}

      {card && (
        <section className="panel">
          <div className="who">
            <div><strong data-testid="customer-name">{card.customer.name}</strong> <span className="muted">{card.customer.serial}</span></div>
            <div className="muted" data-testid="staff-state">
              {card.state.stamps}/{card.state.stampsNeeded} stamps · {card.state.lifetimeItems} items had · last ticket {card.state.lastTicketItems}
            </div>
          </div>

          {card.state.rewardReady && (
            <div className="reward-ready" role="status">
              <strong>Reward ready: {card.state.rewardText}</strong>
              <button className="btn primary" onClick={doRedeem} disabled={busy}>Redeem</button>
            </div>
          )}

          <ul className="products">
            {products.map((p) => (
              <li key={p.id}>
                <span className="pname">{p.name}{p.counts_for_stamp && <span className="badge">stamp</span>}</span>
                <span className="stepper">
                  <button type="button" aria-label={`less ${p.name}`} onClick={() => setQty((q) => ({ ...q, [p.id]: Math.max(0, (q[p.id] ?? 0) - 1) }))}>−</button>
                  <span className="qty" data-testid={`qty-${p.name}`}>{qty[p.id] ?? 0}</span>
                  <button type="button" aria-label={`more ${p.name}`} onClick={() => setQty((q) => ({ ...q, [p.id]: Math.min(50, (q[p.id] ?? 0) + 1) }))}>+</button>
                </span>
              </li>
            ))}
          </ul>
          <div className="actions">
            <button className="btn primary" onClick={save} disabled={busy || total === 0}>
              Save ticket ({total} item{total === 1 ? '' : 's'}, +{stampsOnTicket} {stampLabel} stamp{stampsOnTicket === 1 ? '' : 's'})
            </button>
            <button className="btn" onClick={reset}>Next customer</button>
          </div>
        </section>
      )}

      {msg && <p className={msg.kind === 'ok' ? 'notice' : 'error'} role="alert">{msg.text}</p>}
      <button className="link" onClick={logout}>Log out</button>
    </div>
  );
}

/** Camera QR scan: native BarcodeDetector when present, jsQR on canvas frames otherwise. */
function Camera({ onCode, onClose }: { onCode: (c: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const found = useRef(onCode);
  found.current = onCode;
  const [error, setError] = useState('');
  useEffect(() => {
    const onCode = (c: string) => { stop = true; found.current(c); };
    let stream: MediaStream | null = null;
    let stop = false;
    let timer = 0;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        const BD = (globalThis as unknown as { BarcodeDetector?: new (o: object) => Detector }).BarcodeDetector;
        const detector = BD ? new BD({ formats: ['qr_code'] }) : null;
        const jsQR = detector ? null : (await import('jsqr')).default;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        const tick = async () => {
          if (stop) return;
          try {
            if (v.readyState >= 2) {
              if (detector) {
                const hits = await detector.detect(v);
                if (hits[0]?.rawValue) return onCode(hits[0].rawValue);
              } else if (jsQR) {
                canvas.width = v.videoWidth; canvas.height = v.videoHeight;
                ctx.drawImage(v, 0, 0);
                const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const r = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
                if (r?.data) return onCode(r.data);
              }
            }
          } catch { /* keep trying */ }
          timer = window.setTimeout(tick, 150);
        };
        tick();
      } catch {
        setError('No camera here. Type the code below instead.');
      }
    })();
    return () => { stop = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return (
    <div className="camera">
      {error ? <p className="error">{error}</p> : <video ref={video} playsInline muted />}
      <button className="btn" onClick={onClose}>Close camera</button>
    </div>
  );
}
