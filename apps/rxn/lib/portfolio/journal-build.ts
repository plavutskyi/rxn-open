import { endOfTrade, levelsOfTrade, ordersReach, parseReplayCandles, parseReplayFills, parseReplayFunding, fundingOfTrade, replaySpan, replayTradesOf, type ReplayLevel, type ReplaySpan, type ReplayTrade } from '../../engine/replay.ts';
import { bookSums, type BookBar, type BookFill, type BookFunding, type BookLevel } from '../../engine/journal-book.ts';
import { KEPT_VERSION, type DrawnLine, type JournalKept, type KeptMarket, type KeptPlan, type KeptSeconds } from './journal-kept.ts';

/**
 * A kept trade made from the venue's own answers: the account's fills (`userFills`/`userFillsByTime`), its
 * funding (`userFunding`), its orders (`historicalOrders`) and the candles around the trade (`candleSnapshot`) — the
 * same reading the trade's replay makes (`engine/replay.ts`), so the journal, the replay and the cron agree. The browser
 * makes it for a trade it reads, the server's daily keeping for one no device kept in time. Pure. Relative imports only.
 */

/** A fill's key across answers: its order, trade and moment. */
const fillKey = (f: Readonly<{ oid: number | null; tid: number | null; time: number }>) => `${f.oid ?? 0}:${f.tid ?? 0}:${f.time}`;

/** RXN's part of each fill's fee, by the fill's key: Hyperliquid's `builderFee`, 0 without one. */
export function builderFeesOf(body: unknown): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  if (!Array.isArray(body)) return out;
  for (const raw of body) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const fee = Number(r.builderFee ?? 0);
    const time = Number(r.time);
    if (!Number.isFinite(time) || !Number.isFinite(fee) || fee === 0) continue;
    const oid = Number.isSafeInteger(Number(r.oid)) ? Number(r.oid) : null;
    const tid = Number.isSafeInteger(Number(r.tid)) ? Number(r.tid) : null;
    out.set(fillKey({ oid, tid, time }), fee);
  }
  return out;
}

/**
 * The venue's own price result of each fill, by the fill's key: Hyperliquid's `closedPnl` — what it credited the
 * account. On a fill that crosses zero all of it is the closing part's.
 */
export function venuePnlOf(body: unknown): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  if (!Array.isArray(body)) return out;
  for (const raw of body) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const pnl = Number(r.closedPnl);
    const time = Number(r.time);
    if (r.closedPnl === undefined || r.closedPnl === null || !Number.isFinite(time) || !Number.isFinite(pnl)) continue;
    const oid = Number.isSafeInteger(Number(r.oid)) ? Number(r.oid) : null;
    const tid = Number.isSafeInteger(Number(r.tid)) ? Number(r.tid) : null;
    out.set(fillKey({ oid, tid, time }), pnl);
  }
  return out;
}

/** The closed trades of every market the fills hold, the newest first. */
export function closedTradesOf(fillsBody: unknown, account: string): readonly ReplayTrade[] {
  const fills = parseReplayFills(fillsBody, account.toLowerCase());
  const coins = [...new Set(fills.map((f) => f.coin))];
  return coins
    .flatMap((coin) => replayTradesOf(fills, coin))
    .filter((t) => t.closedAt !== null)
    .sort((a, b) => b.openedAt - a.openedAt);
}

/** A trade's id, as the journal keeps it: its market, side and opening moment. */
export const keptIdOf = (t: Pick<ReplayTrade, 'coin' | 'side' | 'openedAt'>): string => `${t.coin}:${t.side}:${t.openedAt}`;

/** The candles to read for a trade: the replay's span, the finest the venue still keeps with room on both sides. */
/** Bars of history a trade keeps before its entry at least: what the widest card's chart opens on, at ten pixels a bar. */
export const KEPT_HISTORY_BARS = 150;

/**
 * The candles kept for a trade: the replay's span, with as long a history before the entry as the trade lasted
 * (`KEPT_HISTORY_BARS` at least — the card's chart opens on them, and says from them whether a line is past its prices)
 * and half an hour of bars after the close for what the price did then.
 */
export function keptSpanOf(t: Pick<ReplayTrade, 'openedAt' | 'closedAt'>, now: number): ReplaySpan {
  const closedAt = t.closedAt ?? now;
  const span = replaySpan(t.openedAt, closedAt, now);
  const before = Math.floor((t.openedAt - Math.max(closedAt - t.openedAt, KEPT_HISTORY_BARS * span.grain)) / span.grain) * span.grain;
  return { ...span, start: Math.min(span.start, before), end: Math.min(now, Math.max(span.end, closedAt + 30 * span.grain)) };
}

/** The candles as bars, each with its volume (`v`) where the venue gave one. */
export function barsOf(candles: unknown): readonly BookBar[] {
  const volume = new Map<number, number>();
  if (Array.isArray(candles))
    for (const raw of candles) {
      const r = (raw ?? {}) as Record<string, unknown>;
      const t = Number(r.t);
      const v = Number(r.v);
      if (Number.isFinite(t) && Number.isFinite(v) && v >= 0) volume.set(t, v);
    }
  return parseReplayCandles(candles).map(([t, o, h, l, c]): BookBar => (volume.has(t) ? [t, o, h, l, c, volume.get(t)!] : [t, o, h, l, c]));
}

export type KeptInput = Readonly<{
  trade: ReplayTrade;
  /** `userFunding`'s rows (any span; the trade's are taken), or none read. */
  funding?: unknown;
  /** Every hour of the trade was among the rows read (`journal-funding.ts`); none said — not. */
  fundingRead?: boolean;
  /** `historicalOrders`, or none read: then the stop and the take-profit are not known. */
  orders?: unknown;
  /** `candleSnapshot` of `span`, or none read. */
  candles?: unknown;
  span?: ReplaySpan | null;
  builderFees?: ReadonlyMap<string, number>;
  /** `venuePnlOf` of the same fills, or none read: then the result is the prices' own. */
  venuePnl?: ReadonlyMap<string, number>;
  seconds?: KeptSeconds | null;
  drawn?: readonly DrawnLine[] | null;
  plan?: KeptPlan | null;
  market?: KeptMarket | null;
  slippageUsd?: number | null;
  now: number;
}>;

/** A closed trade as the journal keeps it; null — a trade still open. */
export function keptOf(input: KeptInput): JournalKept | null {
  const { trade } = input;
  if (trade.closedAt === null) return null;
  const pnlOf = (p: ReplayTrade['pieces'][number]): number | undefined => {
    const pnl = input.venuePnl?.get(fillKey(p.fill));
    return pnl === undefined ? undefined : p.kind === 'open' || p.kind === 'add' ? 0 : pnl;
  };
  const fills: BookFill[] = trade.pieces.map((p) => {
    const f: BookFill = { t: p.fill.time, px: p.fill.px, sz: p.qty, side: p.fill.side === 'B' ? 'buy' : 'sell', fee: p.fee };
    const pnl = pnlOf(p);
    return pnl === undefined ? f : { ...f, pnl };
  });
  const funding: BookFunding[] = input.funding === undefined ? [] : fundingOfTrade(parseReplayFunding(input.funding), trade).map((f) => ({ t: f.time, usdc: f.usdc }));
  const fees = input.builderFees ?? new Map<string, number>();
  const feeRxn = trade.pieces.reduce((s, p) => s + (fees.get(fillKey(p.fill)) ?? 0) * (p.qty / p.fill.sz), 0);
  const levels: ReplayLevel[] = input.orders === undefined ? [] : levelsOfTrade(input.orders, trade);
  const known = input.orders !== undefined && ordersReach(input.orders, trade);
  const bars = input.candles === undefined ? [] : barsOf(input.candles);
  return {
    v: KEPT_VERSION,
    id: keptIdOf(trade),
    coin: trade.coin,
    side: trade.side,
    openedAt: trade.openedAt,
    closedAt: trade.closedAt,
    demo: false,
    fills,
    feeRxn: Number(feeRxn.toFixed(6)),
    funding,
    fundingRead: input.funding !== undefined && input.fundingRead === true,
    /* All of it, before the kept lists are cut to their ends. */
    sums: bookSums(fills, funding),
    end: endOfTrade(trade, levels),
    levels: levels.map((l): BookLevel => ({ kind: l.kind, px: l.px, from: l.from, to: l.to })),
    levelsKnown: known,
    minutes: input.span && bars.length ? { interval: input.span.interval, grain: input.span.grain, bars } : null,
    seconds: input.seconds ?? null,
    drawn: input.drawn ?? null,
    plan: input.plan ?? null,
    market: input.market ?? null,
    slippageUsd: input.slippageUsd ?? null,
    way: null,
    savedAt: input.now,
  };
}
