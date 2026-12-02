'use client';

import { useEffect, type ReactNode } from 'react';
import { RYNTRA_PERP_MAX_FEE_RATE } from '../../engine/market.ts';
import { ryntraTenthsFor } from '../../engine/ticket.ts';
import { useMarket } from '@/lib/market/store';
import { ACCOUNT_MODE } from '@/lib/network';
import { noteOn } from '@/lib/trading/form';
import { AGENT_DAY_CHOICES, agentEndingSoon, isSignerWindow } from '@/lib/trading/key';
import { orderBuilder } from '@/lib/trading/order';
import { useTrading } from '@/lib/trading/store';
import { shortAddress } from '@/lib/wallet/providers';
import { useWallet } from '@/lib/wallet/store';
import { ConnectWallet } from '../ConnectWallet';
import { Info } from '../Info';
import { useConnectWindow, useGoLive } from './ConnectWindow';
import { EventLine } from './Events';
import { NETWORK_LABEL, timeLeft, useAccess } from './parts';
import { Hotkeys } from './Hotkeys';
import { ModeLine } from './ModeLine';
import { StartSteps, useStartShown } from './StartSteps';
import { Ticket } from './Ticket';
import { pct } from './ticket/lines';
import { OneBalanceEarly } from './ticket/money';
import { useTradeT } from './hooks';
import { rich } from '@/i18n/rich';
import s from './trading.module.css';


/**
 * A quiet line under the ticket's steps: what happened last, on this market. A ticket of its own markets (an outcome's,
 * whose coin is not the desk's) says every note: `anyMarket`.
 */
export function Note({ anyMarket = false }: { anyMarket?: boolean }) {
  const coin = useMarket((st) => st.coin);
  const note = useTrading((st) => (anyMarket ? st.note : noteOn(st.note, coin)));
  if (!note) return null;
  return (
    <p className={note.warn ? s.warn : note.ok ? s.good : s.bad} role="status">
      {note.text}
    </p>
  );
}

/**
 * «Connect wallet» where the ticket's send button stands: the whole ticket is there before a wallet — the side,
 * the kind, the amount and its cost line — and the button opens the wallets' window, drawn as the bar's own Connect
 * (`ConnectWallet`). An outcome's ticket names its buy on the button (`label`) and keeps its side's colour. «Go live»
 * from practice opens it at once (`GoLive`).
 */
export function Connect({ label, className = '' }: { label?: string; className?: string } = {}) {
  useGoLive();
  const show = () => useConnectWindow.getState().show();
  if (label === undefined) return <ConnectWallet wide onClick={show} />;
  return (
    <button type="button" className={`${s.act} ${className}`} onClick={show}>
      {label}
    </button>
  );
}

/**
 * Turn trading on: the RXN key for the days chosen and, when RXN's builder is paid, its ceiling — one or two signatures.
 * In sight: what the key can do, how long it lasts as a quiet chip beside it, RXN's rate in a few words,
 * and the button; the rest behind the «i».
 * A standard account is offered one balance under the button: its own press and signature, never one more step
 * of these, so trading turns on with or without it. The button waits while the wallet is open on that switch.
 */
export function Enable({ replaced }: { replaced: boolean }) {
  const t = useTradeT();
  const wallet = useWallet((st) => st.wallet);
  const config = useTrading((st) => st.config);
  const profile = useTrading((st) => st.profile);
  const days = useTrading((st) => st.days);
  const busy = useTrading((st) => st.busy);
  const signing = useTrading((st) => st.signing);
  const step = useTrading((st) => st.step);
  const settling = useTrading((st) => st.settling);
  const { access } = useAccess();
  const needKey = access === 'off' || access === 'replaced';
  const needFee = !!config?.builder && orderBuilder(config.builder, profile?.builderApproved ?? null) === null;
  return (
    <div className={s.steps}>
      {replaced && <p className={s.quiet}>{t('panel.replaced')}</p>}
      {needKey && (
        <p className={s.line}>
          <span>{t('panel.key')}</span>
          <span className={s.lineEnd}>
            {/* How long the key lasts: a quiet chip beside its line, the same choice as before. */}
            <select className={s.keyDays} aria-label={t('panel.keyLasts')} value={days} disabled={busy !== null} onChange={(e) => useTrading.getState().setDays(Number(e.target.value))} data-testid="key-days">
              {AGENT_DAY_CHOICES.map((d) => (
                <option key={d} value={d}>
                  {t('panel.days', { count: d })}
                </option>
              ))}
            </select>
            <Info label={t('panel.keyAbout')} align="end">
              {t('panel.keyAboutText')}
            </Info>
          </span>
        </p>
      )}
      {needFee && config?.builder && (
        <p className={s.line}>
          {/* The rate in a few words; every rate and the ceiling the wallet approves, behind its «i». */}
          <span>{t('ticket.rate.plain', { rate: pct(ryntraTenthsFor('market', 'Ioc', false) / 100_000), growth: 'no' })}</span>
          <Info label={t('panel.feeAbout')} align="end">
            {t('panel.fee')} {t('panel.feeAboutText', { ceiling: RYNTRA_PERP_MAX_FEE_RATE, address: shortAddress(config.builder) })}
          </Info>
        </p>
      )}
      <button type="button" className={s.act} disabled={busy !== null || signing !== null || !wallet} onClick={() => wallet && void useTrading.getState().enable(wallet.provider)}>
        {settling ? t('ticket.oneMoment') : busy && step ? (step.of > 1 ? t('panel.confirmStep', { at: String(step.at), of: String(step.of) }) : t('panel.confirm')) : t('panel.enable')}
      </button>
      <OneBalanceEarly />
      <Note />
    </div>
  );
}

/**
 * The key in its last day: one quiet line under the ticket — when it ends, and «Renew», which approves a new key for the
 * days chosen with one signature while the working one trades on. Never a window over the work, and never on its own: a
 * key with time left is renewed by this press alone.
 */
function KeyRenew() {
  const t = useTradeT();
  const wallet = useWallet((st) => st.wallet);
  const agent = useTrading((st) => st.agent);
  const profile = useTrading((st) => st.profile);
  const busy = useTrading((st) => st.busy);
  const signing = useTrading((st) => st.signing);
  const settling = useTrading((st) => st.settling);
  const { ends, now } = useAccess();
  if (ends === null || !profile || !agentEndingSoon(agent, profile.agents, now)) return null;
  if (busy === 'key')
    return (
      <p className={s.keyLine} role="status">
        {settling ? t('ticket.oneMoment') : t('panel.confirm')}
      </p>
    );
  return (
    <p className={s.keyLine} data-key-renew="">
      {rich(t('panel.keyRenew', { left: timeLeft(t, ends, now) }), {
        renew: (words) => (
          <button type="button" className={s.keyRenew} disabled={busy !== null || signing !== null || !wallet} onClick={() => wallet && void useTrading.getState().renew(wallet.provider)}>
            {words}
          </button>
        ),
      })}
    </p>
  );
}

/** Under the ticket: one-click trading from the chart and the book. The network and the key's time wait behind its «i»; in the key's last day, its quiet line with «Renew». */
export function Footer() {
  const t = useTradeT();
  const armed = useTrading((st) => st.armed);
  const { ends, now } = useAccess();
  const keyWord = t('panel.keyLeft', { ends: ends !== null ? 'yes' : 'no', left: ends !== null ? timeLeft(t, ends, now) : '' });
  return (
    <div className={s.ticketFoot}>
      <label className={s.check}>
        <input type="checkbox" checked={armed} onChange={(e) => useTrading.getState().setArmed(e.target.checked)} />
        <span>{t('panel.oneClick')}</span>
      </label>
      <Info label={t('panel.oneClickAbout')} align="end">
        {t('panel.oneClickAboutText', { network: NETWORK_LABEL, key: keyWord })}
      </Info>
      <Hotkeys />
      <KeyRenew />
      {/* The account's mode, behind its flag: its name, its sentence behind the «i». */}
      {ACCOUNT_MODE && <ModeLine />}
    </div>
  );
}

/**
 * The ticket on a build that trades: the market's facts and the steps — connect, fund, turn trading on — then
 * the professional ticket. Hyperliquid's own perps and HIP-3 markets — each on its own dex's margin.
 * An account with no money sees the way to a first trade first, the market's facts under it (`StartSteps`); the
 * list goes on to turning trading on once money has come, for the account this page saw with none.
 */
export default function TradePanel({ facts }: { facts: ReactNode }) {
  const t = useTradeT();
  const coin = useMarket((st) => st.coin);
  const status = useWallet((st) => st.status);
  /* Before a wallet the ticket still counts its order: the venue's list of markets is read for it (a dex's when one is on screen). */
  useEffect(() => {
    if (status === 'connected') return;
    const read = () => !useTrading.getState().markets?.some((m) => m.coin === coin) && useTrading.getState().list();
    read();
    // A read that failed, or a dex not in the list yet, is asked again while the ticket still has no market.
    const timer = setInterval(read, 5_000);
    return () => clearInterval(timer);
  }, [status, coin]);
  const vaultError = useTrading((st) => st.vaultError);
  const { access } = useAccess();
  const steps = useStartShown(access);

  let body: ReactNode;
  if (!isSignerWindow(window)) body = <p className={s.quiet}>{t('store.mainWindow')}</p>;
  else if (status !== 'connected')
    return (
      <div className={s.panel}>
        <Ticket coin={coin} send={<Connect />} />
      </div>
    );
  else if (vaultError) body = <p className={s.bad}>{t('panel.vaultError')}</p>;
  else if (access === 'loading') body = <p className={s.quiet}>{t('positions.readingAccount')}</p>;
  else if (access === 'listed') body = <p className={s.bad}>{t('panel.listed')}</p>;
  else if (access === 'paused') body = <p className={s.quiet}>{t('store.paused')}</p>;
  else if (steps)
    return (
      <div className={s.panel}>
        <StartSteps step={steps}>{steps === 'enable' && <Enable replaced={access === 'replaced'} />}</StartSteps>
        {facts}
        <EventLine coin={coin} leverage={null} />
      </div>
    );
  else if (access === 'ready')
    return (
      <div className={s.panel}>
        <Ticket coin={coin} footer={<Footer />} note={<Note />} />
      </div>
    );
  else body = <Enable replaced={access === 'replaced'} />;

  return (
    <div className={s.panel}>
      {facts}
      <EventLine coin={coin} leverage={null} />
      {body}
    </div>
  );
}
