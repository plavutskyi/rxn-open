'use client';

import { useEffect, useState } from 'react';
import { BALANCED_TAKE_AFTER_S, passivePrice, smartPrices, type FillWay } from '../../engine/smart-order.ts';
import { useT } from '@/i18n/client';
import { settingsNow } from '@/lib/bar/use-settings';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useDelisted, useMarket } from '@/lib/market/store';
import { SMART_ORDER } from '@/lib/network';
import { startPaperChase } from '@/lib/practice/algos';
import { marketLimit, venuePrice } from '@/lib/practice/drafts';
import { placeOrder, reducePosition, tell } from '@/lib/practice/engine';
import { ceilingOf, leverageOf, quotePractice, shareAmount, typed, usePracticeForm, type PracticeForm, type PracticeKind, type PracticeQuote, type PracticeUnit } from '@/lib/practice/form';
import { leverageSteps, marketSlippageBps, MIN_ORDER_USD, needsConsentAbove, PRACTICE_SLIPPAGE_BPS, practiceAverage, practiceFees, practiceOpens, RXN_PRACTICE_ALGO_RATE, RXN_PRACTICE_RATE } from '@/lib/practice/rules';
import { usePractice, usePaperState } from '@/lib/practice/store';
import { practicePromise } from '../../engine/receipt.ts';
import { useReceipts } from '@/lib/portfolio/receipts';
import { useTicket } from '@/lib/ticket';
import { defaultCap } from '@/lib/trading/algo/chase';
import { closeWindow, usePhone, useWindows } from '@/lib/window/store';
import { Info } from '../Info';
import { LeverPick } from '../LeverPick';
import { useGridForm } from '../grid/form';
import { Elsewhere } from './Elsewhere';
import { PracticeAlgo, PracticeRunning } from './PracticeBots';
import { PracticeExits } from './PracticeExits';
import { PracticeSimple } from './PracticeSimple';
import { Field } from './amount-field';
import { FillWays, GuardRow, wayLine } from './TicketParts';
import { ProSwitch } from '../simple/SimpleTicket';
import { Delisted } from '../markets/Delisted';
import { PreIpoLine } from '../markets/PreIpo';
import { TicketSkeleton } from '../phone/TicketSkeleton';
import { useSimpleShown } from '../simple/view';
import { usd, usePracticeBook, usePracticeInstrument, usePracticeMarket, usePriceNow } from './hooks';
import s from './practice.module.css';

/** The order kinds, as tabs (`ticket.<kind>` in the dictionary). */
const KINDS: readonly PracticeKind[] = ['market', 'limit', 'stop'];

/** The amount three ways, as the live ticket's: the margin, a size in coins, the loss at the SL. */
const UNITS: readonly PracticeUnit[] = ['margin', 'coins', 'risk'];

// A price belongs to the market it was typed on, and the ticket may be off the screen when the market changes.
useMarket.subscribe((now, before) => {
  if (now.coin !== before.coin) usePracticeForm.getState().set({ price: '', trigger: '', tp: '', sl: '' });
});

const pct = (v: number | null, digits = 1) => (v === null || !Number.isFinite(v) ? '—' : `${(v * 100).toFixed(digits)}%`);

function Seg<T extends string | number | boolean>({
  label,
  items,
  value,
  onChange,
  disabled,
}: {
  label: string;
  items: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
  disabled?: (v: T) => boolean;
}) {
  return (
    <div className={s.seg} role="group" aria-label={label}>
      {items.map(([id, name]) => (
        <button key={String(id)} type="button" aria-pressed={value === id} className={s.segItem} disabled={disabled?.(id)} onClick={() => onChange(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}


/** How far a typed price is from the price now: «+1.2%». */
function distance(price: number | null, from: number | null): string | null {
  if (!price || !from) return null;
  const d = ((price - from) / from) * 100;
  return `${d >= 0 ? '+' : ''}${d.toFixed(Math.abs(d) < 1 ? 2 : 1)}%`;
}

/** A coin as a person reads it: a HIP-3 market's own symbol, without its dex. */
const coinName = (coin: string) => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

/** Basis points as the line says them, never the smaller one: «4.7» (the words add «bps»). */
const bpsFigure = (value: number) => `${value < 10 ? (Math.ceil(value * 10 - 1e-9) / 10).toFixed(1) : Math.ceil(value - 1e-9)}`;

/**
 * Two lines before the button, always in sight: what the order is — «0.0065 BTC ($499) · Liq 38,953 · Cost
 * $0.32» — and its full price, «All-in ≈ 4.7 bps · $0.47»: the fee with what the book's depth adds for its size. The
 * order's details behind the «i», the rules of the fill a press further, under «How it fills».
 */
function Honest({ quote, px, coin, replay, slippageBps, way, kind, entry }: { quote: PracticeQuote; px: (v: number | null) => string; coin: string; replay: boolean; slippageBps: number; /** Passive's or Balanced's full price, when one is picked: the line says that way's. */ way?: Readonly<{ bps: string; usd: string }> | null; kind: PracticeKind; /** The price a market order is measured from: the price now. */ entry: number | null }) {
  const fees = practiceFees();
  const t = useT('practice');
  const bps = (value: number) => t('honest.bps', { n: bpsFigure(value) });
  const name = coinName(coin);
  const slippage = (quote.notional * slippageBps) / 10_000;
  const allIn = quote.fee + slippage;
  const allInBps = quote.notional > 0 ? (allIn / quote.notional) * 10_000 : 0;
  const risk = quote.risk.kind === 'stop' ? t('honest.loseAtSl', { amount: usd(quote.risk.usd) }) : quote.risk.kind === 'account' ? t('honest.atRiskAccount') : t('honest.atRisk', { amount: usd(quote.risk.usd) });
  /* The bill as the live ticket lays it out, in its words kept in practice's own dictionary (a build that does not trade
     has none of the live ticket's): where a market order fills on average for this size on the book, what that adds,
     then Hyperliquid's fee and RXN's on lines of their own. */
  const average = kind === 'market' && entry !== null ? practiceAverage(quote.side, entry, slippageBps) : null;
  const rate = (r: number) => `${(r * 100).toFixed(3)}%`;
  const hyperliquidRate = kind === 'limit' ? fees.hyperliquidMaker : fees.hyperliquidTaker;
  const rows: [string, string][] = [
    [t('honest.size'), `${quote.size} ${name}`],
    [t('honest.value'), usd(quote.notional)],
    [t('honest.margin'), usd(quote.margin)],
    [t('honest.liquidation'), quote.liquidationDistance !== null ? t('honest.away', { price: px(quote.liquidation), distance: pct(quote.liquidationDistance) }) : px(quote.liquidation)],
    ...(average !== null ? [[t('honest.avgFill'), px(average)] as [string, string]] : []),
    [t('honest.slippage'), slippage > 0 ? `${usd(slippage)} · ${bps(slippageBps)}` : t('honest.rests')],
    [t('honest.hyperliquidFee'), `${usd(quote.notional * hyperliquidRate)} · ${rate(hyperliquidRate)}`],
    [t('honest.rxnFee'), `${usd(quote.notional * fees.rxn)} · ${rate(fees.rxn)}`],
    [t('honest.risk'), risk],
  ];
  if (quote.gainAtTp !== null) rows.push([t('honest.atTp'), usd(quote.gainAtTp, true)]);
  return (
    <div className={s.lines}>
      <div className={s.honest} data-testid="practice-line">
        <span>
          {`${quote.size} ${name} (${usd(quote.notional)})`} <i aria-hidden="true">·</i>{' '}
          {t('honest.liq', { price: quote.liquidation !== null ? px(quote.liquidation) : quote.risk.kind === 'account' ? t('honest.liqNone') : '—' })} <i aria-hidden="true">·</i> {t('honest.cost', { amount: usd(quote.fee) })}
          {quote.risk.kind === 'stop' && (
            <>
              {' '}
              <i aria-hidden="true">·</i> {t('honest.lineLose', { amount: usd(quote.risk.usd) })}
            </>
          )}
        </span>
      </div>
      <div className={s.honest} data-testid="practice-all-in">
        <span>
          {way ? t('honest.allIn', { bps: t('honest.bps', { n: way.bps }), amount: way.usd }) : t('honest.allIn', { bps: bps(allInBps), amount: usd(allIn) })}
        </span>
        <Info label={t('honest.details')} side="above" align="end">
          <span className={s.rows}>
            {rows.map(([k, v]) => (
              <span key={k}>
                <span>{k}</span>
                <b>{v}</b>
              </span>
            ))}
          </span>
          <details className={s.how}>
            <summary>{t('honest.how')}</summary>
            {replay ? t('honest.replay') : t('honest.live', { taker: (fees.taker * 100).toFixed(3), maker: (fees.maker * 100).toFixed(3) })}
          </details>
        </Info>
      </div>
    </div>
  );
}

/**
 * The practice ticket: Market · Limit · Stop, isolated or cross, the leverage up to the market's own (consent above 20×), the
 * margin in USDC, TP and SL with a market or limit order — on Hyperliquid's live prices and its rules, with no money.
 * The button says «Practice» on it; nothing is signed or sent.
 */
export function PracticeTicket() {
  const coin = useMarket((st) => st.coin);
  const side = useTicket((st) => st.side);
  const form = usePracticeForm((st) => st.form);
  const consent = usePracticeForm((st) => st.consent);
  const account = usePractice((st) => st.account);
  const replay = usePractice((st) => (st.replay?.coin === coin ? st.replay : null));
  const replayAccount = usePractice((st) => (st.replay?.coin === coin ? st.replayState?.account : null));
  const catching = usePractice((st) => st.catching[coin] === true);
  const paper = usePaperState(coin);
  const market = usePracticeMarket(coin);
  const gone = useDelisted(coin);
  const instrument = usePracticeInstrument(coin);
  const now = usePriceNow(coin);
  const book = usePracticeBook(coin, form.kind === 'market' && !replay);
  const elsewhere = usePractice((st) => st.elsewhere);
  const modes = usePractice((st) => st.modes);
  const set = usePracticeForm.getState().set;
  const t = useT('practice');
  const fillWords = useT('smart');
  const te = useT('exits');
  const tb = useT('bots');
  const gridShown = useGridForm((st) => st.shown.practice);
  /* «Algo» — the grid, DCA, Trend and the rest — runs while this page is open, and a phone's page sleeps: on a
     phone (480 px and under) it is started on the desk, as the live ticket's is. What runs here stays in sight with its
     Stop (`PracticeRunning`). A phone's sheet shows the ticket's shape while the market is read. */
  const phone = usePhone();
  const tp = useT('phone');
  useEffect(() => {
    if (phone && gridShown) useGridForm.getState().show('practice', false);
  }, [phone, gridShown]);
  /* The simple ticket, behind its flag: one amount and two buttons in this ticket's place, Pro one tap away. */
  const simple = useSimpleShown(coin, true);
  // The gear's «Confirm before an order»: the first press asks, a second within a few seconds sends.
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (!asked) return;
    const off = setTimeout(() => setAsked(false), 4_000);
    return () => clearTimeout(off);
  }, [asked]);

  if (elsewhere) return <Elsewhere />;
  /* A market its venue delisted takes no order, paper ones neither: the ticket says so in place of its form. */
  if (gone) return <Delisted coin={coin} />;
  /* The ticket's shape while the market is read, on a desk as on a phone: never a grey line in an empty panel. */
  if (!market) return <TicketSkeleton />;
  /* A replay of yesterday is the professional ticket's: the simple one trades now. */
  if (simple && !replay) return <PracticeSimple coin={coin} />;
  /* The order kinds and «Algo» — the grid, DCA and Trend — as tabs: an algorithm's panel stands in the ticket's place. */
  const tabs = (
    <div className={s.kinds} role="tablist" aria-label={t('ticket.orderType')}>
      {KINDS.map((id) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={!gridShown && form.kind === id}
          className={s.kind}
          onClick={() => {
            useGridForm.getState().show('practice', false);
            usePracticeForm.getState().set({ kind: id });
          }}
        >
          {t(`ticket.${id}`)}
        </button>
      ))}
      {!phone && (
        <button type="button" role="tab" aria-selected={gridShown} className={s.kind} onClick={() => useGridForm.getState().show('practice', true)} data-testid="practice-grid-tab">
          {tb('tab')}
        </button>
      )}
    </div>
  );
  if (gridShown && !phone)
    return (
      <div className={s.ticket}>
        <ProSwitch />
        {tabs}
        <PracticeAlgo />
      </div>
    );
  /* A HIP-3 market's fees are its deployer's own, and practice counts Hyperliquid's: the ticket shows, off, under one plaque. */
  const closed = !practiceOpens(coin);

  const px = (v: number | null) => (v === null || !Number.isFinite(v) ? '—' : formatPrice(v, market.szDecimals));
  const ceiling = ceilingOf(market);
  const position = paper?.position ?? null;
  const held = position?.leverage != null ? Math.max(1, Math.round(position.leverage)) : null;
  // Cross margin is open on one market at a time (live): while another market holds it, a flat market trades isolated.
  const crossTaken = !replay && Object.entries(modes).some(([c, m]) => c !== coin && m === 'cross');
  const lev = leverageOf(form, market, held);
  const lockedMargin = paper !== null && !paper.flat;
  const margin = market.onlyIsolated ? 'isolated' : lockedMargin && !replay && modes[coin] ? modes[coin] : crossTaken ? 'isolated' : form.margin;
  const available = replay ? Number(replayAccount?.available ?? 0) : margin === 'cross' ? account.available : account.free;
  const cash = replay ? Number(replayAccount?.balance ?? 0) : account.cash;
  const quote = quotePractice({ form, side, market, instrument, now, leverage: lev, margin, available, cash, held: position ? Number(position.size) : null });
  const asking = needsConsentAbove(lev) && !consent;
  const patch = (p: Partial<PracticeForm>) => set(p);
  const entry = quote.entry || now;
  /* What this order does to the position held, by its side and its size. */
  const against = position !== null && position.size.startsWith('-') === (side === 'long');
  const flips = against && Number(quote.size) > Math.abs(Number(position?.size ?? 0));
  const heldWord = !against ? t('ticket.adds') : flips ? t('ticket.flips') : t('ticket.reduces');
  const busy = !closed && (catching || paper === null || paper.account.at === null || (form.kind === 'market' && now === null));
  const levels = book ? { bids: book.bids.map((l) => [l.price, l.size] as const), asks: book.asks.map((l) => [l.price, l.size] as const) } : null;
  /* What the book's depth adds for this size: a market order walks it; a stop fills at the rules' own; a limit rests. */
  const slippageBps = form.kind === 'market' ? marketSlippageBps(quote.side, Number(quote.size), levels) : form.kind === 'stop' ? PRACTICE_SLIPPAGE_BPS : 0;
  const name = coinName(coin);
  /* «How it fills» (as in the live ticket), behind the same flag: on the Market tab, now — never on a replay. Balanced is
     a chase: it carries no TP/SL, no size by risk and no Reduce-only; Passive rests a limit, which Demo never reduces with. */
  const smart = SMART_ORDER && form.kind === 'market' && !replay;
  const reduce = form.reduceOnly && form.kind === 'market';
  const carries = (way: FillWay) => way === 'urgent' || (!reduce && (way === 'passive' || (!form.tpsl && form.unit !== 'risk')));
  const fill: FillWay = smart && carries(form.fill) ? form.fill : 'urgent';
  const bestBid = book?.bids[0]?.price ?? null;
  const bestAsk = book?.asks[0]?.price ?? null;
  const cap = now !== null ? defaultCap(side, side === 'long' ? (bestBid ?? now) : (bestAsk ?? now), market.szDecimals) : null;
  const prices = smart && book ? smartPrices({ side, coins: Number(quote.size), book, orderMid: now, szDecimals: market.szDecimals, cap, marketMid: now, rates: { takerRate: practiceFees().hyperliquidTaker, makerRate: practiceFees().hyperliquidMaker, rxnPostOnly: RXN_PRACTICE_RATE, rxnAlgoRest: RXN_PRACTICE_ALGO_RATE, rxnTake: RXN_PRACTICE_RATE } }) : null;

  const press = () => {
    if (settingsNow().openConfirm && !asked) return setAsked(true);
    setAsked(false);
    submit();
  };

  const submit = () => {
    if (quote.problem || Number(quote.size) <= 0) return;
    const tp = form.tpsl && form.kind !== 'stop' && form.tp ? venuePrice(Number(form.tp), market.szDecimals) : null;
    const sl = form.tpsl && form.kind !== 'stop' && form.sl ? venuePrice(Number(form.sl), market.szDecimals) : null;
    const opts = { leverage: lev, margin };
    let answer;
    if (reduce) {
      answer = reducePosition(coin, quote.size);
    } else if (form.kind === 'market' && fill === 'balanced') {
      /* Balanced: Demo's paper chase — at the best price of its side, following it up to its worst, the rest at the market after its seconds. */
      if (cap === null || startPaperChase({ coin, side, coins: Number(quote.size), cap, takeAfterMs: BALANCED_TAKE_AFTER_S * 1000, szDecimals: market.szDecimals }) !== null) return;
      answer = { ok: true as const };
    } else if (form.kind === 'market' && fill === 'passive') {
      /* Passive: one limit at the best price of its side — the maker's fee; it may never fill. */
      const at = passivePrice(side, bestBid, bestAsk, now, market.szDecimals);
      if (at === null) return;
      answer = placeOrder(coin, { kind: 'limit', side: quote.side, size: quote.size, price: venuePrice(at, market.szDecimals), tp, sl }, opts);
    } else if (form.kind === 'market') {
      if (!now) return;
      answer = placeOrder(
        coin,
        { kind: 'market', side: quote.side, size: quote.size, limit: marketLimit(now, quote.side, market.szDecimals), tp, sl },
        { ...opts, slippageBps: marketSlippageBps(quote.side, Number(quote.size), levels) },
      );
    } else if (form.kind === 'limit') {
      answer = placeOrder(coin, { kind: 'limit', side: quote.side, size: quote.size, price: venuePrice(Number(form.price), market.szDecimals), tp, sl }, opts);
    } else {
      answer = placeOrder(
        coin,
        {
          kind: 'stop',
          side: quote.side,
          size: quote.size,
          trigger: venuePrice(Number(form.trigger), market.szDecimals),
          limit: form.stopLimit && form.price ? venuePrice(Number(form.price), market.szDecimals) : null,
        },
        opts,
      );
    }
    if (!answer.ok) return;
    /* The receipt's promise: what the two lines above the button said, kept under the order's key. */
    const placed = 'order' in answer ? (answer.order as string | undefined) : undefined;
    if (placed && !reduce && fill === 'urgent') {
      const fees = practiceFees();
      const trigger = form.kind === 'stop' ? typed(form.trigger) : null;
      const promise = practicePromise({
        key: placed,
        coin,
        side,
        kind: form.kind,
        coins: Number(quote.size),
        ref: (form.kind === 'stop' ? trigger : now) ?? 0,
        limit: form.kind === 'limit' ? typed(form.price) : null,
        slippageBps,
        hyperliquidRate: form.kind === 'limit' ? fees.hyperliquidMaker : fees.hyperliquidTaker,
        rxnRate: fees.rxn,
        liquidation: quote.liquidation,
        at: Date.now(),
      });
      if (promise) useReceipts.getState().keep(promise);
    }
    patch({ tp: '', sl: '' });
    /* On a phone the ticket is a sheet over the chart: it closes, says what went, and the next order starts empty. */
    if (!useWindows.getState().desk) {
      patch({ amount: '' });
      closeWindow('trade');
      tell('placed', { side, size: quote.size, coin: name, kind: form.kind }, 'good');
    }
  };

  /* The quick sizes, in the unit typed: a share of what is free as margin, or as coins at the price now; with Reduce-only, of
     the position held. Down to the cent and the lot: never more than there is. */
  const shareOf = (share: number): string => {
    const lot = 10 ** market.szDecimals;
    if (reduce && position) return String(Math.floor(Math.abs(Number(position.size)) * share * lot + 1e-9) / lot);
    return shareAmount({ share, unit: form.unit === 'coins' ? 'coins' : 'margin', kind: form.kind, available, leverage: lev, entry: entry || null, szDecimals: market.szDecimals });
  };

  const ts = smart && fill !== 'urgent' ? fillWords : null;
  const actWords = ts ? ts('button.way', { way: side, coin: name, fill: ts(fill) }) : t('ticket.act', { side, coin: name, kind: form.kind });

  const ticket = (
    <div className={s.ticket}>
      <ProSwitch />
      <PreIpoLine coin={coin} />
      {!closed && tabs}
      {phone && !closed && <p className={s.deskOnly}>{tp('ticket.algoDesk', { algo: tb('tab'), grid: tb('grid') })}</p>}
      {phone && <PracticeRunning />}

      {held !== null && position ? (
        <p className={s.heldTerms}>
          <b>{t('ticket.held', { leverage: String(held), mode: margin })}</b>
          {!flips && (
            <>
              {' '}
              <i aria-hidden="true">·</i> {heldWord}
            </>
          )}
        </p>
      ) : (
        <div className={s.leverRow}>
          <Seg
            label={t('ticket.marginMode')}
            items={
              [
                ['isolated', t('ticket.isolated')],
                ['cross', t('ticket.cross')],
              ] as const
            }
            value={margin}
            onChange={(m) => patch({ margin: m })}
            disabled={(m) => (lockedMargin && m !== margin) || (m === 'cross' && (market.onlyIsolated || crossTaken))}
          />
          <LeverPick steps={leverageSteps(ceiling)} value={lev} onChange={(leverage) => patch({ leverage })} />
        </div>
      )}
      {/* The paper position held here: its own TP and SL from the ticket, no new order. */}
      <PracticeExits coin={coin} szDecimals={market.szDecimals} />

      {form.kind === 'limit' && (
        <Field
          label={t('ticket.price')}
          value={form.price}
          onChange={(price) => patch({ price })}
          hint={distance(typed(form.price), now)}
          end={
            <button type="button" className={s.mini} onClick={() => now && patch({ price: venuePrice(now, market.szDecimals) })}>
              {t('ticket.mid')}
            </button>
          }
        />
      )}
      {form.kind === 'stop' && (
        <>
          <Field label={t('ticket.trigger')} value={form.trigger} onChange={(trigger) => patch({ trigger })} hint={distance(typed(form.trigger), now)} unit={replay ? t('ticket.last') : t('ticket.mark')} />
          <label className={s.check}>
            <input type="checkbox" checked={form.stopLimit} onChange={(e) => patch({ stopLimit: e.target.checked })} />
            <span>{t('ticket.atLimit')}</span>
          </label>
          {form.stopLimit && <Field label={t('ticket.limitField')} value={form.price} onChange={(price) => patch({ price })} hint={distance(typed(form.price), typed(form.trigger))} />}
        </>
      )}

      <Seg
        label={t('ticket.amountIn')}
        items={UNITS.map((u) => [u, t(`ticket.unit.${u}`)] as const)}
        value={form.unit}
        onChange={(unit) => patch({ unit, amount: '', ...(unit === 'risk' ? { tpsl: true } : {}) })}
        disabled={(u) => u === 'risk' && (reduce || form.kind === 'stop')}
      />
      <Field
        label={form.unit === 'risk' ? t('ticket.canLose') : form.unit === 'coins' ? t('ticket.size') : t('ticket.margin')}
        amount
        echoes={form.unit !== 'risk'}
        value={form.amount}
        onChange={(amount) => patch({ amount })}
        unit={form.unit === 'coins' ? name : 'USDC'}
        placeholder={form.unit === 'risk' ? t('ticket.lossAtStop') : '0.00'}
      />
      {form.unit !== 'risk' && (
        <div className={s.quick}>
          {[0.25, 0.5, 0.75].map((share) => (
            <button key={share} type="button" className={s.mini} onClick={() => patch({ amount: shareOf(share) })}>
              {share * 100}%
            </button>
          ))}
          <button type="button" className={s.mini} onClick={() => patch({ amount: shareOf(1) })}>
            {t('ticket.max')}
          </button>
          <span className={s.free}>{t('ticket.free', { amount: usd(available) })}</span>
        </div>
      )}

      {smart && <FillWays fill={fill} prices={prices} carries={carries} onPick={(way) => patch({ fill: way })} urgentUsd={Number(quote.size) > 0 ? quote.fee + (quote.notional * slippageBps) / 10_000 : null} />}

      <div className={s.options}>
        {form.kind !== 'stop' && !reduce && (
          <label className={s.check}>
            <input type="checkbox" checked={form.tpsl || form.unit === 'risk'} disabled={form.unit === 'risk'} onChange={(e) => patch({ tpsl: e.target.checked })} />
            <span>{position ? te('forOrder') : t('ticket.tpsl')}</span>
          </label>
        )}
        <label className={s.check} title={form.kind !== 'market' ? t('ticket.reduceAtMarket') : undefined}>
          <input type="checkbox" checked={reduce} disabled={form.kind !== 'market'} onChange={(e) => patch({ reduceOnly: e.target.checked, ...(e.target.checked && form.unit === 'risk' ? { unit: 'coins' as const, amount: '' } : {}) })} data-testid="practice-reduce-only" />
          <span>{t('ticket.reduceOnly')}</span>
        </label>
      </div>
      {form.kind !== 'stop' && !reduce && (form.tpsl || form.unit === 'risk') && (
        <div className={s.pair}>
          <Field label={t('ticket.tp')} value={form.tp} onChange={(tp) => patch({ tp })} hint={distance(typed(form.tp), entry)} />
          <Field label={t('ticket.sl')} value={form.sl} onChange={(sl) => patch({ sl })} hint={distance(typed(form.sl), entry)} />
        </div>
      )}
      <GuardRow coin={coin} state={paper} px={px} />

      {Number(quote.size) > 0 && <Honest quote={quote} px={px} coin={coin} replay={replay !== null} slippageBps={slippageBps} kind={form.kind} entry={now} way={smart && fill !== 'urgent' ? wayLine(prices?.find((p) => p.way === fill) ?? null) : null} />}
      {flips && !quote.problem && (
        <p className={s.flip} role="note" data-testid="practice-flip">
          {t('ticket.flip', { from: position!.size.startsWith('-') ? 'short' : 'long', to: side, size: String(Number((Number(quote.size) - Math.abs(Number(position!.size))).toFixed(8))), coin: name })}
        </p>
      )}
      {!busy && quote.problem && quote.problem !== 'NO_AMOUNT' && <p className={s.why}>{quote.problem === 'NO_PRICE' && form.kind === 'stop' ? t('ticket.enterTrigger') : t(`ticket.problems.${quote.problem}`, { min: `$${MIN_ORDER_USD}` })}</p>}
      {asking && !quote.problem && (
        <label className={s.check}>
          <input type="checkbox" checked={false} onChange={(e) => e.target.checked && usePracticeForm.getState().agree()} />
          <span>{t('ticket.consent', { leverage: String(lev), known: quote.liquidation !== null ? 'yes' : 'no', price: quote.liquidation !== null ? px(quote.liquidation) : '', move: quote.liquidationDistance !== null ? pct(quote.liquidationDistance) : `≈${Math.round(100 / lev)}%` })}</span>
        </label>
      )}
      <button type="button" className={`${s.act} ${side === 'long' ? s.actLong : s.actShort}`} disabled={closed || busy || quote.problem !== null || asking} onClick={press}>
        {catching ? t('ticket.catching') : replay && now === null ? t('ticket.pressPlay') : busy ? t('ticket.moment') : quote.problem === 'NO_AMOUNT' ? t('ticket.enterAmount') : asked ? t('ticket.confirm', { act: actWords }) : actWords}
      </button>
    </div>
  );
  if (!closed) return ticket;
  /* The tabs stay live on a HIP-3 market: its «Algo» holds Earnings Guard, which practises there. */
  return (
    <div className={s.closedTicket}>
      {tabs}
      <p className={s.plaque} role="note">
        <span>{t('ticket.closed', { coin: name })}</span>
        <Info label={t('ticket.closedWhy', { coin: name })} align="end">
          {t('ticket.closedLine')}
        </Info>
      </p>
      <div inert className={s.closedBody}>
        {ticket}
      </div>
    </div>
  );
}
