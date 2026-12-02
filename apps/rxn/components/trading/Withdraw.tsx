'use client';

import dynamic from 'next/dynamic';
import { useEffect, useId, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { rich } from '@/i18n/rich';
import type { T } from '@/i18n/t';
import { ARBITRUM } from '@/lib/deposit/bridge';
import { useWithdraw } from '@/lib/deposit/store';
import { readWithdrawFunds, sendWithdraw } from '@/lib/deposit/withdraw';
import { readSpot, USDC_TOKEN } from '@/lib/trading/account';
import { WITHDRAW_WAYS, type WithdrawWay } from '@/lib/deposits';
import { HL } from '@/lib/network';
import { useTrading } from '@/lib/trading/store';
import { refusalWords } from '@/lib/trading/words';
import { shortAddress } from '@/lib/wallet/providers';
import { useWallet } from '@/lib/wallet/store';
import { arrivesCents, centsText, maxWithdrawCents, withdrawCents, withdrawProblem, WITHDRAW_FEE_USDC, WITHDRAW_MINUTES, type WithdrawFunds } from '../../engine/withdraw.ts';
import { Honest, isOwner } from './DepositParts';
import { useTradeT } from './hooks';
import d from './deposit.module.css';
import s from './trading.module.css';

/**
 * The withdrawal window — the deposit window's twin,
 * opened from «Withdraw» beside «Deposit», only where the build offers the bridge (`RXN_BRIDGE`, `WITHDRAW_WAYS`):
 *
 * - **Any network** — Relay's card, the bridge page's own (`Bridge`, `embedded="withdraw"`): the account's USDC (Perps,
 *   or spot's on a unified account) to any token of any network, to the person's wallet or another address; every step
 *   checked by this site's server, RXN's fee by the route's kind, said on its own line.
 * - **Arbitrum · official** — Hyperliquid's own bridge (`withdraw3`): USDC to this same wallet on Arbitrum, Hyperliquid's
 *   1 USDC fee, no gas, about five minutes; RXN takes nothing.
 *
 * Both say what can go out now — and, when more is asked, whether the account lacks it or open positions hold it.
 */

/** Relay's card, loaded only when the window opens on it. */
const RelayPane = dynamic(() => import('./Bridge'), { ssr: false, loading: () => <Loading /> });

/** SOL back to the account's own Solana wallet through Unit: only in a build that names `RXN_SEEKER_CONNECT`. */
const SeekerSolOut = process.env.NEXT_PUBLIC_RXN_SEEKER_CONNECT === 'on' ? dynamic(() => import('./seeker/SolOut'), { ssr: false }) : null;

function Loading() {
  const t = useT('wallet');
  return <p className={s.quiet}>{t('deposit.loading')}</p>;
}

const bold = { b: (words: string) => <strong>{words}</strong> };

/** Read while the window is open: what the account can send out. */
const FUNDS_MS = 10_000;

const ARB = ARBITRUM[HL.network];

/**
 * What the account can send out, read every ten seconds while the window is open; `again` reads at once. A standard
 * account's spot USDC too: a sale for USDC lands there, and «Any network» sends it from there when the perps hold none.
 */
function useFunds(owner: string, unified: boolean): Readonly<{ funds: WithdrawFunds | null; spotUsdc: number | null; failed: boolean; again(): void }> {
  const [funds, setFunds] = useState<WithdrawFunds | null>(null);
  const [spotUsdc, setSpotUsdc] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [nudge, setNudge] = useState(0);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tick = async () => {
      const [read, spot] = await Promise.all([readWithdrawFunds(owner, unified), unified ? Promise.resolve(null) : readSpot(owner).catch(() => null)]);
      if (!live) return;
      const usdc = spot?.balances.get(USDC_TOKEN);
      if (spot) setSpotUsdc(usdc ? Math.max(0, usdc.total - usdc.hold) : 0);
      /* What is on screen stays when a read fails; only an account never read says so. */
      if (read) setFunds(read);
      setFailed(read === null);
      timer = setTimeout(tick, FUNDS_MS);
    };
    void tick();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [owner, unified, nudge]);
  return { funds, spotUsdc, failed, again: () => setNudge((n) => n + 1) };
}

type Phase = Readonly<{ kind: 'idle' }> | Readonly<{ kind: 'signing' }> | Readonly<{ kind: 'sent'; cents: number }> | Readonly<{ kind: 'failed'; text: string }>;

/** Hyperliquid's own bridge to Arbitrum: the amount, what arrives, the fee and the time — one signature. */
function ArbitrumOut({ owner, funds, again }: { owner: string; funds: WithdrawFunds | null; again(): void }) {
  const t = useT('wallet');
  const tt = useTradeT();
  const wallet = useWallet((st) => st.wallet);
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const field = useId();
  const cents = withdrawCents(text);
  const problem = cents !== null ? withdrawProblem(cents, funds) : null;
  const max = maxWithdrawCents(funds);
  const fee = String(WITHDRAW_FEE_USDC);
  const busy = phase.kind === 'signing';

  const go = async () => {
    if (!wallet || cents === null || problem || busy) return;
    setPhase({ kind: 'signing' });
    useWithdraw.setState({ signing: true });
    let outcome: Awaited<ReturnType<typeof sendWithdraw>>;
    try {
      outcome = await sendWithdraw({ provider: wallet.provider, owner, cents });
    } catch {
      outcome = { ok: false, reason: 'SILENT' };
    }
    useWithdraw.setState({ signing: false });
    /* Another account picked in the wallet meanwhile: nothing said here is about it. */
    if (!isOwner(owner)) return;
    if (outcome.ok) {
      setPhase({ kind: 'sent', cents });
      setText('');
    } else setPhase({ kind: 'failed', text: refusalWords(outcome.reason, outcome.detail, tt) });
    again();
  };

  const rows: [string, string, string?][] = [
    [t('withdraw.get', { chain: ARB.name }), cents !== null && !problem ? `${centsText(arrivesCents(cents))} USDC` : '—'],
    [t('withdraw.fee'), `${fee} USDC`],
    [t('withdraw.rxn'), t('withdraw.rxnFree'), 'good'],
    [t('withdraw.time'), t('withdraw.minutes', { n: String(WITHDRAW_MINUTES) })],
  ];

  return (
    <div className={d.pane}>
      <p className={d.send}>{rich(t('withdraw.intro', { address: shortAddress(owner), chain: ARB.name }), bold)}</p>
      <label className={s.field} htmlFor={field}>
        <span>{t('withdraw.amount')}</span>
        <input id={field} inputMode="decimal" autoComplete="off" placeholder={t('withdraw.placeholder', { fee })} value={text} disabled={busy} onChange={(e) => setText(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))} />
        <span className={s.unit}>USDC</span>
        {max > WITHDRAW_FEE_USDC * 100 && (
          <button type="button" className={s.textButton} disabled={busy} onClick={() => setText(centsText(max))}>
            {t('withdraw.max')}
          </button>
        )}
      </label>
      {text && cents === null && <p className={s.bad}>{t('withdraw.notAmount')}</p>}
      {problem === 'fee' && <p className={s.bad}>{t('withdraw.tooSmall', { fee })}</p>}
      {problem === 'margin' && funds && <p className={s.bad}>{t('withdraw.held', { amount: centsText(max) })}</p>}
      {problem === 'balance' && <p className={s.bad}>{t('withdraw.overBalance')}</p>}
      <dl className={d.lines}>
        {rows.map(([label, value, tone]) => (
          <div key={label} data-tone={tone}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <button type="button" className={s.act} disabled={!wallet || cents === null || !!problem || busy} onClick={() => void go()}>
        {busy ? t('common.confirmInWallet') : t('withdraw.button')}
      </button>
      {phase.kind === 'sent' && (
        <p className={s.good} role="status">
          {t('withdraw.accepted', { amount: centsText(arrivesCents(phase.cents)), chain: ARB.name, n: String(WITHDRAW_MINUTES) })}{' '}
          <a className={d.txLink} href={`${HL.app}/explorer/address/${owner.toLowerCase()}`} target="_blank" rel="noopener noreferrer">
            {t('withdraw.explorer')}
          </a>
        </p>
      )}
      {phase.kind === 'failed' && (
        <p className={s.bad} role="alert">
          {phase.text}
        </p>
      )}
      <Honest label={t('withdraw.aboutLabel')} about={t('withdraw.about', { chain: ARB.name, fee })}>
        {t('withdraw.honest')}
      </Honest>
    </div>
  );
}

/** The withdrawal window: a real modal (`showModal`), opened from the account's menu; Escape and «×» close it. */
export default function WithdrawWindow() {
  const t = useT('wallet');
  const open = useWithdraw((st) => st.open);
  const path = useWithdraw((st) => st.path);
  // The ways out this account can use: the build's, or a Solana wallet's own (`lib/deposit/store.ts` `ways`).
  const ways = useWithdraw((st) => st.ways);
  const address = useWallet((st) => st.address);
  const unified = useTrading((st) => st.profile?.mode === 'unified');
  const box = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const tabsId = useId();
  const shown = open && !!address && !!path;

  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    if (shown && !dialog.open) dialog.showModal();
    if (!shown && dialog.open) dialog.close();
  }, [shown]);

  if (WITHDRAW_WAYS.length === 0 && ways.length === 0) return null;
  return (
    <dialog
      ref={box}
      className={`${d.window} ${d.wide}`}
      aria-labelledby={titleId}
      /* Escape while the wallet signs: the window stays, so what Hyperliquid answers is seen. */
      onCancel={(e) => useWithdraw.getState().signing && e.preventDefault()}
      onClose={() => useWithdraw.getState().hide()}
    >
      {shown && address && path && <Body key={address} owner={address} unified={unified} path={path} ways={ways} titleId={titleId} tabsId={tabsId} t={t} />}
    </dialog>
  );
}

function Body({ owner, unified, path, ways, titleId, tabsId, t }: { owner: string; unified: boolean; path: WithdrawWay; ways: readonly WithdrawWay[]; titleId: string; tabsId: string; t: T<'wallet'> }) {
  const { funds, spotUsdc, failed, again } = useFunds(owner, unified);
  const signing = useWithdraw((st) => st.signing);
  const amount = funds ? centsText(maxWithdrawCents(funds)) : null;
  /* «Any network» from a standard account's spot: its perps hold nothing to send, its spot holds USDC — said as such. */
  const spotOnly = path === 'relay' && !unified && funds !== null && maxWithdrawCents(funds) === 0 && spotUsdc !== null && spotUsdc > 0;
  return (
    <div className={d.body}>
      <div className={d.head}>
        <h2 id={titleId} className={d.title}>
          {t('withdraw.title')}
        </h2>
        <button type="button" className={d.x} aria-label={t('common.close')} disabled={signing} onClick={() => useWithdraw.getState().hide()}>
          ×
        </button>
      </div>
      <p className={d.to}>
        {rich(t('withdraw.from', { address: shortAddress(owner) }), bold)}
        {/* SOL's way says what of SOL is free in its own pane: the account's USDC is not what it sends. */}
        {path !== 'unit' && (
          <>
            {' · '}
            {spotOnly ? rich(t('withdraw.availableSpot', { amount: centsText(Math.floor((spotUsdc ?? 0) * 100 + 1e-9)) }), bold) : amount !== null ? rich(t(unified ? 'withdraw.availableUnified' : 'withdraw.available', { amount }), bold) : failed ? t('withdraw.unread') : t('withdraw.reading')}
          </>
        )}
      </p>
      {ways.length > 1 && (
        <div className={d.tabs} role="tablist" aria-label={t('withdraw.ways')}>
          {ways.map((p) => (
            <button key={p} type="button" role="tab" id={`${tabsId}-${p}`} aria-selected={path === p} aria-controls={`${tabsId}-pane`} className={d.tab} disabled={signing} onClick={() => useWithdraw.getState().pick(p)}>
              {t(`withdraw.tabs.${p}`)}
            </button>
          ))}
        </div>
      )}
      <div id={`${tabsId}-pane`} role="tabpanel" aria-labelledby={`${tabsId}-${path}`}>
        {path === 'unit' ? SeekerSolOut && <SeekerSolOut owner={owner} /> : path === 'relay' ? <RelayPane embedded="withdraw" funds={funds} /> : <ArbitrumOut owner={owner} funds={funds} again={again} />}
      </div>
    </div>
  );
}
