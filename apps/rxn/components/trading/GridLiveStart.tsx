'use client';

import { useEffect, useRef, useState } from 'react';
import { HYPERLIQUID_BASE_MAKER_RATE } from '../../engine/ticket.ts';
import { HYPERLIQUID_BASE_TAKER_RATE, MIN_ORDER_USD } from '../../engine/market.ts';
import { GRID_RANGE } from '../../engine/grid-range.ts';
import { useFormat, useHref, useT } from '@/i18n/client';
import { BOTS_PAGE_PATH } from '@/lib/bots/paths';
import { useDeposit } from '@/lib/deposit/store';
import { useMarket } from '@/lib/market/store';
import { HL } from '@/lib/network';
import { algoPassiveTenths } from '@/lib/trading/algo/fee';
import type { LiveStartGrid } from '@/lib/bots/live-start';
import { defaultFloor, GRID_LOSS_MIN_USD, isGridCloid } from '@/lib/trading/algo/grid';
import { MAX_GRIDS, useGrids } from '@/lib/trading/algo/grid-store';
import { isSignerWindow } from '@/lib/trading/key';
import { builderStanding, useTrading } from '@/lib/trading/store';
import { hyperliquidRateOn } from '@/lib/trading/tools/quote';
import { builderRides, orderTenthsOn } from '@/lib/trading/tools/tools';
import { useWallet } from '@/lib/wallet/store';
import { gridFixAnswer, gridFixOf, type GridFixAsk } from './grid-fix';
import { ConnectWallet } from '../ConnectWallet';
import { useConnectWindow } from './ConnectWindow';
import { useDexAccount, useTradeMarket, useTradeT } from './hooks';
import { useAccess } from './parts';
import d from '../bots/page.module.css';
import x from '../bots/server.module.css';
import s from './grid-live-start.module.css';

/** The step the window still needs: its line (a warning, or plain), a quiet line under it, and its one act. */
type Gate = Readonly<{
  note?: string;
  warn?: boolean;
  /** Nothing to start from here: the grid's own button stays off. */
  hold?: boolean;
  /** The act is the site's one wallet button (`ConnectWallet`), which opens the wallets' window. */
  wallet?: boolean;
  quiet?: string;
  act?: Readonly<{ label: string; onClick?: () => void; href?: string; disabled?: boolean; danger?: boolean }>;
}>;

/** How long a close or a cancel waits before its button answers: a double click on «Close position» never closes it. */
const ARM_MS = 600;

/** How long the window waits for the grid's first orders before it goes to the bots page anyway. */
const FIRST_ORDERS_MS = 6_000;

/**
 * A grid with real money started where it was set: the new grid's screen opens this window — the grid in a
 * few rows, then the one step it still needs, in place: a wallet, money on Hyperliquid, trading turned on (the RXN key
 * and its rate: one or two signatures), a position or orders of the person's own on its market cleared — and then its
 * start, the live grid's own (`grid-store.ts` `start`, as the terminal's panel starts it). Started, it waits for its
 * first orders on the book and goes to the bots page, where it runs on. Loaded only in a build that trades with the live
 * grid on (`RXN_TRADING`, `RXN_GRID`): through the trading door (`BotsLive`, part `start`) and the grid's flagged chunk
 * (`BotsGrid`), which loads the live grid's panel module with it — and with it the person's own rules every start hears.
 */
export function GridLiveStart({ grid, onClose }: { grid: LiveStartGrid; onClose: () => void }) {
  const t = useT('grid');
  const f = useFormat();
  const href = useHref();
  const ref = useRef<HTMLDialogElement>(null);
  const status = useWallet((st) => st.status);
  const wallet = useWallet((st) => st.wallet);
  const { access } = useAccess();
  const market = useTradeMarket(grid.coin);
  const account = useDexAccount(grid.coin);
  const orders = useTrading((st) => st.orders);
  const profile = useTrading((st) => st.profile);
  const config = useTrading((st) => st.config);
  const busyNow = useTrading((st) => st.busy);
  const ruled = useGrids((st) => (st.ruled?.coin === grid.coin ? st.ruled.why : null));
  const ways = useDeposit((st) => st.ways);
  const tt = useTradeT();
  const signing = useTrading((st) => st.signing);
  const step = useTrading((st) => st.step);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [asking, setAsking] = useState<GridFixAsk | null>(null);
  /* A close or a cancel is asked once more, and its button waits a moment: a double click never answers the question. */
  const [armed, setArmed] = useState(false);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  useEffect(() => {
    setArmed(false);
    if (!asking) return;
    const arm = setTimeout(() => setArmed(true), ARM_MS);
    return () => clearTimeout(arm);
  }, [asking]);

  /*
   * Started: the bots page once its first orders rest on the book, or after a few seconds — a page load, as every way
   * between pages here (the page's policy, `tests/csp.test.mjs`); the grid's store keeps the grid and its orders and
   * picks them up there (`remember`, `recover`). A grid that ended at its first step stays here with its reason.
   */
  const mine = useGrids((st) => st.grids.find((g) => g.coin === grid.coin) ?? null);
  const placed = mine !== null && mine.state === 'running' && mine.oids.length > 0;
  const resting = mine !== null && mine.state === 'running' && (orders ?? []).some((o) => o.coin === grid.coin && isGridCloid(o.cloid, mine.key));
  const endedNow = started && mine !== null && mine.state === 'stopped';
  useEffect(() => {
    if (!started || endedNow) return;
    const go = () => location.assign(href(BOTS_PAGE_PATH));
    const wait = setTimeout(go, placed || resting ? 600 : FIRST_ORDERS_MS);
    return () => clearTimeout(wait);
  }, [started, endedNow, placed, resting, href]);

  const usd = (v: number, cents = true) => f.usd(v, { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  const px = (v: number) => f.number(v, { maximumFractionDigits: v >= 10_000 ? 0 : v >= 1_000 ? 1 : v >= 1 ? 4 : 6 });
  const lines = grid.plan.lines;

  /* What keeps the market from a grid: the person's own position, then their own orders — the one step that clears it. */
  const held = account?.positions.some((p) => p.coin === grid.coin && p.size !== 0) ?? false;
  const flat = gridFixOf(grid.coin, held, orders);
  const clear = () => {
    const answer = gridFixAnswer(asking, { coin: grid.coin, held, mine: flat.mine });
    if (answer.kind === 'ask') return setAsking(answer.ask);
    setAsking(null);
    if (answer.kind === 'close') void useTrading.getState().close(grid.coin, 1);
    else if (answer.kind === 'cancel') void useTrading.getState().cancelMarket(grid.coin, false, answer.oids);
  };

  const go = async () => {
    if (!market || !account || busy) return;
    /* The grid was counted when this window opened: the price must still stand inside its range, as the panel checks. */
    const mark = useMarket.getState().ctx[grid.coin]?.markPx ?? market.mark;
    if (!mark || mark <= lines[0]! || mark >= lines[lines.length - 1]!) return setRefused('OUTSIDE');
    setBusy(true);
    setRefused(null);
    try {
      /* The account's own maker rate on this market and RXN's algorithm rate while its builder fee rides; the taker's for
         a stop's close at the market — the same as the terminal's grid panel counts (`LiveGrid.tsx`). */
      const venue = hyperliquidRateOn(typeof profile?.makerRate === 'number' && Number.isFinite(profile.makerRate) ? profile.makerRate : HYPERLIQUID_BASE_MAKER_RATE, market);
      const rides = builderRides(builderStanding(config, profile));
      const rxn = rides ? algoPassiveTenths(market.growth === true) / 100_000 : 0;
      const taker = hyperliquidRateOn(typeof profile?.takerRate === 'number' && Number.isFinite(profile.takerRate) ? profile.takerRate : HYPERLIQUID_BASE_TAKER_RATE, market) + (rides ? orderTenthsOn(market) / 100_000 : 0);
      const why = await useGrids.getState().start({
        coin: grid.coin,
        plan: grid.plan,
        leverage: grid.leverage,
        maxLoss: grid.maxLoss,
        floor: defaultFloor(account.withdrawable),
        spacing: grid.spacing,
        perOrderUsd: grid.perOrderUsd,
        makerRate: venue + rxn,
        takerRate: taker,
        pauseMs: GRID_RANGE.pauseMs,
        perDay: GRID_RANGE.perDay,
        maxLeverage: grid.maxLeverage,
        follow: grid.follow,
      });
      if (why === null) setStarted(true);
      else setRefused(why);
    } catch {
      setRefused('REFUSED');
    } finally {
      setBusy(false);
    }
  };

  const refusedWords = (code: string) =>
    code === 'PLAN' ? (ruled ?? t('problems.NO_KEY')) : t(`problems.${code}` as 'problems.RANGE', { max: String(MAX_GRIDS), free: usd(account?.withdrawable ?? 0), floor: usd(defaultFloor(account?.withdrawable ?? 0)), least: usd(GRID_LOSS_MIN_USD), min: `$${MIN_ORDER_USD}` });

  /*
   * The one step the grid still needs: a line of what and why, and the window's one orange button turned into that step —
   * connect, deposit, turn trading on, clear the market — until it is the grid's own «Confirm and start».
   */
  const ready = access === 'ready' && status === 'connected' && wallet !== null;
  const blocked = ready && flat.blocked === 'NOT_FLAT' && flat.ask !== null;
  const settling = ready && flat.blocked === 'SETTLING';
  const enabling = busyNow === 'key' || busyNow === 'builder' || signing !== null;
  let gate: Gate;
  if (typeof window !== 'undefined' && !isSignerWindow(window)) gate = { note: t('new.live.mainWindow'), warn: true, hold: true };
  /* A HIP-3 market takes no live grid yet: said at once, not after every step. */
  else if (grid.coin.includes(':')) gate = { note: t('problems.MARKET'), warn: true, hold: true };
  else if (status !== 'connected') gate = { note: t('new.live.connect'), wallet: true };
  else if (access === 'loading') gate = { note: t('new.live.reading') };
  else if (access === 'listed') gate = { note: t('new.live.listed'), warn: true };
  else if (access === 'unfunded')
    gate = { note: t('new.live.unfunded'), act: ways.length > 0 ? { label: t('new.live.deposit'), onClick: () => useDeposit.getState().show() } : { label: t('new.live.deposit'), href: HL.app } };
  else if (access === 'off' || access === 'replaced' || access === 'fee')
    gate = {
      note: `${access === 'replaced' ? `${tt('panel.replaced')} ` : ''}${t('new.live.enable')}`,
      quiet: tt('panel.key'),
      act: {
        label: enabling && step ? (step.of > 1 ? tt('panel.confirmStep', { at: String(step.at), of: String(step.of) }) : tt('panel.confirm')) : tt('panel.enable'),
        onClick: () => wallet && void useTrading.getState().enable(wallet.provider),
        disabled: enabling || busyNow !== null || !wallet,
      },
    };
  else if (access === 'paused') gate = { note: t('new.live.paused'), warn: true };
  else if (blocked && flat.ask)
    gate = asking
      ? { note: t('fixText', { what: asking.what, coin: grid.name }), warn: true, act: { label: t('fixAct', { what: asking.what }), onClick: clear, disabled: busyNow !== null || !armed, danger: true } }
      : { note: t('problems.NOT_FLAT'), warn: true, act: { label: t('fix', { what: flat.ask.what, coin: grid.name }), onClick: () => setAsking(flat.ask) } };
  else if (settling) gate = { note: t('problems.SETTLING') };
  else gate = { quiet: t('new.live.runs') };

  return (
    <dialog
      ref={ref}
      className={d.dialog}
      aria-labelledby="grid-live-title"
      data-grid-live-start=""
      onClose={onClose}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
    >
      <div className={d.dlgBox}>
        <div className={d.dlgHead}>
          <h2 id="grid-live-title" className={d.dlgTitle}>
            {t('new.live.title', { coin: grid.name })}
          </h2>
          <button type="button" className={d.dlgX} aria-label={t('new.live.close')} disabled={busy} onClick={() => ref.current?.close()}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </div>

        <dl className={s.rows}>
          <div>
            <dt>{t('new.side')}</dt>
            <dd className={grid.plan.side === 'long' ? s.long : s.short}>
              {grid.plan.side === 'long' ? t('new.long') : t('new.short')} · {grid.leverage}×
            </dd>
          </div>
          <div>
            <dt>{t('new.range')}</dt>
            <dd>
              {px(lines[0]!)} – {px(lines[lines.length - 1]!)}
              <small>
                {t('new.grids', { count: lines.length - 1 })}
                {grid.follow && <> · {t('new.live.follows')}</>}
              </small>
            </dd>
          </div>
          <div>
            <dt>{t('new.amount')}</dt>
            <dd>
              {usd(grid.investment, false)}
              <small>
                {t('new.perOrder')} ≈ {usd(grid.perOrderUsd)}
              </small>
            </dd>
          </div>
          <div>
            <dt>{t('new.liquidation')}</dt>
            <dd className={grid.liquidation !== null ? s.liq : s.safe}>{grid.liquidation !== null ? `≈ ${px(grid.liquidation)}` : t('new.noLiquidation')}</dd>
          </div>
          <div>
            <dt>{t('new.live.stops')}</dt>
            <dd>{t('new.live.stopsValue', { loss: usd(grid.maxLoss) })}</dd>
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
                {o.side === 'buy' ? t('new.live.buy') : t('new.live.sell')} {Number(o.size.toFixed(8))} {grid.name} · {px(o.triggerPrice ?? o.limitPrice)}
              </li>
            ))}
          </ul>
        )}
        {!started && gate.quiet && <p className={s.runs}>{gate.quiet}</p>}
        {refused && !blocked && !started && (
          <p className={d.dlgSaid} role="alert">
            {refusedWords(refused)}
          </p>
        )}
        {started && !endedNow && (
          <p className={x.done} role="status">
            {t('new.live.started')}
          </p>
        )}
        {endedNow && mine && (
          <p className={d.dlgSaid} role="alert">
            {t('ended', { why: mine.end ?? 'other' })}
            {mine.words ? ` ${mine.words}` : ''}
          </p>
        )}

        <div className={d.dlgActs}>
          <button type="button" className={d.cancel} disabled={busy} onClick={() => ref.current?.close()}>
            {started ? t('new.live.close') : t('new.live.cancel')}
          </button>
          {started ? (
            <a className={x.go} href={href(BOTS_PAGE_PATH)}>
              {t('new.live.toBots')}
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
            <button type="button" className={x.go} disabled={gate.hold || !ready || settling || busy || !market || !account} onClick={() => void go()} data-going={busy ? '' : undefined} data-grid-live-go="">
              {busy ? t('new.starting') : t('new.live.go')}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
