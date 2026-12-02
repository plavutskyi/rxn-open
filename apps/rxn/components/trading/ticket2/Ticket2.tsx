'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { leverageCeiling, leverageSteps, MIN_ORDER_USD, wirePrice } from '../../../engine/market.ts';
import { ryntraTenthsFor } from '../../../engine/ticket.ts';
import { minimumMoney, moneyIn } from '../../../engine/ticket-money.ts';
import { tradeFits } from '../../../engine/trade-exits.ts';
import { TRAILING_MAX_PCT } from '../../../engine/intent.ts';
import { DAY_LIMIT, OWN_ALGOS, SMART_ORDER } from '@/lib/network';
import { settingsNow, useSettings } from '@/lib/bar/use-settings';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useDelisted } from '@/lib/market/store';
import { SPOT_PATH } from '@/lib/spot/switch';
import { useSpotPair } from '@/lib/spot/store';
import { useTicket } from '@/lib/ticket';
import { CONSENT_ABOVE_LEVERAGE, distance, dollars, marginOf, missingWord, needsConsent, percent, requestOf, scaleRequestOf, tradeLeverage, trailingRequestOf, twapRequestOf, typed, type TicketForm } from '@/lib/trading/form';
import { useForm } from '@/lib/trading/form-store';
import { afterFillOf, afterGoes, amountNow, amountText, type AmountUnit, canAddTarget, dcaOf, dcaRequest, dcaWholeRequest, EXIT_START, exitPercentText, exitPriceText, isMore, MORE_KINDS, orderForm, shareAmountText, switchesFromForm, switchProblem, targetLines, ticket2Kind, unitOnReduce, unitsFor, type MoreKind, type Switches, type Ticket2Kind } from '@/lib/trading/form-switches';
import { rememberedUnit, rememberUnit, useSwitches } from '@/lib/trading/form-switches-store';
import { useWallet } from '@/lib/wallet/store';
import { sendsAtOnce } from '@/lib/trading/link';
import { algoPassiveTenths } from '@/lib/trading/algo/fee';
import { chasePrice, defaultCap, startPrice } from '@/lib/trading/algo/chase';
import { scaleAverage, scaleQuote } from '@/lib/trading/algo/scale';
import { useAlgos } from '@/lib/trading/algo/store';
import { useAlgoWhere } from '@/lib/algos/choice';
import { compareSizes, exchangeRates, orderFullPrice, type PricedOrder, type Rates } from '@/lib/trading/full-price';
import { BOOK_STALE_MS, pressPassive, smartTicket, smartWays } from '@/lib/trading/fill-way';
import { builderStanding, useTrading } from '@/lib/trading/store';
import { builderRides, lotUp, TWAP_MIN_USD } from '@/lib/trading/tools/tools';
import { atHeldTerms, heldTerms, holdingOf, openRateOn, quoteOrder, sizeForRisk, type OrderQuote } from '@/lib/trading/tools/quote';
import type { OrderRequest, Tif, ToolOutcome } from '@/lib/trading/tools/types';
import { coinWord, problemWords } from '@/lib/trading/words';
import { localePath } from '@/i18n/config';
import { useLocale, useT } from '@/i18n/client';
import { usePhone } from '@/lib/window/store';
import { DraftOnChart, useTicketOpen } from '../../chart/draft';
import { ladderPicture, type DraftPicture } from '../../chart/draft-lines';
import { Info } from '../../Info';
import { Delisted } from '../../markets/Delisted';
import { PreIpoLine } from '../../markets/PreIpo';
import { enterPractice } from '../../practice/PracticeFrame';
import { TicketSkeleton } from '../../phone/TicketSkeleton';
import { LiveRunsDoor, startOwnTwap, TrailHonestDoor, TrailSendDoor, TrailWhereDoor, TwapWhereDoor } from '../../algos/door';
import { Confirm } from '../Confirm';
import { LightsDoor, PlanDoor, RulesDoor } from '../door';
import { EventLine } from '../Events';
import { TicketGuard } from '../Guard';
import { RulesBefore } from '../RulesBefore';
import { useDexAccount, useLiveBook, useTradeMarket, useTradeT } from '../hooks';
import { ChaseFields, ScaleFields, short, TrailingForm } from '../ticket/algo';
import { Check, Field, Seg } from '../ticket/fields';
import { DayLimitLine, dayStopOf, Details, pct as ratePct, useDayLimitState, type Full } from '../ticket/lines';
import { DexMoney } from '../ticket/money';
import { FillWays, useSmart } from '../ticket/ways';
import { onlyReduces, planHeld, planLets, planSent, usePlanGate } from '../ticket/plan-gate';
import { useAfterFill, watchOf } from './after-fill';
import { useSpotPageOpen } from '@/lib/spot/page-open';
import { AmountBlock, Head, Kinds, Mini, Options, PercentMini, Sides, SwitchRow } from './parts';
import { PreTradeStrategyBar } from './PreTradeStrategyBar';
import t2 from './ticket2.module.css';
import s from '../trading.module.css';

/**
 * The new ticket (`RXN_TICKET2`), one form, simple at first sight: the head — the market, Isolated or Cross, the
 * leverage and the Guard; Long | Short; the amount as the person's own money — under it, in the same frame, the position
 * it opens at the leverage and its coins; the money may also be typed as the position's size or in coins (the unit's
 * menu, kept on this device); beside its label an «i» says the amount is the person's own money and the position it
 * times the leverage — and 25 · 50 · 75 · 100 % of the free dollars as that money; one line of the liquidation
 * and the whole fee, the rest behind Details; one big button that says the money and the position, «Long BTC · $100
 * (position $1,000)», and under it the way to play money. Everything else is one press away and takes no room until pressed — «More options»: the order
 * type (Market | Limit | More: Scale, TWAP, Chase, Stop, a trailing stop on the position), the smart order's ways
 * (`RXN_SMART`) and the switches that start off and open their fields when on — take profit (a price or a percent, more
 * targets), stop loss, the stop to breakeven, a trailing stop, DCA orders on the Scale, reduce-only — then the day limit,
 * «My rules» and «Plan first». The row says what is on while it is closed, and opens by
 * itself when something needs the person there: an order type or an exit set from elsewhere, a rule that holds the order.
 * The trend's lights stay under Long | Short. What the professional ticket says stays said here too: the position's own
 * terms and what the order does to it, the warning of a turn to the other side, the time in force of a limit, the full
 * price on the book behind Details.
 *
 * One form with the rest of the page: the order type and the size are the shared form's (`form-store.ts`) — a plan's
 * «Use», the assistant's card, a link, a price picked on the book or moved on the chart land here, and the amount typed
 * here is the size one-click, the book, the chart and the keys send (in coins).
 *
 * Nothing here counts: the order is the professional ticket's own form, sized in coins from the amount
 * (`form-switches.ts`), quoted and sent by the same trade tools (`quoteOrder`, `scaleQuote`, `place`, `scale`, `twap`,
 * the chase, the trailing stop), and every figure of the switches is the engine's (`engine/ticket-switches.ts`,
 * `engine/trade-exits.ts`). With DCA orders the loss at the stop, the most it can lose, the liquidation and the Guard are
 * the whole trade's — every DCA order filled, as the stop past the last one is there to close (`dcaWholeRequest`). What
 * waits for the fill — the targets, the trailing stop, the breakeven — is set on this order's own fill (`after-fill.ts`)
 * and only with Market or Limit; DCA orders carry the trade's take profit and stop each, and the whole trade is asked of
 * the person's rules and of the free margin before the entry goes.
 */

/** The kinds of «More» on a phone: a chase moves while its page is open, and a phone's page sleeps — it starts on the desk. */
const PHONE_MORE: readonly MoreKind[] = ['scale', 'twap', 'stop', 'trailing'];
const TWAP_MINUTES = [5, 15, 30, 60, 240] as const;
const TIFS = ['Gtc', 'Ioc', 'Alo'] as const satisfies readonly Tif[];

export function Ticket2({ coin, footer, note, send }: { coin: string; footer?: ReactNode; note?: ReactNode; send?: ReactNode }) {
  const t = useTradeT();
  const ts = useT('smart');
  const locale = useLocale();
  const [review, setReview] = useState<string | null>(null);
  const [details, setDetails] = useState(false);
  const reviewed = useRef<(() => void) | null>(null);
  const warnAll = useSettings((st) => st.allWarnings);
  const side = useTicket((st) => st.side);
  const form = useForm((st) => st.form);
  const consent = useForm((st) => st.consent);
  const fromLink = useForm((st) => st.fromLink);
  const switches = useSwitches((st) => st.switches);
  const kind: Ticket2Kind = ticket2Kind(form.kind);
  const account = useDexAccount(coin);
  const profile = useTrading((st) => st.profile);
  const config = useTrading((st) => st.config);
  const busy = useTrading((st) => st.busy);
  const owner = useWallet((st) => st.address);
  const market = useTradeMarket(coin);
  const gone = useDelisted(coin);
  const book = useLiveBook(coin);
  const chases = useAlgos((st) => st.chases);
  /* RXN's own TWAP and trailing stop (`RXN_OWN_ALGOS`): RXN runs them in this tab, each order with RXN's builder. */
  const ownTwap = useAlgoWhere((st) => OWN_ALGOS && st.twap === 'rxn');
  const ownTrail = useAlgoWhere((st) => OWN_ALGOS && st.trailing === 'rxn');
  const day = useDayLimitState();
  const planGate = usePlanGate((st) => st.gate);
  const phone = usePhone();
  const pair = useSpotPair(coin);
  /* The spot of this market has a page of its own on this deployment: one quiet line to it. */
  const spotOpen = useSpotPageOpen(pair !== null);
  useTicketOpen(true);
  /* The unit the person picked last on this device: their own money until they pick another. */
  useEffect(() => {
    const unit = rememberedUnit();
    if (unit && unit !== useSwitches.getState().switches.unit && useSwitches.getState().switches.amount === '') useSwitches.getState().set({ unit });
  }, []);
  /* The smart order: the way picked on this device, the book's top of this moment. */
  const { fill, top: topNow } = useSmart(coin, SMART_ORDER && kind === 'market');
  const setForm = useForm.getState().set;
  const setSwitches = useSwitches.getState().set;
  /* A chase is started on the desk (`PHONE_MORE`). */
  useEffect(() => {
    if (phone && form.kind === 'chase') setForm({ kind: 'market' });
  }, [phone, form.kind, setForm]);

  /* What another part of the page put in the shared form — a plan's «Use», the assistant's card, a link, the chart — is
     what the switches show: a take profit or a stop it set is switched on, one it cleared is switched off. */
  useEffect(() => {
    const now = useSwitches.getState().switches;
    const tp = form.tpsl && form.tp !== '';
    const sl = form.tpsl && form.sl !== '';
    const patch: { -readonly [K in keyof Switches]?: Switches[K] } = {};
    if (tp && !now.tp) patch.tp = true;
    if (sl && !now.sl) patch.sl = true;
    if (!form.tpsl && now.tp) Object.assign(patch, { tp: false, targets: [] });
    if (!form.tpsl && now.sl) patch.sl = false;
    if (Object.keys(patch).length) setSwitches(patch);
  }, [form.tpsl, form.tp, form.sl, setSwitches]);

  const lev = market ? tradeLeverage(form, market, heldTerms(account, coin)) : 1;
  const limitPrice = typed(form.price);
  const scaleAt = kind === 'scale' ? scaleAverage({ from: typed(form.scaleFrom) ?? NaN, to: typed(form.scaleTo) ?? NaN, count: form.scaleCount, shape: form.scaleShape }) : null;
  const triggerAt = kind === 'stop' ? typed(form.stopMarket ? form.trigger : form.price) : null;
  /* The entry the amount and the exits are counted from: the limit typed, a stop's trigger, a scale's average, else the middle of the book. */
  const entryGuess = market ? (kind === 'limit' ? (limitPrice ?? market.mid) : kind === 'stop' ? (triggerAt ?? market.mid) : kind === 'scale' ? (scaleAt ?? market.mid) : market.mid) : null;
  const free = account?.withdrawable ?? null;
  const rates = { taker: profile?.takerRate ?? null, maker: profile?.makerRate ?? null, builderRides: send ? config === null || config.builder !== null : builderRides(builderStanding(config, profile)) };
  /* The fee to open on this market — Hyperliquid's taker rate as the market scales it (its base rate until the person's is
     read, as the quote counts it), and RXN's — kept inside a share of the balance. */
  const openRate = market ? openRateOn(rates, market) : null;
  /* The amount's market: the leverage held at its ceiling (or at a held position's own, above a ceiling lowered since),
     the margin mode (a market isolated only stays isolated), the fee to open, the mark Hyperliquid weighs its least order
     at — the engine says the money, the position and the coins from it (`engine/ticket-money.ts`). */
  const sizing = market ? { leverage: lev, price: entryGuess, szDecimals: market.szDecimals, openRate, maxLeverage: market.maxLeverage, margin: marginOf(form, market, heldTerms(account, coin)), isolatedOnly: market.isolatedOnly, mark: market.mark, heldLeverage: heldTerms(account, coin)?.leverage ?? null } : null;
  const amount = sizing ? amountNow(switches, sizing) : null;
  const reduceOnly = form.reduceOnly;

  /* An order that only reduces is a part of the position: the field says its size, in dollars or coins, never the
     person's money; off again, the unit this device keeps. The same order, said in the new unit; waits for the market. */
  const reducing = useRef(false);
  useEffect(() => {
    if (!sizing) return;
    const was = reducing.current;
    reducing.current = reduceOnly;
    const now = useSwitches.getState().switches;
    const unit = unitOnReduce(now.unit, reduceOnly, was, rememberedUnit());
    if (unit === now.unit) return;
    const order = amountNow(now, sizing);
    setSwitches({ unit, amount: order ? amountText(moneyIn(unit, order, sizing), unit) : '', share: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduceOnly, sizing !== null]);

  /* A share lit stays the share it says: the leverage changed, the share is counted again at the new one (100 % at 40×
     keeps more room for the fee than at 10×; in the size or in coins the figure grows with the leverage). */
  const leveraged = useRef(lev);
  useEffect(() => {
    if (leveraged.current === lev) return;
    leveraged.current = lev;
    const now = useSwitches.getState().switches;
    if (now.share === null || !sizing || !market) return;
    const position = holdingOf(account, coin);
    const against = position !== null && position.size > 0 !== (side === 'long');
    const text = shareAmountText(now.share, now.unit, free, sizing, reduceOnly ? { position: against ? position.size : null } : undefined);
    useSwitches.getState().setWrote({ amount: useForm.getState().form.amount, unit: useForm.getState().form.unit });
    setSwitches(text ? { amount: text, share: now.share } : { share: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lev]);
  /* A loss at the stop written in the shared form (a link, the assistant): the ticket's own size for it, both fees inside. */
  const riskStop = typed(form.sl);
  const riskUsd = typed(form.amount);
  const riskCoins =
    market && form.unit === 'risk' && riskStop !== null && riskUsd !== null && entryGuess !== null
      ? ((sized) => (sized.problem ? null : sized.coins))(sizeForRisk({ market, side, entry: entryGuess, stop: riskStop, risk: riskUsd, leverage: lev, margin: marginOf(form, market, heldTerms(account, coin)), rates }))
      : null;

  /* One size with the page: a size written in the shared form by another part of it is taken in; the amount typed here
     is written there in coins, for what sends from the chart, the book and the keys. A size that cannot be said yet — a
     loss with no stop — leaves the amount empty: nothing older goes in its place. */
  const coinsText = amount ? String(amount.coins) : '';
  useEffect(() => {
    if (!market || !sizing) return;
    const wrote = useSwitches.getState().wrote;
    const ours = wrote !== null && wrote.amount === form.amount && wrote.unit === form.unit;
    if (!ours && !(wrote === null && form.amount === '')) {
      const taken = switchesFromForm(form, { ...sizing, unit: useSwitches.getState().switches.unit, ...(form.unit === 'risk' ? { riskCoins } : {}) });
      if (!taken) {
        if (useSwitches.getState().switches.amount !== '') setSwitches({ amount: '', share: null });
        return;
      }
      useSwitches.getState().setWrote({ amount: form.amount, unit: form.unit });
      setSwitches({ ...taken, share: null });
      return;
    }
    if (form.unit === 'coins' && form.amount === coinsText) return;
    useSwitches.getState().setWrote({ amount: coinsText, unit: 'coins' });
    setForm({ unit: 'coins', amount: coinsText });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.amount, form.unit, coinsText, market !== null, riskCoins]);

  /* A market its venue delisted takes no order: the ticket says so in place of its form, never a form on its last figures. */
  if (gone) return <Delisted coin={coin} />;
  if (!market || !sizing) return <TicketSkeleton />;

  const px = (v: number | null) => (v === null || !Number.isFinite(v) ? '—' : formatPrice(v, market.szDecimals));
  const name = coinWord(coin);
  const base = coin.includes(':') ? coin.split(':')[1]! : coin;
  const ceiling = leverageCeiling(market.coin, market.maxLeverage);
  const held = heldTerms(account, coin);
  const marginMode = marginOf(form, market, held);
  const position = holdingOf(account, coin);
  const against = position !== null && position.size > 0 !== (side === 'long');
  const moreKinds = phone ? PHONE_MORE : MORE_KINDS;
  /* The person typed the amount: what another part of the page wrote before is theirs no longer. */
  const typeAmount = (text: string) => {
    useSwitches.getState().setWrote({ amount: useForm.getState().form.amount, unit: useForm.getState().form.unit });
    setSwitches({ amount: text, share: null });
  };

  const head = (
    <Head
      name={`${name}-USD`}
      coin={coin}
      margin={marginMode}
      marginFixed={held !== null || market.isolatedOnly}
      onMargin={() => setForm({ margin: marginMode === 'cross' ? 'isolated' : 'cross' })}
      leverage={lev}
      steps={leverageSteps(ceiling)}
      leverageFixed={held !== null}
      onLeverage={(leverage) => setForm({ leverage })}
    />
  );
  const kinds = (
    <div className={t2.group}>
      <p className={t2.label}>{t('ticket2.orderType')}</p>
      <Kinds kind={kind} onKind={(next) => setForm({ kind: next })} more={moreKinds} />
    </div>
  );

  /* Hyperliquid's trailing stop on the position held: the professional ticket's own form and button, in this one's frame. */
  if (kind === 'trailing') {
    const missing = missingWord(form, t);
    return (
      <div className={t2.ticket} data-testid="ticket2">
        {head}
        <Options summary={t('ticket2.kind.trailing')} hint="" attention>
          {kinds}
        </Options>
        {TrailWhereDoor && <TrailWhereDoor />}
        <TrailingForm
          form={form}
          patch={setForm}
          coin={coin}
          mid={market.mid}
          position={position}
          trail={trailingRequestOf(form, coin)}
          note={note}
          send={send ?? (ownTrail && TrailSendDoor ? <TrailSendDoor coin={coin} trail={trailingRequestOf(form, coin)} side={position ? (position.size > 0 ? 'long' : 'short') : null} szDecimals={market.szDecimals} maxLeverage={market.maxLeverage} /> : undefined)}
          honest={ownTrail && TrailHonestDoor ? <TrailHonestDoor growth={market.growth === true} /> : undefined}
          busy={busy}
          notYet={busy !== null ? t('ticket.oneMoment') : missing}
        />
        {LiveRunsDoor && <LiveRunsDoor coin={coin} />}
        {footer}
      </div>
    );
  }

  const typedForm = orderForm(form, switches, kind, amount);

  /* The smart order's ways on a market order: Passive rests post-only, Balanced chases, Urgent takes. */
  const { smart, fits: wayFits, sent, restAt } = smartTicket({ on: SMART_ORDER, form: typedForm, fill, side, bestBid: book?.bids[0]?.price ?? null, bestAsk: book?.asks[0]?.price ?? null, mid: market.mid, szDecimals: market.szDecimals });
  const sentKind = ticket2Kind(sent.kind);
  const bestBid = book?.bids[0]?.price ?? null;
  const bestAsk = book?.asks[0]?.price ?? null;
  const own = side === 'long' ? bestBid : bestAsk;

  /* The quote of what goes: the order, a scale's ladder, or a TWAP done whole at the price now. */
  const cap = typed(sent.chaseCap) ?? (own ? defaultCap(side, own, market.szDecimals) : null);
  const chaseAt = sentKind === 'chase' && cap !== null ? (SMART_ORDER ? startPrice(side, bestBid, bestAsk, cap, market.mid, market.szDecimals) : chasePrice(side, bestBid, bestAsk, cap, market.szDecimals)) : null;
  const request = kind === 'twap' || kind === 'scale' ? null : requestOf(sent, coin, side, lev, marginMode, chaseAt);
  const scaleRequest = scaleRequestOf(typedForm, coin, side, lev, marginMode);
  const scaled = scaleRequest ? scaleQuote(scaleRequest, market, account, rates, book) : null;
  const twap = twapRequestOf(typedForm, coin, side, lev, marginMode);
  const twapUsd = typed(typedForm.twapUsd);
  const twapQuote = kind === 'twap' && twapUsd !== null && twapUsd > 0 && market.mid ? quoteOrder({ request: atHeldTerms({ coin, side, type: 'market', size: { coins: Number(lotUp(twapUsd / market.mid, market.szDecimals)) }, leverage: lev, margin: marginMode, reduceOnly }, account), market, account, rates: { ...rates, builderRides: ownTwap && rates.builderRides }, book }) : null;
  const quote: OrderQuote | null = request ? quoteOrder({ request: atHeldTerms(request, account), market, account, rates, book }) : scaled?.quote ? { ...scaled.quote, problem: ((scaled.problem ?? scaled.quote.problem) as OrderQuote['problem']) ?? null } : twapQuote;
  const entry = quote?.ticket.entry ?? entryGuess;

  /* The switches: the take profit and the stop ride with a market, limit or stop order; what waits for its fill and the
     DCA orders, with a market or limit one. */
  const bracketShown = !reduceOnly && (kind === 'market' || kind === 'limit' || kind === 'stop');
  const afterShown = !reduceOnly && afterGoes(kind);
  const dca = afterShown ? dcaOf(switches, { side, entry, coins: amount?.coins ?? null, szDecimals: market.szDecimals }) : null;
  const dcaScale = dca ? dcaRequest(dca, switches, form, { coin, side, leverage: lev, margin: marginMode }) : null;
  const dcaQuoted = dcaScale ? scaleQuote(dcaScale, market, account, rates, book) : null;
  /* The whole trade, every DCA order filled: what its stop closes, where it is liquidated, the most it can lose. */
  const wholeRequest = dcaScale ? dcaWholeRequest(dca, request) : null;
  const whole: OrderQuote | null = wholeRequest ? quoteOrder({ request: atHeldTerms(wholeRequest, account), market, account, rates, book }) : null;
  const trade = whole ?? quote;
  const after = afterShown ? afterFillOf(form, switches, coin, side, kind) : null;
  const switchWhy = bracketShown ? switchProblem(form, switches, side, entry, dca, TRAILING_MAX_PCT, kind) : null;
  /* The trade whole: the entry and every DCA order, as the rules and the margin weigh it before the entry goes. */
  const dcaUsd = dcaQuoted?.quote ? dcaQuoted.quote.ticket.sizeNumber * dcaQuoted.quote.ticket.entry : 0;
  const dcaFits = dcaQuoted ? tradeFits(free, [quote && quote.ticket.opening > 0 ? quote.ticket.total : 0, dcaQuoted.quote ? dcaQuoted.quote.ticket.total : null]) : true;
  const dcaWhy = dcaScale ? (dcaQuoted?.problem && dcaQuoted.problem !== 'NOT_ENOUGH' ? dcaQuoted.problem : dcaFits === false || dcaQuoted?.problem === 'NOT_ENOUGH' ? 'DCA_MARGIN' : whole?.problem === 'SL_PAST_LIQUIDATION' ? 'SL_PAST_LIQUIDATION' : null) : null;
  /* What waits for the fill and the DCA orders go with an order that fills here: a Balanced way is a chase, which carries neither. */
  const fits = wayFits && !(smart && fill === 'balanced' && (after !== null || dcaScale !== null));

  /* The person's own rules and the account's day limit, asked of the whole trade. */
  const opens = !reduceOnly && (kind === 'twap' && !quote ? true : (quote?.ticket.opening ?? 0) > 0);
  const entryUsd = quote ? quote.ticket.sizeNumber * quote.ticket.entry : null;
  const wholeUsd = entryUsd !== null ? entryUsd + dcaUsd : null;
  const planOrder = { opens, size: quote ? quote.ticket.sizeNumber + (dcaScale && 'coins' in dcaScale.size ? dcaScale.size.coins : 0) : null, valueUsd: wholeUsd, leverage: quote?.leverage ?? null, reduces: reduceOnly || onlyReduces(quote?.ticket) };
  const planWaits = planOrder.opens && planHeld(planGate, coin, side);
  const dayStop = dayStopOf(day, { opens: !reduceOnly && (quote?.ticket.opening ?? 0) > 0, valueUsd: wholeUsd, leverage: quote?.leverage ?? null });
  const missing =
    kind === 'limit' && limitPrice === null
      ? t('missing.price')
      : kind === 'stop' && typed(form.trigger) === null
        ? t('missing.trigger')
        : kind === 'stop' && !form.stopMarket && limitPrice === null
          ? t('missing.limit')
          : kind === 'scale' && (typed(form.scaleFrom) === null || typed(form.scaleTo) === null)
            ? t('missing.bothPrices')
            : !amount
              ? form.unit === 'risk' && riskStop === null
                  ? t('missing.stopLoss')
                  : t('missing.amount')
              : null;
  const nothingToReduce = reduceOnly && !against;
  const problem =
    dayStop ??
    (kind === 'twap'
      ? twapUsd !== null && twapUsd < TWAP_MIN_USD
        ? 'TWAP_MINIMUM'
        : nothingToReduce
          ? position
            ? 'SAME_SIDE'
            : 'NO_POSITION'
          : null
      : kind === 'scale'
        ? (scaled?.problem ?? (scaled && !scaled.quote ? 'NO_PRICE' : null))
        : sentKind === 'chase' && !chaseAt && !missing
          ? 'NO_PRICE'
          : smart && sentKind === 'limit' && restAt === null && !missing
            ? 'NO_PRICE'
            : (quote?.problem ?? null));
  const chasing = chases.find((c) => c.plan.coin === coin && (c.state === 'running' || c.state === 'paused')) ?? null;
  const asking = needsConsent(lev) && !consent && !reduceOnly;
  /* The liquidation and how far it is: the whole trade's with DCA orders. */
  const liquidation = trade?.ticket.liquidationPrice ?? null;
  const move = trade?.liquidationDistance ?? null;
  const notYet = busy !== null ? t('ticket.oneMoment') : (missing ?? (smart && !fits ? ts('button.noExits') : null));
  const why = switchWhy ?? (dcaWhy && !problem ? dcaWhy : null);
  const stands = !missing && !problem && !why && quote !== null && (kind !== 'twap' || twap !== null);

  /* The full price on the live book (behind Details): what the order sends, at the rates it pays. */
  const orderMid = market.mid ?? market.mark;
  const coinsSent = quote?.ticket.sizeNumber ?? 0;
  const shape = { side, coins: coinsSent, orderMid, szDecimals: market.szDecimals };
  const priced: PricedOrder | null = !(coinsSent > 0)
    ? null
    : kind === 'scale'
      ? scaled?.ladder?.rungs.length
        ? { ...shape, type: 'scale', rungs: scaled.ladder.rungs.map((r) => ({ price: Number(r.price), coins: Number(r.size) })) }
        : null
      : sentKind === 'chase'
        ? { ...shape, type: 'chase', cap, take: sent.chaseTake !== null }
        : request?.type === 'limit'
          ? { ...shape, type: 'limit', tif: request.tif ?? 'Gtc', price: request.price ?? null }
          : request?.type === 'stop'
            ? { ...shape, type: 'stop', trigger: request.trigger ?? null, stopMarket: request.stopMarket ?? true, price: request.price ?? null }
            : request
              ? { ...shape, type: 'market' }
              : null;
  const growth = market.growth === true;
  const counted = config === null || config.builder !== null;
  const orderTenths = sentKind === 'chase' || kind === 'scale' ? algoPassiveTenths(growth) : request ? ryntraTenthsFor(request.type, request.type === 'limit' ? (request.tif ?? 'Gtc') : 'Ioc', growth) : 0;
  const fullRates: Rates = { ...exchangeRates(rates, market), rxnRate: counted ? orderTenths / 100_000 : 0, rxnMarketRate: counted ? ryntraTenthsFor('market', 'Ioc', growth) / 100_000 : 0 };
  const freshBook = book && Date.now() - book.time < BOOK_STALE_MS ? book : null;
  const fullPriced = priced ? orderFullPrice(priced, freshBook, fullRates) : null;
  const takes = priced !== null && (priced.type === 'market' || priced.type === 'stop' || (priced.type === 'limit' && (priced.tif === 'Ioc' || (priced.tif === 'Gtc' && fullPriced?.ok === true && fullPriced.taken > 0))));
  const full: Full | null = priced && fullPriced ? { price: fullPriced, stop: priced.type === 'stop', worst: priced.type === 'chase', sizes: takes ? compareSizes(side, freshBook, orderMid, market.szDecimals, fullRates) : null } : null;
  const { ways } = smartWays({ smart, fits, fill, side, coins: coinsSent, book: freshBook, orderMid, marketMid: market.mid, szDecimals: market.szDecimals, takerRate: fullRates.takerRate, makerRate: fullRates.makerRate, growth, counted });

  /* What this order does to the position held: the position's terms, and a turn to the other side said before it goes. */
  const ordered = quote?.ticket.sizeNumber ?? 0;
  const holds = Math.abs(position?.size ?? 0);
  const lessens = ordered >= holds ? t('ticket.held.closes') : t('ticket.held.reduces');
  const flips = !reduceOnly && against && ordered > holds;
  const heldWord = reduceOnly ? (against ? lessens : t('ticket.held.otherSide')) : !against ? t('ticket.held.adds') : flips ? t('ticket.held.flips') : lessens;
  const flipLine = position ? t('ticket.flip', { held: position.size > 0 ? 'long' : 'short', side, size: String(Number((ordered - holds).toFixed(8))), coin: base }) : null;

  /* The quick shares and the unit: the same order said in another unit, the engine's figure. A share of the free dollars as
     the person's money — 25 % of $1,000 is $250 — the fee to open kept inside only where it would not fit: 100 % never
     asks more than there is. A share of an order that only reduces is a share of the position, never of the balance. */
  const pickShare = (pct: number) => {
    useSwitches.getState().setWrote({ amount: form.amount, unit: form.unit });
    const text = shareAmountText(pct, switches.unit, free, sizing, reduceOnly ? { position: against ? (position?.size ?? null) : null } : undefined);
    if (text) setSwitches({ amount: text, share: pct });
  };
  /* The same order said in the unit picked, which this device keeps for the next visit. */
  const pickUnit = (unit: AmountUnit) => {
    const text = amount ? amountText(moneyIn(unit, amount, sizing), unit) : '';
    setSwitches({ unit, amount: text });
    rememberUnit(unit);
  };
  /* A take profit or stop switched on starts at its percent from the entry: a figure to change, said in its field. */
  const exitOn = (key: 'tp' | 'sl', on: boolean) => {
    setSwitches({ [key]: on, ...(key === 'tp' && !on ? { targets: [] } : {}) } as Partial<Switches>);
    const price = on ? exitPriceText(side, key, entry, String(EXIT_START[key]), market.szDecimals) : '';
    setForm({ [key]: price, tpsl: key === 'tp' ? on || switches.sl : on || switches.tp } as Partial<TicketForm>);
  };
  /* The percent typed: the price it says, and nothing while it says none (an empty field, a zero). */
  const exitPct = (key: 'tp' | 'sl', pct: string) => {
    const price = exitPriceText(side, key, entry, pct, market.szDecimals);
    if (price !== '') setForm({ [key]: price } as Partial<TicketForm>);
  };
  const setReduceOnly = (on: boolean) => setForm({ reduceOnly: on });
  /* The other side: each exit switched on keeps its distance from the entry, now on the other side of it. */
  const pickSide = (next: 'long' | 'short') => {
    if (next === side) return;
    const mirror = (key: 'tp' | 'sl', price: string) => exitPriceText(next, key, entry, exitPercentText(side, key, entry, price) || String(EXIT_START[key]), market.szDecimals);
    if (switches.tp) setSwitches({ targets: switches.targets.map((price) => mirror('tp', price)) });
    setForm({ ...(switches.tp ? { tp: mirror('tp', form.tp) } : {}), ...(switches.sl ? { sl: mirror('sl', form.sl) } : {}) });
    useTicket.getState().setSide(next);
  };

  /* On the chart: the order's liquidation while no position is held here (the whole trade's with DCA orders), a scale's rungs, the DCA orders. */
  const ticketPicture: DraftPicture | null =
    !position && !reduceOnly && liquidation !== null && (quote?.ticket.opening ?? 0) > 0 && kind !== 'twap' ? { coin, practice: false, kind: 'ticket', ends: [], orders: [], marks: [{ id: 'liquidation', price: liquidation, kind: 'liquidation', label: t('ticket.details.liquidation') }] } : null;
  const buySide = side === 'long' ? ('buy' as const) : ('sell' as const);
  const scalePicture = kind === 'scale' ? ladderPicture({ coin, from: typed(form.scaleFrom), to: typed(form.scaleTo), count: form.scaleCount, recipe: { kind: 'scale', side: buySide, szDecimals: market.szDecimals, sizes: (scaled?.ladder?.rungs ?? []).map((r) => Number(r.size)) } }) : null;
  const dcaPicture = dca && !dca.problem && dca.from !== null && dca.to !== null ? ladderPicture({ coin, from: dca.from, to: dca.to, count: dca.rungs.length, recipe: { kind: 'scale', side: buySide, szDecimals: market.szDecimals, sizes: dca.rungs.map((r) => r.coins) } }) : null;

  /* What went from here: the person's rules hear of it. */
  const wentOut = (ok: boolean) => {
    planSent(coin, side, ok);
  };
  /* After the entry went: the DCA orders, then the watch of this order's own fill. */
  const afterPress = async (outcome: ToolOutcome | null, sentRequest: OrderRequest) => {
    const ok = outcome?.ok === true;
    wentOut(ok);
    if (!outcome || (!ok && outcome.state !== 'unknown')) return;
    let dcaOutcome: ToolOutcome | null = null;
    /* The DCA orders go only after an entry Hyperliquid took: never beside one whose fate is not known. */
    if (dcaScale && ok) {
      dcaOutcome = await useTrading.getState().scale(dcaScale, { book });
      if (dcaOutcome?.ok) useTrading.getState().tell(t('ticket2.after.dca', { n: String(dcaScale.count), coin: name }), true, coin);
    }
    const coins = quote?.ticket.sizeNumber ?? amount?.coins ?? 0;
    const watch = owner ? watchOf({ coin, side, after, outcome, owner, size: coins, szDecimals: market.szDecimals, limit: sentRequest.type === 'limit' ? (sentRequest.price ?? null) : null, market: sentRequest.type === 'market' || sentRequest.tif === 'Ioc', tp: sentRequest.tp != null, sl: sentRequest.sl != null, dca: dcaOutcome, slPrice: sentRequest.sl ?? null, tpPrice: sentRequest.tp ?? null }) : null;
    if (watch) {
      useAfterFill.getState().add(watch);
      if (after && !watch.ended) useTrading.getState().tell(t('ticket2.after.waiting', { coin: name }), true, coin);
    }
    /* What was sent stands on Hyperliquid now: the switches go off, their figures stay for the next order. */
    setForm({ tp: '', sl: '', tpsl: false });
    setSwitches({ tp: false, sl: false, breakeven: false, trailing: false, dca: false, targets: [] });
  };
  const go = () => {
    /* The person's own rules, asked of the whole trade — the entry and every DCA order — as it goes. */
    if (!planLets(coin, side, planOrder)) return;
    if (sentKind === 'chase') return void (request && cap !== null && useAlgos.getState().start(request, { cap, takeAfterMs: sent.chaseTake === null ? null : sent.chaseTake * 1000 }).then((ok) => wentOut(ok)));
    if (kind === 'scale') return void (scaleRequest && useTrading.getState().scale(scaleRequest, { book }).then((outcome) => (wentOut(outcome?.ok === true), outcome?.ok && setForm({ scaleFrom: '', scaleTo: '' }))));
    if (kind === 'twap' && ownTwap && startOwnTwap) return void (twap && startOwnTwap(twap, market).then((problem) => wentOut(problem === null)));
    if (kind === 'twap') return void (twap && useTrading.getState().twap(twap).then((outcome) => wentOut(outcome?.ok === true)));
    if (!request) return;
    /* Passive: one order a press, priced by the tools from this moment's top. */
    if (smart && sentKind === 'limit')
      return void pressPassive(
        { side, top: topNow.current, shown: restAt, mid: market.mid, szDecimals: market.szDecimals, now: Date.now() },
        { place: (rest) => useTrading.getState().place(request, { book, rest }), refused: (w) => (wentOut(false), useTrading.getState().tell(ts(`press.${w}`))), done: (outcome) => void afterPress(outcome, request) },
      );
    void useTrading
      .getState()
      .place(request, { book })
      .then((outcome) => afterPress(outcome, request));
  };

  /* The person's own money in the order: as typed where it is typed as money, else the order's margin to the cent. */
  const typedMoney = switches.unit === 'money' ? typed(switches.amount) : null;
  const moneyNow = amount ? (typedMoney ?? moneyIn('money', amount, sizing)) : null;
  /* The position's size: as typed where it is typed as the size, else the order's value. */
  const typedSize = switches.unit === 'usd' ? typed(switches.amount) : null;
  const sizeNow = amount ? (typedSize ?? amount.valueUsd) : null;
  /* The button says both — «$100 (position $1,000)». At 1× the money is the position and it says one figure: the order's
     own after the lot, as the screen says it — under the money typed, the position the line says ($12 typed on a lot of
     $1.09 goes as $11.92); for a size or coins typed, the money the line says. An order that only reduces: the size it
     closes, as the field says it. */
  const usdShown = !amount ? null : reduceOnly ? dollars(sizeNow) : amount.leverage > 1 ? t('ticket2.goMoney', { money: dollars(moneyNow), position: dollars(sizeNow) }) : dollars(switches.unit === 'money' ? amount.valueUsd : moneyNow);
  /* Under the amount, the other figure of the same order: the position and its coins for money typed, the money for a size;
     for an order that only reduces, what it closes — its coins for a size typed, its size for coins. */
  const coinsShown = amount ? `${String(Number(amount.coins.toFixed(market.szDecimals)))} ${name}` : null;
  const says = reduceOnly
    ? { label: t('ticket2.makes.reduce'), main: amount ? (switches.unit === 'coin' ? dollars(amount.valueUsd) : coinsShown) : null, rest: null, low: false }
    : switches.unit === 'money'
      ? { label: t('ticket2.makes.position', { lev: String(lev) }), main: amount ? dollars(amount.valueUsd) : null, rest: coinsShown, low: amount?.belowMinimum === true }
      : { label: t('ticket2.makes.money', { lev: String(lev) }), main: amount ? dollars(moneyNow) : null, rest: amount ? (switches.unit === 'coin' ? t('ticket2.positionShort', { usd: dollars(amount.valueUsd) }) : coinsShown) : null, low: amount?.belowMinimum === true };
  /* Beside the amount's label, behind an «i»: the amount is the person's own money, the position it times the leverage. */
  const moneyAbout = switches.unit === 'money' && !reduceOnly ? t('ticket2.moneyTip.text') : null;
  /* Under Hyperliquid's least order: how much of the person's own money opens one at this leverage. */
  const least = minimumMoney(sizing);
  const minimumWords = least !== null ? t('ticket2.minimum', { min: dollars(MIN_ORDER_USD), lev: String(lev), money: dollars(least) }) : null;
  const way = reduceOnly ? 'reduce' : side;
  const goWords = isMore(kind) ? t('ticket2.goKind', { kind, side: way, coin: name, usd: usdShown ?? '' }) : smart && fill !== 'urgent' ? `${ts('button.way', { way, coin: name, fill: ts(fill) })} · ${usdShown ?? ''}` : t('ticket2.go', { side: way, coin: name, usd: usdShown ?? '' });
  const sharesOff = reduceOnly ? !against : free === null || !(free > 0) || entryGuess === null;
  const tpPnl = quote?.ticket.gainAtTarget ?? null;
  /* The loss at the stop: the whole trade's with DCA orders — the stop stands past the last of them. */
  const slPnl = trade?.ticket.lossAtStop ?? null;
  /* Each target closes its part of this order: the engine's cut, the one the watch places — with Market or Limit only. */
  const lines = targetLines(form, switches, side, entry, amount?.coins ?? null, market.szDecimals, kind, quote ? { open: quote.ticket.hyperliquidRate + quote.ticket.ryntraRate, exit: quote.ticket.exitRate } : null);
  const several = afterShown && switches.targets.length > 0;
  const pct = (share: number) => `${Math.round(share * 100)}%`;
  /* The line before the button: the whole trade's margin and liquidation with DCA orders, and every order's fee. */
  const sumMargin = whole ? whole.ticket.margin : quote && quote.ticket.opening > 0 ? quote.ticket.margin : null;
  const sumFee = quote ? quote.ticket.hyperliquidFee + quote.ticket.ryntraFee + (dcaQuoted?.quote ? dcaQuoted.quote.ticket.hyperliquidFee + dcaQuoted.quote.ticket.ryntraFee : 0) : 0;
  /* The fee as the line over the button and the window before sending both say it: «up to» where a resting limit may fill
     as a maker for less, at the rate of the whole trade — the entry's and the DCA orders' fees over their value together. */
  const sumValue = quote ? quote.ticket.notional + (dcaQuoted?.quote ? dcaQuoted.quote.ticket.notional : 0) : 0;
  const feeSaid = quote?.ticket.feeUpTo && sumValue > 0 ? t('ticket.details.feeUpTo', { usd: dollars(sumFee), rate: ratePct(sumFee / sumValue) }) : dollars(sumFee);

  /* What «More options» holds that is on, said beside it while it is closed. */
  const onWords = [
    kind !== 'market' ? `${t(`ticket2.kind.${kind as MoreKind}`)}${kind === 'limit' && limitPrice !== null ? ` ${px(limitPrice)}` : ''}` : null,
    bracketShown && switches.tp ? t('ticket2.on.tp') : null,
    bracketShown && switches.sl ? t('ticket2.on.sl') : null,
    afterShown && switches.breakeven ? t('ticket2.on.breakeven') : null,
    afterShown && switches.trailing ? t('ticket2.on.trailing') : null,
    afterShown && switches.dca ? t('ticket2.on.dca') : null,
    reduceOnly ? t('ticket2.on.reduceOnly') : null,
  ].filter((w): w is string => w !== null);
  /* It opens by itself when something there needs the person: a kind or an exit set from elsewhere, a rule that has
     said it holds the order (not one still being read), a limit that stops it, a switch that cannot go as typed. */
  const ruleHolds = planOrder.opens && planGate !== null && planGate.coin === coin && planGate.held[side] === true;
  const attention = kind !== 'market' || onWords.length > 0 || ruleHolds || dayStop !== null || switchWhy !== null;

  const consentBox =
    asking && stands && !send ? (
      <div className={s.consent}>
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

  return (
    <div className={t2.ticket} data-testid="ticket2">
      <DraftOnChart id="ticket:marks" picture={ticketPicture} />
      <DraftOnChart id="ticket:scale" picture={scalePicture ?? dcaPicture} />
      {head}
      <PreIpoLine coin={coin} />
      {/* The position's own terms and what this order does to it, as the professional ticket says them. */}
      {held && (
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
      )}
      <Sides side={side} onSide={pickSide} />
      {/* «Plan first»: the trend's lights right under Long | Short, as on the professional ticket. */}
      {LightsDoor && <LightsDoor coin={coin} />}

      {/* Where the money is, above the amount it would fill: says nothing while the money is here. */}
      {!reduceOnly && <DexMoney coin={coin} account={account} short={problem === 'NOT_ENOUGH' || why === 'DCA_MARGIN'} />}

      <div className={t2.group}>
        <AmountBlock about={moneyAbout} coin={name} unit={switches.unit} units={unitsFor(reduceOnly)} amount={switches.amount} share={switches.share} available={free !== null ? dollars(free) : null} sharesOff={sharesOff} says={says} onAmount={typeAmount} onUnit={pickUnit} onShare={pickShare} />
      </div>

      <Options summary={onWords.join(' · ')} hint={t('ticket2.optionsHint')} attention={attention}>
        {kinds}
        {kind === 'limit' && (
          <>
            <Field
              label={t('ticket.price')}
              testId="t2-price"
              value={form.price}
              onChange={(price) => setForm({ price })}
              hint={distance(limitPrice, market.mid)}
              unit="USD"
              end={
                <button type="button" className={s.mini} onClick={() => market.mid && setForm({ price: wirePrice(market.mid, market.szDecimals) })}>
                  {t('ticket.mid')}
                </button>
              }
            />
            <Seg label={t('ticket.timeInForce')} items={TIFS.map((id) => [id, t(`ticket.tif.${id}`)] as const)} value={form.tif} onChange={(tif) => setForm({ tif })} />
          </>
        )}
        {kind === 'stop' && (
          <>
            <Field label={t('ticket.trigger')} testId="t2-trigger" value={form.trigger} onChange={(trigger) => setForm({ trigger })} hint={distance(typed(form.trigger), market.mark)} unit={t('ticket.markUnit')} />
            <div className={s.choice}>
              <span>{t('ticket.fills')}</span>
              <Seg label={t('ticket.stopFills')} items={[[true, t('ticket.atMarket')], [false, t('ticket.atLimit')]] as const} value={form.stopMarket} onChange={(stopMarket) => setForm({ stopMarket })} />
            </div>
            {!form.stopMarket && <Field label={t('ticket.limit')} value={form.price} onChange={(price) => setForm({ price })} hint={distance(limitPrice, typed(form.trigger))} />}
          </>
        )}
        {kind === 'scale' && <ScaleFields form={form} patch={setForm} mid={market.mid} />}
        {kind === 'chase' && <ChaseFields form={form} patch={setForm} cap={cap} own={own} px={px} />}
        {kind === 'twap' && (
          <div className={s.choice}>
            <span>{t('ticket.twap.over')}</span>
            <Seg label={t('ticket.twap.duration')} items={TWAP_MINUTES.map((m) => [m, short(t, m * 60)] as const)} value={form.twapMinutes as (typeof TWAP_MINUTES)[number]} onChange={(twapMinutes) => setForm({ twapMinutes })} />
          </div>
        )}
        {kind === 'twap' && TwapWhereDoor && <TwapWhereDoor usd={twapUsd} growth={market.growth === true} />}
        {smart && <FillWays prices={ways} way={fill} form={typedForm} px={px} />}

        <div className={t2.switches} data-testid="t2-switches">
          {bracketShown && (
            <>
              <SwitchRow id="tp" label={t('ticket2.switch.tp')} about={t('ticket2.about.tp')} on={switches.tp} onChange={(on) => exitOn('tp', on)}>
                <div className={t2.mini}>
                  <Mini label={t('ticket2.tpPrice')} value={form.tp} onChange={(tp) => setForm({ tp })} unit="USD" className={t2.price} testId="t2-tp-price" />
                  <PercentMini label={t('ticket2.fromEntry')} derived={exitPercentText(side, 'tp', entry, form.tp)} onPercent={(p) => exitPct('tp', p)} className={t2.narrow} testId="t2-tp-pct" />
                </div>
                <div className={t2.mini}>
                  {!several && tpPnl !== null && <span className={tpPnl >= 0 ? t2.up : t2.down}>{t('ticket2.profit', { usd: signed(tpPnl) })}</span>}
                  {lines && <span className={t2.violet}>{t('ticket2.closes', { pct: pct(lines[0]!.share) })}</span>}
                  {lines && lines[0]!.pnl !== null && <span className={lines[0]!.pnl >= 0 ? t2.up : t2.down}>{signed(lines[0]!.pnl)}</span>}
                  {canAddTarget(switches, reduceOnly) && afterShown && (
                    <button type="button" className={t2.text} onClick={() => setSwitches({ targets: [...switches.targets, exitPriceText(side, 'tp', entry, String(EXIT_START.tp * (switches.targets.length + 2)), market.szDecimals)] })} data-testid="t2-add-target">
                      {t('ticket2.addTarget')}
                    </button>
                  )}
                </div>
                {/* Several targets wait for the fill of a market or limit order: with a stop entry the first is its one take profit. */}
                {afterShown &&
                  switches.targets.map((price, at) => {
                    const n = at + 2;
                    const line = lines?.[at + 1] ?? null;
                    return (
                      <div key={at} className={t2.mini} data-testid={`t2-target-${n}`}>
                        <span>{t('ticket2.target', { n: String(n) })}</span>
                        <Mini label={t('ticket2.target', { n: String(n) })} value={price} onChange={(next) => setSwitches({ targets: switches.targets.map((p, i) => (i === at ? next : p)) })} unit="USD" className={t2.price} />
                        {line && <span className={t2.violet}>{t('ticket2.closes', { pct: pct(line.share) })}</span>}
                        {line && line.pnl !== null && <span className={line.pnl >= 0 ? t2.up : t2.down}>{signed(line.pnl)}</span>}
                        <button type="button" className={t2.remove} aria-label={t('ticket2.removeTarget', { n: String(n) })} onClick={() => setSwitches({ targets: switches.targets.filter((_, i) => i !== at) })}>
                          ×
                        </button>
                      </div>
                    );
                  })}
                {/* An order that may rest: its targets are set by this page once it fills — said before it goes. */}
                {several && sentKind === 'limit' && (
                  <div className={t2.mini} data-testid="t2-tp-page-open">
                    {t('ticket2.pageOpen')}
                  </div>
                )}
              </SwitchRow>
              <SwitchRow id="sl" label={t('ticket2.switch.sl')} about={t('ticket2.about.sl')} on={switches.sl} onChange={(on) => exitOn('sl', on)}>
                <div className={t2.mini}>
                  <Mini label={t('ticket2.slPrice')} value={form.sl} onChange={(sl) => setForm({ sl })} unit="USD" className={t2.price} testId="t2-sl-price" />
                  <PercentMini label={t('ticket2.fromEntry')} derived={exitPercentText(side, 'sl', entry, form.sl)} onPercent={(p) => exitPct('sl', p)} className={t2.narrow} testId="t2-sl-pct" />
                </div>
                {slPnl !== null && (
                  <div className={t2.mini}>
                    <span className={t2.down} data-testid="t2-sl-loss">
                      {t('ticket2.loss', { usd: signed(-slPnl) })}
                      {whole && <span className={t2.violet}> · {t('ticket2.withDca')}</span>}
                    </span>
                  </div>
                )}
              </SwitchRow>
            </>
          )}
          {afterShown && (
            <>
              <SwitchRow id="breakeven" label={t('ticket2.switch.breakeven')} about={t('ticket2.about.breakeven')} on={switches.breakeven} onChange={(breakeven) => setSwitches({ breakeven })}>
                <div className={t2.mini}>
                  {t('ticket2.breakevenWhen')}
                  <Mini label={t('ticket2.breakevenField')} value={switches.breakevenPct} onChange={(breakevenPct) => setSwitches({ breakevenPct })} unit="%" className={t2.narrow} testId="t2-breakeven-pct" />
                </div>
                <div className={t2.mini}>{t('ticket2.breakevenThen')}</div>
                <div className={t2.mini}>{t('ticket2.pageOpen')}</div>
              </SwitchRow>
              <SwitchRow id="trailing" label={t('ticket2.switch.trailing')} about={t('ticket2.about.trailing')} on={switches.trailing} onChange={(trailing) => setSwitches({ trailing })}>
                <div className={t2.mini}>
                  {t('ticket2.trailingWhen')}
                  <Mini label={t('ticket2.trailingField')} value={switches.trailingPct} onChange={(trailingPct) => setSwitches({ trailingPct })} unit="%" className={t2.narrow} testId="t2-trailing-pct" />
                </div>
                <div className={t2.mini}>{t('ticket2.trailingThen')}</div>
                {/* Set by this page once the order fills: on an order that may rest, only while the page is open. */}
                {sentKind === 'limit' && (
                  <div className={t2.mini} data-testid="t2-trailing-page-open">
                    {t('ticket2.pageOpen')}
                  </div>
                )}
              </SwitchRow>
              <SwitchRow id="dca" label={t('ticket2.switch.dca')} about={t('ticket2.about.dca')} on={switches.dca} onChange={(on) => setSwitches({ dca: on })}>
                <div className={t2.mini}>
                  {t('ticket2.dcaAdd')}
                  <Mini label={t('ticket2.dcaCount')} value={switches.dcaCount} onChange={(dcaCount) => setSwitches({ dcaCount })} className={t2.tiny} testId="t2-dca-count" />
                  {t('ticket2.dcaEvery')}
                  <Mini label={t('ticket2.dcaStep')} value={switches.dcaStep} onChange={(dcaStep) => setSwitches({ dcaStep })} unit="%" className={t2.tiny} testId="t2-dca-step" />
                  {t('ticket2.dcaTimes')}
                  <Mini label={t('ticket2.dcaMultiplier')} value={switches.dcaMultiplier} onChange={(dcaMultiplier) => setSwitches({ dcaMultiplier })} className={t2.tiny} testId="t2-dca-multiplier" />
                </div>
                {dca && !dca.problem && dca.average !== null && (
                  <div className={t2.mini}>
                    <span className={t2.violet} data-testid="t2-dca-all">
                      {t('ticket2.dcaAll', { usd: dollars(dca.totalUsd), price: px(dca.average) })}
                    </span>
                  </div>
                )}
                {dca && !dca.problem && dca.to !== null && (
                  <div className={t2.mini} data-testid="t2-dca-last">
                    {t('ticket2.dcaLast', { price: px(dca.to) })}
                  </div>
                )}
              </SwitchRow>
            </>
          )}
          <SwitchRow id="reduceOnly" label={t('ticket2.switch.reduceOnly')} about={t('ticket2.about.reduceOnly')} on={reduceOnly} onChange={setReduceOnly} />
        </div>

        {/* The Guard where the order stands — the whole trade's with DCA orders; the head's chip turns it on and off. */}
        {!reduceOnly && <TicketGuard coin={coin} market={market} quote={trade} side={side} />}
        {DAY_LIMIT && <DayLimitLine />}
        {/* «My rules» and «Plan first»: under the switches; a rule that holds the order opens them. */}
        {RulesDoor && <RulesDoor at="ticket" />}
        {PlanDoor && <PlanDoor coin={coin} at="pro" side={side} orders={{ [side]: planOrder }} market={market} account={account} book={book} rates={rates} leverage={lev} margin={marginMode} quote={quote} />}
        {pair && spotOpen && (
          <a className={t2.spot} href={`${localePath(locale, SPOT_PATH)}/${encodeURIComponent(coin)}`} data-testid="t2-spot">
            {t('ticket2.spot', { pair: pair.pair })} →
          </a>
        )}
      </Options>

      {LiveRunsDoor && <LiveRunsDoor coin={coin} />}
      <EventLine coin={coin} leverage={lev} liquidationMove={move} />
      <PreTradeStrategyBar coin={coin} />

      <div className={`${s.sendBar} ${t2.send}`}>
        {quote && quote.ticket.sizeNumber > 0 && (
          <p className={t2.sum} data-testid="t2-sum">
            {whole && <span className={t2.whole}>{t('ticket2.withDca')}</span>}
            {/* The margin of the entry alone is said under the amount; with DCA orders the whole trade's is another figure. */}
            {whole && (
              <span>
                {t('ticket2.margin')} <b>{sumMargin !== null ? dollars(sumMargin) : '—'}</b>
              </span>
            )}
            <span>
              {t('ticket2.liq')} <b>{liquidation !== null ? px(liquidation) : '—'}</b>
            </span>
            <span>
              {t('ticket2.fee')} <b>{feeSaid}</b>
            </span>
            <button type="button" className={t2.text} aria-expanded={details} onClick={() => setDetails((v) => !v)} data-testid="t2-details">
              {details ? t('ticket2.hide') : t('ticket2.details')}
            </button>
          </p>
        )}
        {details && quote && quote.ticket.sizeNumber > 0 && (
          <div className={t2.details} data-testid="t2-details-box">
            {/* With DCA orders, the whole trade: every DCA order filled, at its average — as the line above says. */}
            <Details quote={whole ?? quote} coin={name} px={px} full={whole ? null : full} />
            <span className={s.noteRows}>
              <span>
                <span>{t('ticket2.mostLoss')}</span>
                <b data-testid="t2-most-loss">{trade?.atRisk.kind === 'account' ? t('ticket2.mostLossAccount') : dollars(trade?.atRisk.usd ?? null)}</b>
              </span>
            </span>
          </div>
        )}
        {flips && !problem && !missing && warnAll && (
          <p className={s.flip} role="note" data-testid="ticket-flip">
            {flipLine}
          </p>
        )}
        <RulesBefore orders={quote?.orders} grouping={quote?.grouping} coin={coin} account={account} />
        {(problem || why) && !missing && dayStop !== 'DAY_LOSS' && dayStop !== 'DAY_VOLUME' && (
          <p className={s.why} data-testid="t2-why">
            {why === 'DCA_STOP' ? t('ticket2.problem.DCA_STOP', { price: px(dca?.to ?? null) }) : why ? whyWords(why, t) : problem === 'BELOW_MINIMUM' && minimumWords ? minimumWords : problemWords(problem!, t)}
          </p>
        )}
        {fromLink && (
          <p className={s.fromLink} role="note">
            {t('ticket.fromLink')}
          </p>
        )}
        {note}
        {consentBox}
        {send ?? (
          <button
            type="button"
            className={`${s.act} ${t2.go} ${side === 'long' && !reduceOnly ? s.actLong : s.actShort}`}
            disabled={busy !== null || !stands || asking || planWaits || (smart && !fits) || (sentKind === 'chase' && chasing !== null)}
            onClick={(event) => {
              if (sendsAtOnce(!settingsNow().openConfirm, useForm.getState().fromLink)) return go();
              reviewed.current = go;
              setReview(event.currentTarget.textContent ?? t('review.sendOrder'));
            }}
            data-testid="t2-go"
          >
            {busy === 'order' ? t('ticket.sending') : (notYet ?? goWords)}
          </button>
        )}
        <button type="button" className={t2.play} onClick={enterPractice} data-testid="t2-play">
          {t('ticket2.playMoney')}
        </button>
      </div>
      {footer}
      <Confirm
        open={review !== null}
        title={review ?? ''}
        act={t('review.send')}
        onAct={() => {
          const run = reviewed.current;
          reviewed.current = null;
          setReview(null);
          if (run) useForm.getState().sent();
          run?.();
        }}
        onClose={() => setReview(null)}
      >
        {fromLink && <p className={s.fromLink}>{t('ticket.fromLink')}</p>}
        {/* The title says the money and the position, as the button does; the line under it is the one above the button. */}
        {quote && quote.ticket.sizeNumber > 0 && (
          <p className={t2.sum}>
            {whole && <span className={t2.whole}>{t('ticket2.withDca')}</span>}
            {whole && (
              <span>
                {t('ticket2.margin')} <b>{sumMargin !== null ? dollars(sumMargin) : '—'}</b>
              </span>
            )}
            <span>
              {t('ticket2.liq')} <b>{px(liquidation)}</b>
            </span>
            <span>
              {t('ticket2.fee')} <b>{feeSaid}</b>
            </span>
          </p>
        )}
        {flips && warnAll && <p className={s.flip}>{flipLine}</p>}
      </Confirm>
    </div>
  );
}

/** The switches' own words, else a scale's: what stops the trade as typed. */
function whyWords(code: string, t: ReturnType<typeof useTradeT>): string {
  const own = ['TP_EMPTY', 'SL_EMPTY', 'TP_SIDE', 'TP_ORDER', 'TRAIL', 'BREAKEVEN', 'BREAKEVEN_SL', 'DCA_RANGE', 'DCA_MINIMUM', 'DCA_ALONE', 'DCA_MARGIN'];
  return own.includes(code) ? t(`ticket2.problem.${code as 'TP_EMPTY'}`) : problemWords(code, t);
}

/** A figure of money with its sign: «+$10.00», «−$5.00». */
function signed(usd: number): string {
  return `${usd >= 0 ? '+' : ''}${dollars(usd)}`;
}
