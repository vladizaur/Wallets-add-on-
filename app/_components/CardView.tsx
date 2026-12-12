import type { CardState } from '@/lib/cardState';
import type { Brand } from '@/lib/card';
import { formatSerial } from '@/lib/serial';
import { brandStyle } from './brand';

export function CardView(props: {
  brand: Brand; businessName: string; customerName: string; serial: string; state: CardState; qr: string;
  placeholder?: boolean;
}) {
  const { brand, state } = props;
  const dots = Array.from({ length: state.stampsNeeded }, (_, i) => i < state.stamps);
  return (
    <section className="card" style={brandStyle(brand)} aria-label={`${props.businessName} stamp card`}>
      <header className="card-top">
        <div className="counters">
          <div className="counter"><span className="num" data-testid="lifetime">{state.lifetimeItems}</span><span className="lbl">had from us</span></div>
          <div className="counter"><span className="num" data-testid="last-ticket">{state.lastTicketItems}</span><span className="lbl">this ticket</span></div>
          <div className="counter"><span className="num" data-testid="to-reward">{state.toReward}</span><span className="lbl">to a {state.rewardText}</span></div>
        </div>
        <div className="logo">
          <div className="logo-text">{brand.logoText ?? props.businessName}</div>
          {brand.tagline && <div className="tagline">{brand.tagline}</div>}
        </div>
      </header>

      <div className="stamps" aria-label={`${state.stamps} of ${state.stampsNeeded} stamps`}>
        {dots.map((on, i) => <span key={i} className={on ? 'stamp on' : 'stamp'} />)}
      </div>

      <p className="status" data-testid="status">
        {state.rewardReady
          ? <strong>Your {state.rewardText} is ready! Show this at the counter.</strong>
          : <>{state.stamps} / {state.stampsNeeded} stamps · {state.toReward} more {state.stampItemLabel}{state.toReward === 1 ? '' : 's'} to a {state.rewardText}</>}
      </p>

      <div className="qr-wrap">
        <div className="qr" dangerouslySetInnerHTML={{ __html: props.qr }} />
        <div className="serial" data-testid="serial">{formatSerial(props.serial)}</div>
        <div className="holder">{props.customerName}</div>
      </div>
      {props.placeholder && <p className="placeholder-note">Reward rules are placeholders until the shop confirms them.</p>}
    </section>
  );
}
