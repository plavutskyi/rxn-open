'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { leverageCeiling, leverageSteps, wirePrice } from '../../engine/market.ts';
import { ryntraTenthsFor } from '../../engine/ticket.ts';
import { useT } from '@/i18n/client';
import { BEST_VENUE, DAY_LIMIT, SMART_ORDER } from '@/lib/network';
import { settingsNow, useSettings } from '@/lib/bar/use-settings';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useDelisted } from '@/lib/market/store';
import { useTicket } from '@/lib/ticket';
import { CONSENT_ABOVE_LEVERAGE, distance, dollars, honestLine, isAlgo, marginOf, missingWord, needsConsent, percent, requestOf, scaleRequestOf, tradeLeverage, trailingRequestOf, twapRequestOf, typed, type AmountUnit, type TicketForm, type TicketKind } from '@/lib/trading/form';
import { useForm } from '@/lib/trading/form-store';
import { sendsAtOnce } from '@/lib/trading/link';
import { chasePrice, defaultCap, startPrice } from '@/lib/trading/algo/chase';
import { scaleQuote } from '@/lib/trading/algo/scale';
import { algoPassiveTenths } from '@/lib/trading/algo/fee';
import { useAlgos } from '@/lib/trading/algo/store';
import { gridKeptOn } from '@/lib/trading/algo/grid-kept';
import { builderStanding, useTrading } from '@/lib/trading/store';
import { builderRides, lotUp, TWAP_MIN_USD } from '@/lib/trading/tools/tools';
import { atHeldTerms, coinsOfShare, heldTerms, holdingOf, quoteOrder, type OrderQuote } from '@/lib/trading/tools/quote';
import { compareSizes, exchangeRates, orderFullPrice, type PricedOrder, type Rates } from '@/lib/trading/full-price';
import { BOOK_STALE_MS, pressPassive, smartTicket, smartWays } from '@/lib/trading/fill-way';
import type { Tif } from '@/lib/trading/tools/types';
import { coinWord, problemWords } from '@/lib/trading/words';
import { closeWindow, usePhone, useWindows } from '@/lib/window/store';
import { DraftOnChart, useChartDraft, useTicketOpen } from '../chart/draft';
import { ladderPicture, type DraftPicture } from '../chart/draft-lines';
import { useGridForm } from '../grid/form';
import { Info } from '../Info';
import { Delisted } from '../markets/Delisted';
import { PreIpoLine } from '../markets/PreIpo';
import { Confirm } from './Confirm';
import { LightsDoor, PlanDoor, RulesDoor } from './door';
import { LeverPick } from '../LeverPick';
import { EventLine } from './Events';
import { RulesBefore } from './RulesBefore';
import { TicketGuard } from './Guard';
import { TicketSkeleton } from '../phone/TicketSkeleton';
import { useDexAccount, useLiveBook, useTradeMarket, useTradeT } from './hooks';
import { SimpleView } from './SimpleView';
import { ProSwitch } from '../simple/SimpleTicket';
import { useSimpleShown } from '../simple/view';
import { AlgoChoice, ChaseFields, ScaleFields, TrailingForm, TwapForm } from './ticket/algo';
import { Check, Field, Seg } from './ticket/fields';
import { ChaseLine, DayLimitLine, dayStopOf, Honest, OrderExitsWord, RateWord, TicketExits, TwapRunLines, useDayLimitState, VenueLine, type Full } from './ticket/lines';
import { DexMoney } from './ticket/money';
import { FillWays, useSmart } from './ticket/ways';
import { onlyReduces, planHeld, planLets, planSent, usePlanGate } from './ticket/plan-gate';
import s from './trading.module.css';

/**
 * The professional ticket: Market · Limit · Stop · TWAP; isolated or cross and the leverage; a size in dollars
 * put up, in coins, or from what the person can lose at the stop-loss; TP and SL with the order; reduce-only; for a limit
 * good-till-cancelled, immediate-or-cancel or post-only. Before the button, one line — the fee, how far the liquidation
 * is, what is at risk — and the rest behind the «i». Every figure is the trade tools' quote (`tools/quote.ts`, the
 * engine's ticket), and the button sends what the quote showed. Above that line, the Guard's switch and where it stands
 *, and the market's calendar: the next event and RXN's leverage advice through it.
 *
 * A HIP-3 market trades too — on its dex's own margin (the free dollars there), with RXN's rate said in one line
 * before the button: 0.02 %, 0.005 % on a market in growth mode, 0 on post-only.
 *
 * Every market says where the money is when its own balance is empty, and brings it here with one signature
 * (`ticket/money.tsx`).
 *
 * «Algo» — a chase (a post-only order kept at the best price, in this page), a scale (a ladder of post-only limits
 * in one action), Hyperliquid's trailing stop on the position, and its TWAP. A chase and a scale pay 0.01 % on what they
 * rest, said in the same line before the button.
 * Behind their flags: Passive · Balanced · Urgent (`ticket/ways.tsx`) and the cheaper venue (`ticket/venue.tsx`).
 */

/** The ticket's tabs; «Algo» holds RXN's algorithms and Hyperliquid's TWAP. */
const KINDS = ['market', 'limit', 'stop', 'algo'] as const;

/**
 * The live grid: only in a build whose `RXN_GRID` is «on» (`lib/network.ts`, off by default and on rxn.gg) —
 * a constant, so a build without it carries none of the grid's live code.
 */
const LiveGrid = process.env.NEXT_PUBLIC_RXN_GRID === 'on' ? dynamic(() => import('./LiveGrid').then((m) => m.LiveGrid), { ssr: false }) : null;
/** The grid that runs on this market, out of «Algo»: a phone's ticket, where «Algo» starts nothing, shows it so. */
const RunningGrid = process.env.NEXT_PUBLIC_RXN_GRID === 'on' ? dynamic(() => import('./LiveGrid').then((m) => m.RunningGrid), { ssr: false }) : null;

const TIFS = ['Gtc', 'Ioc', 'Alo'] as const satisfies readonly Tif[];

/** What the amount is typed as: the words name what it is; its unit stands at the end of the field. */
const AMOUNTS = ['margin', 'coins', 'risk'] as const satisfies readonly AmountUnit[];

/** The quick sizes: a share of what is free, or of the position an order only reduces; the last is the whole of it. */
const SHARES: readonly (readonly [number, string | null])[] = [
  [0.25, '25%'],
  [0.5, '50%'],
  [0.75, '75%'],
  [1, null],
];

/** A price for a field as typed: the venue's own form of it, no separators. */
const fieldPrice = (value: number, szDecimals: number) => wirePrice(value, szDecimals);

/**
 * `send` stands in place of the send button — «Connect wallet» before a wallet: the ticket is whole, its cost
 * line counted, and nothing is asked for that only an account answers.
 */
export function Ticket({ coin, footer, note, send }: { coin: string; footer?: ReactNode; note?: ReactNode; send?: ReactNode }) {
  const t = useTradeT();
  // The gear's «Confirm before an order»: the order waits here, named, for one more press.
  const [review, setReview] = useState<string | null>(null);
  const reviewed = useRef<(() => void) | null>(null);
  // The gear's «Show all warnings» off: only what stops the order stays — the notes that inform go.
  const warnAll = useSettings((st) => st.allWarnings);
  const side = useTicket((st) => st.side);
  const form = useForm((st) => st.form);
  const consent = useForm((st) => st.consent);
  /* Filled from a link: said above the button, and its first order is reviewed whatever the gear says. */
  const fromLink = useForm((st) => st.fromLink);
  const gridShown = useGridForm((st) => st.shown.live);
  const account = useDexAccount(coin);
  const profile = useTrading((st) => st.profile);
  const config = useTrading((st) => st.config);
  const busy = useTrading((st) => st.busy);
  const market = useTradeMarket(coin);
  const book = useLiveBook(coin);
  const gone = useDelisted(coin);
  const chases = useAlgos((st) => st.chases);
  const set = useForm.getState().set;
  const pair = useRef<HTMLDivElement>(null);
  /* The simple ticket, behind its flag: one amount and two buttons in this ticket's place, Pro one tap away. */
  const simple = useSimpleShown(coin, false);
  const exits = !form.reduceOnly && !isAlgo(form.kind) && (form.tpsl || form.unit === 'risk');
  /* TP and SL just opened may stand under the send bar on a low block: they come up above it. */
  useEffect(() => {
    if (exits) pair.current?.scrollIntoView({ block: 'nearest' });
  }, [exits]);
  /* The smart order: the way picked on this device, the book's top of this moment, its words. */
  const { fill, top: topNow, ts } = useSmart(coin, SMART_ORDER && form.kind === 'market');
  /* The account's day limit: the day as the trade tools last read it. */
  const day = useDayLimitState();
  /* «Plan first»: whether the person's own rules hold the button — said by the plan's code, behind its flag. */
  const planGate = usePlanGate((st) => st.gate);
  /* While the professional ticket stands its draft stands on the chart: gone with it. The simple one
     sends at the market, a draft of no price. */
  useTicketOpen(!simple);
  /* «Algo» and its grid run while this page is open, and a phone's page sleeps: on a phone — 480 px and under,
     not a tablet, never a block on its own — they are started on the desk, and a form left on one of them comes to the
     phone as a market order. Only the start goes: what runs here stays in sight at every width with its Stop — the grid
     (its code comes once this device keeps one on the market), the chase, Hyperliquid's TWAP. */
  const desk = useWindows((st) => st.desk);
  const phone = usePhone();
  const phoneWords = useT('phone');
  const gridWords = useT('grid');
  useEffect(() => {
    if (phone && isAlgo(form.kind)) set({ kind: 'market' });
  }, [phone, form.kind, set]);
  const [gridHere, setGridHere] = useState(false);
  useEffect(() => {
    if (phone && RunningGrid && !gridHere && gridKeptOn(coin)) setGridHere(true);
  }, [phone, coin, gridHere]);

  /* A market its venue delisted takes no order: the ticket says so in place of its form, never a form on its last figures. */
  if (gone) return <Delisted coin={coin} />;
  /* The ticket's shape while the market is read, on a desk as on a phone: the book beside it shows its rows'
     shape too, never a grey line in an empty panel. */
  if (!market) return <TicketSkeleton />;
  /* Before a wallet the order is counted as it will go — RXN's fee riding, the dearer reading — never cheaper than it will be. */
  const rates = { taker: profile?.takerRate ?? null, maker: profile?.makerRate ?? null, builderRides: send ? config === null || config.builder !== null : builderRides(builderStanding(config, profile)) };
  /* A view over this same ticket returns here, before the professional form is counted: the simple one. */
  if (simple) return <SimpleView coin={coin} market={market} account={account} book={book} rates={rates} builderCounted={config === null || config.builder !== null} send={send} note={note} />;
  const px = (v: number | null) => (v === null || !Number.isFinite(v) ? '—' : formatPrice(v, market.szDecimals));
  const ceiling = leverageCeiling(market.coin, market.maxLeverage);
  /* With a position held here, an order adds at its own leverage and margin mode: the ticket shows those, fixed. */
  const held = heldTerms(account, coin);
  const lev = tradeLeverage(form, market, held);
  /* Where Hyperliquid allows isolated margin only, the ticket goes isolated whatever was chosen on another market. */
  const marginMode = marginOf(form, market, held);
  /* A chase rests at the best price of its side, never past its worst price — 1 % from where it starts unless typed. */
  const bestBid = book?.bids[0]?.price ?? null;
  const bestAsk = book?.asks[0]?.price ?? null;
  const own = side === 'long' ? bestBid : bestAsk;
  const { smart, fits, sent, restAt } = smartTicket({ on: SMART_ORDER, form, fill, side, bestBid, bestAsk, mid: market.mid, szDecimals: market.szDecimals });
  const cap = typed(sent.chaseCap) ?? (own ? defaultCap(side, own, market.szDecimals) : null);
  const chaseAt = sent.kind === 'chase' && cap !== null ? (SMART_ORDER ? startPrice(side, bestBid, bestAsk, cap, market.mid, market.szDecimals) : chasePrice(side, bestBid, bestAsk, cap, market.szDecimals)) : null;
  /* What is sent is what is shown: the held position's terms when there is one. */
  const request = requestOf(sent, coin, side, lev, marginMode, chaseAt);
  const scaleRequest = scaleRequestOf(form, coin, side, lev, marginMode);
  const scaled = scaleRequest ? scaleQuote(scaleRequest, market, account, rates, book) : null;
  const quote = request ? quoteOrder({ request: atHeldTerms(request, account), market, account, rates, book }) : scaled?.quote ? { ...scaled.quote, problem: ((scaled.problem ?? scaled.quote.problem) as OrderQuote['problem']) ?? null } : null;
  /* The full price on the live book: what the order sends — its kind, its prices, its size — at the rates it pays. */
  const orderMid = market.mid ?? market.mark;
  const coins = quote?.ticket.sizeNumber ?? 0;
  const shape = { side, coins, orderMid, szDecimals: market.szDecimals };
  const priced: PricedOrder | null = !(coins > 0)
    ? null
    : form.kind === 'scale'
      ? scaled?.ladder?.rungs.length
        ? { ...shape, type: 'scale', rungs: scaled.ladder.rungs.map((r) => ({ price: Number(r.price), coins: Number(r.size) })) }
        : null
      : sent.kind === 'chase'
        ? { ...shape, type: 'chase', cap, take: sent.chaseTake !== null }
        : request?.type === 'limit'
          ? { ...shape, type: 'limit', tif: request.tif ?? 'Gtc', price: request.price ?? null }
          : request?.type === 'stop'
            ? { ...shape, type: 'stop', trigger: request.trigger ?? null, stopMarket: request.stopMarket ?? true, price: request.price ?? null }
            : request
              ? { ...shape, type: 'market' }
              : null;
  /* RXN's rate as the order will carry it once the builder rides — not yet approved counts too, the dearer reading; none
     only when the server says its builder is not paid now. */
  const growth = market.growth === true;
  const counted = config === null || config.builder !== null;
  const orderTenths = sent.kind === 'chase' || sent.kind === 'scale' ? algoPassiveTenths(growth) : request ? ryntraTenthsFor(request.type, request.type === 'limit' ? (request.tif ?? 'Gtc') : 'Ioc', growth) : 0;
  const fullRates: Rates = {
    ...exchangeRates(rates, market),
    rxnRate: counted ? orderTenths / 100_000 : 0,
    rxnMarketRate: counted ? ryntraTenthsFor('market', 'Ioc', growth) / 100_000 : 0,
  };
  /* A book the feed stopped refreshing is not priced: the line goes back to the fee. */
  const freshBook = book && Date.now() - book.time < BOOK_STALE_MS ? book : null;
  const fullPriced = priced ? orderFullPrice(priced, freshBook, fullRates) : null;
  const takes = priced !== null && (priced.type === 'market' || priced.type === 'stop' || (priced.type === 'limit' && (priced.tif === 'Ioc' || (priced.tif === 'Gtc' && fullPriced?.ok === true && fullPriced.taken > 0))));
  const full: Full | null = priced && fullPriced ? { price: fullPriced, stop: priced.type === 'stop', worst: priced.type === 'chase', sizes: takes ? compareSizes(side, freshBook, orderMid, market.szDecimals, fullRates) : null } : null;
  const { ways, wayLine, lean } = smartWays({ smart, fits, fill, side, coins, book: freshBook, orderMid, marketMid: market.mid, szDecimals: market.szDecimals, takerRate: fullRates.takerRate, makerRate: fullRates.makerRate, growth, counted });
  const twap = twapRequestOf(form, coin, side, lev, marginMode);
  const trail = trailingRequestOf(form, coin);
  const chasing = chases.find((c) => c.plan.coin === coin && (c.state === 'running' || c.state === 'paused')) ?? null;
  /* A trailing stop only reduces: it is never asked for the word. */
  const asking = needsConsent(lev) && !consent && !form.reduceOnly && form.kind !== 'trailing';
  const entry = sent.kind === 'limit' ? typed(sent.price) : sent.kind === 'stop' ? typed(sent.stopMarket ? sent.trigger : sent.price) : sent.kind === 'chase' ? chaseAt : form.kind === 'scale' ? (scaled?.ladder?.average ?? null) : market.mid;
  const base = coin.includes(':') ? coin.split(':')[1]! : coin;
  const unitWord: Record<AmountUnit, string> = { margin: 'USDC', coins: base, risk: 'USDC' };
  const amountLabel = form.unit === 'risk' ? t('ticket.amount.canLose') : form.unit === 'coins' ? t('ticket.amount.size') : t('ticket.amount.margin');
  /* While the button is off, its words say why: what the wallet or the last order is doing, or the next field to fill. The box to tick stands right above it. */
  const missing = missingWord(form, t);
  const notYet = busy !== null ? t('ticket.oneMoment') : (missing ?? (smart && !fits ? ts('button.noExits') : null));
  /* The button's side: «reduce» when the order only reduces. */
  const way = form.reduceOnly ? 'reduce' : side;
  const free = account?.withdrawable ?? null;
  const position = holdingOf(account, coin);
  const holding = form.reduceOnly ? position : null;
  const against = position !== null && position.size > 0 !== (side === 'long');
  const lot = 10 ** market.szDecimals;
  /* Down to its step: a hair of the float's error does not cost a whole step, nor leave a lot of the position open. */
  const down = (value: number, steps: number) => Math.floor(value * steps + 1e-9) / steps;
  /* Coins from a share of the free margin, as the engine counts a share (`coinsOfShare`); a margin typed is counted as it is. */
  const share = (part: number) => {
    if (holding) return patch({ unit: 'coins', amount: String(part === 1 ? Math.abs(holding.size) : down(Math.abs(holding.size) * part, lot)) });
    if (free === null) return;
    if (form.unit === 'margin') return patch({ amount: String(down(free * part, 100)) });
    const at = entry ?? market.mid;
    const coins = at ? coinsOfShare(part, free, rates, market, lev, at) : null; if (coins) patch({ amount: String(coins) });
  };
  const shares = form.unit !== 'risk' && (holding !== null || (free !== null && free > 0));
  const patch = (p: Partial<TicketForm>) => set(p);

  const twapUsd = typed(form.twapUsd);
  /* The TWAP done whole at the price now: its fee (Hyperliquid's alone), where it would be liquidated, what is at risk. */
  const twapQuote =
    form.kind === 'twap' && twapUsd !== null && twapUsd > 0 && market.mid
      ? quoteOrder({ request: atHeldTerms({ coin, side, type: 'market', size: { coins: Number(lotUp(twapUsd / market.mid, market.szDecimals)) }, leverage: lev, margin: marginMode, reduceOnly: form.reduceOnly }, account), market, account, rates: { ...rates, builderRides: false }, book })
      : null;
  const twapLine = twapQuote && twapQuote.ticket.sizeNumber > 0 ? honestLine(twapQuote) : null;
  /* What this order does to the position held, by its side, its size and Reduce-only. */
  const ordered = (quote ?? twapQuote)?.ticket.sizeNumber ?? 0;
  const holds = Math.abs(position?.size ?? 0);
  const lessens = ordered >= holds ? t('ticket.held.closes') : t('ticket.held.reduces');
  const flips = !form.reduceOnly && against && ordered > holds;
  const heldWord = form.reduceOnly ? (against ? lessens : t('ticket.held.otherSide')) : !against ? t('ticket.held.adds') : flips ? t('ticket.held.flips') : lessens;
  /* «Turns your long into a short of 0.5 BTC.» */
  const flipLine = position ? t('ticket.flip', { held: position.size > 0 ? 'long' : 'short', side, size: String(Number((ordered - holds).toFixed(8))), coin: base }) : null;
  /* What only reduces needs a position on the other side: a TWAP is stopped here as an order is by its quote. */
  const nothingToReduce = form.reduceOnly && !against;
  /* What only reduces has no stop to size by: Risk gives way to Size. */
  const setReduceOnly = (reduceOnly: boolean) => patch({ reduceOnly, ...(reduceOnly && form.unit === 'risk' ? { unit: 'coins' as const, amount: '' } : {}) });
  /* The word on liquidation, right above the button it holds: asked once there is an order to give it for. */
  const move = (quote ?? twapQuote)?.liquidationDistance ?? null;
  const liquidation = (quote ?? twapQuote)?.ticket.liquidationPrice ?? null;
  /* Why the order cannot go as typed: the quote's word, or the ladder's when a scale is not laid out at all. */
  /* The account's day limit stops what opens before the quote's own words: the tools refuse it anyway. */
  const dayStop = dayStopOf(day, { opens: !form.reduceOnly && form.kind !== 'trailing' && (quote?.ticket.opening ?? 0) > 0, valueUsd: quote ? quote.ticket.sizeNumber * quote.ticket.entry : null, leverage: quote?.leverage ?? null });
  /* The order as the person's own rules ask it: what it opens, its coins, its worth, its leverage. */
  const planQuote = form.kind === 'twap' ? twapQuote : quote;
  /* A TWAP not quoted yet (no middle of the book) is asked as what opens: the rules never let it by for want of a quote. */
  const planOrder = { opens: !form.reduceOnly && form.kind !== 'trailing' && (form.kind === 'twap' && !planQuote ? true : (planQuote?.ticket.opening ?? 0) > 0), size: planQuote?.ticket.sizeNumber ?? null, valueUsd: planQuote ? planQuote.ticket.sizeNumber * planQuote.ticket.entry : null, leverage: planQuote?.leverage ?? null, reduces: form.reduceOnly || form.kind === 'trailing' || onlyReduces(planQuote?.ticket) };
  const planWaits = planOrder.opens && planHeld(planGate, coin, side);
  const problem = dayStop ?? (form.kind === 'scale' ? (scaled?.problem ?? (scaled && !scaled.quote ? 'NO_PRICE' : null)) : sent.kind === 'chase' && !chaseAt && !missing ? 'NO_PRICE' : smart && sent.kind === 'limit' && restAt === null && !missing ? 'NO_PRICE' : (quote?.problem ?? null));
  const orderStands = form.kind === 'twap' ? twapUsd !== null && twapUsd >= TWAP_MIN_USD && !nothingToReduce : !missing && !problem;
  /* On the chart before the button: a scale's rungs as typed (the ends to drag), the order's liquidation while no position
     is held here, a chase's worst price. */
  const scaleFrom = typed(form.scaleFrom);
  const scaleTo = typed(form.scaleTo);
  const buySide = side === 'long' ? ('buy' as const) : ('sell' as const);
  const opensHere = !position && !form.reduceOnly && (quote?.ticket.opening ?? 0) > 0;
  const ticketPicture: DraftPicture = {
    coin,
    practice: false,
    kind: 'ticket',
    ends: [],
    orders: [],
    marks: [
      ...(opensHere && liquidation !== null && form.kind !== 'trailing' && form.kind !== 'twap' ? [{ id: 'liquidation', price: liquidation, kind: 'liquidation' as const, label: t('ticket.details.liquidation') }] : []),
      ...(sent.kind === 'chase' && cap !== null ? [{ id: 'chase-cap', price: cap, kind: 'limit' as const, label: `${t('ticket.algo.chase')} · ${t('ticket.chaseField.upTo')}` }] : []),
    ],
  };
  /* The rungs at the sizes the ladder was quoted at (the chart lays them out again from the form when the ticket is away). */
  const scalePicture = form.kind === 'scale' ? ladderPicture({ coin, from: scaleFrom, to: scaleTo, count: form.scaleCount, recipe: { kind: 'scale', side: buySide, szDecimals: market.szDecimals, sizes: (scaled?.ladder?.rungs ?? []).map((r) => Number(r.size)) } }) : null;
  /* An algorithm sizes by margin or coins: a size by risk needs a stop the algorithm does not place. */
  const pick = (id: TicketKind | 'algo') => {
    const kind: TicketKind = id === 'algo' ? (isAlgo(form.kind) ? form.kind : 'chase') : id;
    patch({ kind, ...((kind === 'chase' || kind === 'scale') && form.unit === 'risk' ? { unit: 'margin' as const, amount: '' } : {}) });
  };
  const algo = isAlgo(form.kind);
  const shown = (id: TicketKind | 'algo') => (id === 'algo' ? algo : form.kind === id);
  const kinds = phone ? KINDS.filter((id) => id !== 'algo') : KINDS;
  const consentBox =
    asking && orderStands && !send ? (
      <div className={s.consent}>
        {/* The word is given on the liquidation price itself: while the account it is worked from is not read, nothing to
            tick. A cross position the account covers whole has none — said so, and the word is given on that. */}
        {liquidation !== null && move !== null ? (
          <Check checked={false} onChange={(v) => v && useForm.getState().agree()}>
            {t('ticket.consent.at', { leverage: String(lev), price: px(liquidation), move: percent(move) })}
          </Check>
        ) : account === null || liquidation !== null ? (
          <p className={s.quiet}>{t('ticket.consent.reading')}</p>
        ) : (
          <Check checked={false} onChange={(v) => v && useForm.getState().agree()}>
            {t('ticket.consent.covered', { leverage: String(lev) })}
          </Check>
        )}
        <Info label={t('ticket.consent.about')} side="above">
          {t('ticket.consent.aboutText', { leverage: String(lev), above: String(CONSENT_ABOVE_LEVERAGE) })}
        </Info>
      </div>
    ) : null;

  /* «Algo»'s choice: RXN's algorithms, Hyperliquid's TWAP — and, behind its flag, the grid, whose panel stands in the ticket's place. */
  const grid = LiveGrid !== null && algo && gridShown && !phone;
  const algoSeg = <AlgoChoice kind={form.kind} grid={grid} withGrid={LiveGrid !== null} pick={pick} />;
  if (grid && LiveGrid)
    return (
      <div className={s.ticket}>
        <ProSwitch />
        <div className={s.kindsRow}>
          <div className={s.kinds} role="tablist" aria-label={t('ticket.orderType')}>
            {kinds.map((id) => (
              <button key={id} type="button" role="tab" aria-selected={shown(id)} className={s.kind} data-testid={`ticket-kind-${id}`} onClick={() => pick(id)}>
                {t(`ticket.kind.${id}`)}
              </button>
            ))}
          </div>
          <PeekOpen />
        </div>
        {algoSeg}
        <LiveGrid coin={coin} send={send} />
        {footer}
      </div>
    );

  return (
    <div className={s.ticket}>
      <DraftOnChart id="ticket:marks" picture={ticketPicture.marks.length ? ticketPicture : null} />
      <DraftOnChart id="ticket:scale" picture={scalePicture} />
      <ProSwitch />
      {LightsDoor && <LightsDoor coin={coin} />}
      <PreIpoLine coin={coin} />
      <div className={s.kindsRow}>
        <div className={s.kinds} role="tablist" aria-label={t('ticket.orderType')}>
          {kinds.map((id) => (
            <button key={id} type="button" role="tab" aria-selected={shown(id)} className={s.kind} data-testid={`ticket-kind-${id}`} onClick={() => pick(id)}>
              {t(`ticket.kind.${id}`)}
            </button>
          ))}
        </div>
        <PeekOpen />
      </div>
      {phone && (
        <>
          <p className={s.deskOnly}>{phoneWords('ticket.algoDesk', { algo: t('ticket.kind.algo'), grid: gridWords('tab') })}</p>
          {gridHere && RunningGrid && <RunningGrid coin={coin} send={send} />}
          {sent.kind !== 'chase' && <ChaseLine chase={chasing} px={px} />}
          <TwapRunLines coin={coin} />
        </>
      )}
      {algo && !phone && algoSeg}

      {form.kind === 'trailing' ? null : held ? (
        <p className={s.heldTerms} data-testid="held-terms">
          <b>
            {held.leverage}× {held.margin === 'cross' ? t('ticket.cross') : t('ticket.isolated')}
          </b>
          {!flips && (
            <>
              {' '}
              <i aria-hidden="true">·</i> {heldWord}
            </>
          )}
        </p>
      ) : (
        <div className={s.leverRow}>
          <Seg label={t('ticket.marginMode')} items={[['isolated', t('ticket.isolated')], ['cross', t('ticket.cross')]] as const} value={marginMode} onChange={(margin) => patch({ margin })} disabled={(m) => m === 'cross' && market.isolatedOnly} />
          <LeverPick steps={leverageSteps(ceiling)} value={lev} onChange={(leverage) => patch({ leverage })} />
        </div>
      )}
      {form.kind !== 'trailing' && <TicketExits coin={coin} px={px} />}
      {form.kind === 'limit' && (
        <Field
          label={t('ticket.price')}
          testId="ticket-price"
          value={form.price}
          onChange={(price) => patch({ price })}
          hint={distance(typed(form.price), market.mid)}
          end={
            <button type="button" className={s.mini} onClick={() => market.mid && patch({ price: fieldPrice(market.mid, market.szDecimals) })}>
              {t('ticket.mid')}
            </button>
          }
        />
      )}
      {form.kind === 'limit' && <Seg label={t('ticket.timeInForce')} items={TIFS.map((id) => [id, t(`ticket.tif.${id}`)] as const)} value={form.tif} onChange={(tif) => patch({ tif })} />}
      {form.kind === 'stop' && (
        <>
          <Field label={t('ticket.trigger')} testId="ticket-trigger" value={form.trigger} onChange={(trigger) => patch({ trigger })} hint={distance(typed(form.trigger), market.mark)} unit={t('ticket.markUnit')} />
          <div className={s.choice}>
            <span>{t('ticket.fills')}</span>
            <Seg label={t('ticket.stopFills')} items={[[true, t('ticket.atMarket')], [false, t('ticket.atLimit')]] as const} value={form.stopMarket} onChange={(stopMarket) => patch({ stopMarket })} />
          </div>
          {!form.stopMarket && <Field label={t('ticket.limit')} value={form.price} onChange={(price) => patch({ price })} hint={distance(typed(form.price), typed(form.trigger))} />}
        </>
      )}

      {/* Where the money is, above the amount it would fill: says nothing while the money is here. */}
      {form.kind !== 'trailing' && !form.reduceOnly && <DexMoney coin={coin} account={account} short={problem === 'NOT_ENOUGH'} />}

      {form.kind === 'twap' ? (
        <TwapForm
          form={form}
          patch={patch}
          setReduceOnly={setReduceOnly}
          coin={coin}
          side={side}
          way={way}
          px={px}
          read={account !== null}
          quote={twapQuote}
          line={twapLine}
          twap={twap}
          position={position}
          flips={flips}
          flipLine={flipLine}
          nothingToReduce={nothingToReduce}
          asking={asking}
          consentBox={consentBox}
          note={
            <>
              {PlanDoor && <PlanDoor coin={coin} at="pro" side={side} orders={{ [side]: planOrder }} market={market} account={account} book={book} rates={rates} leverage={lev} margin={marginMode} quote={twapQuote} />}
              {note}
            </>
          }
          planWaits={planWaits}
          planOrder={planOrder}
          send={send}
          busy={busy}
          notYet={notYet}
        />
      ) : form.kind === 'trailing' ? (
        <TrailingForm form={form} patch={patch} coin={coin} mid={market.mid} position={position} trail={trail} note={note} send={send} busy={busy} notYet={notYet} />
      ) : (
        <>
          <div className={s.amountHead}>
            <Seg label={t('ticket.amount.in')} items={AMOUNTS.map((id) => [id, t(`ticket.amount.unit.${id}`)] as const)} value={form.unit} onChange={(unit) => patch({ unit, amount: '' })} disabled={(unit) => unit === 'risk' && (form.reduceOnly || algo)} />
            {free !== null && <span className={s.free}>{t('ticket.amount.free', { usd: dollars(free) })}</span>}
          </div>
          <Field label={amountLabel} amount echoes={form.unit !== 'risk'} value={form.amount} onChange={(amount) => patch({ amount })} placeholder={form.unit === 'risk' ? t('ticket.amount.lossAtStop') : '0.00'} unit={unitWord[form.unit]} />
          {shares && (
            <div className={s.quick}>
              {SHARES.map(([part, word]) => (
                <button key={part} type="button" className={s.mini} onClick={() => share(part)}>
                  {word ?? t('ticket.amount.max')}
                </button>
              ))}
            </div>
          )}

          {smart && <FillWays prices={ways} way={fill} form={form} px={px} />}
          {BEST_VENUE && form.kind === 'market' && !form.reduceOnly && !against && <VenueLine coin={coin} side={side} coins={coins} market={market} book={freshBook} rates={rates} counted={counted} way={smart ? fill : 'urgent'} />}
          {form.kind === 'chase' && <ChaseFields form={form} patch={patch} cap={cap} own={own} px={px} />}
          {form.kind === 'scale' && <ScaleFields form={form} patch={patch} mid={market.mid} />}

          <div className={s.options}>
            {!form.reduceOnly && !algo && (
              <Check testId="ticket-tpsl" checked={form.tpsl || form.unit === 'risk'} onChange={(tpsl) => patch({ tpsl })} fixed={form.unit === 'risk' ? t('ticket.riskNeedsStop') : undefined}>
                <OrderExitsWord held={position !== null} />
              </Check>
            )}
            <Check checked={form.reduceOnly} onChange={setReduceOnly}>
              {t('ticket.reduceOnly')}
            </Check>
          </div>
          {exits && (
            <div ref={pair} className={s.pair}>
              <Field label={t('ticket.tp')} testId="ticket-tp" value={form.tp} onChange={(tp) => patch({ tp })} hint={distance(typed(form.tp), entry)} />
              <Field label={t('ticket.sl')} testId="ticket-sl" value={form.sl} onChange={(sl) => patch({ sl })} hint={distance(typed(form.sl), entry)} />
            </div>
          )}

          {!form.reduceOnly && <TicketGuard coin={coin} market={market} quote={quote} side={side} />}
          <EventLine coin={coin} leverage={lev} liquidationMove={quote?.liquidationDistance ?? null} />
          {DAY_LIMIT && <DayLimitLine />}
          {RulesDoor && <RulesDoor at="ticket" />}
          {PlanDoor && <PlanDoor coin={coin} at="pro" side={side} orders={{ [side]: planOrder }} market={market} account={account} book={book} rates={rates} leverage={lev} margin={marginMode} quote={quote} />}
          <div className={s.sendBar}>
            {/* Insertion point: the lines before the button, in order — the order and its cost, RXN's rate, a chase's state; a new one is its own component. */}
            {/* Nothing to size yet, nothing to count: the line stands once the order has a size. */}
            {quote && quote.ticket.sizeNumber > 0 && <Honest quote={quote} coin={base} px={px} full={full} read={account !== null} way={wayLine} lean={lean} rate={<RateWord quote={quote} market={market} rides={rates.builderRides} algo={sent.kind === 'chase' || sent.kind === 'scale' ? sent.kind : undefined} />} rateAbout={t('ticket.rate.aboutText', { off: rates.builderRides ? 'no' : 'yes' })} />}
            {sent.kind === 'chase' && <ChaseLine chase={chasing} px={px} />}
            {flips && !problem && !missing && warnAll && (
              <p className={s.flip} role="note" data-testid="ticket-flip">
                {flipLine}
              </p>
            )}
            {/* Hyperliquid's own rules on this order, before it goes: reduce-only and why, or what refuses it. */}
            <RulesBefore orders={quote?.orders} grouping={quote?.grouping} coin={coin} account={account} />
            {/* A day limit reached says why in its own box above: the button stops on it without saying it twice. */}
            {problem && !missing && dayStop !== 'DAY_LOSS' && dayStop !== 'DAY_VOLUME' && (
              <p className={s.why} data-testid="ticket-why">
                {problemWords(problem, t)}
              </p>
            )}
            {fromLink && (
              <p className={s.fromLink} role="note" data-testid="ticket-from-link">
                {t('ticket.fromLink')}
              </p>
            )}
            {note}
            {consentBox}
            {send ?? (
            <button
              type="button"
              className={`${s.act} ${side === 'long' ? s.actLong : s.actShort}`}
              disabled={busy !== null || !quote || problem !== null || asking || planWaits || (smart && !fits) || (sent.kind === 'chase' && chasing !== null)}
              onClick={(event) => {
                const go = () => {
                  /* The person's own rules, asked again as the order goes: the plan of this moment, or none. */
                  if (!planLets(coin, side, planOrder)) return;
                  if (sent.kind === 'chase') return void (request && cap !== null && useAlgos.getState().start(request, { cap, takeAfterMs: sent.chaseTake === null ? null : sent.chaseTake * 1000 }).then((ok) => planSent(coin, side, ok)));
                  /* The ladder now rests as orders: its draft goes, as a limit's TP and SL do. */
                  if (form.kind === 'scale') return void (scaleRequest && useTrading.getState().scale(scaleRequest, { book }).then((outcome) => (planSent(coin, side, outcome?.ok === true), outcome?.ok && set({ scaleFrom: '', scaleTo: '' }))));
                  if (!request) return;
                  /* Passive: one order a press, priced by the tools from this moment's top. */
                  const passive = { side, top: topNow.current, shown: restAt, mid: market.mid, szDecimals: market.szDecimals, now: Date.now() };
                  if (smart && sent.kind === 'limit') return void pressPassive(passive, { place: (rest) => useTrading.getState().place(request, { book, rest }), refused: (why) => (planSent(coin, side, false), useTrading.getState().tell(ts(`press.${why}`))), done: (outcome) => void (planSent(coin, side, outcome?.ok === true), outcome?.ok && set({ tp: '', sl: '' })) });
                  void useTrading
                    .getState()
                    .place(request, { book })
                    .then((outcome) => {
                      planSent(coin, side, outcome?.ok === true);
                      /* The TP and SL now stand on the chart as orders: the draft's lines go. */
                      if (outcome?.ok) set({ tp: '', sl: '' });
                    });
                };
                if (sendsAtOnce(!settingsNow().openConfirm, useForm.getState().fromLink)) return go();
                reviewed.current = go;
                setReview(event.currentTarget.textContent ?? t('review.sendOrder'));
              }}
            >
              {busy === 'order'
                ? t('ticket.sending')
                : (notYet ??
                  (form.kind === 'chase'
                    ? t('ticket.button.chase', { way, coin: coinWord(coin) })
                    : form.kind === 'scale'
                      ? t('ticket.button.scale', { way, coin: coinWord(coin), count: String(form.scaleCount) })
                      : smart && fill !== 'urgent'
                        ? ts('button.way', { way, coin: coinWord(coin), fill: ts(fill) })
                        : t('ticket.button.order', { way, coin: coinWord(coin), kind: form.kind })))}
            </button>
            )}
          </div>
        </>
      )}
      {footer}
      <Confirm
        open={review !== null}
        title={review ?? ''}
        act={t('review.send')}
        onAct={() => {
          const go = reviewed.current;
          reviewed.current = null;
          setReview(null);
          /* Reviewed: the link's mark goes with this order, the next goes as the person chose. */
          if (go) useForm.getState().sent();
          go?.();
        }}
        onClose={() => setReview(null)}
      >
        {fromLink && <p className={s.fromLink}>{t('ticket.fromLink')}</p>}
        {quote && quote.ticket.sizeNumber > 0 ? <Honest quote={quote} coin={base} px={px} full={full} read={account !== null} way={wayLine} /> : null}
      </Confirm>
    </div>
  );
}

/**
 * On a phone, beside the order types: the ticket laid aside to see what it would place on the chart — the
 * sheet goes, its lines stay to look at and drag; Long or Short brings the ticket back as it was. A chart's mark alone,
 * its words for a screen reader and a long press: in every language the order types keep their room.
 */
function PeekOpen() {
  const t = useTradeT();
  const desk = useWindows((st) => st.desk);
  if (desk) return null;
  return (
    <button
      type="button"
      className={s.peekOpen}
      aria-label={t('ticket.peek')}
      title={t('ticket.peek')}
      data-testid="ticket-peek"
      onClick={() => {
        useChartDraft.getState().setPeek(true);
        closeWindow('trade');
      }}
    >
      <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M2 13.5h12M3.5 10l3-3 2.5 2 4-4.5" />
      </svg>
    </button>
  );
}
