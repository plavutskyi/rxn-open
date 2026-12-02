'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChartIntentDraft, Instrument } from '@/lib/chart/contract';
import { useSettings } from '@/lib/bar/use-settings';
import { chartFeed } from '@/lib/chart/feed';
import { ownFillMarks } from '@/lib/chart/fills';
import type { ChartPlace } from '@/lib/chart/prefs';
import { formatPrice, oracleOf } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { useTicket } from '@/lib/ticket';
import { actionOf, draftField, guardLevelsOf, layerStateOf, type ChartAction } from '@/lib/trading/chart-layer';
import { sendsAtOnce } from '@/lib/trading/link';
import { honestLine, marginOf, requestOf, tradeLeverage } from '@/lib/trading/form';
import { useForm } from '@/lib/trading/form-store';
import { oneClickSends } from '@/lib/trading/form-switches';
import { useSwitches } from '@/lib/trading/form-switches-store';
import { TICKET2 } from '@/lib/network';
import { accountFor, builderStanding, useTrading } from '@/lib/trading/store';
import { builderRides } from '@/lib/trading/tools/tools';
import { atHeldTerms, heldTerms, holdingOf, quoteOrder } from '@/lib/trading/tools/quote';
import { problemWords, say } from '@/lib/trading/words';
import { useFormat, useT } from '@/i18n/client';
import { PRIORITY_MIN_HYPE } from '@/engine/priority';
import { usePriority } from '@/lib/speed/priority';
import { priorityAhead, type PriorityAhead } from '@/lib/trading/priority-feed';
import { pictureKey, useChartDraft } from '../chart/draft';
import { draftEnd, draftLayers } from '../chart/draft-lines';
import { pictureFromForms } from '../chart/peek';
import { SuperChart } from '../chart/SuperChart';
import { movedByFinger } from '../chart/touch-drag';
import { useGridForm } from '../grid/form';
import { runAction } from './chart-run';
import { Confirm } from './Confirm';
import { useAccess } from './parts';
import { takerRateOn, useDexAccount, useLiveBook, useTradeMarket, useTradeT } from './hooks';
import s from './trading.module.css';

/** The chart's instrument as its source names it — the layer speaks of the same one. */
function useInstrument(coin: string): Instrument | null {
  const [instrument, setInstrument] = useState<Instrument | null>(null);
  useEffect(() => {
    let on = true;
    chartFeed()
      .source.instrument(coin)
      .then((found) => on && setInstrument(found))
      .catch(() => on && setInstrument(null));
    return () => {
      on = false;
    };
  }, [coin]);
  return instrument?.id === coin ? instrument : null;
}

/** A chart action made of what the ticket holds — a new order, the exits of its draft: a link's, while the ticket stands filled from one. */
const fromTicket = (action: ChartAction): boolean => action.kind === 'place' || action.kind === 'tpsl';

/** Review before an order from the chart: what it is, and for a new order the same line the ticket says before its button. */
function Review({ action, coin, onClose }: { action: ChartAction | null; coin: string; onClose: () => void }) {
  const t = useTradeT();
  const fromLink = useForm((st) => st.fromLink);
  const market = useTradeMarket(coin);
  const book = useLiveBook(coin);
  const account = useDexAccount(coin);
  const profile = useTrading((st) => st.profile);
  const config = useTrading((st) => st.config);
  const busy = useTrading((st) => st.busy);
  const shown = action && action.kind !== 'refuse' && action.kind !== 'cancel' ? action : null;
  const quote = shown?.kind === 'place' && market ? quoteOrder({ request: atHeldTerms(shown.request, account), market, account, rates: { taker: profile?.takerRate ?? null, maker: profile?.makerRate ?? null, builderRides: builderRides(builderStanding(config, profile)) }, book }) : null;
  const line = quote ? honestLine(quote) : null;
  /* The desk's priority on this very order, of its own size, before it is confirmed: its fee — counted at this
     price and at the position's terms, as the order's fee is counted as it leaves — or why it goes without. What it shows
     goes with the order: it never leaves with more. */
  const owner = useTrading((st) => st.owner);
  const marketPx = useMarket((st) => st.ctx[coin]?.midPx ?? st.ctx[coin]?.markPx ?? st.mids[coin] ?? null);
  const priority = usePriority();
  const ahead = shown?.kind === 'place' && priority.shown > 0 ? priorityAhead(shown.request, marketPx, owner, Date.now(), account) : null;
  const go = () => {
    if (!shown) return;
    onClose();
    /* Reviewed: the link's mark goes with this order (`lib/trading/form-store.ts`). */
    if (fromTicket(shown)) useForm.getState().sent();
    void runAction(shown, book, { px: ahead?.takes ? marketPx : undefined, review: ahead });
  };
  return (
    <Confirm
      open={shown !== null}
      title={shown?.kind === 'place' ? t('review.place') : shown?.kind === 'close' ? t('review.close') : t('review.change')}
      act={shown?.kind === 'close' ? t('review.closeAct') : t('review.confirm')}
      busy={busy === 'panic' || (shown?.kind === 'place' && (busy !== null || (quote?.problem ?? null) !== null))}
      onAct={go}
      onClose={onClose}
    >
      <p>{shown && 'what' in shown ? shown.what : ''}</p>
      {fromLink && shown && fromTicket(shown) && <p className={s.fromLink}>{t('ticket.fromLink')}</p>}
      {line && (
        <p className={s.dim}>
          {t('review.line', { fee: line.fee, liquidation: line.liquidation, risk: line.riskKind === 'stop' ? t('ticket.honest.loseAtSl', { risk: line.risk }) : line.riskKind === 'account' ? t('review.riskAccount') : t('review.risk', { risk: line.risk }) })}
        </p>
      )}
      {ahead && <PriorityLine ahead={ahead} undelegated={priority.undelegated} delegated={priority.delegated} />}
      {quote?.problem && <p className={s.bad}>{problemWords(quote.problem, t)}</p>}
    </Confirm>
  );
}

/**
 * The priority line of a reviewed order: its fee on this order, as it will be written down once Hyperliquid takes it — or
 * that it goes without, and the engine's reason, in the desk's own words.
 */
function PriorityLine({ ahead, undelegated, delegated }: { ahead: PriorityAhead; undelegated: number | null; delegated: number | null }) {
  const ts = useT('scalp');
  const f = useFormat();
  const hype = (value: number) => f.number(value, { maximumSignificantDigits: 3 });
  const bps = f.number(ahead.bps);
  const none = ts('priority.reviewNone', { bps });
  /* An order that takes no priority — a resting limit, a stop, one with exits — says so: the rate chosen is not on it. */
  if (!ahead.takes) {
    return (
      <p className={s.dim} data-testid="review-priority" data-state="none">
        {`${none} ${ts('priority.aboutWhich')}`}
      </p>
    );
  }
  const { verdict } = ahead;
  if (verdict.ok && !ahead.declined) {
    return (
      <p className={s.dim} data-testid="review-priority" data-state="on">
        {ts('priority.review', { bps, usd: f.usd(verdict.usd, { minimumFractionDigits: 2, maximumFractionDigits: verdict.usd > 0 && verdict.usd < 0.1 ? 4 : 2 }), hype: hype(verdict.hype) })}
      </p>
    );
  }
  const min = f.number(PRIORITY_MIN_HYPE);
  const why = ahead.declined
    ? `${none} ${ts('priority.refused', { min })}`
    : verdict.ok
      ? none
      : verdict.why === 'SHORT' && verdict.hype !== null
        ? ts('priority.short', { need: hype(verdict.hype), have: f.number(undelegated ?? 0, { maximumSignificantDigits: 8 }), min })
        : verdict.why === 'STAKE'
          ? `${none} ${ts('priority.stake', { min, delegated: hype(delegated ?? 0), undelegated: hype(undelegated ?? 0) })}`
          : verdict.why === 'MODE'
            ? `${none} ${ts('priority.mode')}`
            : verdict.why === 'HELD'
              ? `${none} ${ts(`priority.held.${verdict.hold}`)}`
              : verdict.why === 'UNREAD'
                ? `${none} ${ts('priority.reading')}`
                : none;
  return (
    <p className={s.bad} data-testid="review-priority" data-state={verdict.ok ? 'refused' : verdict.why.toLowerCase()}>
      {why}
    </p>
  );
}

/**
 * The super-chart with the trading layer of the core chart: the open orders as lines (drag to move, × to cancel), the
 * position with its PnL on the mark, its liquidation and breakeven, the ticket's draft (drag to move its prices), and
 * «+» on the price for a new order of the ticket's size. Every draft is shown for Review before it goes — unless
 * one-click is on; a cancel always goes at once.
 *
 * While a ticket stands, what it would place stands on the candles before its button: its limit, its stop,
 * its TP and SL; a scale's rungs and a grid's lines (`../chart/draft.ts`), the ends of each to drag — the field follows the
 * line; the Guard, the liquidation, where a grid stops. The ticket gone, its lines go with it.
 */
export default function TradingChart({ place }: { place: ChartPlace }) {
  const t = useTradeT();
  const coin = useMarket((st) => st.coin);
  const ctx = useMarket((st) => st.ctx[coin]);
  const asset = useMarket((st) => st.known[coin]);
  const instrument = useInstrument(coin);
  const account = useTrading((st) => st.account);
  const dexAccount = useDexAccount(coin);
  const orders = useTrading((st) => st.orders);
  const pending = useTrading((st) => st.pending);
  const armed = useTrading((st) => st.armed);
  const profile = useTrading((st) => st.profile);
  const config = useTrading((st) => st.config);
  const busy = useTrading((st) => st.busy);
  const side = useTicket((st) => st.side);
  const form = useForm((st) => st.form);
  const market = useTradeMarket(coin);
  const book = useLiveBook(coin);
  const { access } = useAccess();
  const [review, setReview] = useState<ChartAction | null>(null);
  const tc = useT('chart');
  const tg = useT('grid');
  /* What the open ticket would place: its own draft lines while it stands, and the pictures of its panels. */
  const ticketOpen = useChartDraft((st) => st.tickets > 0 || st.peek);
  const peeking = useChartDraft((st) => st.peek && st.tickets === 0);
  const pictures = useChartDraft((st) => st.pictures);

  const position = account?.positions.find((p) => p.coin === coin && p.size !== 0) ?? null;
  const rides = builderRides(builderStanding(config, profile));
  /* The market's own: Hyperliquid's rate there (a HIP-3 market's share and growth mode) and RXN's (0.5 bps in growth mode). */
  const feeRate = takerRateOn(market, profile, config);
  const leverage = market ? tradeLeverage(form, market, heldTerms(dexAccount, coin)) : 1;
  const request = market ? requestOf(form, coin, side, leverage, marginOf(form, market, heldTerms(dexAccount, coin))) : null;
  /* The ticket's size, without the book: the chart needs the coins, not the cost guard (the Review asks it). */
  const ticketSize = request && market ? quoteOrder({ request, market, account: dexAccount, rates: { taker: profile?.takerRate ?? null, maker: profile?.makerRate ?? null, builderRides: rides }, book: null }).ticket.size : '0';
  const tradable = access === 'ready' && busy !== 'panic' && ctx !== undefined && market !== null;
  const reason = access !== 'ready' ? t('review.turnOn') : busy === 'panic' ? t('review.panic') : t('ticket.readingMarket');

  /* The phone's ticket laid aside: its panels are away, so a picture is laid out again from the form — a dragged end stays. */
  const gridForm = useGridForm((st) => st.form);
  /* Laid out again at the price now: a line's side follows the market. Drawn again only when a line or its side changed
     (`pictureKey` leaves the live price out), not at every tick. */
  const livePrice = ctx ? Number(ctx.midPx ?? ctx.markPx ?? NaN) : null;
  const shownPictures = useMemo(
    () =>
      Object.values(pictures).flatMap((p) => {
        const now = peeking ? pictureFromForms(p, { grid: gridForm, scale: form }, livePrice !== null && Number.isFinite(livePrice) ? livePrice : null) : p;
        return now ? [now] : [];
      }),
    [pictures, peeking, gridForm, form, livePrice],
  );
  const shownKey = shownPictures.map(pictureKey).join('\n');
  const shownNow = useRef(shownPictures);
  shownNow.current = shownPictures;
  const drafts = useMemo(() => {
    if (!instrument) return null;
    const shown = shownNow.current;
    /* An end named for what it is: «Grid · Upper 2,092.0», «Scale · To 71,467». */
    const ends = (kind: string, field: string) => (kind === 'grid' ? `${tg('tab')} · ${tg(field === 'lower' ? 'lower' : 'upper')}` : `${t('ticket.algo.scale')} · ${t(field === 'from' ? 'ticket.scale.from' : 'ticket.scale.to')}`);
    const fmt = (price: number) => (asset ? formatPrice(price, asset.szDecimals) : String(price));
    return draftLayers(shown, { coin, practice: false, basis: instrument.trading_basis, words: { buy: tc('draft.buy'), sell: tc('draft.sell') }, ends, fmt });
    // The key stands for the pictures shown: the same lines at another tick are not drawn again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instrument, shownKey, coin, tc, tg, t, asset]);

  const layer = useMemo(
    () =>
      instrument && asset
        ? layerStateOf({
            instrument,
            coin,
            szDecimals: asset.szDecimals,
            orders: orders ?? [],
            position,
            prices: { mid: ctx?.midPx ?? null, mark: ctx?.markPx ?? null, oracle: oracleOf(ctx) },
            pending,
            form,
            side,
            ticketSize,
            tradable,
            reason,
            armed,
            feeRate,
          })
        : null,
    [instrument, asset, coin, orders, position, ctx?.midPx, ctx?.markPx, ctx?.oraclePx, ctx?.oracleMissing, pending, form, side, ticketSize, tradable, reason, armed, feeRate],
  );
  /* The ticket's own draft lines while it stands, then the ends of its panels' pictures. */
  const state = useMemo(() => {
    if (!layer) return null;
    const own = ticketOpen ? layer.lines : layer.lines.filter((l) => l.state !== 'draft');
    const ends = drafts?.lines ?? [];
    return own === layer.lines && ends.length === 0 ? layer : { ...layer, lines: [...own, ...ends] };
  }, [layer, ticketOpen, drafts]);

  /* The Guard stands on the chart as its own level, not as a stop-loss line; the ticket's picture beside it. */
  const levels = useMemo(() => (instrument ? [...guardLevelsOf(orders ?? [], coin, instrument.trading_basis), ...(drafts?.levels ?? [])] : undefined), [instrument, orders, coin, drafts]);

  /* The chart may hold its listener: it reads the newest of everything through here. */
  const margin = market ? marginOf(form, market, heldTerms(account, coin)) : (heldTerms(account, coin)?.margin ?? form.margin);
  const live = useRef({ coin, orders, position, leverage, margin, form, armed, book, szDecimals: asset?.szDecimals ?? 4 });
  live.current = { coin, orders, position, leverage, margin, form, armed, book, szDecimals: asset?.szDecimals ?? 4 };

  const onIntent = useCallback((draft: ChartIntentDraft) => {
    const now = live.current;
    const action = actionOf(draft, { coin: now.coin, orders: now.orders ?? [], position: now.position, leverage: now.leverage, margin: now.margin, form: now.form, px: (v) => formatPrice(v, now.szDecimals) });
    if (action.kind === 'refuse') return useTrading.getState().tell(action.reason);
    /* The new ticket carrying what only its own button sends: a new order from the chart would go without it. */
    if (action.kind === 'place' && TICKET2 && !oneClickSends(useSwitches.getState().switches)) return useTrading.getState().tell(say('ticket2.oneClick'));
    /* A new order or exits from the ticket filled from a link: reviewed first, one-click or not (`sendsAtOnce`). */
    /* A line a finger moved is reviewed too, one-click or not: a thumb's slip never moves a real order. */
    if (action.kind === 'cancel' || (!movedByFinger() && sendsAtOnce(now.armed, useForm.getState().fromLink && fromTicket(action)))) return void runAction(action, now.book);
    setReview(action);
  }, []);

  /* A draft line let go: the ticket's field it stands for takes the price — a grid's end its range, a scale's its rung. */
  const onDraftMove = useCallback((line: string, price: string) => {
    const end = draftEnd(line);
    if (end?.kind === 'grid') return useGridForm.getState().set(end.field === 'lower' ? { lower: price } : { upper: price });
    if (end?.kind === 'scale') return useForm.getState().set(end.field === 'from' ? { scaleFrom: price } : { scaleTo: price });
    const field = draftField(line, useForm.getState().form);
    if (field) useForm.getState().set({ [field]: price });
  }, []);

  /*
   * A price from the chart's menu. With a size in the ticket the chart's own order menu takes it (false) — unless the ticket
   * only reduces, which that menu cannot carry. Otherwise the ticket's limit there, on the side where it rests — a buy under
   * the market, a sell over it, as the chart's offer and a pick from the book have it; what only reduces goes against the
   * position — the ticket in sight, its amount field waiting, a block just opened a few frames later.
   */
  const orderAt = useCallback((price: string, entries: boolean) => {
    const { form, set } = useForm.getState();
    if (entries && !form.reduceOnly) return false;
    const market = useMarket.getState();
    const now = Number(market.ctx[market.coin]?.midPx ?? market.ctx[market.coin]?.markPx ?? NaN);
    const held = holdingOf(accountFor(useTrading.getState().accounts, market.coin), market.coin);
    set({ kind: 'limit', price, tif: form.tif === 'Ioc' ? 'Gtc' : form.tif });
    useTicket.getState().ask(form.reduceOnly && held ? (held.size > 0 ? 'short' : 'long') : Number.isFinite(now) ? (Number(price) < now ? 'long' : 'short') : useTicket.getState().side);
    let frames = 12;
    const focus = () => {
      const field = document.querySelector<HTMLInputElement>('[data-ticket-amount]');
      if (field) field.focus();
      else if ((frames -= 1) > 0) requestAnimationFrame(focus);
    };
    requestAnimationFrame(focus);
    return true;
  }, []);

  // The gear's «My buys and sells on the chart»: the account's fills of this market as marks.
  const showFills = useSettings((st) => st.chartFills);
  const fills = useTrading((st) => st.fills);
  const own = useMemo(() => (showFills ? ownFillMarks(fills, coin) : undefined), [showFills, fills, coin]);

  return (
    <>
      <SuperChart
        place={place}
        trading={state ? { trading: state, onIntent, onDraftMove } : undefined}
        levels={levels}
        orderAt={orderAt}
        own={own}
        tags={drafts?.tags}
        hushNote={access !== 'ready' && (drafts?.tags.length ?? 0) > 0 ? reason : null}
        aside={
          peeking ? (
            <span className={s.peek} data-testid="draft-peek">
              <span>{tc('draft.shown')}</span>
              <button type="button" onClick={() => useChartDraft.getState().setPeek(false)}>
                {tc('draft.hide')}
              </button>
            </span>
          ) : null
        }
      />
      <Review action={review} coin={coin} onClose={() => setReview(null)} />
    </>
  );
}
