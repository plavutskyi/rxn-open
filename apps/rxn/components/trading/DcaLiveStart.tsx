'use client';

import { useEffect, useRef, useState } from 'react';
import { DCA_VERSION } from '../../engine/bots/dca.ts';
import { draftMandate, launchProblem, newRunId, paramsHash } from '../../engine/mandate.ts';
import { trendNotional } from '../../engine/pilot.ts';
import { useFormat, useHref, useT } from '@/i18n/client';
import type { LiveStartDca } from '@/lib/bots/live-start';
import { BOTS_PAGE_PATH } from '@/lib/bots/paths';
import { useDeposit } from '@/lib/deposit/store';
import { HL, NETWORK } from '@/lib/network';
import { signPilotMandate } from '@/lib/pilot/sign';
import { usePilot } from '@/lib/pilot/store';
import { isSignerWindow } from '@/lib/trading/key';
import { useTrading } from '@/lib/trading/store';
import { useWallet } from '@/lib/wallet/store';
import { ConnectWallet } from '../ConnectWallet';
import { useConnectWindow } from './ConnectWindow';
import { gridFixAnswer, gridFixOf, type GridFixAsk } from './grid-fix';
import { useDexAccount, useTradeMarket, useTradeT } from './hooks';
import { useAccess } from './parts';
import d from '../bots/page.module.css';
import x from '../bots/server.module.css';
import s from './grid-live-start.module.css';

type Gate = Readonly<{
  note?: string;
  warn?: boolean;
  hold?: boolean;
  wallet?: boolean;
  quiet?: string;
  act?: Readonly<{ label: string; onClick?: () => void; href?: string; disabled?: boolean; danger?: boolean }>;
}>;

const DAY = 86_400_000;
const ARM_MS = 600;

/**
 * Starts a self-custody live DCA bot straight from `/bots/new/dca`: checks wallet, funding, trading key, and clean
 * market state, asks the wallet to sign the EIP-712 risk mandate, starts the live executor (`usePilot`), and routes to
 * `/bots` where the live card runs with Stop / Stop all. No closed-beta caps or server custody.
 */
export function DcaLiveStart({ dca, onClose }: { dca: LiveStartDca; onClose: () => void }) {
  const tb = useT('bots');
  const tg = useT('grid');
  const tp = useT('pilot');
  const tt = useTradeT();
  const f = useFormat();
  const href = useHref();
  const ref = useRef<HTMLDialogElement>(null);

  const status = useWallet((st) => st.status);
  const wallet = useWallet((st) => st.wallet);
  const owner = useTrading((st) => st.owner);
  const agent = useTrading((st) => st.agent);
  const { access } = useAccess();
  const market = useTradeMarket(dca.coin);
  const account = useDexAccount(dca.coin);
  const orders = useTrading((st) => st.orders);
  const busyNow = useTrading((st) => st.busy);
  const signing = useTrading((st) => st.signing);
  const step = useTrading((st) => st.step);
  const ways = useDeposit((st) => st.ways);
  const runs = usePilot((st) => st.runs);

  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [asking, setAsking] = useState<GridFixAsk | null>(null);
  const [armed, setArmed] = useState(false);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    if (owner) return usePilot.getState().follow(owner);
  }, [owner]);

  useEffect(() => {
    setArmed(false);
    if (!asking) return;
    const arm = setTimeout(() => setArmed(true), ARM_MS);
    return () => clearTimeout(arm);
  }, [asking]);

  useEffect(() => {
    if (!started) return;
    const goToBots = setTimeout(() => location.assign(href(BOTS_PAGE_PATH)), 800);
    return () => clearTimeout(goToBots);
  }, [started, href]);

  const usd = (v: number, cents = true) => f.usd(v, { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  const px = (v: number) => f.number(v, { maximumFractionDigits: v >= 10_000 ? 0 : v >= 1_000 ? 1 : v >= 1 ? 4 : 6 });
  const every = (hours: number) => tb('newDca.every', { hours: String(hours) });

  const held = account?.positions.some((p) => p.coin === dca.coin && p.size !== 0) ?? false;
  const flat = gridFixOf(dca.coin, held, orders);
  const clear = () => {
    const answer = gridFixAnswer(asking, { coin: dca.coin, held, mine: flat.mine });
    if (answer.kind === 'ask') return setAsking(answer.ask);
    setAsking(null);
    if (answer.kind === 'close') void useTrading.getState().close(dca.coin, 1);
    else if (answer.kind === 'cancel') void useTrading.getState().cancelMarket(dca.coin, false, answer.oids);
  };

  const go = async () => {
    if (!market || !account || !owner || !agent || !wallet || busy) return;
    setBusy(true);
    setRefused(null);
    try {
      const now = Date.now();
      const horizonDays = Math.min(30, Math.max(1, Math.ceil(dca.days) + 1));
      const mandate = draftMandate({
        account: owner,
        agent: agent.address,
        network: NETWORK,
        chainId: 1,
        runId: newRunId(),
        strategy: { id: 'dca', version: DCA_VERSION, paramsHash: paramsHash(dca.params) },
        maxLossUsd: dca.maxLoss,
        stopLine: dca.params.stopLine,
        markets: [dca.coin],
        now,
        keyValidUntil: agent.validUntil,
        validUntil: now + horizonDays * DAY,
        maxNotionalUsd: Math.min(dca.holds, trendNotional(dca.maxLoss)),
        maxLeverage: 1,
      });
      if (!mandate) {
        setRefused(tp('refused', { code: 'OTHER' }));
        return;
      }
      const activeRuns = runs.filter((r) => r.status !== 'stopped').map((r) => ({ mandate: r.mandate }));
      const limitErr = launchProblem(mandate, {
        risk: dca.risk,
        runs: activeRuns,
        revoked: new Set(),
        accountValueUsd: account.accountValue ?? 0,
        now,
      });
      if (limitErr) {
        setRefused(tb('limits', { code: limitErr.code }));
        return;
      }
      const { chainId: _, ...draft } = mandate;
      const signed = await signPilotMandate(wallet.provider, owner, draft);
      if (!signed.ok) {
        setRefused(tp('refused', { code: signed.reason }));
        return;
      }
      const answer = await usePilot.getState().start({
        bot: 'dca',
        coin: dca.coin,
        params: dca.params,
        mandate: signed.signed,
        leverage: 1,
        risk: dca.risk,
      });
      if (!answer.ok) {
        setRefused(answer.words || tp('refused', { code: answer.code }));
        return;
      }
      setStarted(true);
    } catch {
      setRefused(tp('refused', { code: 'OTHER' }));
    } finally {
      setBusy(false);
    }
  };

  const ready = access === 'ready' && status === 'connected' && wallet !== null && Boolean(owner && agent);
  const blocked = ready && flat.blocked === 'NOT_FLAT' && flat.ask !== null;
  const settling = ready && flat.blocked === 'SETTLING';
  const enabling = busyNow === 'key' || busyNow === 'builder' || signing !== null;

  let gate: Gate;
  if (typeof window !== 'undefined' && !isSignerWindow(window)) gate = { note: tg('new.live.mainWindow'), warn: true, hold: true };
  else if (dca.coin.includes(':')) gate = { note: tb('problems.MARKET'), warn: true, hold: true };
  else if (status !== 'connected') gate = { note: tp('noWallet'), wallet: true };
  else if (access === 'loading') gate = { note: tg('new.live.reading') };
  else if (access === 'listed') gate = { note: tg('new.live.listed'), warn: true };
  else if (access === 'unfunded')
    gate = { note: tg('new.live.unfunded'), act: ways.length > 0 ? { label: tg('new.live.deposit'), onClick: () => useDeposit.getState().show() } : { label: tg('new.live.deposit'), href: HL.app } };
  else if (access === 'off' || access === 'replaced' || access === 'fee')
    gate = {
      note: `${access === 'replaced' ? `${tt('panel.replaced')} ` : ''}${tg('new.live.enable')}`,
      quiet: tt('panel.key'),
      act: {
        label: enabling && step ? (step.of > 1 ? tt('panel.confirmStep', { at: String(step.at), of: String(step.of) }) : tt('panel.confirm')) : tt('panel.enable'),
        onClick: () => wallet && void useTrading.getState().enable(wallet.provider),
        disabled: enabling || busyNow !== null || !wallet,
      },
    };
  else if (access === 'paused') gate = { note: tg('new.live.paused'), warn: true };
  else if (blocked && flat.ask)
    gate = asking
      ? { note: tg('fixText', { what: asking.what, coin: dca.name }), warn: true, act: { label: tg('fixAct', { what: asking.what }), onClick: clear, disabled: busyNow !== null || !armed, danger: true } }
      : { note: tg('problems.NOT_FLAT'), warn: true, act: { label: tg('fix', { what: flat.ask.what, coin: dca.name }), onClick: () => setAsking(flat.ask) } };
  else if (settling) gate = { note: tg('problems.SETTLING') };
  else gate = { quiet: tb('newDca.footLive') };

  return (
    <dialog
      ref={ref}
      className={d.dialog}
      aria-labelledby="dca-live-title"
      data-dca-live-start=""
      onClose={onClose}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
    >
      <div className={d.dlgBox}>
        <div className={d.dlgHead}>
          <h2 id="dca-live-title" className={d.dlgTitle}>
            DCA · {dca.name}-USD
          </h2>
          <button type="button" className={d.dlgX} aria-label={tg('new.live.close')} disabled={busy} onClick={() => ref.current?.close()}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </div>

        <dl className={s.rows}>
          <div>
            <dt>{tb('newDca.head.every')}</dt>
            <dd>
              {tb('newDca.presetSub', { amount: usd(dca.params.amountUsd, false), buys: String(dca.params.buys), every: every(dca.params.everyHours) })}
            </dd>
          </div>
          <div>
            <dt>{tb('newDca.budget')}</dt>
            <dd>
              {usd(dca.budget, false)}
              <small>{tb('newDca.days', { count: Math.round(dca.days) })}</small>
            </dd>
          </div>
          <div>
            <dt>{tb('newDca.stopLine')}</dt>
            <dd className={s.liq}>{px(dca.params.stopLine)}</dd>
          </div>
          <div>
            <dt>{tb('newDca.worst')}</dt>
            <dd>{tg('new.live.stopsValue', { loss: usd(dca.maxLoss) })}</dd>
          </div>
        </dl>

        {!started && gate.note && (
          <p className={gate.warn ? d.dlgSaid : s.note} role="status" data-live-gate="">
            {gate.note}
          </p>
        )}
        {!started && asking?.what === 'orders' && (
          <ul className={s.orders} data-live-fix-orders="">
            {asking.orders.map((o) => (
              <li key={o.oid}>
                {o.side === 'buy' ? tg('new.live.buy') : tg('new.live.sell')} {Number(o.size.toFixed(8))} {dca.name} · {px(o.triggerPrice ?? o.limitPrice)}
              </li>
            ))}
          </ul>
        )}
        {!started && gate.quiet && <p className={s.runs}>{gate.quiet}</p>}
        {refused && !blocked && !started && (
          <p className={d.dlgSaid} role="alert">
            {refused}
          </p>
        )}
        {started && (
          <p className={x.done} role="status">
            {tp('started')}
          </p>
        )}

        <div className={d.dlgActs}>
          <button type="button" className={d.cancel} disabled={busy} onClick={() => ref.current?.close()}>
            {started ? tg('new.live.close') : tg('new.live.cancel')}
          </button>
          {started ? (
            <a className={x.go} href={href(BOTS_PAGE_PATH)}>
              {tg('new.live.toBots')}
            </a>
          ) : gate.wallet ? (
            <ConnectWallet wide onClick={() => useConnectWindow.getState().show()} className={s.wallet} />
          ) : gate.act?.href ? (
            <a className={x.go} href={gate.act.href} target="_blank" rel="noopener noreferrer">
              {gate.act.label}
            </a>
          ) : gate.act ? (
            <button key={gate.act.danger ? 'answer' : 'step'} type="button" className={gate.act.danger ? `${x.go} ${s.danger}` : x.go} disabled={gate.act.disabled} onClick={gate.act.onClick} data-live-step="">
              {gate.act.label}
            </button>
          ) : (
            <button type="button" className={x.go} disabled={gate.hold || !ready || settling || busy || !market || !account} onClick={() => void go()} data-going={busy ? '' : undefined} data-dca-live-go="">
              {busy ? tp('signing') : tp('sign')}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
