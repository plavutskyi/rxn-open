/**
 * The market as an agent or a developer reads it — RXN's MCP server (`apps/rxn-mcp`) and the public REST at rxn.gg/v1
 * (`lib/v1`) alike: every perp of every dex Hyperliquid lists, with its class, its day and RXN's fee on it — read with
 * RXN's own parsers (`engine/dexes.ts`, `lib/market/classes.ts`), so an agent and the terminal at rxn.gg see the same
 * markets under the same classes.
 *
 * - Mainnet reads every dex (about a dozen, 01.11). Testnet lists hundreds of test dexes whose reads alone would spend
 *   Hyperliquid's minute of weight: there it reads Hyperliquid's own perps, and a HIP-3 dex only when a market names it —
 *   the terminal's own rule (`apps/rxn/lib/network.ts`, `allDexes`).
 * - A dex that does not answer is named in `unanswered`; its markets are left out, never guessed.
 * - The lists are kept a minute and an empty dex ten (`KEEP_MS`, `EMPTY_KEEP_MS`) — one reading of every dex weighs 220
 *   of Hyperliquid's 1 200 a minute (live, 01.11: eleven dexes), and that weight is the person's too: their own rxn.gg
 *   reads from the same address. Each list says its age (`asOf`).
 * - A budget spent in the middle of reading the dexes' own lists is said as it is, never kept as a list with holes.
 * - A kept reading keeps the reads it was made of (`trail.ts`): an answer built on it says, in its receipt, which lists
 *   it stands on, when Hyperliquid answered them and that they were kept.
 * - Its minute runs from when Hyperliquid gave the oldest list it was made of — not from when it was put together: a list
 *   a server keeps for its instances (`lib/v1/fixed.ts`) is already some seconds old when it is taken, and a reading of
 *   it is never shared past that list's minute. Its `at` is that time.
 * - A reading with a hole — a dex that did not answer, or no notes at all — is shared a few seconds from when it was put
 *   together, never backdated by the copies it was made of: backdated, it would be gone at once, and every next call
 *   would ask the failing dex again (`untilOf`).
 * - Hyperliquid's list of dexes and the markets' notes that it does not give — an error, a timeout, a spent budget — are
 *   served from their last good copy, with the time Hyperliquid gave it: the answer's receipt counts its age, and an
 *   answer older than its tool allows says so in words (`receipt.ts`). Such a list is asked again after its own minute,
 *   not with every call (`LIST_RETRY_MS`): an outage costs no more weight than the list's minute does when it answers.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { dexOfCoin, marketsBody, parseCollateralToken, parseDexMarkets, parsePerpDexs, type DexMarket, type DexRead, type PerpDex } from '../../engine/dexes.ts';
import { leverageCeiling } from '../../engine/market.ts';
import { ryntraTenthsFor } from '../../engine/ticket.ts';
import { CLASS_NAMES, classOf, parseNotes, preIpoOf, symbolClasses, type MarketClass, type Notes } from '../market/classes.ts';
import { lineKeysOf } from '../market/lines.ts';
import { titleOf } from '../market/names.ts';
import { WeightSpentError, type HlReader, type Protective } from './hl.ts';
import { noteRead, replay, traced, untraced, type ReadNote } from './trail.ts';

export type { DexMarket, MarketClass, Notes, PerpDex };

export type MarketData = Readonly<{
  markets: readonly DexMarket[];
  dexes: readonly PerpDex[];
  /** Each dex's collateral token in spot (USDC is 0) — a unified account's margin there. */
  collateral: ReadonlyMap<string, number>;
  notes: Notes;
  classOf: (coin: string) => MarketClass | null;
  /** Dexes that did not answer: their markets are not in the list. */
  unanswered: readonly string[];
  /** When Hyperliquid gave the oldest list this reading was made of — not when it was put together. */
  at: number;
}>;

/**
 * How long one reading of every market is shared between calls: a minute from when Hyperliquid gave its oldest list, as
 * the terminal reads its lists; a price an order needs is read live by the trade tools and the book, never from here.
 */
export const KEEP_MS = 60_000;
/**
 * A reading with a hole — a dex that did not answer, no notes — is asked again soon: shared this long from when it was
 * put together, never a minute.
 */
export const HOLE_KEEP_MS = 5_000;
/**
 * The list of dexes or the notes Hyperliquid did not give are asked again this long after: their last good copy serves
 * meanwhile. With no copy yet, a reading cannot stand without the list of dexes: it is asked again after `HOLE_KEEP_MS`.
 */
export const LIST_RETRY_MS = KEEP_MS;
/** A dex with no live market is read again every ten minutes, as the terminal does — not with every list. */
const EMPTY_KEEP_MS = 600_000;
/** Dexes read at once — gentle on Hyperliquid's weight. */
const AT_ONCE = 4;

/** A reading kept for the next calls, with the reads it was made of; `until` — when it stops being shared. */
type Kept = { until: number; value: Promise<MarketData>; notes: ReadNote[] };

/**
 * A reading as it was put together: `hole` — short of a dex or of the notes; `old` — the lists in it served from their
 * last good copy (`listOf`).
 */
type Made = Readonly<{ data: MarketData; hole: boolean; old: readonly string[] }>;

/** The two lists every reading needs besides the dexes' own. */
type ListType = 'perpDexs' | 'perpConciseAnnotations';

const typeOf = (request: unknown): string => String((request as { type?: unknown } | null)?.type);

/** A reading dated by the reads it was made of: the oldest of them, when Hyperliquid gave it. */
function datedBy(data: MarketData, notes: readonly ReadNote[]): MarketData {
  const oldest = Math.min(data.at, ...notes.map((n) => n.readAt));
  return oldest < data.at ? { ...data, at: oldest } : data;
}

/**
 * Until when a reading asked for at `asked` is shared, by the reads it was made of. Whole: a minute from Hyperliquid's
 * oldest answer in it. With a hole: `HOLE_KEEP_MS` from `made` — when it was put together — and never past that minute.
 * A list served from its last good copy does not shorten it: that list is asked again on its own time, and the copy's
 * age is in every receipt the reading serves.
 */
function untilOf(asked: number, made: number, notes: readonly ReadNote[], reading: Made): number {
  const read = notes.filter((n) => !reading.old.includes(typeOf(n.request))).map((n) => n.readAt);
  const minute = Math.min(asked, ...read) + KEEP_MS;
  return reading.hole ? Math.min(made + HOLE_KEEP_MS, minute) : minute;
}

/** A kept reading as another call takes it: the same data, its reads written into that call's trail as kept. */
async function keptOf(entry: Kept): Promise<MarketData> {
  const data = await entry.value;
  replay(entry.notes);
  return data;
}

export function createMarketData(hl: HlReader, now: () => number = Date.now) {
  let kept: (Kept & { key: string }) | null = null;
  const empty = new Map<string, { at: number; read: DexRead }>();
  /* What each dex last said — its collateral above all: what the mandate counts a loss in does not change with one failed read. */
  const lastMarkets = new Map<string, readonly DexMarket[]>();
  const lastCollateral = new Map<string, number>();
  const lastData = new Map<string, MarketData>();
  /* The last good copy of each list, with when Hyperliquid gave it; when, and how, Hyperliquid last did not give it. */
  const lists = new Map<ListType, { answer: unknown; at: number }>();
  const failed = new Map<ListType, { at: number; error: unknown }>();

  /**
   * One of the lists every reading needs, parsed: read now, or — when Hyperliquid does not give it — its last good copy,
   * written into the answer's trail with the time Hyperliquid gave it, so the receipt counts its age. A list that failed
   * is not asked again for `LIST_RETRY_MS` while a copy serves (`HOLE_KEEP_MS` with none); a spent budget, which costs
   * no weight, does not hold it back. With no copy, the error as it was.
   */
  async function listOf<T>(type: ListType, parse: (answer: unknown) => T | null, words: string, protective: Protective): Promise<Readonly<{ value: T; old: boolean }>> {
    const body = { type };
    const last = lists.get(type);
    const fell = failed.get(type);
    let error: unknown = fell?.error;
    if (!fell || now() - fell.at >= (last ? LIST_RETRY_MS : HOLE_KEEP_MS)) {
      const seen: ReadNote[] = [];
      try {
        /* Written into the answer's trail only once it is good: an answer served from the copy stands on the copy alone. */
        const answer = await untraced(() => traced(seen, () => hl.info(body, undefined, protective)));
        const value = parse(answer);
        if (value === null) throw new Error(words);
        for (const n of seen) noteRead(n.request, n.readAt, n.cached, n.answer);
        lists.set(type, { answer, at: Math.min(now(), ...seen.map((n) => n.readAt)) });
        failed.delete(type);
        return { value, old: false };
      } catch (e) {
        error = e;
        if (!(e instanceof WeightSpentError)) failed.set(type, { at: now(), error: e });
      }
    }
    const value = last ? parse(last.answer) : null;
    if (!last || value === null) throw error;
    noteRead(body, last.at, true);
    return { value, old: true };
  }

  async function readDex(dex: PerpDex, protective: Protective): Promise<DexRead> {
    const quiet = empty.get(dex.name);
    if (quiet && now() - quiet.at < EMPTY_KEEP_MS) return quiet.read;
    try {
      const body = await hl.info(marketsBody(dex), undefined, protective);
      const markets = parseDexMarkets(body, dex);
      const read: DexRead = markets ? { dex, ok: true, collateralToken: parseCollateralToken(body), markets } : { dex, ok: false, error: 'not a meta' };
      if (read.ok && read.markets.length === 0 && dex.index > 0) empty.set(dex.name, { at: now(), read });
      else empty.delete(dex.name);
      return read;
    } catch (error) {
      if (error instanceof WeightSpentError) throw error;
      return { dex, ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }

  const dexesOf = (protective: Protective) => listOf('perpDexs', parsePerpDexs, "Hyperliquid's list of dexes is not a list.", protective);
  /* The notes name the markets and their classes; none at all is a hole in the reading, not a minute without them. */
  const notesOf = (protective: Protective) => listOf('perpConciseAnnotations', parseNotes, "Hyperliquid's notes on its markets are not a list.", protective).catch(() => null);

  async function readDexes(named: readonly string[], protective: Protective): Promise<Readonly<{ reads: readonly DexRead[]; old: boolean }>> {
    const { value: dexes, old } = await dexesOf(protective);
    const wanted = hl.network === 'mainnet' ? dexes : dexes.filter((d) => d.index === 0 || named.includes(d.name));
    const out: DexRead[] = new Array(wanted.length);
    let next = 0;
    const worker = async () => {
      while (next < wanted.length) {
        const at = next++;
        out[at] = await readDex(wanted[at]!, protective);
      }
    };
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, wanted.length) }, worker));
    return { reads: out, old };
  }

  /** The lists of a reading served from their last good copy. */
  const oldOf = (dexes: Readonly<{ old: boolean }> | null, notes: Readonly<{ old: boolean }> | null): readonly string[] => [...(dexes?.old ? ['perpDexs'] : []), ...(notes?.old ? ['perpConciseAnnotations'] : [])];

  async function load(named: readonly string[], key: string, protective: Protective): Promise<Made> {
    const [listed, noted] = await Promise.all([readDexes(named, protective), notesOf(protective)]);
    const { reads } = listed;
    const own = reads.find((r) => r.dex.index === 0);
    if (!own || !own.ok) throw new Error('Hyperliquid did not answer with its markets.');
    const notes = noted?.value ?? {};
    const bySymbol = symbolClasses(notes);
    for (const r of reads) {
      if (!r.ok) continue;
      lastMarkets.set(r.dex.name, r.markets);
      if (r.collateralToken !== null) lastCollateral.set(r.dex.name, r.collateralToken);
    }
    if (!lastCollateral.has('')) lastCollateral.set('', 0);
    const collateral = new Map(lastCollateral);
    const common = { dexes: reads.map((r) => r.dex), collateral, notes, classOf: (coin: string) => classOf(coin, notes, bySymbol), unanswered: reads.filter((r) => !r.ok).map((r) => r.dex.name), at: now() };
    lastData.set(key, { ...common, markets: reads.flatMap((r) => lastMarkets.get(r.dex.name) ?? []) });
    const data = { ...common, markets: reads.flatMap((r) => (r.ok ? r.markets : [])) };
    return { data, hole: common.unanswered.length > 0 || noted === null, old: oldOf(listed, noted) };
  }

  /** One dex's readings (`one`), by its name, kept as a reading of every dex is. */
  const ones = new Map<string, Kept>();

  async function loadOne(name: string, protective: Protective): Promise<Made> {
    const [listed, noted] = await Promise.all([dexesOf(protective), notesOf(protective)]);
    const dexes = listed.value;
    const notes = noted?.value ?? {};
    const bySymbol = symbolClasses(notes);
    const dex = dexes.find((d) => d.name.toLowerCase() === name);
    /* A dex Hyperliquid does not list holds no market: the name is refused as one the venue does not have. */
    const read = dex ? await readDex(dex, protective) : null;
    if (dex?.index === 0 && !read?.ok) throw new Error('Hyperliquid did not answer with its markets.');
    if (read?.ok) {
      lastMarkets.set(read.dex.name, read.markets);
      if (read.collateralToken !== null) lastCollateral.set(read.dex.name, read.collateralToken);
    }
    if (!lastCollateral.has('')) lastCollateral.set('', 0);
    const data: MarketData = {
      markets: read?.ok ? read.markets : [],
      dexes: dex ? [dex] : [],
      collateral: new Map(lastCollateral),
      notes,
      classOf: (coin: string) => classOf(coin, notes, bySymbol),
      unanswered: read && !read.ok ? [read.dex.name] : [],
      at: now(),
    };
    return { data, hole: data.unanswered.length > 0 || noted === null, old: oldOf(listed, noted) };
  }

  const keyOf = (coins: readonly string[]) => {
    const named = hl.network === 'mainnet' ? [] : [...new Set(coins.map(dexOfCoin).filter((d) => d !== ''))].sort();
    return { named, key: named.join(',') };
  };

  return {
    /**
     * Every market now (shared for a minute; a reading with a hole for seconds); `coins` — markets a testnet read must
     * include; `protective` — a way out reads from the weight kept for it.
     */
    read(coins: readonly string[] = [], protective: Protective = false): Promise<MarketData> {
      const { named, key } = keyOf(coins);
      if (kept && kept.key === key && now() < kept.until) return keptOf(kept);
      const asked = now();
      const notes: ReadNote[] = [];
      /* Shared a minute from Hyperliquid's answer — a list kept on the server shortens it by its own age; a hole, seconds. */
      const value = traced(notes, () => load(named, key, protective)).then((made) => {
        entry.until = untilOf(asked, now(), notes, made);
        return datedBy(made.data, notes);
      });
      const entry = { until: asked + KEEP_MS, key, value, notes };
      kept = entry;
      value.catch(() => {
        if (kept?.value === value) kept = null;
      });
      return value;
    },
    /** The last reading, whatever its age, each dex as it last answered — for a way out, which needs names, not prices; null before the first. */
    known(coins: readonly string[] = []): MarketData | null {
      return lastData.get(keyOf(coins).key) ?? null;
    },
    /**
     * The markets one market's name needs — its own dex («xyz:TSLA» — xyz's list, «BTC» — Hyperliquid's own): a reading of
     * every dex while one is fresh, else that dex's list alone, with Hyperliquid's list of dexes and the markets' notes,
     * each kept a minute. A server with nothing kept yet reads one list, not every dex's (`lib/mcp/hosted.ts`).
     */
    one(coin: string, protective: Protective = false): Promise<MarketData> {
      const { key } = keyOf([coin]);
      if (kept && kept.key === key && now() < kept.until) return keptOf(kept);
      const name = dexOfCoin(coin.trim()).toLowerCase();
      const hit = ones.get(name);
      if (hit && now() < hit.until) return keptOf(hit);
      const asked = now();
      const notes: ReadNote[] = [];
      const value = traced(notes, () => loadOne(name, protective)).then((made) => {
        entry.until = untilOf(asked, now(), notes, made);
        if (made.data.dexes.length === 0 && ones.get(name) === entry) ones.delete(name);
        return datedBy(made.data, notes);
      });
      const entry = { until: asked + KEEP_MS, value, notes };
      ones.set(name, entry);
      value.catch(() => {
        if (ones.get(name)?.value === value) ones.delete(name);
      });
      return value;
    },
  };
}

export type MarketReader = ReturnType<typeof createMarketData>;

/** A market by its coin — case-insensitive for the symbol, the dex as Hyperliquid writes it («xyz:TSLA», «BTC»). */
export function findMarket(data: MarketData, coin: string): DexMarket | null {
  const exact = data.markets.find((m) => m.coin === coin);
  if (exact) return exact;
  const lower = coin.toLowerCase();
  return data.markets.find((m) => m.coin.toLowerCase() === lower) ?? null;
}

/** RXN's fee on a market: 2 bps on an order that may take liquidity, 0.5 bps on a HIP-3 market in growth mode, 0 on post-only. */
export function rxnFeeBps(market: Pick<DexMarket, 'growth'>): Readonly<{ taker: number; postOnly: number }> {
  return { taker: ryntraTenthsFor('market', 'Ioc', market.growth) / 10, postOnly: ryntraTenthsFor('limit', 'Alo', market.growth) / 10 };
}

/** A number cut to the digits worth reading — never a long float in a chat. */
export function round(value: number | null | undefined, digits = 4): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (value === 0) return 0;
  const magnitude = Math.floor(Math.log10(Math.abs(value)));
  const places = Math.max(0, Math.min(12, digits - 1 - magnitude));
  return Number(value.toFixed(places));
}
export const usd = (value: number | null | undefined): number | null => (typeof value === 'number' && Number.isFinite(value) ? Math.round(value * 100) / 100 : null);
export const pct = (value: number | null | undefined, digits = 3): number | null => (typeof value === 'number' && Number.isFinite(value) ? Number(value.toFixed(digits)) : null);

/**
 * Whether the venue files a market as a pre-IPO contract — a price it sets for a company with its own oracle, in a unit of
 * its own — whatever class it stands in (`io:ANTH` among the stocks once Anthropic lists, `classOf`).
 */
export const isPreIpo = (data: Pick<MarketData, 'notes'>, coin: string): boolean => preIpoOf(coin, data.notes);

/** Each reading's line keys, worked out once (`lineKeysOf`). */
const linesKept = new WeakMap<MarketData, ReadonlyMap<string, string | null>>();

/**
 * The line a market stands in, as the terminal lists it (`lines.ts`): one company on several dexes one line of its class
 * — by RXN's names and the venues' words for it — never two units in one; null for one of Hyperliquid's own perps.
 */
export function lineKeyIn(data: MarketData, coin: string): string | null {
  let keys = linesKept.get(data);
  if (!keys) {
    keys = lineKeysOf(data.markets.map((m) => ({ coin: m.coin, cls: data.classOf(m.coin), preipo: isPreIpo(data, m.coin), displayName: data.notes[m.coin]?.displayName ?? null, keywords: data.notes[m.coin]?.keywords ?? [], price: m.mid ?? m.mark, volume: m.volume24h ?? 0 })));
    linesKept.set(data, keys);
  }
  return keys.has(coin) ? keys.get(coin)! : titleOf(coin, data.classOf(coin)).group;
}

/** Whether a market answers a class asked for: its own, and «preipo» also every pre-IPO contract a listed company's line holds. */
export const inClass = (data: Pick<MarketData, 'notes' | 'classOf'>, coin: string, cls: string): boolean => data.classOf(coin) === cls || (cls === 'preipo' && isPreIpo(data, coin));

/** One market as the tools say it. */
export function marketView(m: DexMarket, data: MarketData) {
  const cls = data.classOf(m.coin);
  const note = data.notes[m.coin];
  return {
    coin: m.coin,
    name: note?.displayName ?? m.symbol,
    dex: m.dex || 'hyperliquid',
    class: cls,
    className: cls ? CLASS_NAMES[cls] : null,
    /* A pre-IPO contract says so whatever its class: its price is the venue's own unit, never a share's. */
    ...(isPreIpo(data, m.coin) ? { preipo: true as const } : {}),
    price: round(m.mid ?? m.mark, 8),
    mark: round(m.mark, 8),
    oracle: round(m.oracle, 8),
    change24hPct: pct(m.change24h, 2),
    volume24hUsd: usd(m.volume24h),
    openInterestUsd: usd(m.openInterestUsd),
    fundingHourlyPct: pct(m.fundingHourly === null ? null : m.fundingHourly * 100, 5),
    fundingAnnualPct: pct(m.fundingHourly === null ? null : m.fundingHourly * 100 * 24 * 365, 2),
    maxLeverage: m.maxLeverage,
    rxnMaxLeverage: leverageCeiling(m.coin, m.maxLeverage),
    isolatedOnly: m.isolatedOnly,
    growthMode: m.growth,
    rxnFeeBps: rxnFeeBps(m),
  };
}
