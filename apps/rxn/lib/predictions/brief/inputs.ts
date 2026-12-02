/**
 * The breakdown's figures from what the page already reads: the side's chance by the one rule, its path, its own
 * book, the event's other outcomes and — for a coin's price — the coin's candles, handed to the engine
 * (`engine/outcome-brief.ts`), which works every figure. RXN's rates are the engine's, held equal to the ticket's own by a
 * test beside the ticket (`lib/trading/tools/outcome-brief.test.mjs`): the breakdown never quotes a fee the ticket would not.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { briefRates, outcomeBrief, reachCandles, sideHistory, type Brief, type BriefBook, type BriefCandle } from '../../../engine/outcome-brief.ts';
import { chanceValue } from '../chance.ts';
import type { PredictionEvent, PredictionMarket } from '../hip4.ts';
import { listChance, type HistoryPoint, type Last, type Top } from '../store.ts';
import type { Terms } from './terms.ts';

/** RXN's rates on an outcome order taken at once, as the ticket quotes them — the engine's (`briefRates`). */
export { briefRates };

/** The outcome a brief is about: the one named, else the event's likeliest (a lone outcome's only one). */
export function briefMarket(event: PredictionEvent, state: Readonly<{ tops: Readonly<Record<string, Top>>; lasts: Readonly<Record<string, Last>> }>, leg: number | null): Readonly<{ market: PredictionMarket; index: number }> {
  if (leg !== null && leg >= 0 && leg < event.markets.length) return { market: event.markets[leg]!, index: leg };
  let best = 0;
  let top = -1;
  event.markets.forEach((m, i) => {
    if (m.fallback) return;
    const p = chanceValue(listChance(state, m)) ?? -1;
    if (p > top) {
      top = p;
      best = i;
    }
  });
  return { market: event.markets[best]!, index: best };
}

/** A candle snapshot's answer as the breakdown's candles: start, high, low, close; anything else left out. */
export function candlesOf(body: unknown): readonly BriefCandle[] {
  if (!Array.isArray(body)) return [];
  const out: BriefCandle[] = [];
  for (const raw of body as unknown[]) {
    const c = raw as { t?: unknown; h?: unknown; l?: unknown; c?: unknown } | null;
    const t = Number(c?.t);
    const h = Number(c?.h);
    const l = Number(c?.l);
    const close = Number(c?.c);
    if ([t, h, l, close].every(Number.isFinite) && h > 0 && l > 0 && close > 0) out.push({ t, h, l, c: close });
  }
  return out.sort((a, b) => a.t - b.t);
}

export type BriefState = Readonly<{
  now: number;
  tops: Readonly<Record<string, Top>>;
  lasts: Readonly<Record<string, Last>>;
  /** The first side's path (the page's hourly closes and its own points). */
  history: readonly HistoryPoint[];
  /** The chosen side's own book; null before it answers. */
  book: BriefBook | null;
  /** The coin's candles for a price market, and their length (ms); null where not read. */
  candles: Readonly<{ list: readonly BriefCandle[]; ms: number }> | null;
  usd: number | null;
  /** Whether RXN_OUTCOME_BUY_FEE is on in this build (`lib/network.ts` `OUTCOME_BUY_FEE`). */
  buyFee?: boolean;
}>;

/** Every figure of the brief for a bet on `market`'s `side`. */
export function briefOf(event: PredictionEvent, market: PredictionMarket, side: 0 | 1, terms: Terms, state: BriefState): Brief {
  const yes = chanceValue(listChance(state, market));
  const chance = yes === null ? null : side === 0 ? yes : 1 - yes;
  const price = terms.price;
  /* The coin's reach is about Yes: the level above (or touched) — where the market names one and the candles answered. */
  const spot = state.candles?.list.at(-1)?.c ?? null;
  const reach = price && price.level !== null && price.kind !== 'bucket' && spot !== null && state.candles ? { kind: price.kind, spot, target: price.level, candles: state.candles.list, ms: state.candles.ms } : null;
  const field = event.kind === 'multi' ? { chances: event.markets.map((m) => chanceValue(listChance(state, m))), chosen: event.markets.indexOf(market) } : null;
  return outcomeBrief({
    now: state.now,
    closesAt: event.closesAt,
    startsAt: event.startsAt,
    chance,
    history: sideHistory(state.history, side),
    book: state.book,
    usd: state.usd,
    feeScale: market.feeScale,
    rates: briefRates(state.buyFee ?? false),
    external: terms.external,
    reach,
    field,
  });
}

/** The candles a price market's reach counts, by the time left: their interval and window to ask; null where none. */
export function reachAsk(terms: Terms, closesAt: number | null, now: number): Readonly<{ coin: string; interval: string; ms: number; start: number; end: number }> | null {
  if (!terms.price || terms.price.level === null || terms.price.kind === 'bucket' || closesAt === null) return null;
  const plan = reachCandles(closesAt - now);
  if (!plan) return null;
  /* On the minute: a page drawn again within it asks for the same candles, and the answer kept serves it. */
  const end = Math.floor(now / 60_000) * 60_000;
  return { coin: terms.price.coin, interval: plan.interval, ms: plan.ms, start: end - plan.back, end };
}
