'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { tokenWire } from '../../engine/dex-money.ts';
import type { SpotQuote, SpotRequest } from '../../engine/spot-order.ts';
import { useFormat, useT } from '@/i18n/client';
import { settingsNow } from '@/lib/bar/use-settings';
import { etaParts, readFees, type ChainFee, type UnitChain } from '@/lib/deposit/unit';
import { formatPrice, isSpotCoin } from '@/lib/market/hyperliquid';
import { HL } from '@/lib/network';
import { readSpotFills, readSpotHoldings, readSpotOrders, withRestingFills, type SpotFill, type SpotHolding, type SpotOrderRow } from '@/lib/spot/account';
import { bookAtSend } from '@/lib/spot/fresh';
import { restLineGone } from '@/lib/spot/said';
import { unitCoins } from '@/lib/deposit/spot-unit';
import { labelOf, type ListedPair } from '@/lib/spot/list';
import { useSpot } from '@/lib/spot/store';
import { isSignerWindow } from '@/lib/trading/key';
import { speakSpot, spotTradeWords, type SpotNames } from '@/lib/trading/spot-words';
import { builderStanding, useTrading } from '@/lib/trading/store';
import { builderRides } from '@/lib/trading/tools/tools';
import { MOVE_SETTLE_MS, spotShortfall } from '@/lib/trading/transfer';
import { useWallet } from '@/lib/wallet/store';
import { useBookFresh, useListFigures, usePairBook, usePairPrice } from '../spot/pro/hooks';
import { MoveBox, TransfersView, type MineTab, type UnitRow } from '../spot/pro/Mine';
import { BalancesView, ExampleRows, OrdersView, PastView, TradesView, type Held } from '../spot/pro/MineViews';
import p from '../spot/pro/pro.module.css';
import type { DeskMode } from '@/lib/spot/desk';
import { PracticeMine, PracticeRunner, PracticeTicket } from './spot-pro/Practice';
import { TicketForm } from './spot-pro/TicketForm';
import { UnitIn, UnitOut } from './spot-pro/UnitWay';
import { Confirm } from './Confirm';
import { useTradeT } from './hooks';
import { useAccess } from './parts';
import { StartSteps, useStartShown } from './StartSteps';
import { Connect, Enable, Note } from './TradePanel';

/**
 * The spot market page's trading parts, through the door to trading code. Live, on the person's own account:
 * the ticket — its first steps (connect, fund, turn trading on) as the terminal's own, then the spot form on the
 * account's free balances, sent as the spot ticket's order (`placeSpot`, the engine's quote, RXN's key) — and under the
 * chart its balances with what they cost (Hyperliquid's own `entryNtl`), its open spot orders with Cancel, its spot
 * trades and orders as they ended, and its transfers: Perp ⇄ Spot signed by the wallet (or one line for a unified
 * account), real BTC, ETH and SOL in and out through Unit, each coin's own way opened under its row with its minimum beside the
 * address (`./spot-pro/UnitWay.tsx`). In
 * practice, the same ticket and tabs on a paper account (`./spot-pro/Practice.tsx`); the runner weighs its resting
 * orders against the market.
 */
export default function SpotProLive(
  props:
    | Readonly<{ part: 'ticket'; mode: DeskMode; pair: ListedPair }>
    | Readonly<{ part: 'mine'; mode: DeskMode; tab: MineTab; list: readonly ListedPair[]; choose: (pair: ListedPair) => void; phone: boolean }>
    | Readonly<{ part: 'runner'; pair: ListedPair | null }>,
) {
  if (props.part === 'runner') return <PracticeRunner pair={props.pair} />;
  if (props.part === 'ticket') return props.mode === 'practice' ? <PracticeTicket pair={props.pair} /> : <LiveTicket pair={props.pair} />;
  if (props.mode === 'practice') return <PracticeMine tab={props.tab} list={props.list} choose={props.choose} phone={props.phone} />;
  return <LiveMine tab={props.tab} list={props.list} choose={props.choose} phone={props.phone} />;
}

/* ---------------------------------------------------------------- ticket -- */

function LiveTicket({ pair }: { pair: ListedPair }) {
  const say = useTradeT();
  const status = useWallet((st) => st.status);
  const vaultError = useTrading((st) => st.vaultError);
  const { access } = useAccess();
  const steps = useStartShown(access);
  if (!isSignerWindow(window)) return <p className={p.quiet}>{say('store.mainWindow')}</p>;
  if (status !== 'connected') return <LiveForm pair={pair} action={<Connect />} />;
  if (vaultError) return <p className={p.bad}>{say('panel.vaultError')}</p>;
  /* While the account is read the form already stands — the side, the price, the amount — and only its button waits:
     one quiet line in the button's place, never a panel emptied down to it. */
  if (access === 'loading') return <LiveForm pair={pair} action={<p className={p.quiet} data-testid="ticket-reading">{say('positions.readingAccount')}</p>} />;
  if (access === 'listed') return <p className={p.bad}>{say('panel.listed')}</p>;
  if (steps) return <StartSteps step={steps}>{steps === 'enable' && <Enable replaced={access === 'replaced'} />}</StartSteps>;
  if (access === 'ready' || access === 'paused') return <LiveForm pair={pair} paused={access === 'paused'} />;
  return <Enable replaced={access === 'replaced'} />;
}

function LiveForm({ pair, action, paused = false }: { pair: ListedPair; action?: ReactNode; paused?: boolean }) {
  const t = useT('spot');
  const words = useT('spotTicket');
  const f = useFormat();
  speakSpot(words);
  const connected = action === undefined;
  const holdings = useTrading((st) => st.outcomes);
  const profile = useTrading((st) => st.profile);
  const config = useTrading((st) => st.config);
  const busy = useTrading((st) => st.busy);
  const signing = useTrading((st) => st.signing);
  const perpsFree = useTrading((st) => st.accounts?.['']?.withdrawable ?? null);
  const movedAt = useTrading((st) => st.movedAt);
  const wallet = useWallet((st) => st.wallet);
  const view = usePairBook(pair.coin, 'full', false);
  const fresh = useBookFresh(view);
  const mid = usePairPrice(pair);
  /* The book and the price of this moment, for an order that goes later: a confirmation may stand open while they move. */
  const viewNow = useRef(view);
  viewNow.current = view;
  const midNow = useRef(mid);
  midNow.current = mid;
  const orders = useTrading((st) => st.orders);
  const note = useTrading((st) => st.note);
  const [review, setReview] = useState<Readonly<{ go: () => void; title: string; cost: number; amount: string; price: string }> | null>(null);
  /* The order the last line said rests, and that line: once the order no longer rests, the line goes. */
  const [rest, setRest] = useState<Readonly<{ oid: number; text: string }> | null>(null);

  /* The spot balance: on opening, every 15 s while seen, and after each trade (the store reads it again itself). */
  useEffect(() => {
    if (!connected) return;
    void useTrading.getState().readSpotBalances();
    const timer = setInterval(() => document.visibilityState === 'visible' && void useTrading.getState().readSpotBalances(), 15_000);
    return () => clearInterval(timer);
  }, [connected, pair.coin]);

  const base = connected ? (holdings?.tokens.get(pair.base) ?? (holdings ? 0 : null)) : null;
  const quoteFree = connected ? (holdings?.tokens.get(pair.quote) ?? (holdings ? 0 : null)) : null;
  const rides = connected ? builderRides(builderStanding(config, profile)) : config === null || config.builder !== null;
  const rates = { taker: profile?.spotTakerRate ?? null, maker: profile?.spotMakerRate ?? null };
  const names: SpotNames = { base: pair.name, quote: pair.quote, pair: labelOf(pair) };
  const usd = (v: number) => f.usd(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const px = (v: number) => formatPrice(v, pair.pxSz);
  const settling = movedAt !== null && Date.now() - movedAt < MOVE_SETTLE_MS;
  const mode = profile?.mode ?? null;

  const send = (request: SpotRequest, quote: SpotQuote) => {
    const ticketPair = { asset: pair.asset, coin: pair.coin, base: pair.base, quote: pair.quote, szDecimals: pair.szDecimals, stable: pair.stable };
    /* The book as it is when the order goes — after the confirmation too, never the one of the press — with how long ago
       the venue spoke of it: none, or not live, and the order does not go (`placeSpot`). */
    const go = () => {
      const now = bookAtSend(viewNow.current, Date.now());
      setRest(null);
      void useTrading
        .getState()
        .placeSpot(request, { pair: ticketPair, mid: midNow.current, book: now.book, priceAgeMs: now.priceAgeMs, perp: pair.perp ?? pair.coin, words: (o) => spotTradeWords(o, request.side, names, px) })
        .then((o) => {
          const leg = o?.legs[0];
          if (o && leg?.kind === 'resting') setRest({ oid: leg.oid, text: spotTradeWords(o, request.side, names, px) });
        });
    };
    if (!settingsNow().openConfirm) return go();
    const coins = f.number(quote.sizeNumber, { maximumFractionDigits: Math.max(0, pair.szDecimals) });
    setReview({
      go,
      title: t(request.side === 'buy' ? 'ticket.goBuy' : 'ticket.goSell', { name: pair.name }),
      cost: quote.cost,
      amount: `${coins} ${pair.name} · ${usd(quote.notional)}`,
      price: quote.price === null ? '—' : request.type === 'market' ? t('ticket.worst', { price: px(Number(quote.price)) }) : px(Number(quote.price)),
    });
  };
  /* The line under the button says «rests» only while the order rests: filled or cancelled since, it goes. */
  const restGone = restLineGone(rest, orders, note?.text ?? null);

  /* Short in spot with the dollars on the perps of a standard account: one move, signed by the wallet, then the buy. */
  const fix = (quote: SpotQuote) => {
    if (!connected || quote.side !== 'buy' || quote.problem !== 'NOT_ENOUGH' || settling || mode !== 'standard' || !wallet) return null;
    const move = spotShortfall({ usd: quote.held, quote: pair.quote, spot: quoteFree, perpsFree, unified: false });
    if (move === null) return null;
    return (
      <div className={p.moveNeed}>
        <p className={p.quiet}>{t('move.needed', { usd: usd(move) })}</p>
        <button type="button" className={p.act} disabled={busy !== null || signing !== null} onClick={() => void useTrading.getState().toSpot(wallet.provider, move)} data-testid="spot-move-needed">
          {signing === 'move' ? t('move.confirm') : t('move.act', { usd: usd(move) })}
        </button>
      </div>
    );
  };

  return (
    <>
      <TicketForm
        pair={pair}
        mid={mid}
        book={fresh.book}
        held={fresh.held}
        balances={{ base, quote: quoteFree }}
        rates={rates}
        builderRides={rides}
        onSend={connected ? send : undefined}
        action={action}
        busy={busy === 'order'}
        buyHeld={paused}
        fix={fix}
        note={restGone ? null : <Note anyMarket />}
      />
      <Confirm
        open={review !== null}
        title={review?.title ?? ''}
        act={t('ticket.confirm')}
        onAct={() => {
          const go = review?.go;
          setReview(null);
          go?.();
        }}
        onClose={() => setReview(null)}
      >
        <dl className={p.review} data-testid="spot-review">
          <div>
            <dt>{t('ticket.amount')}</dt>
            <dd>{review?.amount ?? '—'}</dd>
          </div>
          <div>
            <dt>{t('ticket.price')}</dt>
            <dd>{review?.price ?? '—'}</dd>
          </div>
          <div>
            <dt>{t('ticket.full')}</dt>
            <dd>{usd(review?.cost ?? 0)}</dd>
          </div>
        </dl>
      </Confirm>
    </>
  );
}

/* ------------------------------------------------------------------ mine -- */

/** How often the holdings are read while seen; the store's own read after each trade moves them sooner. */
const HOLDINGS_EVERY_MS = 15_000;
const HISTORY_EVERY_MS = 30_000;

/**
 * The account's spot holdings, read on the clock while seen and again whenever the store reads its spot balance.
 * `failed` — the last read did not answer and nothing was read before it: the page says so and offers to read again,
 * never «Reading…» for good. A read that fails after a good one keeps the good one on screen.
 */
function useHoldings(owner: string | null): Readonly<{ map: ReadonlyMap<string, SpotHolding> | null; failed: boolean; again: () => void }> {
  const [held, setHeld] = useState<Readonly<{ owner: string; map: ReadonlyMap<string, SpotHolding> }> | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [nudge, setNudge] = useState(0);
  const outcomes = useTrading((st) => st.outcomes);
  useEffect(() => {
    if (!owner) return;
    let live = true;
    const read = () => {
      if (document.hidden) return;
      readSpotHoldings(owner).then(
        (map) => {
          if (!live) return;
          setHeld({ owner, map });
          setFailed(null);
        },
        () => live && setFailed(owner),
      );
    };
    read();
    const timer = setInterval(read, HOLDINGS_EVERY_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [owner, outcomes, nudge]);
  const map = owner && held?.owner === owner ? held.map : null;
  return { map, failed: map === null && failed === owner, again: () => (setFailed(null), setNudge((n) => n + 1)) };
}

type History = Readonly<{ fills: readonly SpotFill[] | null; orders: readonly SpotOrderRow[] | null; failed: Readonly<{ fills: boolean; orders: boolean }>; again: () => void }>;

/** The account's spot trades and orders as they ended: read while the history is open; a read that did not answer is said. */
function useHistory(owner: string | null, on: boolean, pairs: ReadonlyMap<string, Readonly<{ pair: string; base: string; quote: string }>>): History {
  const [read, setRead] = useState<Readonly<{ owner: string; fills: readonly SpotFill[] | null; orders: readonly SpotOrderRow[] | null; failed: Readonly<{ fills: boolean; orders: boolean }> }> | null>(null);
  const [nudge, setNudge] = useState(0);
  const pairsRef = useRef(pairs);
  pairsRef.current = pairs;
  useEffect(() => {
    if (!owner || !on) return;
    let live = true;
    const go = () => {
      if (document.hidden) return;
      void Promise.all([readSpotFills(owner, pairsRef.current).catch(() => null), readSpotOrders(owner).catch(() => null)]).then(([fills, orders]) => {
        if (!live) return;
        /* What was read before stays when a later read fails: a table never empties for a missed answer. */
        setRead((was) => {
          const kept = was?.owner === owner ? was : null;
          return { owner, fills: fills ?? kept?.fills ?? null, orders: orders ?? kept?.orders ?? null, failed: { fills: fills === null && !kept?.fills, orders: orders === null && !kept?.orders } };
        });
      });
    };
    go();
    const timer = setInterval(go, HISTORY_EVERY_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [owner, on, nudge]);
  const again = () => {
    setRead((was) => (was ? { ...was, failed: { fills: false, orders: false } } : was));
    setNudge((n) => n + 1);
  };
  const mine = owner && read?.owner === owner ? read : null;
  return { fills: mine?.fills ?? null, orders: mine?.orders ?? null, failed: mine?.failed ?? { fills: false, orders: false }, again };
}

/** «Reading…» while the first read is out; once it failed, the words and a button that reads again. */
function Reading({ failed, again }: { failed: boolean; again: () => void }) {
  const t = useT('spot');
  if (!failed) return <p className={p.quiet}>{t('mine.reading')}</p>;
  return (
    <p className={p.bad} role="alert" data-testid="spot-read-failed">
      {t('mine.failed')}{' '}
      <button type="button" className={p.textButton} onClick={again}>
        {t('mine.retry')}
      </button>
    </p>
  );
}

/** Unit's fees and times, read once while the transfers are open. */
function useUnitFees(on: boolean): Readonly<Partial<Record<UnitChain, ChainFee>>> | null {
  const [fees, setFees] = useState<Readonly<Partial<Record<UnitChain, ChainFee>>> | null>(null);
  useEffect(() => {
    if (!on || fees) return;
    const ctrl = new AbortController();
    readFees(HL.network, fetch, ctrl.signal).then(setFees, () => setFees({}));
    return () => ctrl.abort();
  }, [on, fees]);
  return fees;
}

/** How long the account's mode may take to read before the line offers to read it again. */
const MODE_WAIT_MS = 5_000;

/**
 * The account's mode not read yet: «Reading…», and after a few seconds the words and a button that asks Hyperliquid
 * again — the move between perps and spot never just stays away.
 */
function ModeReading() {
  const [late, setLate] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    setLate(false);
    const timer = setTimeout(() => setLate(true), MODE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [tries]);
  const again = () => {
    setTries((n) => n + 1);
    const trading = useTrading.getState();
    void (trading.profile ? trading.marginSure() : trading.readAgain());
  };
  return (
    <div data-testid="spot-move-reading">
      <Reading failed={late} again={again} />
    </div>
  );
}

function LiveMine({ tab, list, choose, phone }: { tab: MineTab; list: readonly ListedPair[]; choose: (pair: ListedPair) => void; phone: boolean }) {
  const t = useT('spot');
  const wallet = useT('wallet');
  const f = useFormat();
  const status = useWallet((st) => st.status);
  const provider = useWallet((st) => st.wallet?.provider ?? null);
  const owner = useTrading((st) => (status === 'connected' ? st.owner : null));
  const orders = useTrading((st) => st.orders);
  const pending = useTrading((st) => st.pending);
  const mode = useTrading((st) => st.profile?.mode ?? null);
  const perpFree = useTrading((st) => st.accounts?.['']?.withdrawable ?? null);
  const signing = useTrading((st) => st.signing);
  const read = useSpot((st) => st.read);
  const figures = useListFigures();
  const { map: holdings, failed: holdingsFailed, again: readHoldingsAgain } = useHoldings(owner);
  /* Every spot pair of the venue by its coin: an order on a pair the list leaves out is still named and cancelled. */
  const markets = useMemo(() => new Map((read?.markets ?? []).map((m) => [m.coin, m])), [read]);
  const [past, setPast] = useState<'trades' | 'orders'>('trades');
  const byBase = useMemo(() => new Map(list.map((pair) => [pair.base, pair])), [list]);
  const byCoin = useMemo(() => new Map(list.map((pair) => [pair.coin, pair])), [list]);
  const named = useMemo(() => new Map(list.map((pair) => [pair.coin, { pair: labelOf(pair), base: pair.base, quote: pair.quote }])), [list]);
  const history = useHistory(owner, tab === 'history', named);
  const fees = useUnitFees(tab === 'transfers' && owner !== null);
  /* The coin whose Unit way is open under its row, and which way. */
  const [unit, setUnit] = useState<Readonly<{ asset: string; way: 'in' | 'out' }> | null>(null);

  if (!owner) return <ExampleRows line={t('mine.guest')} action={<Connect />} />;

  if (tab === 'balances') {
    if (!holdings) return <Reading failed={holdingsFailed} again={readHoldingsAgain} />;
    const held: Held[] = [...holdings.values()].map((h) => {
      const pair = byBase.get(h.coin) ?? null;
      const dollar = h.coin === 'USDC';
      return { token: h.coin, pair, total: h.total, free: h.free, cost: dollar ? null : h.entryNtl, price: pair ? figures.price(pair) : null, dollar };
    });
    return <BalancesView held={held} choose={choose} phone={phone} />;
  }

  if (tab === 'orders') {
    const rows = (orders ?? [])
      .filter((o) => isSpotCoin(o.coin))
      .map((o) => ({ id: o.oid, pair: byCoin.get(o.coin) ?? null, coin: markets.get(o.coin)?.base ?? o.coin, wire: o.coin, side: o.side, price: o.limitPrice, size: o.originalSize > 0 ? o.originalSize : o.size, filled: Math.max(0, (o.originalSize > 0 ? o.originalSize : o.size) - o.size), time: o.time, cancelling: pending[o.oid] !== undefined }));
    return (
      <OrdersView
        rows={rows}
        onCancel={(row) => {
          /* The pair on the list, or any pair of the venue's spot by the order's own coin: its id is the venue's. */
          const wire = rows.find((r) => r.id === row.id)?.wire ?? row.coin;
          const asset = row.pair?.asset ?? markets.get(wire)?.asset ?? null;
          if (asset === null) return;
          void useTrading.getState().cancelSpot({ coin: wire, asset, oid: row.id, perp: row.pair?.perp ?? wire });
        }}
        phone={phone}
      />
    );
  }

  if (tab === 'history') {
    return (
      <div className={p.history}>
        <div className={p.subTabs} role="radiogroup" aria-label={t('mine.history')}>
          {(['trades', 'orders'] as const).map((key) => (
            <button key={key} type="button" role="radio" aria-checked={past === key} className={p.subTab} onClick={() => setPast(key)} data-testid={`spot-history-${key}`}>
              {t(key === 'trades' ? 'mine.trades' : 'mine.pastOrders')}
            </button>
          ))}
        </div>
        {past === 'trades' ? (
          history.fills === null ? (
            <Reading failed={history.failed.fills} again={history.again} />
          ) : (
            <TradesView rows={history.fills.map((fill) => ({ id: `${fill.orderId}:${fill.tradeId}`, pair: byCoin.get(fill.coin) ?? null, coin: markets.get(fill.coin)?.base ?? fill.coin, side: fill.side, price: fill.price, size: fill.size, value: fill.value, fee: fill.feeUsd !== null && fill.builderFeeUsd !== null ? fill.feeUsd + fill.builderFeeUsd : null, pnl: null, time: fill.time }))} phone={phone} />
          )
        ) : history.orders === null ? (
          <Reading failed={history.failed.orders} again={history.again} />
        ) : (
          <PastView rows={withRestingFills(history.orders, orders, history.fills).map((o) => ({ id: o.oid, pair: byCoin.get(o.coin) ?? null, coin: markets.get(o.coin)?.base ?? o.coin, side: o.side, type: o.type, price: o.price, size: o.size, filled: o.filled, status: o.status, time: o.endAt ?? o.placedAt }))} phone={phone} />
        )}
      </div>
    );
  }

  /* Transfers: the perps and spot, then Unit's coins. */
  const usdc = read?.tokens.find((token) => token.index === 0) ?? null;
  const spotFree = holdings?.get('USDC')?.free ?? null;
  /* The account's mode decides the move: a unified account has one balance and Hyperliquid refuses a move between its
     perps and spot. Until the mode is read, no move is offered — a press in that moment would only be refused. */
  const move =
    mode === null ? (
      <ModeReading />
    ) : mode === 'unified' ? (
      <p className={p.moveLine} data-testid="spot-unified">
        {t('move.unified')}
      </p>
    ) : (
      <MoveBox
        perpFree={perpFree}
        spotFree={spotFree}
        busy={signing === 'move'}
        onMove={(toPerp, usd) => {
          if (!provider || !usdc?.tokenId) return;
          void useTrading.getState().moveMoney(provider, { from: toPerp ? 'spot' : '', to: toPerp ? '' : 'spot', token: tokenWire(usdc.name, usdc.tokenId), cents: Math.round(usd * 100), names: { from: t(toPerp ? 'move.spot' : 'move.perp'), to: t(toPerp ? 'move.perp' : 'move.spot') } });
        }}
      />
    );
  /* Each coin's own Unit way, opened under its row: BTC's address for BTC — never a window of every way in. */
  const assets: UnitRow[] = unitCoins(HL.network).map((a) => {
    const fee = fees?.[a.chain] ?? null;
    const eta = etaParts(fee?.eta ?? null);
    const open = unit?.asset === a.asset ? unit.way : null;
    const flip = (way: 'in' | 'out') => setUnit(open === way ? null : { asset: a.asset, way });
    return {
      symbol: a.symbol,
      name: a.name,
      min: f.number(a.min, { maximumFractionDigits: 8 }),
      eta: eta ? wallet('deposit.eta', eta) : null,
      onDeposit: () => flip('in'),
      onWithdraw: () => flip('out'),
      open,
      panel: open === 'in' ? <UnitIn owner={owner} asset={a} fee={fee} /> : open === 'out' ? <UnitOut owner={owner} asset={a} fee={fee} /> : null,
    };
  });
  return (
    <>
      <TransfersView move={move} assets={assets} note={<p className={p.minLine}>{t('unit.note')}</p>} />
      {/* On a desk the ticket beside says what the move did; a phone's ticket is shut, so the line stands here. */}
      {phone && <Note anyMarket />}
    </>
  );
}
