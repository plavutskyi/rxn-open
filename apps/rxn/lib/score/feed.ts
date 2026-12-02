/**
 * The honest feed: closed trades of the people who chose, with their wallet's signature, to show them — a loss
 * as large as a gain, each with its stop and its deepest point against the entry, each leading to its receipt
 * (`/score/<address>/t/<trade>`). No partner code, nothing paid or counted for being in it.
 *
 * - **Read in the background**, never on a view: a cron (`refreshRun`) reads Hyperliquid for those who said `show`,
 *   the longest unread first, within the score's own budget (`budget.ts`), and keeps each one's latest closed trades in
 *   the feed's store (`feed-store.ts`). A view reads only the store.
 * - **A quiet account costs one small read**: fills since the last one seen (`userFillsByTime`, weight 20). Only when
 *   there are new ones is the account read whole — its fills (`userFills`) and orders (`historicalOrders`) — and each new
 *   closed trade gets the market's candles over it for its depth (`candleSnapshot`).
 * - **The engine's trades only** (`engine/discipline.ts`): `disciplineOf` names the closed trades and their stops
 *   (`tradesOf`, `stopOfTrade`), `receiptOf` writes each one's card from the same fills — no reconstruction of our own.
 * - **Taken back at once**: `hide` drops the consent and everything kept; a view lists a trade only while the consent it
 *   was read under is still the one kept, so a read that lands after a `hide` shows nothing, and the next run sweeps it.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { addressOf, disciplineOf, parseTradeKey, receiptOf, type TradeReceipt } from '../../engine/discipline.ts';
import { replaySpan, type ReplayEnd, type ReplaySide } from '../../engine/replay.ts';
import type { StopKind } from '../../engine/discipline.ts';
import type { FeedStore } from './feed-store.ts';
import type { Info } from './read.ts';

const DAY = 86_400_000;

export const FEED = {
  /** A closed trade stays in the feed this long after it closed. */
  days: 30,
  /** The latest closed trades kept for one person. */
  perPerson: 12,
  /** New trades a read gives their candles; the rest wait for the next run. */
  receiptsPerRead: 4,
  /** Cards a view shows, newest first. */
  shown: 40,
  /** People in the feed at most: each one is read in the background. */
  most: 1_000,
  /** People a run reads at most, the longest unread first. */
  perRun: 12,
  /** A person read this recently is not read again by a run. */
  freshMs: 10 * 60_000,
} as const;

/** One closed trade as a card shows it: the receipt's own numbers. */
export type FeedTrade = Readonly<{
  address: string;
  key: string;
  coin: string;
  side: ReplaySide;
  openedAt: number;
  closedAt: number;
  /** After both fees, before funding — the receipt adds funding. */
  net: number;
  netPct: number;
  peakValue: number;
  end: ReplayEnd;
  stop: StopKind;
  /** The stop's first trigger, when it stood from the opening. */
  stopPx: number | null;
  /** The deepest the price went against the entry while open; null — candles not read. */
  drawdown: Readonly<{ pct: number; usd: number }> | null;
  liquidated: boolean;
}>;

/** A person's consent: their wallet signed `show` at `at`. */
export type Consent = Readonly<{ address: string; at: number }>;

/** What the feed keeps of one person: read under the consent of `since`. */
export type FeedRecord = Readonly<{
  v: 1;
  address: string;
  /** The consent's moment it was read under: a record of another consent is never shown. */
  since: number;
  readAt: number;
  /** The newest fill seen whole; null — the next run reads the account whole. */
  lastFill: number | null;
  trades: readonly FeedTrade[];
}>;

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function tradeOf(raw: unknown): FeedTrade | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const address = addressOf(r.address);
  if (!address || typeof r.key !== 'string' || !parseTradeKey(r.key) || typeof r.coin !== 'string') return null;
  if (r.side !== 'long' && r.side !== 'short') return null;
  if (![r.openedAt, r.closedAt, r.net, r.netPct, r.peakValue].every(num)) return null;
  const d = r.drawdown as Record<string, unknown> | null;
  return {
    address,
    key: r.key,
    coin: r.coin,
    side: r.side,
    openedAt: r.openedAt as number,
    closedAt: r.closedAt as number,
    net: r.net as number,
    netPct: r.netPct as number,
    peakValue: r.peakValue as number,
    end: (['close', 'stop', 'take-profit', 'liquidation'] as const).find((e) => e === r.end) ?? 'close',
    stop: (['from-open', 'late', 'none', 'short', 'gap', 'unknown'] as const).find((k) => k === r.stop) ?? 'unknown',
    stopPx: num(r.stopPx) ? r.stopPx : null,
    drawdown: d && num(d.pct) && num(d.usd) ? { pct: d.pct, usd: d.usd } : null,
    liquidated: r.liquidated === true,
  };
}

/** A record as the store gives it back, checked; anything else is nothing. */
export function parseRecord(raw: unknown): FeedRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const address = addressOf(r.address);
  if (r.v !== 1 || !address || !num(r.since) || !num(r.readAt) || !Array.isArray(r.trades)) return null;
  const trades = r.trades.map(tradeOf).filter((t): t is FeedTrade => t !== null && t.address === address);
  return { v: 1, address, since: r.since, readAt: r.readAt, lastFill: num(r.lastFill) ? r.lastFill : null, trades };
}

/** A receipt as a card: its own numbers, the stop's first trigger when it stood from the opening. */
export function feedTradeOf(r: TradeReceipt): FeedTrade {
  return {
    address: r.address,
    key: r.key,
    coin: r.coin,
    side: r.side,
    openedAt: r.openedAt,
    closedAt: r.closedAt,
    net: r.net,
    netPct: r.netPct,
    peakValue: r.peakValue,
    end: r.end,
    stop: r.stop.kind,
    stopPx: r.stop.kind === 'from-open' ? r.stop.first : null,
    drawdown: r.drawdown ? { pct: r.drawdown.pct, usd: r.drawdown.usd } : null,
    liquidated: r.liquidated,
  };
}

async function maybe<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch (error) {
    // The score's budget spent: the run stops here, the person is read again next time.
    if ((error as { code?: unknown } | null)?.code === 'WEIGHT_SPENT') throw error;
    return null;
  }
}

const newestFill = (fills: readonly unknown[]): number | null => {
  const times = fills.map((f) => Number((f as { time?: unknown } | null)?.time)).filter(Number.isFinite);
  return times.length ? Math.max(...times) : null;
};

/**
 * One person read: a quiet account (no fill since the last seen) costs one small read and keeps its record; one with new
 * fills is read whole, its new closed trades written from their receipts. Throws when the fills do not answer, or the
 * budget is spent (`WEIGHT_SPENT`): the record stays as it was.
 */
export async function readPerson(info: Info, consent: Consent, was: FeedRecord | null, now: number): Promise<FeedRecord> {
  const user = consent.address;
  const from = now - FEED.days * DAY;
  const kept = was && was.since === consent.at ? was : null;
  if (kept && kept.lastFill !== null) {
    const since = await info({ type: 'userFillsByTime', user, startTime: kept.lastFill + 1, endTime: now, aggregateByTime: false });
    if (!Array.isArray(since)) throw new Error('feed: not an answer');
    if (since.length === 0) return { ...kept, readAt: now, trades: kept.trades.filter((t) => t.closedAt >= from) };
  }
  const fills = await info({ type: 'userFills', user, aggregateByTime: false });
  if (!Array.isArray(fills)) throw new Error('feed: not an answer');
  const orders = await maybe(info({ type: 'historicalOrders', user }));
  const orderRows = Array.isArray(orders) ? orders : null;
  const d = disciplineOf({ address: user, fills: [fills], fillsWhole: fills.length < 2_000, orders: orderRows, portfolio: null, window: { from, to: now, month: null }, readAt: now });
  const known = new Map((kept?.trades ?? []).map((t) => [t.key, t]));
  const fresh = d.recent.filter((line) => !known.has(line.key));
  const written: FeedTrade[] = [];
  // The budget spent on a trade's candles: what is written so far is kept and the person goes to the back of the line —
  // never the whole read thrown away, which kept an active account first in line, spending every run.
  let cut = false;
  for (const line of fresh.slice(0, FEED.receiptsPerRead)) {
    const key = parseTradeKey(line.key);
    if (!key) continue;
    const span = replaySpan(key.openedAt, key.closedAt, now);
    let candles: unknown;
    try {
      candles = await maybe(info({ type: 'candleSnapshot', req: { coin: key.coin, interval: span.interval, startTime: span.start, endTime: span.end } }));
    } catch {
      cut = true;
      break;
    }
    const receipt = receiptOf({ address: user, key, fills: [fills], orders: orderRows, funding: null, candles: Array.isArray(candles) ? candles : [], interval: span.interval, readAt: now });
    if (receipt) written.push(feedTradeOf(receipt));
  }
  const listed = new Set(d.recent.map((l) => l.key));
  const trades = [...written, ...[...known.values()].filter((t) => listed.has(t.key) || t.closedAt >= from)]
    .filter((t) => t.closedAt >= from)
    .sort((a, b) => b.closedAt - a.closedAt)
    .filter((t, i, all) => all.findIndex((x) => x.key === t.key) === i)
    .slice(0, FEED.perPerson);
  // Trades still waiting for their candles: the next run reads the account whole again.
  const whole = !cut && fresh.length <= FEED.receiptsPerRead;
  return { v: 1, address: user, since: consent.at, readAt: now, lastFill: whole ? newestFill(fills) : null, trades };
}

export type RunSaid = Readonly<{ read: number; quiet: number; failed: number; busy: boolean; swept: number; people: number }>;

/**
 * One background run: the people who said `show`, the longest unread first, each read until the score's budget is spent
 * for the minute or `FEED.perRun` are read. Records of anyone who took it back are swept. Nothing is read for a view.
 */
export async function refreshRun(store: FeedStore, info: Info, now: number): Promise<RunSaid> {
  const consents = await store.consents();
  const by = new Map(consents.map((c) => [c.address, c]));
  const readAt = await store.readTimes();
  const stale = [...readAt.keys()].filter((a) => !by.has(a));
  for (const a of stale) await store.sweep(a);
  const due = consents.filter((c) => now - (readAt.get(c.address) ?? 0) >= FEED.freshMs).sort((a, b) => (readAt.get(a.address) ?? 0) - (readAt.get(b.address) ?? 0)).slice(0, FEED.perRun);
  let read = 0;
  let quiet = 0;
  let failed = 0;
  let busy = false;
  for (const c of due) {
    const was = await store.record(c.address);
    let next: FeedRecord;
    try {
      next = await readPerson(info, c, was, now);
    } catch (error) {
      if ((error as { code?: unknown } | null)?.code === 'WEIGHT_SPENT') {
        busy = true;
        break;
      }
      failed += 1;
      continue;
    }
    // Taken back while it was read: nothing is kept.
    const still = await store.consent(c.address);
    if (!still || still.at !== c.at) continue;
    await store.putRecord(next);
    if (was && was.since === c.at && was.lastFill !== null && next.lastFill === was.lastFill) quiet += 1;
    else read += 1;
  }
  return { read, quiet, failed, busy, swept: stale.length, people: consents.length };
}

/**
 * The feed as a view shows it: the newest closed trades of the people whose consent stands, `FEED.shown` at most. Only
 * the store is read; a record read under a consent since taken back is not shown.
 */
export async function feedView(store: FeedStore, now: number): Promise<Readonly<{ trades: readonly FeedTrade[]; people: number }>> {
  const consents = await store.consents();
  const by = new Map(consents.map((c) => [c.address, c.at]));
  const newest = await store.newest();
  const from = now - FEED.days * DAY;
  const order = [...newest.entries()].filter(([a, at]) => by.has(a) && at >= from).sort((a, b) => b[1] - a[1]).slice(0, FEED.shown).map(([a]) => a);
  const records = await store.records(order);
  const trades = records
    .filter((r): r is FeedRecord => r !== null && by.get(r.address) === r.since)
    .flatMap((r) => r.trades)
    .filter((t) => t.closedAt >= from && by.has(t.address))
    .sort((a, b) => b.closedAt - a.closedAt)
    .slice(0, FEED.shown);
  return { trades, people: consents.length };
}
