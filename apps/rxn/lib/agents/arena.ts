/**
 * The arena's board from what was read: each run account folded, read after read, into totals —
 * an hour of each agent on it, its positions, its last orders for the feed — and the board made from those totals with
 * the engine's math (`engine/arena.ts`). Nothing keeps an account's fills once folded.
 *
 * - **Whose fill** — the ledger's rule (`ledger.ts` `attribute`) on the `own` basis: a fill is an agent's when it carries
 *   its tag or closes its part of a position, on an account that signed a run of it; its PnL is from the agent's own
 *   entry and never more than its part (`engine/agent-position.ts`); a part a run opened is the agent's to its close, after
 *   the run too. The passport on rxn.gg keeps the venue's basis: this changes nothing there.
 * - **Live** — agents that trade (`trade` mode): what their runs did this season, and what they still hold at the price
 *   now. An agent with no run at work is under «New»; one withdrawn or taken down stays while it has a run this season.
 *   Its creator's own accounts, and the accounts the points' rules against farming flagged (`engine/arena-farm.ts`) or
 *   tied to its creator, are left out — the row says how many.
 * - **Practice** — agents that practise (`practice` mode), on paper: only a paper record RXN's own server keeps counts
 *   (`paper`), never a file from someone's computer — that is its owner's claim. RXN keeps none yet, so a practice agent
 *   is listed with no result. Nothing of either league reaches the other, a point or a creator's share.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { arenaTable, DAY_MS, dayOf, daysOf, feedOf, seasonDays, type ArenaDay, type ArenaEntry, type ArenaHour, type ArenaRow, type FeedEvent, type FeedFill, type Season } from '../../engine/arena.ts';
import { markOf, type Lot } from '../../engine/agent-position.ts';
import { flagDay, linksOf, thinMarket, type FarmCandle, type FarmFill } from '../../engine/arena-farm.ts';
import { attribute, type AgentFill, type AgentFunding, type Book, type Run } from './ledger.ts';
import { modeOf, type Listing } from './listing.ts';
import { agentOfCloid, protectiveOf } from './tag.ts';

export type ArenaBoard = Readonly<{ live: readonly ArenaRow[]; practice: readonly ArenaRow[]; feed: readonly FeedEvent[] }>;

const HOUR = 3_600_000;
/** Lines of the feed an account keeps; orders and stops it remembers, so one filled across two reads counts once. */
const FEED_KEPT = 40;
const SEEN_KEPT = 400;

/** Runs at work at some moment of the season so far. */
export const seasonRuns = (runs: readonly Run[], season: Pick<Season, 'from' | 'through'>): readonly Run[] => runs.filter((r) => r.from < season.through && r.until > season.from);

/** An hour of an agent on one account, as kept: the engine's hour, and where its net stood when the hour began. */
type Bucket = { at: number; fills: number; closes: number; orders: number; netMicro: number; feesMicro: number; fundingMicro: number; highMicro: number; lowMicro: number; stops: number; liquidations: number; base: number };

/** What the arena keeps of one run account in a season: where its reading stands, and its totals — never its fills. */
export type AccountState = Readonly<{
  account: string;
  season: number;
  /** Read from this moment (before the season, so a position opened earlier is known), to `fillsTo` and `fundingTo`. */
  from: number;
  fillsTo: number;
  fundingTo: number;
  /** Trade ids at `fillsTo`, already folded: the next page starts there. */
  edge: readonly number[];
  /** When a read last reached the moment it was asked for; null — never. */
  readAt: number | null;
  /** The markets its agents traded so far: a fill there without a tag may close an agent's position. */
  traded: readonly string[];
  /** Its positions per market, agent by agent: `[market, [[agent, lot], …]]`. */
  book: readonly (readonly [string, readonly (readonly [string, Lot])[]])[];
  /** The last price folded per market. */
  px: Readonly<Record<string, number>>;
  /** Each agent's hours, and its net so far on this account (the hours' run starts there). */
  hours: Readonly<Record<string, readonly Bucket[]>>;
  net: Readonly<Record<string, number>>;
  /** The most each agent's parts held here, per run (by the run's start), micro-USDC. */
  peaks: Readonly<Record<string, Readonly<Record<string, number>>>>;
  feed: readonly FeedFill[];
  seen: readonly string[];
  /**
   * Not read whole: a market whose first fill read stood on a position no fill read explains, while a run began before
   * the read did; or an order of an agent that closed more than its part where the account's position was never seen
   * from zero (a history Hyperliquid no longer serves).
   */
  cut: boolean;
  /** Hyperliquid serves an account's last 10 000 fills: past them the account is not read whole. */
  full: boolean;
  /** Markets whose position this read saw from zero: what the account holds there is explained. */
  explained?: readonly string[];
  /** Every fill the account had, a UTC day (`YYYY-MM-DD`): how narrow it is as a counterparty. */
  dayFills?: Readonly<Record<string, number>>;
  /** The agents' own fills through RXN a day and market (`day|coin`), micro-USDC: the thin-market rule. */
  dayCoin?: Readonly<Record<string, number>>;
  /** The first fill of an agent here: when RXN first saw the account trade (the ring rule). */
  firstAt?: number | null;
  /**
   * Fills read while the account was not yet read through for the first time: Hyperliquid serves its last 10 000, so as
   * many before then means the oldest were not served (`full`). `caught` — read through once; from then on, not counted.
   */
  served?: number;
  caught?: boolean;
  /**
   * What each agent's own fills made, an hour and market (`hourStart|coin`: `[net, fees, fills, closes, orders, top,
   * bottom]`, net after fees, micro-USDC; top and bottom — of that market's net within the hour): the thin-market rule
   * takes back only the fills it flags, never the whole account.
   */
  byCoin?: Readonly<Record<string, Readonly<Record<string, readonly number[]>>>>;
  /** Each agent's funding a day and market (`day|coin`, micro-USDC): taken back with a thin day's fills. */
  fundDay?: Readonly<Record<string, Readonly<Record<string, number>>>>;
  /** The trades of the season's fills the read kept (`[tid, at, coin, side, size]`, the last `TRADES_KEPT`): a trade two run accounts share is one between them. */
  trades?: readonly Trade[];
}>;

export type Trade = readonly [tid: number, at: number, coin: string, side: 'B' | 'A', sz: number];

export const emptyAccount = (account: string, season: number, from: number): AccountState => ({ account, season, from, fillsTo: from, fundingTo: from, edge: [], readAt: null, traded: [], book: [], px: {}, hours: {}, net: {}, peaks: {}, feed: [], seen: [], cut: false, full: false, explained: [], dayFills: {}, dayCoin: {}, firstAt: null, trades: [], served: 0, caught: false, byCoin: {}, fundDay: {} });

/** Trades an account keeps for matching: enough for a season of an agent's orders, never its whole history. */
export const TRADES_KEPT = 2_000;

const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

const bookOf = (s: AccountState): Book => new Map(s.book.map(([k, lots]) => [`${s.account}|${k}`, new Map(lots.map(([a, l]) => [a, { ...l }]))]));

/**
 * One account's new fills and funding folded into its totals (`fills` and `funding` in time order, after what was folded
 * before): each counted for the agent whose it is, into its hour on this account, its peak, its feed. `runs` — the
 * account's runs; `listings` — the agents that trade; `all` — every fill the read saw in the same span, `fills` among
 * them (absent: `fills` alone): what tells a position seen from zero, and how many fills the account had a day.
 */
export function foldAccount(state: AccountState, input: Readonly<{ season: Season; listings: readonly Listing[]; runs: readonly Run[]; fills: readonly AgentFill[]; funding: readonly AgentFunding[]; all?: readonly AgentFill[] }>): AccountState {
  const user = state.account;
  const book = bookOf(state);
  const hours = new Map(Object.entries(state.hours).map(([a, hs]) => [a, new Map(hs.map((h) => [h.at, { ...h }]))]));
  const net = new Map(Object.entries(state.net));
  const byCoin = new Map(Object.entries(state.byCoin ?? {}).map(([a, m]) => [a, new Map(Object.entries(m).map(([k, v]) => [k, Array.from({ length: 7 }, (_, i) => v[i] ?? 0)]))]));
  const part = (agent: string, f: AgentFill) => {
    const mine = byCoin.get(agent) ?? new Map<string, number[]>();
    byCoin.set(agent, mine);
    const key = `${Math.floor(f.at / HOUR) * HOUR}|${f.coin}`;
    const had = mine.get(key) ?? [0, 0, 0, 0, 0, 0, 0];
    mine.set(key, had);
    return had;
  };
  const fundDay = new Map(Object.entries(state.fundDay ?? {}).map(([a, m]) => [a, new Map(Object.entries(m))]));
  const peaks = new Map(Object.entries(state.peaks).map(([a, p]) => [a, new Map(Object.entries(p))]));
  const seen = new Set(state.seen);
  const feed = [...state.feed];
  const px = { ...state.px };
  const runs = input.runs.filter((r) => r.account.toLowerCase() === user);
  // A market seen for the first time standing on a position no fill read explains, while a run began before the read.
  const known = new Set(state.book.map(([k]) => k).concat(Object.keys(state.px)));
  let cut = state.cut;
  const ranEarlier = runs.some((r) => r.from < state.from);
  // Whether the account's position on a market was seen from zero, fill by fill (every fill read, the person's too): an
  // agent's order that closes more than its part where it was not may be closing a part this read never saw opened —
  // Hyperliquid serves the last 10 000 fills only — so the account is not read whole.
  const explained = new Set(state.explained ?? []);
  const unexplainedAt = new Set<AgentFill>();
  const dayFills: Record<string, number> = { ...(state.dayFills ?? {}) };
  for (const f of input.all ?? input.fills) {
    const start = typeof f.startPosition === 'number' && Number.isFinite(f.startPosition) ? f.startPosition : null;
    if (start === 0) explained.add(f.coin);
    if (!explained.has(f.coin)) unexplainedAt.add(f);
    const d = f.side === 'B' ? f.sz : f.side === 'A' ? -f.sz : 0;
    if (start !== null && d !== 0 && Math.abs(start + d) <= 1e-9 * Math.max(1, Math.abs(start))) explained.add(f.coin);
    dayFills[utcDay(f.at)] = (dayFills[utcDay(f.at)] ?? 0) + 1;
  }
  const dayCoin: Record<string, number> = { ...(state.dayCoin ?? {}) };
  let firstAt = state.firstAt ?? null;
  const trades: Trade[] = [...(state.trades ?? [])];
  for (const f of input.fills) {
    const start = typeof f.startPosition === 'number' && Number.isFinite(f.startPosition) ? f.startPosition : null;
    if (!known.has(f.coin)) {
      known.add(f.coin);
      if (ranEarlier && start !== null && start !== 0) cut = true;
    }
    px[f.coin] = f.px;
    if (agentOfCloid(f.cloid) !== null) {
      dayCoin[`${utcDay(f.at)}|${f.coin}`] = (dayCoin[`${utcDay(f.at)}|${f.coin}`] ?? 0) + f.notionalMicro;
      firstAt = firstAt === null ? f.at : Math.min(firstAt, f.at);
    }
    if (typeof f.tid === 'number' && Number.isSafeInteger(f.tid) && (f.side === 'B' || f.side === 'A') && f.at >= input.season.from && f.at < input.season.to) trades.push([f.tid, f.at, f.coin, f.side, f.sz]);
  }
  const bucket = (agent: string, at: number): Bucket => {
    const hour = Math.floor(at / HOUR) * HOUR;
    const mine = hours.get(agent) ?? new Map<number, Bucket>();
    hours.set(agent, mine);
    const had = mine.get(hour);
    if (had) return had;
    const made: Bucket = { at: hour, fills: 0, closes: 0, orders: 0, netMicro: 0, feesMicro: 0, fundingMicro: 0, highMicro: 0, lowMicro: 0, stops: 0, liquidations: 0, base: net.get(agent) ?? 0 };
    mine.set(hour, made);
    return made;
  };
  const step = (agent: string, b: Bucket, delta: number) => {
    const now = (net.get(agent) ?? 0) + delta;
    net.set(agent, now);
    b.netMicro += delta;
    b.highMicro = Math.max(b.highMicro, now - b.base);
    b.lowMicro = Math.min(b.lowMicro, now - b.base);
  };
  attribute({
    week: { fromMs: input.season.from, toMs: input.season.to },
    listings: input.listings,
    runs,
    fills: input.fills,
    funding: input.funding,
    basis: 'own',
    book,
    on: (a) => {
      if (a.funding) {
        const b = bucket(a.agent, a.funding.at);
        b.fundingMicro += a.pnlMicro;
        const days = fundDay.get(a.agent) ?? new Map<string, number>();
        fundDay.set(a.agent, days);
        const key = `${utcDay(a.funding.at)}|${a.funding.coin}`;
        days.set(key, (days.get(key) ?? 0) + a.pnlMicro);
        step(a.agent, b, a.pnlMicro);
        return;
      }
      const f = a.fill!;
      const b = bucket(a.agent, f.at);
      const p = part(a.agent, f);
      b.fills += 1;
      p[2] += 1;
      if (a.close) {
        b.closes += 1;
        p[3] += 1;
      }
      p[0] += a.pnlMicro - a.feeMicro;
      p[1] += a.feeMicro;
      p[5] = Math.max(p[5], p[0]);
      p[6] = Math.min(p[6], p[0]);
      b.feesMicro += a.feeMicro;
      const order = `${a.agent}|${typeof f.oid === 'number' ? f.oid : `${f.coin}@${f.at}`}`;
      if (!a.close && !seen.has(`o|${order}`)) {
        seen.add(`o|${order}`);
        b.orders += 1;
        p[4] += 1;
      }
      const kind = protectiveOf(f.cloid);
      const stop = f.liquidation !== true && (kind === 'guard' || (kind === 'exit' && a.pnlMicro < 0));
      if (stop && !seen.has(`s|${order}`)) {
        seen.add(`s|${order}`);
        b.stops += 1;
      }
      if (f.liquidation === true && !seen.has(`l|${order}`)) {
        seen.add(`l|${order}`);
        b.liquidations += 1;
      }
      step(a.agent, b, a.pnlMicro - a.feeMicro);
      if (f.side === 'B' || f.side === 'A') {
        feed.push({ agent: a.agent, account: user, order: typeof f.oid === 'number' ? String(f.oid) : `${f.coin}@${f.at}`, at: f.at, coin: f.coin, side: f.side, sz: f.sz, px: f.px, start: typeof f.startPosition === 'number' ? f.startPosition : null, pnlMicro: a.pnlMicro, feeMicro: a.feeMicro, share: a.share, close: a.close, protective: protectiveOf(f.cloid), liquidation: f.liquidation === true });
      }
    },
    beyond: (_agent, _user, f) => {
      if (unexplainedAt.has(f)) cut = true;
    },
    exposed: (agent, _user, at, notional) => {
      const run = runs.find((r) => r.agent === agent && r.from <= at && at < r.until);
      if (!run) return;
      const mine = peaks.get(agent) ?? new Map<string, number>();
      peaks.set(agent, mine);
      mine.set(String(run.from), Math.max(mine.get(String(run.from)) ?? 0, Math.round(notional * 1_000_000)));
    },
  });
  const prefix = `${user}|`;
  return {
    ...state,
    traded: [...new Set([...state.traded, ...[...book.keys()].map((k) => k.slice(prefix.length))])],
    book: [...book].filter(([, lots]) => lots.size).map(([k, lots]) => [k.slice(prefix.length), [...lots]] as const),
    px,
    hours: Object.fromEntries([...hours].map(([a, hs]) => [a, [...hs.values()].sort((x, y) => x.at - y.at)])),
    net: Object.fromEntries(net),
    byCoin: Object.fromEntries([...byCoin].map(([a, m]) => [a, Object.fromEntries(m)])),
    fundDay: Object.fromEntries([...fundDay].map(([a, m]) => [a, Object.fromEntries(m)])),
    peaks: Object.fromEntries([...peaks].map(([a, p]) => [a, Object.fromEntries(p)])),
    feed: feed.sort((x, y) => x.at - y.at).slice(-FEED_KEPT),
    seen: [...seen].slice(-SEEN_KEPT),
    cut,
    explained: [...explained].sort(),
    dayFills,
    dayCoin,
    firstAt,
    trades: trades.slice(-TRADES_KEPT),
  };
}

/**
 * The rules against farming on what the run accounts' own reads show: RXN's builder file stops
 * near noon UTC, so a trade between two run accounts after it is seen only here — by the trade id both sides carry. Each
 * such trade is a fill of either side with the other as its counterparty (one account on both: its own); the day's
 * fills of a counterparty are what its read counted that day; when RXN first saw a wallet — `firstSeen` (the builder's
 * files), or its first agent's fill. The season's days only. The same rules, number for number (`engine/arena-farm.ts`).
 */
export type MatchedDay = Readonly<{ flagged: readonly string[]; links: readonly (readonly [string, string])[] }>;

export function matchedFarm(states: readonly AccountState[], season: Readonly<{ from: number; to: number }>, firstSeen: ReadonlyMap<string, number> = new Map()): Readonly<{ flagged: readonly string[]; links: readonly (readonly [string, string])[]; days: Readonly<Record<string, MatchedDay>> }> {
  const sides = new Map<number, { account: string; at: number; coin: string; side: 'B' | 'A'; sz: number }[]>();
  for (const s of states) {
    for (const [tid, at, coin, side, sz] of s.trades ?? []) {
      if (at < season.from || at >= season.to) continue;
      const had = sides.get(tid) ?? [];
      if (!had.some((x) => x.account === s.account && x.side === side)) had.push({ account: s.account, at, coin, side, sz });
      sides.set(tid, had);
    }
  }
  const known = new Map(firstSeen);
  for (const s of states) if (typeof s.firstAt === 'number') known.set(s.account, Math.min(known.get(s.account) ?? Infinity, s.firstAt));
  const fillsOf = new Map(states.map((s) => [s.account, s.dayFills ?? {}]));
  const byDay = new Map<string, FarmFill[]>();
  for (const [, pair] of [...sides].sort((a, b) => a[0] - b[0])) {
    const buy = pair.find((x) => x.side === 'B');
    const sell = pair.find((x) => x.side === 'A');
    if (!buy || !sell || buy.coin !== sell.coin) continue;
    for (const [me, them] of [
      [buy, sell],
      [sell, buy],
    ] as const) {
      const day = utcDay(me.at);
      byDay.set(day, [...(byDay.get(day) ?? []), { at: me.at, user: me.account, coin: me.coin, side: me.side, px: 0, sz: me.sz, notionalMicro: 0, feeMicro: 0, counterparty: them.account }]);
    }
  }
  const flagged = new Set<string>();
  const links: (readonly [string, string])[] = [];
  const days: Record<string, MatchedDay> = {};
  for (const [day, fills] of [...byDay].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const counts: Record<string, number> = {};
    for (const a of new Set(fills.map((f) => f.counterparty))) {
      const n = fillsOf.get(a)?.[day];
      if (n !== undefined) counts[a] = n;
    }
    const { flags } = flagDay(fills, known, counts, {});
    if (!flags.length) continue;
    const found = { flagged: [...new Set(flags.map((f) => f.wallet))].sort(), links: linksOf(flags) };
    days[day] = found;
    for (const w of found.flagged) flagged.add(w);
    links.push(...found.links);
  }
  return { flagged: [...flagged].sort(), links, days };
}

/**
 * What the matching found before, kept a day at a time, and what it finds now: a day's flags and links only grow — an
 * account keeps its last `TRADES_KEPT` trades, so an early trade between two run accounts is matched while both still
 * hold it, and stays found after.
 */
export function mergeMatched(kept: Readonly<Record<string, MatchedDay>>, found: Readonly<Record<string, MatchedDay>>): Readonly<{ days: Readonly<Record<string, MatchedDay>>; grew: boolean }> {
  const days: Record<string, MatchedDay> = { ...kept };
  let grew = false;
  for (const [day, now] of Object.entries(found)) {
    const had = days[day] ?? { flagged: [], links: [] };
    const flagged = [...new Set([...had.flagged, ...now.flagged])].sort();
    const seen = new Set(had.links.map(([a, b]) => `${a}|${b}`));
    const links = [...had.links, ...now.links.filter(([a, b]) => !seen.has(`${a}|${b}`) && seen.add(`${a}|${b}`))];
    if (flagged.length !== had.flagged.length || links.length !== had.links.length) grew = true;
    days[day] = { flagged, links };
  }
  return { days, grew };
}

/**
 * The thin-market rule on the run accounts' own fills, the whole day: an account's fills through
 * RXN on a market and day — its agents' own, as its read saw them, or the builder's file's when that saw more (`volumes`,
 * `day|account|coin`) — against the day's candle (`candles[coin][day]`; a day without one is not judged). Complete days
 * of the season only. What it flags is those fills alone (`day|account|coin`), as the points take back only the fills,
 * never the wallet: the board leaves them out of the agents' results.
 */
export function thinParts(states: readonly AccountState[], season: Readonly<{ from: number; to: number }>, now: number, candles: Readonly<Record<string, Readonly<Record<string, FarmCandle | null>>>>, volumes: Readonly<Record<string, number>> = {}): readonly string[] {
  const mine = new Map<string, number>();
  for (const s of states) for (const [key, micro] of Object.entries(s.dayCoin ?? {})) {
    const [day, coin] = [key.slice(0, 10), key.slice(11)];
    mine.set(`${day}|${s.account}|${coin}`, micro);
  }
  for (const [key, micro] of Object.entries(volumes)) mine.set(key, Math.max(mine.get(key) ?? 0, micro));
  const first = utcDay(season.from);
  const out = new Set<string>();
  for (const [key, micro] of mine) {
    const [day, , ...rest] = key.split('|');
    const coin = rest.join('|');
    const end = Date.parse(`${day}T00:00:00Z`) + DAY_MS;
    if (day < first || end > Math.min(season.to, now) || micro <= 0) continue;
    const candle = candles[coin]?.[day];
    if (candle === undefined) continue;
    if (thinMarket(micro / 1_000_000, candle)) out.add(key);
  }
  return [...out].sort();
}

/** The coins of open parts a counted run opened, across accounts: what the board asks a price for. */
export const openCoinsOf = (states: readonly AccountState[]): readonly string[] => [...new Set(states.flatMap((s) => s.book.filter(([, lots]) => lots.some(([, l]) => l.counted)).map(([coin]) => coin)))].sort();

/** The budget at work each day of the season: the loss limits of the runs at work that day, summed (micro-USDC). */
function budgetsOf(runs: readonly Run[], season: Season): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  for (const from of seasonDays(season)) {
    const to = Math.min(from + DAY_MS, season.through);
    const sum = runs.filter((r) => r.from < to && r.until > from).reduce((s, r) => s + Math.round(r.lossUsd * 1_000_000), 0);
    if (sum > 0) out.set(dayOf(from), sum);
  }
  return out;
}

/**
 * The board of a season: `listings` — every agent anyone can see, and the ones taken down (their record stays);
 * `runs` — every run signed; `states` — what was folded of each run account; `unread` — accounts not read within the
 * day (what was read of them still counts); `marks` — the mark price now of each market an agent still holds; `flagged` — the
 * accounts the rules against farming flagged, and `linked` — each account's cluster of linked wallets.
 */
export function arenaBoard(
  input: Readonly<{
    season: Season;
    listings: readonly Listing[];
    runs: readonly Run[];
    states: readonly AccountState[];
    unread: readonly string[];
    marks?: Readonly<Record<string, number>>;
    flagged?: ReadonlySet<string>;
    linked?: ReadonlyMap<string, string>;
    /** Agents RXN took down: as withdrawn ones, in the table only while they have a run this season. */
    removed?: ReadonlySet<string>;
    /** RXN's own wallets (the builder's, `RXN_OWN_WALLETS`): never in a table, and the house agents' creator. */
    rxnWallets?: ReadonlySet<string>;
    /** Fills the thin-market rule takes back (`day|account|coin`, `thinParts`): out of the agents' results, the account stays. */
    thin?: ReadonlySet<string>;
    /** Paper records RXN's own server kept, by agent: none yet (see above). */
    paper?: ReadonlyMap<string, readonly ArenaDay[]>;
    feedSize?: number;
  }>,
): ArenaBoard {
  const { season } = input;
  const trading = input.listings.filter((l) => modeOf(l) === 'trade');
  const runs = seasonRuns(input.runs, season).map((r) => ({ ...r, account: r.account.toLowerCase() }));
  const states = new Map(input.states.map((s) => [s.account, s]));
  const unread = new Set(input.unread.map((a) => a.toLowerCase()));
  const marks = input.marks ?? {};
  // A market the thin rule flagged for an account: what is open there is not valued (its price is the account's own).
  const thinOpen = new Set([...(input.thin ?? [])].map((k) => k.slice(11)));
  const days = seasonDays(season);
  const feed: FeedFill[] = [];
  const cluster = (a: string) => input.linked?.get(a) ?? a;
  const rxn = [...(input.rxnWallets ?? [])].map((a) => a.toLowerCase());

  const live: ArenaEntry[] = [];
  for (const l of trading) {
    const mine = runs.filter((r) => r.agent === l.id);
    if (!mine.length && (l.withdrawnAt !== undefined || input.removed?.has(l.id))) continue;
    // Left out: its creator's own accounts, RXN's own (the house agents' creator, and no judge of anyone's), the accounts
    // the rules against farming flagged, and those linked to any of these.
    const owners = [...(l.creator !== null ? [l.creator] : []), ...rxn];
    const out = (a: string) => owners.includes(a) || (input.flagged?.has(a) ?? false) || owners.some((o) => cluster(a) === cluster(o));
    const kept = mine.filter((r) => !out(r.account));
    const accounts = [...new Set(kept.map((r) => r.account))];
    const left = new Set(mine.filter((r) => out(r.account)).map((r) => r.account)).size;
    const hours: ArenaHour[] = [];
    let open = 0;
    let unvalued = 0;
    let runners = 0;
    for (const a of accounts) {
      const s = states.get(a);
      const hs = s?.hours[l.id] ?? [];
      let filled = hs.reduce((n, h) => n + h.fills, 0);
      for (const h of hs) hours.push({ at: h.at, fills: h.fills, closes: h.closes, orders: h.orders, netMicro: h.netMicro, feesMicro: h.feesMicro, fundingMicro: h.fundingMicro, highMicro: h.highMicro, lowMicro: h.lowMicro, stops: h.stops, liquidations: h.liquidations });
      // The fills of a thin market taken back in the hours they filled: what they made, paid and counted. The hour's top
      // and bottom are made again without them: the rest's are bounded both by the hour's less
      // the thin fills' bottom and top, and by the other markets' own tops and bottoms with the hour's funding — the
      // tighter of the two, so a drawdown is neither hidden by them nor made of their gain. An hour kept before markets
      // had tops keeps its own. That day's funding on the market goes with them, in the hour of the first of them.
      if (input.thin?.size) {
        const byHour = new Map<number, { thin: number[][]; rest: number[][] }>();
        const first = new Map<string, number>();
        for (const [key, v] of Object.entries(s?.byCoin?.[l.id] ?? {})) {
          const at = Number(key.slice(0, key.indexOf('|')));
          const coin = key.slice(key.indexOf('|') + 1);
          const thinKey = `${utcDay(at)}|${a}|${coin}`;
          const hour = byHour.get(at) ?? { thin: [], rest: [] };
          byHour.set(at, hour);
          if (!input.thin.has(thinKey)) {
            hour.rest.push([...v]);
            continue;
          }
          hour.thin.push([...v]);
          first.set(thinKey, Math.min(first.get(thinKey) ?? Infinity, at));
        }
        for (const [at, { thin, rest }] of byHour) {
          if (!thin.length) continue;
          const sum = (list: number[][], i: number) => list.reduce((n, v) => n + (v[i] ?? 0), 0);
          const own = hs.find((h) => h.at === at);
          let high = 0;
          let low = 0;
          if (own && [...thin, ...rest].every((v) => v.length >= 7)) {
            const funding = own.fundingMicro;
            high = Math.max(0, Math.min(own.highMicro - sum(thin, 6), sum(rest, 5) + Math.max(0, funding))) - own.highMicro;
            low = Math.min(0, Math.max(own.lowMicro - sum(thin, 5), sum(rest, 6) + Math.min(0, funding))) - own.lowMicro;
          }
          hours.push({ at, fills: -sum(thin, 2), closes: -sum(thin, 3), orders: -sum(thin, 4), netMicro: -sum(thin, 0), feesMicro: -sum(thin, 1), fundingMicro: 0, highMicro: high, lowMicro: low, stops: 0, liquidations: 0 });
          filled -= sum(thin, 2);
        }
        for (const [thinKey, at] of first) {
          const funding = s?.fundDay?.[l.id]?.[`${thinKey.slice(0, 10)}|${thinKey.slice(thinKey.indexOf('|', 11) + 1)}`] ?? 0;
          if (funding) hours.push({ at, fills: 0, closes: 0, orders: 0, netMicro: -funding, feesMicro: 0, fundingMicro: -funding, highMicro: Math.max(0, -funding), lowMicro: Math.min(0, -funding), stops: 0, liquidations: 0 });
        }
      }
      // A runner is an account whose agent's fills count: one that traded only a thin market is none.
      if (filled > 0) runners += 1;
      for (const [coin, lots] of s?.book ?? []) {
        const lot = lots.find(([agent, x]) => agent === l.id && x.counted)?.[1];
        if (!lot) continue;
        // Never valued on a market the thin rule flagged for this account: «partial», not a figure it set itself.
        const mark = thinOpen.has(`${a}|${coin}`) ? 0 : marks[coin];
        if (mark > 0) open += Math.round(markOf(lot, mark) * 1_000_000);
        else unvalued += 1;
      }
      for (const f of s?.feed ?? []) if (f.agent === l.id) feed.push(f);
    }
    // What a run held at most, over that run's budget.
    let exposure: number | null = null;
    for (const r of kept) {
      const peak = states.get(r.account)?.peaks[l.id]?.[String(r.from)];
      if (peak === undefined || !(r.lossUsd > 0)) continue;
      exposure = Math.max(exposure ?? 0, peak / Math.round(r.lossUsd * 1_000_000));
    }
    const notWhole = accounts.filter((a) => unread.has(a) || !states.get(a) || states.get(a)!.cut || states.get(a)!.full).length;
    live.push({ agent: l.id, league: 'live', accounts: accounts.length, unread: notWhole, days: daysOf(hours, budgetsOf(kept, season), days), openMicro: open, unvalued, exposure, runners, left });
  }
  const practice: ArenaEntry[] = input.listings
    .filter((l) => modeOf(l) === 'practice' && l.withdrawnAt === undefined && !input.removed?.has(l.id))
    .map((l) => {
      const paper = input.paper?.get(l.id) ?? [];
      return { agent: l.id, league: 'practice', accounts: paper.length ? 1 : 0, unread: 0, days: paper, runners: paper.length ? 1 : 0, exposure: null };
    });
  return { live: arenaTable('live', live), practice: arenaTable('practice', practice), feed: feedOf(feed, input.feedSize) };
}

export { HOUR };
