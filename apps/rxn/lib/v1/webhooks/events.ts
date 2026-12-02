/**
 * What a webhook subscribes to: market events RXN sees on Hyperliquid's public data, read by
 * the same reads as the REST (`lib/reads`). Three kinds, each said in the subscription's `events`:
 *
 * - `{ "type": "listing" }` — a market Hyperliquid did not list before: any dex, or one dex (`dex`).
 * - `{ "type": "funding-record", "coin": "BTC" }` — the market's hourly funding goes past the highest (or below the lowest)
 *   of its last seven days of settled funding: checked once an hour, when funding settles.
 * - `{ "type": "price", "coin": "xyz:TSLA", "above": 500 }` (or `"below"`) — the price crosses the level; it fires once
 *   per crossing, and is ready again once the price is back on the other side.
 *
 * Pure: the subscription's check and the events of one minute, from the markets now and what was seen before. Relative
 * imports only: `node --test` imports this module directly.
 */

import { COIN_PATTERN } from '../../reads/schema.ts';
import { WEBHOOK_LIMITS } from '../limits.ts';

export type WatchEvent =
  | Readonly<{ type: 'listing'; dex?: string }>
  | Readonly<{ type: 'funding-record'; coin: string }>
  | Readonly<{ type: 'price'; coin: string; above?: number; below?: number }>;

export const MAX_EVENTS = WEBHOOK_LIMITS.events;

const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const COIN = new RegExp(COIN_PATTERN, 'u');
const DEX = /^(hyperliquid|[a-z0-9]{1,16})$/;
const level = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e12;

/** A subscription's events, checked: the events, or why not. */
export function parseEvents(value: unknown): Readonly<{ events: readonly WatchEvent[] } | { problem: string }> {
  if (!Array.isArray(value) || value.length === 0) return { problem: 'events must be a list of at least one event' };
  if (value.length > MAX_EVENTS) return { problem: `events holds at most ${MAX_EVENTS}` };
  const events: WatchEvent[] = [];
  for (const [i, item] of value.entries()) {
    const e = record(item);
    const at = `events[${i}]`;
    if (!e) return { problem: `${at} must be an object` };
    const keys = Object.keys(e);
    if (e.type === 'listing') {
      if (keys.some((k) => k !== 'type' && k !== 'dex')) return { problem: `${at}: a listing takes only "dex"` };
      if (e.dex !== undefined && (typeof e.dex !== 'string' || !DEX.test(e.dex))) return { problem: `${at}.dex is not a dex's name` };
      events.push(e.dex === undefined ? { type: 'listing' } : { type: 'listing', dex: e.dex as string });
    } else if (e.type === 'funding-record') {
      if (keys.some((k) => k !== 'type' && k !== 'coin')) return { problem: `${at}: a funding record takes only "coin"` };
      if (typeof e.coin !== 'string' || !COIN.test(e.coin)) return { problem: `${at}.coin is required: a market as Hyperliquid names it ("BTC", "xyz:TSLA")` };
      events.push({ type: 'funding-record', coin: e.coin });
    } else if (e.type === 'price') {
      if (keys.some((k) => !['type', 'coin', 'above', 'below'].includes(k))) return { problem: `${at}: a price event takes "coin" and one of "above", "below"` };
      if (typeof e.coin !== 'string' || !COIN.test(e.coin)) return { problem: `${at}.coin is required: a market as Hyperliquid names it` };
      if ((e.above === undefined) === (e.below === undefined)) return { problem: `${at}: give exactly one of "above" and "below"` };
      const value = e.above ?? e.below;
      if (!level(value)) return { problem: `${at}: the level must be a price above 0` };
      events.push(e.above !== undefined ? { type: 'price', coin: e.coin, above: value as number } : { type: 'price', coin: e.coin, below: value as number });
    } else return { problem: `${at}.type must be one of: listing, funding-record, price` };
  }
  return { events };
}

/** A market as the minute's run sees it: its name, its dex (`hyperliquid` for Hyperliquid's own) and its price now. */
export type MarketNow = Readonly<{ coin: string; dex: string; price: number | null }>;

/** What one subscription is to be told: its id, the kind, and the event's facts. */
export type Fired = Readonly<{ sub: string; type: 'listing' | 'price' | 'funding-record' | 'ping'; data: Readonly<Record<string, unknown>> }>;

/** The part of a subscription the events read: its id, its events, and whether each price level was met last minute. */
export type Watching = Readonly<{ id: string; events: readonly WatchEvent[]; met: Readonly<Record<string, boolean>> }>;

const same = (a: string, b: string) => a === b || a.toLowerCase() === b.toLowerCase();

/**
 * New markets: every market not seen before goes to the subscriptions that watch listings (of its dex, when they name
 * one). The first run only learns what is listed — nothing fires. `seen` only grows: a dex that does not answer for a
 * minute takes nothing out, so its markets are never «listed» again when it is back.
 */
export function listingsOf(seen: ReadonlySet<string> | null, markets: readonly MarketNow[], subs: readonly Watching[]): Readonly<{ fired: Fired[]; seen: string[] }> {
  const all = new Set(seen ?? []);
  const fired: Fired[] = [];
  for (const m of markets) {
    if (all.has(m.coin)) continue;
    all.add(m.coin);
    if (seen === null) continue;
    for (const sub of subs) {
      if (sub.events.some((e) => e.type === 'listing' && (e.dex === undefined || e.dex === m.dex))) fired.push({ sub: sub.id, type: 'listing', data: { coin: m.coin, dex: m.dex, price: m.price } });
    }
  }
  return { fired, seen: [...all].sort() };
}

/**
 * Price levels: an event fires when its level becomes met — the price at or above `above`, at or below `below` — after a
 * minute it was not; it is ready again once the level is no longer met. A new subscription first learns where the price
 * stands: nothing fires on its first minute. A market with no price this minute keeps what it had.
 */
export function crossingsOf(subs: readonly Watching[], markets: readonly MarketNow[]): Readonly<{ fired: Fired[]; met: Map<string, Record<string, boolean>> }> {
  const fired: Fired[] = [];
  const met = new Map<string, Record<string, boolean>>();
  for (const sub of subs) {
    const now: Record<string, boolean> = { ...sub.met };
    sub.events.forEach((e, i) => {
      if (e.type !== 'price') return;
      const market = markets.find((m) => same(m.coin, e.coin));
      if (!market || market.price === null) return;
      const hit = e.above !== undefined ? market.price >= e.above : market.price <= e.below!;
      const before = sub.met[String(i)];
      if (hit && before === false) fired.push({ sub: sub.id, type: 'price', data: { coin: market.coin, price: market.price, ...(e.above !== undefined ? { above: e.above } : { below: e.below }) } });
      now[String(i)] = hit;
    });
    if (JSON.stringify(now) !== JSON.stringify(sub.met)) met.set(sub.id, now);
  }
  return { fired, met };
}

/** The funding read's answer, as much of it as a record needs (`lib/reads/read.ts`, `get_funding`). */
export type FundingNow = Readonly<{ coin: string; now: Readonly<{ hourlyPct: number | null }>; history: Readonly<{ hours: number; maxHourlyPct: number | null; minHourlyPct: number | null }> | null }>;

/** Hours of settled funding a record needs behind it: a market listed yesterday has no week to beat. */
export const RECORD_HOURS = 48;

/** Whether funding now is past the highest — or below the lowest — of the settled week behind it. */
export function fundingRecordOf(f: FundingNow): Readonly<{ coin: string; direction: 'high' | 'low'; hourlyPct: number; previousPct: number; hours: number }> | null {
  const rate = f.now.hourlyPct;
  const h = f.history;
  if (rate === null || !h || h.hours < RECORD_HOURS || h.maxHourlyPct === null || h.minHourlyPct === null) return null;
  if (rate > h.maxHourlyPct) return { coin: f.coin, direction: 'high', hourlyPct: rate, previousPct: h.maxHourlyPct, hours: h.hours };
  if (rate < h.minHourlyPct) return { coin: f.coin, direction: 'low', hourlyPct: rate, previousPct: h.minHourlyPct, hours: h.hours };
  return null;
}
