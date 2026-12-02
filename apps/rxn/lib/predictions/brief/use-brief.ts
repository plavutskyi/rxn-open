import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { Brief, BriefBook, BriefCandle } from '../../../engine/outcome-brief.ts';
import type { Book } from '../../book/book.ts';
import { hlFetch } from '../../market/info.ts';
import { HL, OUTCOME_BUY_FEE, PREDICT_BRIEF } from '../../network.ts';
import { holdBook, holdTop, holdTrades, readHistory } from '../feed.ts';
import { parseOutcomeMeta, type OutcomeMeta, type PredictionEvent, type PredictionMarket } from '../hip4.ts';
import { usePredictions, type Last, type Top } from '../store.ts';
import { briefMarket, briefOf, candlesOf, reachAsk } from './inputs.ts';
import { rawWordsOf, termsOf, type Terms } from './terms.ts';

/**
 * An event's brief as a page reads it: the outcome and side it is about, the market's words, its side's own
 * book, its path, the event's other outcomes' tops and — for a coin's price — the coin's candles; every figure worked by
 * the engine. Reads only Hyperliquid's public data, in the browser, through the page's own reader and socket (shared and
 * counted with every other holder). Off — this deployment does not draw briefs, or an event read through AGG — nothing is
 * read and nothing returned.
 */

const CLOCK_MS = 30_000;
const CANDLES_FRESH_MS = 5 * 60_000;

async function info(body: unknown): Promise<unknown> {
  const res = await hlFetch(HL.info, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  if (!res.ok) throw new Error(`Hyperliquid answered ${res.status}`);
  return res.json();
}

/* The list's words where the tab has not read them yet: once a visit, shared. */
let metaAsked: Promise<OutcomeMeta | null> | null = null;
function readMeta(): Promise<OutcomeMeta | null> {
  metaAsked ??= info({ type: 'outcomeMeta' })
    .then(parseOutcomeMeta)
    .catch(() => {
      metaAsked = null;
      return null;
    });
  return metaAsked;
}

/* A coin's candles for a reach: one read per coin and interval, kept a few minutes. */
const candleReads = new Map<string, Readonly<{ at: number; read: Promise<readonly BriefCandle[]> }>>();
function readCandles(coin: string, interval: string, start: number, end: number): Promise<readonly BriefCandle[]> {
  const key = `${coin}|${interval}`;
  const kept = candleReads.get(key);
  if (kept && end - kept.at < CANDLES_FRESH_MS) return kept.read;
  const read = info({ type: 'candleSnapshot', req: { coin, interval, startTime: start, endTime: end } })
    .then(candlesOf)
    .catch(() => {
      candleReads.delete(key);
      return [] as readonly BriefCandle[];
    });
  candleReads.set(key, { at: end, read });
  return read;
}

/** Only the entries of these coins: the brief draws again when one of its own tops moves, not when any on the page does. */
function only<T>(all: Readonly<Record<string, T>>, coins: readonly string[]): Readonly<Record<string, T>> {
  const out: Record<string, T> = {};
  for (const coin of coins) if (all[coin] !== undefined) out[coin] = all[coin]!;
  return out;
}

/** The book as the engine reads it: each side's levels, best first. */
const bookOf = (book: Book | null): BriefBook | null => (book ? { bids: book.bids.map((l) => ({ price: l.price, size: l.size })), asks: book.asks.map((l) => ({ price: l.price, size: l.size })) } : null);

export type EventBriefData = Readonly<{
  brief: Brief;
  terms: Terms;
  market: PredictionMarket;
  side: 0 | 1;
  /** The perp the event's coin trades as on Hyperliquid, for the line «the same with a perp»; null for any other event. */
  perp: string | null;
  now: number;
}>;

/** Whether this deployment draws briefs: as the build wrote it out (`NEXT_PUBLIC_RXN_PREDICT_BRIEF`). */
export const briefOn = (): boolean => PREDICT_BRIEF;

/**
 * The brief of `event`: on `leg` and `side` where named; else the outcome and side the page has open on this event, else
 * its likeliest outcome's first side. `usd` — the dollars typed, null for the typical sum.
 */
export function useEventBrief(event: PredictionEvent, usd: number | null, leg: number | null = null, sideAsked: 0 | 1 | null = null, on: boolean = PREDICT_BRIEF): EventBriefData | null {
  const live = on && !event.agg;
  const open = usePredictions((st) => st.open);
  const openLeg = usePredictions((st) => st.leg);
  const openSide = usePredictions((st) => st.side);
  const coins = useMemo(() => event.markets.flatMap((m) => [m.yes.coin, m.no.coin]), [event]);
  const tops: Readonly<Record<string, Top>> = usePredictions(useShallow((st) => only(st.tops, coins)));
  const lasts: Readonly<Record<string, Last>> = usePredictions(useShallow((st) => only(st.lasts, coins)));
  const storeMeta = usePredictions((st) => st.meta);
  const [ownMeta, setOwnMeta] = useState<OutcomeMeta | null>(null);
  const meta = storeMeta ?? ownMeta;
  const here = open === event.id;
  const { market } = briefMarket(event, { tops, lasts }, leg ?? (here ? openLeg : null));
  const side: 0 | 1 = sideAsked ?? (here ? openSide : 0);
  const coin = side === 0 ? market.yes.coin : market.no.coin;
  const history = usePredictions((st) => st.history[market.yes.coin]);
  const [book, setBook] = useState<Book | null>(null);
  const [candles, setCandles] = useState<Readonly<{ list: readonly BriefCandle[]; ms: number }> | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => clearInterval(timer);
  }, [live]);

  useEffect(() => {
    if (!live || storeMeta) return;
    let gone = false;
    void readMeta().then((m) => !gone && setOwnMeta(m));
    return () => {
      gone = true;
    };
  }, [live, storeMeta]);

  /* The side's own book; its trades and its path; every outcome's top where the event is a question of several. */
  useEffect(() => {
    if (!live) return;
    setBook(null);
    return holdBook(coin, setBook);
  }, [live, coin]);
  useEffect(() => {
    if (!live) return;
    void readHistory(market.yes.coin);
    return holdTrades(market.yes.coin);
  }, [live, market.yes.coin]);
  const legs = event.kind === 'multi' ? event.markets.map((m) => m.yes.coin).join(',') : '';
  useEffect(() => {
    if (!live || !legs) return;
    const releases = legs.split(',').map((c) => holdTop(c));
    return () => releases.forEach((release) => release());
  }, [live, legs]);

  const raw = useMemo(() => rawWordsOf(meta, event, market), [meta, event, market]);
  const terms = useMemo(() => termsOf(event, market, side, raw), [event, market, side, raw]);

  /* A coin's price: its candles, as many as the time left needs — asked again only when the interval changes. */
  const ask = live ? reachAsk(terms, event.closesAt, now) : null;
  const askKey = ask ? `${ask.coin}|${ask.interval}` : '';
  useEffect(() => {
    setCandles(null);
    if (!ask) return;
    let gone = false;
    void readCandles(ask.coin, ask.interval, ask.start, ask.end).then((list) => !gone && setCandles(list.length > 0 ? { list, ms: ask.ms } : null));
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askKey]);

  return useMemo(() => {
    if (!live) return null;
    const brief = briefOf(event, market, side, terms, { now, tops, lasts, history: history ?? [], book: bookOf(book), candles, usd, buyFee: OUTCOME_BUY_FEE });
    const perp = terms.price?.coin ?? (event.cls === 'crypto' || event.cls === 'markets' ? event.subject.underlying : null);
    return { brief, terms, market, side, perp, now };
  }, [live, event, market, side, terms, now, tops, lasts, history, book, candles, usd]);
}
