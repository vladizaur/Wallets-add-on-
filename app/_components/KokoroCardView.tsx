// lulu.z web card in the chosen "2 Honeydew Kokoro" look (design/luluz-brand/STYLE.md).
// The strip is the same SVG the Apple pass and the Google hero draw, so the three never drift.
import localFont from 'next/font/local';
import type { CardState } from '@/lib/cardState';
import { formatSerial } from '@/lib/serial';
import { svgToPng } from '@/lib/wallet/apple/images';
import { K, brandImage, kokoroStripSvg } from '@/lib/wallet/apple/kokoro';

const urbanist = localFont({
  src: [
    { path: '../../lib/wallet/apple/assets/fonts/Urbanist_400Regular.ttf', weight: '400' },
    { path: '../../lib/wallet/apple/assets/fonts/Urbanist_600SemiBold.ttf', weight: '600' },
    { path: '../../lib/wallet/apple/assets/fonts/Urbanist_700Bold.ttf', weight: '700' },
  ],
  variable: '--kk-body',
});
const josefin = localFont({
  src: [{ path: '../../lib/wallet/apple/assets/fonts/JosefinSans_400Regular.ttf', weight: '400' }],
  variable: '--kk-cta',
});

export function KokoroCardView(props: {
  businessName: string; customerName: string; serial: string; state: CardState; qr: string; placeholder?: boolean;
}) {
  const { state } = props;
  const n = state.stampsNeeded;
  const seals = Math.min(state.stamps, n);
  const reward = state.rewardText.toUpperCase(); // same words as the pass field ("3 MORE TO A FREE MATCHA")
  const strip = 'data:image/png;base64,' + svgToPng(kokoroStripSvg(state), 750).toString('base64');
  const stripAlt = `${state.lifetimeItems} items from ${props.businessName} so far. ${seals} of ${n} seals.`;
  return (
    <section className={`kk-card ${urbanist.variable} ${josefin.variable}`} aria-label={`${props.businessName} matcha card`}
      style={{ ['--kk-spruce' as string]: K.spruce, ['--kk-celadon' as string]: K.celadon, ['--kk-tea' as string]: K.tea,
        ['--kk-honeydew' as string]: K.honeydew, ['--kk-rose' as string]: K.rose }}>
      <header className="kk-top">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="kk-wordmark" src={brandImage('wordmark-spruce')} alt={props.businessName} />
        <div className="kk-heads">
          <div className="kk-head"><span className="kk-lbl">TICKET</span><span className="kk-val" data-testid="last-ticket">{state.lastTicketItems}</span></div>
          <div className="kk-head"><span className="kk-lbl">LEFT</span><span className="kk-val" data-testid="to-reward">{state.toReward}</span></div>
        </div>
      </header>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="kk-strip" src={strip} alt={stripAlt} width={375} height={144} />

      <div className="kk-fields">
        <div className="kk-field">
          <span className="kk-lbl">ITEMS FROM LULU.Z</span>
          <span className="kk-val" data-testid="lifetime">{state.lifetimeItems}</span>
        </div>
        <div className="kk-field right">
          <span className="kk-lbl">{state.rewardReady ? `${reward} READY` : `${state.toReward} MORE TO A ${reward}`}</span>
          <span className="kk-val">{state.rewardReady ? 'Show this at the counter' : `${seals} of ${n} seals`}</span>
        </div>
      </div>

      <p className="kk-status" data-testid="status">
        {state.rewardReady
          ? <strong>Your {state.rewardText} is ready! Show this at the counter.</strong>
          : <>{state.stamps} / {state.stampsNeeded} stamps · {state.toReward} more {state.stampItemLabel}{state.toReward === 1 ? '' : 's'} to a {state.rewardText}</>}
      </p>

      <div className="kk-qr-wrap">
        <div className="qr" dangerouslySetInnerHTML={{ __html: props.qr }} />
        <div className="kk-cta">Scan at the counter</div>
        <div className="serial" data-testid="serial">{formatSerial(props.serial)}</div>
        <div className="holder">{props.customerName}</div>
      </div>
      {props.placeholder && <p className="placeholder-note">Reward rules are placeholders until the shop confirms them.</p>}
    </section>
  );
}
