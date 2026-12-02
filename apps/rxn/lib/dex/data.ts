/**
 * A HIP-3 dex's page as data: the dex as the venue lists it (`perpDexs`, parsed by the engine),
 * its markets with a real day — the same rows the markets' pages have (`../markets/data.ts` `marketsOf`, their names
 * and classes from the deployer's own notes, `perpConciseAnnotations`) — their day added up by the engine
 * (`engine/dex-board.ts`), which of them are in growth mode, its newest markets with the day each first traded, and the
 * other dexes that trade now. A dex with no market that has a real day has no page (the rule), never an empty one.
 * Pure: tested by `dex.test.mjs`. Relative imports only.
 */

import { dexTotals, listingOf, newestOf, NEWEST, type DexTotals, type Listing } from '../../engine/dex-board.ts';
import type { PerpDex } from '../../engine/dexes.ts';
import { dexMargin, type DexMargin } from '../../engine/margin-rule.ts';
import type { Dex, Snapshot } from '../market/hyperliquid.ts';
import { venueOf } from '../market/names.ts';
import { followsUs, type Market } from '../markets/data.ts';

/** A dex's address under /dex: its short name as the venue gives it — small letters and digits, as `perpDexs` allows. */
export const DEX_SLUG = /^[a-z0-9]{1,16}$/;

/** What an address someone typed most likely names: `XYZ` — `xyz`; anything that is no dex's shape — null. */
export function wantedDex(raw: string): string | null {
  const name = raw.trim().toLowerCase();
  return DEX_SLUG.test(name) ? name : null;
}

/** The page of a dex: `/dex/xyz`. */
export const dexPath = (name: string): string => `/dex/${name}`;

/** A newest market and the day it first traded; no day where the venue's candles did not come. */
export type Newest = Readonly<{ market: Market; listing: Listing | null }>;

/** Another dex that trades now, for the page's links. */
export type OtherDex = Readonly<{ name: string; venue: string; markets: number; volumeUsd: number }>;

export type DexView = Readonly<{
  dex: PerpDex;
  /** The dex as a person reads it: its full name, with its short name where two dexes share one (`names.ts`). */
  venue: string;
  /** Its markets with a real day, in the venue's own order — the order it numbers them. */
  markets: readonly Market[];
  /** The coins the dex's meta puts in growth mode. */
  growth: ReadonlySet<string>;
  totals: DexTotals;
  /** Its newest markets, newest first. */
  newest: readonly Newest[];
  /** Its markets that follow a stock of a US exchange: their exchange's hours are said beside them. */
  usStocks: number;
  /** The other HIP-3 dexes that trade now, the busiest first. */
  others: readonly OtherDex[];
  /**
   * On how many of the markets shown cross margin is open (`engine/margin-rule.ts`): a HIP-3 deployer opens it
   * market by market. Null where the build does not say Hyperliquid's rules (`RXN_VENUE_RULES`).
   */
  margin: DexMargin | null;
  /** When the venue was read, ms. */
  readAt: number;
}>;

/** The coins a dex's read puts in growth mode (`growthMode: "enabled"`, as the terminal reads it). */
export const growthOf = (snap: Snapshot | null): ReadonlySet<string> => new Set((snap?.assets ?? []).filter((a) => a.growth).map((a) => a.coin));

/** The dex's newest markets that the page reads the first day of: its last by the venue's numbering. */
export const newestMarkets = (markets: readonly Market[]): Market[] => newestOf(markets, NEWEST);

/**
 * The other HIP-3 dexes with a market that has a real day, from every market read; the busiest first. Each is named as
 * its own page names it (`venueOf`): «Markets By Kinetiq (mkts)» where two dexes share a full name, never a market's
 * bare `venue`.
 */
export function otherDexesOf(name: string, every: readonly Market[], names: readonly Dex[]): OtherDex[] {
  const at = new Map<string, { venue: string; markets: number; volumeUsd: number }>();
  for (const m of every) {
    if (!m.dex || m.dex === name) continue;
    const row = at.get(m.dex) ?? { venue: venueOf(m.dex, names), markets: 0, volumeUsd: 0 };
    row.markets += 1;
    row.volumeUsd += m.ctx.dayNtlVlm;
    at.set(m.dex, row);
  }
  return [...at].map(([dex, row]) => ({ name: dex, ...row })).sort((a, b) => b.volumeUsd - a.volumeUsd);
}

export type DexInput = Readonly<{
  /** The dex's short name, as the page's address says it. */
  name: string;
  /** The venue's list as the engine reads it: deployer, oracle updater, fee recipient. */
  dexes: readonly PerpDex[];
  /** The same list as the markets' pages name venues by (`parseDexes`): one name for a dex everywhere on the site. */
  names: readonly Dex[];
  /** Its markets with a real day (`readDexMarkets`). */
  markets: readonly Market[];
  /** Its read as the terminal parses it, for growth mode (`readMeta`). */
  snap: Snapshot | null;
  /** The first daily candle of each of its newest markets, where it was read. */
  firstCandles: Readonly<Record<string, number | null>>;
  /** Every market read across the venue, for the other dexes; none when that read failed. */
  every: readonly Market[] | null;
  now: number;
  /** Whether the page says where cross margin is open (`RXN_VENUE_RULES`); left out — it does not. */
  rules?: boolean;
}>;

/**
 * The page of a HIP-3 dex, or null when it has none: no such dex on the venue's list, Hyperliquid's own perps (they have
 * the markets' list), or no market of it with a real day.
 */
export function dexViewOf({ name, dexes, names, markets, snap, firstCandles, every, now, rules = false }: DexInput): DexView | null {
  const dex = dexes.find((d) => d.index > 0 && d.name === name);
  if (!dex) return null;
  const own = markets.filter((m) => m.dex === name);
  if (!own.length) return null;
  const growth = growthOf(snap);
  const totals = dexTotals(own.map((m) => ({ coin: m.coin, dayNtlVlm: m.ctx.dayNtlVlm, openInterest: m.ctx.openInterest, markPx: m.ctx.markPx, growth: growth.has(m.coin) })));
  return {
    dex,
    venue: venueOf(name, names),
    markets: own,
    growth,
    totals,
    newest: newestMarkets(own).map((market) => ({ market, listing: listingOf(firstCandles[market.coin] ?? null, now) })),
    usStocks: own.filter(followsUs).length,
    others: every ? otherDexesOf(name, every, names) : [],
    /* The venue's margin mode as it said it (`marginMode`); a market without one, by its older flag (`marginRuleOf`). */
    margin: rules ? dexMargin(own.map((m) => ({ coin: m.coin, rule: m.marginRule ?? (m.onlyIsolated ? 'strictIsolated' : 'normal'), maxLeverage: m.maxLeverage, delisted: false }))) : null,
    readAt: Math.min(...own.map((m) => m.readAt)),
  };
}
