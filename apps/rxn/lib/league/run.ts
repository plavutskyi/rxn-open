/**
 * The leagues' background run, every minute from Vercel Cron — nothing here is read for a view. Each step
 * works within the run's time (`RUN.budgetMs`) and its share of the run's weight (`RUN.shares`: what a step leaves goes
 * to the next, so the markets' hours and live reads always keep theirs), and leaves the rest for the next run:
 *
 * 1. **Practice orders**: the Practice players due now (`store.due`) — an order placed or cancelled, or a minute closed
 *    while one rests; a player with nothing resting is not read at all — Hyperliquid's one-minute candles over the orders'
 *    time the market has not decided yet (`candleSnapshot`, one read a market for everyone, `readPlan`): each order from
 *    the first whole minute after it came, reached as Demo fills it (`engine/league-exec.ts`: a limit through its price, a
 *    stop, take profit or stop loss at a touch), filled by RXN at the start of that minute; then each player's week and
 *    Challenge counted again from its fills (`refreshPractice`).
 * 2. **The markets**: each market's own maximum leverage (`meta`, twice a day — also the list of markets the door takes —
 *    and on the next run after the door took a listing newer than it),
 *    and the hours (`1h` candles, only hours already over) with the funding paid at each one's start (`fundingHistory`)
 *    of every market a counted position is open on — this week's every `RUN.markFreshMs`, the last week's once more after
 *    it ended. An open position is marked at them and pays or takes their funding (`engine/league.ts`
 *    `practiceReplayOf`); the players with one open are counted again in turn (`refreshStep`).
 * 3. **Live reads**: the live league's wallets, the longest unread first, a few a run (`readLiveWeek`); after a week ends,
 *    those of its groups without a read after its end come first. A spent budget (`WEIGHT_SPENT`) keeps what was read,
 *    sends that wallet to the back of the line and goes on; two in a row end the reading for this run.
 * 4. **Closing a week** (`closeWeek`): an hour after it ends, and once every line of the week is checked, every order of
 *    it decided and every open position has its hours (the live league: every wallet read after its end) — or
 *    `RUN.closeByMs` after the end, with what there is. In steps that go on from where the last run stopped, each written
 *    so a step done twice writes the same: each Practice member's week counted once; the farms found across all its groups
 *    (`farmsOf`) — out of the week, unranked, never up, a Challenge passed that week ended; each group's table
 *    (`standingsOf`) written once as its players' results; and everyone seated in this week's groups at its new tier —
 *    shuffled, so groups mix, and split evenly, so no one is left alone in a group of one. A place not seen for
 *    `RUN.idleMs` is dropped there.
 *
 * A Challenge passes only once the accounts seen from the same networks did not mirror it since it started (`farmsOf`).
 *
 * Every read goes through `Info`, the leagues' own window of Hyperliquid's weight (`budget.ts`, apart from the score's).
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash } from 'node:crypto';
import {
  CHALLENGE,
  challengeOf,
  farmsOf,
  LEAGUE,
  LEAGUES,
  MARK_MS,
  nextTierOf,
  practiceReplayOf,
  PRACTICE_REPLAY,
  practiceWeekOf,
  standingsOf,
  TIERS,
  tradesIn,
  weekOf,
  weekUntilOf,
  type FarmPlayer,
  type LeagueKind,
  type Mark,
  type Markets,
  NO_MARKETS,
  type PracticeLine,
  type Tier,
  type WeekLine,
} from '../../engine/league.ts';
import { candlesOf, CANDLE_MS, ratesOf, wholeFrom, type Candle, type Reach } from '../../engine/league-fills.ts';
import { weightOf, rowsWeightOf } from '../reads/hl.ts';
import { deadAt, favourableAt, fillAt, fillLineOf, liquidationPrice, rankOf, reachOf, sizeAt, windowOf, type OrderWord, type ServerOrder } from '../../engine/league-exec.ts';
import { practiceFees } from '../practice/rules.ts';
import { coinsOf, PRACTICE_SYNC, type KeptLine } from './practice.ts';
import { LEAGUE_WEIGHT } from './budget.ts';
import { readLiveWeek, type Info } from './read.ts';
import { stands, type CloseState, type Due, type LeagueStore, type Place, type PracticePlayer, type Result, type Verdict } from './store.ts';

export { ratesOf };

const H = 3_600_000;
const DAY = 24 * H;

export const RUN = {
  /** The run starts no new work after this; Vercel stops a function at 60 s. */
  budgetMs: 40_000,
  /**
   * Practice players checked a run, reads of a market's minutes for it, and the most of them one read reaches: two days,
   * a read's weight 20 and one more for each hour (`reads/hl.ts` `weightOf`) — one read within Practice's share. An
   * order's time longer than that is decided a read at a time, from where it starts.
   */
  practicePerRun: 400,
  readsPerRun: 12,
  /** Of the reads a run, those the lines' own minutes take first, before any order's time (`readPlan`). */
  lineReads: 6,
  candleReadMs: 48 * H,
  /** Hyperliquid keeps 5 000 one-minute candles: a line older than that is never checked. */
  candleSpanMs: 5_000 * CANDLE_MS,
  /** A line whose candle is not there this long after its moment is not counted. */
  candleWaitMs: 30 * 60_000,
  /** A minute's candle is the market's final word this long after the minute ends. */
  settleMs: 10_000,
  /**
   * A player the run failed on is taken again this much later — never holding the others back; failed again within
   * `failedKeptMs`, only after `failedAgainMs`: a player that always fails costs the run little.
   */
  failedWaitMs: 5 * 60_000,
  failedAgainMs: 60 * 60_000,
  failedKeptMs: 6 * 60 * 60_000,
  /** Markets' hours read a run, how often a market's hours of this week are read again, and how often its leverage. */
  marksPerRun: 6,
  markFreshMs: 30 * 60_000,
  levFreshMs: 12 * H,
  /** Practice players with a position open, counted again a run, and how often each. */
  refreshPerRun: 60,
  refreshFreshMs: 30 * 60_000,
  /** Live wallets read a run; a wallet read this recently waits. */
  livePerRun: 10,
  liveFreshMs: 3 * H,
  /** A week closes this long after it ends; with what there is no later than `closeByMs`, checked or read or not. */
  closeAfterMs: H,
  closeByMs: 12 * H,
  /** Players a closing step takes at once. */
  closeBatch: 250,
  /** A place not seen this long — no line sent, no week traded, the page not opened — is dropped when a week closes. */
  idleMs: 28 * DAY,
  /** Calls to Redis a step makes at once. */
  together: 8,
  /**
   * The run's weight of Hyperliquid — its lane's minute (`budget.ts`; the run goes every minute) — and each step's share
   * of it: Practice prices first, but never all of it; the markets' hours and funding and the live reads always keep
   * theirs. A share a step leaves goes to the next.
   */
  weight: LEAGUE_WEIGHT.run.perMinute,
  shares: { practice: 0.4, marks: 0.3 },
} as const;

/** A step's reads: what is left of its share of the weight, where it has one. */
export type StepInfo = Info & { left?: () => number };
type Share = Info & { left: () => number; used: () => number };

/**
 * A step's share of the run's weight: each read takes its own weight before it goes (`weightOf`) and its rows once it
 * came; past the share, a read is refused as a spent budget is (`WEIGHT_SPENT`) — the steps after it keep theirs.
 */
export function shareOf(info: Info, most: number): Share {
  let used = 0;
  const read = async (body: Readonly<Record<string, unknown>>) => {
    const w = weightOf(body);
    if (used + w > most) throw Object.assign(new Error("the step's share of the weight is spent"), { code: 'WEIGHT_SPENT' });
    used += w;
    const answer = await info(body);
    used += rowsWeightOf(body, answer);
    return answer;
  };
  return Object.assign(read, { left: () => Math.max(0, most - used), used: () => used });
}

const spent = (e: unknown) => (e as { code?: unknown } | null)?.code === 'WEIGHT_SPENT';

/** The run's own clock and its end: real time, apart from the moment the leagues count at. */
export type Budget = Readonly<{ clock: () => number; until: number }>;
const budgetOf = (ms: number = RUN.budgetMs, clock: () => number = Date.now): Budget => ({ clock, until: clock() + ms });
const left = (b: Budget) => b.clock() < b.until;

/** `fn` over `items`, `RUN.together` at once, while the budget lasts; the items done. */
async function inTurn<T>(items: readonly T[], b: Budget, fn: (item: T) => Promise<void>): Promise<number> {
  let next = 0;
  let done = 0;
  const lane = async () => {
    while (next < items.length && left(b)) {
      const item = items[next++]!;
      await fn(item);
      done += 1;
    }
  };
  await Promise.all(Array.from({ length: Math.min(RUN.together, items.length) }, lane));
  return done;
}

/**
 * Lines that count: checked and standing, and Resets — a fill that stands at the worst of its minute carries that price
 * as the one it counts no better than (`ref`). Funding is RXN's own count (`practiceReplayOf`): a line of it is never read.
 */
export function countedLines(lines: readonly KeptLine[], verdicts: ReadonlyMap<string, Verdict>): PracticeLine[] {
  const out: PracticeLine[] = [];
  for (const l of lines) {
    // The server's own fills and Resets only: no line of a page is ever counted.
    if (l.what === 'funding' || (!l.book && l.what !== 'reset')) continue;
    const v = verdicts.get(l.id);
    if (l.what === 'reset' || v === true) out.push(l);
    else if (typeof v === 'number' && stands(v)) out.push({ ...l, ref: v });
  }
  return out;
}

/** Lines whose price is not checked yet. */
export const uncheckedOf = (lines: readonly KeptLine[], verdicts: ReadonlyMap<string, Verdict>): KeptLine[] => lines.filter((l) => l.what !== 'funding' && l.what !== 'reset' && !verdicts.has(l.id));

/** The weeks from `from` to `to`, by name. */
function weeksBetween(from: number, to: number): string[] {
  const out: string[] = [];
  for (let w = weekOf(Math.max(from, to - PRACTICE_SYNC.keptMs - 7 * DAY)); w.from <= to; w = weekOf(w.to)) out.push(w.name);
  return out;
}

/** What the count knows of the markets a player's lines touch: their hours over the lines' weeks, and their leverage. */
export async function marketsFor(store: LeagueStore, lines: readonly PracticeLine[], to: number, levs?: Readonly<{ max: Readonly<Record<string, number>> }> | null): Promise<Markets & { levelled: boolean }> {
  const coins = coinsOf(lines);
  const lev = levs === undefined ? await store.levs() : levs;
  const marks: ReadonlyMap<string, readonly Mark[]> = coins.length && lines.length ? await store.marks(coins, weeksBetween(lines[0]!.t, to)) : new Map();
  return { marks: (coin) => marks.get(coin) ?? [], maxLeverage: (coin) => lev?.max[coin] ?? null, levelled: lev !== null };
}

/** A Practice player's closed trades within `[from, to)`, from its counted lines, as the farm check reads them. */
async function farmPlayerOf(store: LeagueStore, id: string, from: number, to: number, minFeeRate: number): Promise<FarmPlayer> {
  const [lines, verdicts, player] = await Promise.all([store.lines(id), store.verdicts(id), store.player(id)]);
  const counted = countedLines(lines, verdicts);
  const markets = await marketsFor(store, counted, to);
  return { id, trades: tradesIn(practiceReplayOf(counted, minFeeRate, markets, { until: to - 1 }), from, to), nets: player?.nets ?? [] };
}

/** Whether a Challenge's trades since `from` mirrored another account seen from one of the player's networks. */
async function farmedOnNet(store: LeagueStore, player: PracticePlayer, mine: FarmPlayer, from: number, to: number, minFeeRate: number): Promise<boolean> {
  const others = new Set<string>();
  for (const net of player.nets ?? []) for (const id of await store.playersOn(net)) if (id !== player.id) others.add(id);
  if (!others.size) return false;
  const theirs = await Promise.all([...others].map((id) => farmPlayerOf(store, id, from, to, minFeeRate)));
  return farmsOf([mine, ...theirs]).has(player.id);
}

/** The hours a count still needs: each market's, in the week it falls in — this week's and the last one's only. */
async function needHours(store: LeagueStore, now: number, open: readonly string[], holes: readonly (readonly [string, number])[]): Promise<void> {
  const current = weekOf(now);
  const last = weekOf(current.from - 1);
  const byWeek = new Map<string, Set<string>>([[current.name, new Set(open)]]);
  for (const [coin, h] of holes) {
    const w = h >= current.from ? current : h >= last.from ? last : null;
    if (w) byWeek.set(w.name, (byWeek.get(w.name) ?? new Set()).add(coin));
  }
  for (const [week, coins] of byWeek) await store.needMarks(week, [...coins], now);
}

/**
 * A Practice player's week and Challenge counted again from its lines, with what is open marked at the markets' hours.
 * A Challenge passes or fails only once every line before that moment is checked and every order gone before it decided:
 * a loss not checked yet could have ended it first; it passes only with every hour of what it held priced and every market's leverage known, and when no
 * account of its networks mirrored it (`farmedOnNet`) — else it ends, said so.
 */
export async function refreshPractice(store: LeagueStore, id: string, now: number, minFeeRate: number): Promise<void> {
  const [lines, verdicts, player, place, levs] = await Promise.all([store.lines(id), store.verdicts(id), store.player(id), store.place('practice', id), store.levs()]);
  const old = lines.filter((l) => l.t < now - PRACTICE_SYNC.keptMs).map((l) => l.id);
  await store.dropLines(id, old);
  const kept = lines.filter((l) => l.t >= now - PRACTICE_SYNC.keptMs);
  const counted = countedLines(kept, verdicts);
  const markets = await marketsFor(store, counted, now, levs);
  const week = weekOf(now);
  const replay = practiceReplayOf(counted, minFeeRate, markets, { base: CHALLENGE.base, until: weekUntilOf(week, now) });
  if (place) await store.putWeekLine('practice', id, practiceWeekOf({ lines: counted, week, minFeeRate, base: CHALLENGE.base, readAt: now, replay, from: place.joinedAt }));
  // Counted again in turn while a position is open; at once, once an hour it lacked is read — a finished hour, or the
  // hour a close was priced in (the hour still running of what is open is read every `markFreshMs`, and lacks nothing).
  const since = now < week.from + RUN.closeByMs ? weekOf(week.from - 1).from : week.from;
  const lacks = replay.holes.some(([, h]) => h + MARK_MS <= now && h >= since) || replay.guessed.some(([, h]) => h >= since);
  await store.setOpen(id, lacks ? 0 : replay.open.length ? now : null);
  if (replay.open.length || replay.holes.length) await needHours(store, now, replay.open, replay.holes);
  const c = player?.challenge;
  if (player && c && c.state === 'running') {
    const r = challengeOf(counted, c.startedAt, minFeeRate, markets, now);
    if (r.state === 'running' || r.endedAt === null) return;
    const [orders, cancels] = await Promise.all([store.serverOrders(id), store.cancels(id)]);
    const undecided = undecidedOrders(orders, cancels, Math.min(r.endedAt!, closedTo(now)));
    const unchecked = uncheckedOf(kept, verdicts).some((l) => l.t >= c.startedAt && l.t <= r.endedAt!) || undecided;
    // A pass stands only on hours all priced and every market's leverage known; a fail is a fail whatever else is missing.
    const unpriced = r.state === 'passed' && (r.unlevered || r.holes.some(([, h]) => h + MARK_MS > c.startedAt && h <= r.endedAt!));
    // Orders the market has to decide first: the run takes the player again.
    if (undecided) await store.setPending(id, now);
    if (unchecked || unpriced) return;
    if (r.state === 'passed') {
      const mine = { id, trades: tradesIn(practiceReplayOf(counted.filter((l) => l.t >= c.startedAt), minFeeRate, markets, { until: now }), c.startedAt, now + 1), nets: player.nets ?? [] };
      if (await farmedOnNet(store, player, mine, c.startedAt, now + 1, minFeeRate)) {
        await store.swapChallenge(id, c, { startedAt: c.startedAt, state: 'failed', endedAt: r.endedAt, why: 'farm' });
        return;
      }
    }
    if ((await store.swapChallenge(id, c, { startedAt: c.startedAt, state: r.state, endedAt: r.endedAt })) && r.state === 'passed' && player.wallet) await store.putPass(player.wallet, id);
  }
}

/** A Practice player's account now, as the server counts it: its replay to now, and each market's own maximum leverage. */
export async function accountOf(store: LeagueStore, id: string, now: number, minFeeRate: number): Promise<Readonly<{ replay: ReturnType<typeof practiceReplayOf>; lev: (coin: string) => number | null }>> {
  const [lines, verdicts, levs] = await Promise.all([store.lines(id), store.verdicts(id), store.levs()]);
  const counted = countedLines(lines, verdicts);
  const markets = await marketsFor(store, counted, now, levs);
  return { replay: practiceReplayOf(counted, minFeeRate, markets, { base: CHALLENGE.base, until: now }), lev: (coin) => levs?.max[coin] ?? null };
}

export type RunSaid = Readonly<{ checked: number; bad: number; coins: number; players: number; booked: number; marks: number; recounted: number; read: number; failed: number; busy: boolean; closed: readonly string[]; closing: readonly string[] }>;

const mixOf = (week: string, id: string) => createHash('sha256').update(`${week}|${id}`).digest('hex');

/** Reads of a market's minutes that cover `spans`: each at most `readMs` long, the spans close together in one. */
export function readsOf(spans: ReadonlyMap<string, readonly (readonly [number, number])[]>, readMs: number): { coin: string; from: number; to: number }[] {
  const jobs: { coin: string; from: number; to: number }[] = [];
  for (const [coin, list] of spans) {
    let job: { coin: string; from: number; to: number } | null = null;
    for (const [a, z] of [...list].sort((x, y) => x[0] - y[0])) {
      let from = a;
      while (from <= z) {
        if (!job || from > job.from + readMs) jobs.push((job = { coin, from, to: from }));
        const end = Math.min(z, job.from + readMs);
        job.to = Math.max(job.to, end);
        from = end + 1;
      }
    }
  }
  return jobs;
}

type Read = { candles: Candle[]; spans: [number, number][] };

/** How far the minutes read reach without a hole from `from`; null — not even it. */
const coveredTo = (read: Read | undefined, from: number): number | null => {
  if (!read) return null;
  let at = from;
  for (const [a, z] of [...read.spans].sort((x, y) => x[0] - y[0])) if (a <= at && z >= at) at = z + 1;
  return at > from ? at - 1 : null;
};

/** Whether the minutes read cover `[from, to]` whole. */
const coveredBy = (read: Read | undefined, from: number, to: number): boolean => (coveredTo(read, from) ?? from - 1) >= to;

/**
 * The part of an order's time `[from, to]` the minutes read decide now: up to the last minute they reach without a hole.
 * Null — none of it read yet.
 */
function readPart(read: Read | undefined, from: number, to: number): Readonly<{ to: number; whole: boolean }> | null {
  const end = coveredTo(read, from);
  if (end === null) return null;
  const upTo = Math.min(to, Math.floor(end / CANDLE_MS) * CANDLE_MS);
  return upTo < Math.floor(from / CANDLE_MS) * CANDLE_MS ? null : { to: upTo, whole: upTo >= to };
}

type Spans = ReadonlyMap<string, readonly (readonly [number, number])[]>;

/**
 * The run's reads of minutes, in the order they are made: the lines' own first — up to `RUN.lineReads`: a line's own
 * minute before a fill said for an order (whose check reads from where the order's time starts, a longer read), each the
 * oldest first — then the orders' time, the oldest first, then the lines' reads left. The run makes the first
 * `RUN.readsPerRun` of them it has not read already (`practiceStep`): a read the ones before it covered gives its place to
 * the next, and what the orders leave goes back to the lines. A player's lines are never left behind someone's order that
 * rested for days, nor a line of one minute behind a long check.
 */
export function readPlan(lineSpans: Spans, orderSpans: Spans, claimSpans: Spans = new Map()): { coin: string; from: number; to: number }[] {
  const readMs = RUN.candleReadMs - 2 * CANDLE_MS;
  const oldest = (x: { from: number }, y: { from: number }) => x.from - y.from;
  const lines = [...readsOf(lineSpans, readMs).sort(oldest), ...readsOf(claimSpans, readMs).sort(oldest)];
  const orders = readsOf(orderSpans, readMs).sort(oldest);
  const first = lines.slice(0, RUN.lineReads);
  return [...first, ...orders, ...lines.slice(first.length)];
}

/** The start of the last whole minute the market has closed and its candle settled. */
const closedTo = (now: number): number => Math.floor((now - RUN.settleMs) / CANDLE_MS) * CANDLE_MS - CANDLE_MS;

type Kept = ReadonlyMap<string, Readonly<{ order: ServerOrder; word: OrderWord & Readonly<{ to?: number }> }>>;

/**
 * Where an order still resting with the server stands on the market's minutes up to `to`: the minutes left to decide
 * (`from`–`to`), or that it never fills (`none`: cancelled before a whole minute, riding on an entry that never filled, or
 * a change of an order that filled), or that it waits for its entry or for the order it moves (`wait`).
 */
export function pendingOf(o: ServerOrder, word: OrderWord & Readonly<{ to?: number }>, kept: Kept, cancels: ReadonlyMap<string, number>, to: number): Readonly<{ from: number; to: number }> | 'none' | 'wait' | null {
  if (word.state !== 'rest') return null;
  let filled: number | null = null;
  if (o.on !== null) {
    const entry = kept.get(o.on);
    if (!entry || entry.word.state === 'none') return 'none';
    if (entry.word.state === 'rest') return cancels.has(o.cid) ? 'none' : 'wait';
    filled = entry.word.t;
  }
  // A change counts only once the order it moves did not fill: never both.
  if (o.replaces !== null) {
    const moved = kept.get(o.replaces);
    if (moved?.word.state === 'filled') return 'none';
    if (moved?.word.state === 'rest') return cancels.has(o.cid) ? 'none' : 'wait';
  }
  const cancel = cancels.get(o.cid) ?? null;
  const w = windowOf(o, to, cancel, filled);
  const from = w ? Math.max(w.from, word.to === undefined ? Number.NEGATIVE_INFINITY : word.to + CANDLE_MS) : Number.POSITIVE_INFINITY;
  if (w && from <= w.to) return { from, to: w.to };
  // Nothing left to decide: cancelled, and the last minute it was the market's closed — it never filled.
  if (cancel !== null && to >= Math.floor(cancel / CANDLE_MS) * CANDLE_MS) return 'none';
  return null;
}

/** Whether an order of the server has time before `until` the market has not decided yet: its fill may still come. */
export function undecidedOrders(kept: Kept, cancels: ReadonlyMap<string, number>, until: number): boolean {
  const to = Math.floor(until / CANDLE_MS) * CANDLE_MS;
  for (const { order, word } of kept.values()) {
    const p = pendingOf(order, word, kept, cancels, to);
    if (p === 'wait' || (p !== null && p !== 'none')) return true;
  }
  return false;
}

/** A player the run failed on: the reason said, never the player's data. */
const failedOnce = (e: unknown) => console.warn(`league run: a Practice player failed — ${e instanceof Error ? e.message.slice(0, 200) : 'unknown'}`);

/** How long an order done stays kept with its word: then dropped. */
const DONE_KEPT_MS = 2 * DAY;

/** A position's liquidation as an order of the server's own: a stop loss of the whole position at its liquidation price. */
const liquidationOf = (coin: string, size: number, px: number, since: number): ServerOrder => ({ cid: `liq|${coin}|${since}`, coin, kind: 'stop_loss', side: size > 0 ? 'sell' : 'buy', size: null, px: null, trigger: px, reduceOnly: true, on: null, replaces: null, placedAt: since });

/**
 * The orders resting with the server, decided from the market's minutes (`engine/league-exec.ts`): each from the first
 * whole minute after it came — one riding on an entry, after that entry filled; a change, once the order it moves did not
 * fill — up to the last minute closed, never past the minute it was cancelled in. Reached, RXN books the fill in that minute
 * (`fillAt`); not reached, that time is decided and the next run reads on from there. Every open position is checked for
 * liquidation on the same minutes (`liquidationPrice`): reached, it closes at that price, or at the open past a gap. A
 * player the run fails on waits a few minutes, and the run goes on with the others; one taken by another run is left to it.
 */
async function practiceStep(store: LeagueStore, info: Info, now: number, minFeeRate: number, b: Budget): Promise<{ checked: number; bad: number; coins: number; players: number; booked: number; busy: boolean }> {
  const due = await store.due(now, RUN.practicePerRun);
  type Liq = { order: ServerOrder; from: number };
  type Work = { id: string; was: Due; kept: Map<string, { order: ServerOrder; word: OrderWord & { to?: number } }>; cancels: ReadonlyMap<string, number>; liqs: Liq[]; open: boolean };
  const work: Work[] = [];
  const to = closedTo(now);
  let failed = 0;
  await inTurn([...due], b, async ([id, was]) => {
    // One run a player at a time: another run working on it keeps it.
    if (!(await store.once(`practice-run:${id}`, RUN.budgetMs + 5_000))) return;
    try {
      const [kept, cancels, checks, account] = await Promise.all([store.serverOrders(id), store.cancels(id), store.liquidChecks(id), accountOf(store, id, now, minFeeRate)]);
      // Each open position's liquidation price, the others held at their last price.
      const { replay, lev } = account;
      const levOf = (coin: string) => lev(coin) ?? PRACTICE_REPLAY.leverageUnknown;
      const need = replay.positions.reduce((n, p) => n + (Math.abs(p.size) * p.price) / (2 * levOf(p.coin)), 0);
      const liqs: Liq[] = [];
      for (const p of replay.positions) {
        const px = liquidationPrice(p, replay.value, need - (Math.abs(p.size) * p.price) / (2 * levOf(p.coin)), levOf(p.coin));
        const check = checks.get(p.coin);
        const from = wholeFrom(p.since + 1);
        if (px !== null) liqs.push({ order: liquidationOf(p.coin, p.size, px, p.since), from: check && check.since === p.since ? Math.max(from, check.to + CANDLE_MS) : from });
      }
      work.push({ id, was, kept: new Map(kept), cancels, liqs, open: replay.positions.length > 0 });
    } catch (e) {
      failed += 1;
      failedOnce(e);
      await store.release(`practice-run:${id}`);
      await store.settlePending(id, was, (await store.once(`practice-failed:${id}`, RUN.failedKeptMs)) ? now + RUN.failedWaitMs : now + RUN.failedAgainMs);
    }
  });
  const oldest = now - RUN.candleSpanMs;
  const spans = new Map<string, [number, number][]>();
  const span = (coin: string, from: number, until: number) => {
    if (until >= oldest && until >= from) spans.set(coin, [...(spans.get(coin) ?? []), [Math.max(from, oldest), until]]);
  };
  for (const w of work) {
    for (const { order, word } of w.kept.values()) {
      const p = pendingOf(order, word, w.kept, w.cancels, to);
      if (p && p !== 'none' && p !== 'wait') span(order.coin, p.from, p.to);
    }
    for (const l of w.liqs) span(l.order.coin, l.from, to);
  }
  const candles = new Map<string, Read>();
  let busy = false;
  let made = 0;
  for (const job of readPlan(new Map(), spans)) {
    if (!left(b) || made >= RUN.readsPerRun) break;
    if (coveredBy(candles.get(job.coin), job.from, job.to)) continue;
    made += 1;
    try {
      const got = candlesOf(await info({ type: 'candleSnapshot', req: { coin: job.coin, interval: '1m', startTime: job.from - CANDLE_MS, endTime: Math.min(now, job.to + CANDLE_MS) } }));
      const had = candles.get(job.coin) ?? { candles: [], spans: [] };
      const byT = new Map([...had.candles, ...got].map((c) => [c.t, c]));
      candles.set(job.coin, { candles: [...byT.values()].sort((x, y) => x.t - y.t), spans: [...had.spans, [job.from, job.to]] });
    } catch (e) {
      if (spent(e)) {
        busy = true;
        break;
      }
    }
  }
  const fees = practiceFees();
  let checked = 0;
  let booked = 0;
  await inTurn(work, b, async (w) => {
    try {
      let waiting = false;
      let resting = false;
      const done: string[] = [];
      // The player's fills so far — those kept and those of this run — for the position as each minute began.
      const kept = countedLines(...(await Promise.all([store.lines(w.id), store.verdicts(w.id)])));
      const lines: KeptLine[] = [];
      const all = () => [...kept, ...lines];
      // How far each order was searched in this run: a minute it could not fill in (nothing to close, or in the player's
      // favour in the minute it was cancelled) is passed over, and the search goes on after it.
      const searched = new Map<string, number>();
      const liqs = new Map(w.liqs.map((l) => [l.order.coin, l]));
      const filledCoins = new Set<string>();
      // The fills of the player in the order the market made them: each next one the earliest reached of all its orders
      // and liquidations — judged by the position as its minute began — so one never skips a fill before it.
      for (let round = 0; round < 200; round += 1) {
        type Next = { cid: string | null; o: ServerOrder; reach: Reach; price: number; cancel: number | null; liq?: Liq };
        let next: Next | null = null;
        const better = (x: Next) => !next || x.reach.t < next.reach.t || (x.reach.t === next.reach.t && (x.liq ? -1 : rankOf(x.o)) < (next.liq ? -1 : rankOf(next.o)));
        for (const [cid, { order: o, word }] of w.kept) {
          const p = pendingOf(o, word, w.kept, w.cancels, to);
          if (p === null) {
            if (word.state === 'rest') resting = true;
            else if (now - (word.state === 'filled' ? word.t : o.placedAt) > DONE_KEPT_MS) done.push(cid);
            continue;
          }
          if (p === 'wait') {
            resting = true;
            continue;
          }
          if (p === 'none' || p.to < oldest) {
            w.kept.set(cid, { order: o, word: { state: 'none' } });
            await store.putWord(w.id, o, { state: 'none' });
            checked += 1;
            continue;
          }
          const from = Math.max(p.from, oldest, searched.get(cid) ?? Number.NEGATIVE_INFINITY);
          const read = candles.get(o.coin);
          const part = from <= p.to ? readPart(read, from, p.to) : null;
          if (from <= p.to && !part) {
            waiting = true;
            continue;
          }
          const hit = part ? reachOf(o, read!.candles, from, part.to) : null;
          if (hit) {
            const x: Next = { cid, o, reach: hit.reach, price: hit.price, cancel: w.cancels.get(cid) ?? null };
            if (better(x)) next = x;
          }
        }
        for (const l of liqs.values()) {
          if (filledCoins.has(l.order.coin) || to < l.from) continue;
          const read = candles.get(l.order.coin);
          const part = readPart(read, Math.max(l.from, oldest), to);
          if (!part) continue;
          const hit = reachOf(l.order, read!.candles, Math.max(l.from, oldest), part.to);
          if (hit) {
            const x: Next = { cid: null, o: l.order, reach: hit.reach, price: hit.price, cancel: null, liq: l };
            if (better(x)) next = x;
          }
        }
        if (!next) break;
        const n: Next = next;
        // The position as the minute began — after what RXN booked at its very start (a liquidation, a stop loss, an entry:
        // `fillAt`), before anything the page said in it.
        const held = sizeAt(all(), n.o.coin, n.liq ? n.reach.t : n.reach.t + rankOf(n.o));
        if (n.liq) {
          // Liquidated at the start of the minute the price reached it, before anything else in it.
          if (held !== 0) {
            const line = { ...fillLineOf(n.o, n.reach.t, n.price, 0, now, Math.abs(held)), what: 'liquidation', rate: fees.taker };
            lines.push(line);
            await store.addLines(w.id, [line]);
            booked += 1;
          }
          liqs.delete(n.o.coin);
          filledCoins.add(n.o.coin);
          continue;
        }
        const cid = n.cid!;
        const cancelMinute = n.cancel === null ? null : Math.floor(n.cancel / CANDLE_MS) * CANDLE_MS;
        // Nothing to close as its minute began, or in the player's favour in the minute it was cancelled: no fill there.
        if (deadAt(n.o, held) || (favourableAt(n.o, held) && n.reach.t === cancelMinute)) {
          searched.set(cid, n.reach.t + CANDLE_MS);
          continue;
        }
        const t = fillAt(n.o, n.reach, held);
        const size = n.o.size === null ? Math.abs(held) : n.o.size;
        const line = { ...fillLineOf(n.o, t, n.price, 0, now, size), rate: n.o.kind === 'limit' || n.o.kind === 'stop_limit' ? fees.maker : fees.taker };
        lines.push(line);
        await store.addLines(w.id, [line]);
        w.kept.set(cid, { order: n.o, word: { state: 'filled', t } });
        await store.putWord(w.id, n.o, { state: 'filled', t });
        filledCoins.add(n.o.coin);
        checked += 1;
        booked += 1;
      }
      // What was read and not reached is decided: the next run reads on from there.
      for (const [cid, { order: o, word }] of w.kept) {
        const p = pendingOf(o, word, w.kept, w.cancels, to);
        if (!p || p === 'none' || p === 'wait' || p.to < oldest) continue;
        const part = readPart(candles.get(o.coin), Math.max(p.from, oldest), p.to);
        if (!part) continue;
        const next = { state: 'rest' as const, to: part.to };
        w.kept.set(cid, { order: o, word: next });
        await store.putWord(w.id, o, next);
        if (!part.whole) waiting = true;
        else resting = true;
        checked += 1;
      }
      // Liquidation checked on, for a position no fill of this run changed: the next run counts a changed one anew.
      for (const l of liqs.values()) {
        if (filledCoins.has(l.order.coin) || to < l.from) continue;
        const part = readPart(candles.get(l.order.coin), Math.max(l.from, oldest), to);
        if (!part) {
          waiting = true;
          continue;
        }
        await store.putLiquidCheck(w.id, l.order.coin, { since: l.order.placedAt, to: part.to });
        if (!part.whole) waiting = true;
      }
      if (done.length) await store.dropOrders(w.id, done);
      if (lines.length) {
        await store.putVerdicts(w.id, new Map(lines.map((l) => [l.id, true])));
        await refreshPractice(store, w.id, now, minFeeRate);
      }
      // Due again: at once while a read is missing; else in a minute while anything rests or a position is open — its
      // next minute closes then.
      await store.settlePending(w.id, w.was, waiting ? now : resting || w.open || lines.length ? now + CANDLE_MS : null);
    } catch (e) {
      failed += 1;
      failedOnce(e);
      await store.settlePending(w.id, w.was, (await store.once(`practice-failed:${w.id}`, RUN.failedKeptMs)) ? now + RUN.failedWaitMs : now + RUN.failedAgainMs);
    } finally {
      await store.release(`practice-run:${w.id}`);
    }
  });
  return { checked, bad: failed, coins: candles.size, players: work.length, booked, busy };
}

/** The markets' own maximum leverage from `meta`: each market by name. */
export function levsOf(body: unknown): Record<string, number> {
  const universe = (body as { universe?: unknown } | null)?.universe;
  const out: Record<string, number> = {};
  if (Array.isArray(universe))
    for (const u of universe) {
      const r = u && typeof u === 'object' ? (u as Record<string, unknown>) : null;
      const x = Number(r?.maxLeverage);
      if (r && typeof r.name === 'string' && Number.isFinite(x) && x > 0) out[r.name] = x;
    }
  return out;
}

/** Hours as `candleSnapshot` writes them at `1h`; with `rates`, each one's funding paid at its start. */
export function marksOf(body: unknown, rates?: ReadonlyMap<number, number>): Mark[] {
  if (!Array.isArray(body)) return [];
  const out: Mark[] = [];
  for (const raw of body) {
    const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
    const [t, o, h, l, c] = [r?.t, r?.o, r?.h, r?.l, r?.c].map(Number) as [number, number, number, number, number];
    const f = rates?.get(t);
    if (Number.isFinite(t) && t % MARK_MS === 0 && o > 0 && c > 0 && l > 0 && h >= l) out.push({ t, o, h, l, c, ...(f !== undefined ? { f } : {}) });
  }
  return out.sort((a, c) => a.t - c.t);
}

async function markStep(store: LeagueStore, info: StepInfo, now: number, b: Budget, lastClosed: Readonly<Record<LeagueKind, boolean>>): Promise<{ marks: number; busy: boolean }> {
  let busy = false;
  const lev = await store.levs();
  if (!lev || now - lev.at > RUN.levFreshMs) {
    try {
      const max = levsOf(await info({ type: 'meta' }));
      if (Object.keys(max).length) await store.putLevs(max, now);
    } catch (e) {
      if (spent(e)) return { marks: 0, busy: true };
    }
  }
  const current = weekOf(now);
  const last = weekOf(current.from - 1);
  const jobs: { coin: string; week: typeof current; due: number }[] = [];
  for (const week of lastClosed.practice ? [current] : [current, last]) {
    const [needed, read] = await Promise.all([store.marksNeeded(week.name), store.marksRead(week.name)]);
    for (const [coin, at] of needed) {
      const was = read.get(coin) ?? 0;
      // This week's again every `markFreshMs`, and at once when a new hour began since the last read and a count needs it
      // (a close priced in that hour); a past week's once after its end, or when needed since that read.
      const hour = Math.floor(now / MARK_MS) * MARK_MS;
      const stale = week.to > now ? now - was >= RUN.markFreshMs || at > was + RUN.markFreshMs || (was < hour && at >= hour) : was < week.to || at > was;
      if (stale) jobs.push({ coin, week, due: was });
    }
  }
  let marks = 0;
  for (const job of jobs.sort((a, c) => a.due - c.due).slice(0, RUN.marksPerRun)) {
    if (!left(b)) break;
    const end = Math.min(now, job.week.to - 1);
    const candleReq = { type: 'candleSnapshot', req: { coin: job.coin, interval: '1h', startTime: job.week.from, endTime: end } };
    // Both reads or neither: a share too small for the pair leaves the market for the next run.
    if (info.left && info.left() < weightOf(candleReq) + weightOf({ type: 'fundingHistory' }) + Math.ceil((end - job.week.from) / MARK_MS / 20)) {
      busy = true;
      break;
    }
    try {
      // The hours and the funding paid at each one's start: kept only together, so an hour never stands without its
      // funding — and only hours already over: a running one's worst is not its worst yet.
      const body = await info(candleReq);
      const rates = ratesOf(await info({ type: 'fundingHistory', coin: job.coin, startTime: job.week.from, endTime: end }));
      await store.putMarks(job.coin, job.week.name, marksOf(body, rates).filter((m) => m.t >= job.week.from && m.t < job.week.to && m.t + MARK_MS <= now), now);
      marks += 1;
    } catch (e) {
      if (spent(e)) {
        busy = true;
        break;
      }
    }
  }
  return { marks, busy };
}

/**
 * Practice players counted again in turn, the longest uncounted first: those with a position open, marked anew, and
 * those whose count lacked an hour's price, once the hours are read.
 */
async function refreshStep(store: LeagueStore, now: number, minFeeRate: number, b: Budget): Promise<number> {
  const due = [...(await store.openPlayers())].filter(([, at]) => now - at >= RUN.refreshFreshMs).sort((a, c) => a[1] - c[1]).slice(0, RUN.refreshPerRun).map(([id]) => id);
  return inTurn(due, b, (id) => refreshPractice(store, id, now, minFeeRate));
}

const lastWeekOf = (now: number) => weekOf(weekOf(now).from - 1);

async function liveStep(store: LeagueStore, info: Info, now: number, b: Budget): Promise<{ read: number; failed: number; busy: boolean }> {
  const places = await store.places('live');
  const times = await store.readTimes();
  const last = lastWeekOf(now);
  const closing = now >= last.to && !(await closedOf(store, 'live', last.name));
  const finals = new Set<string>();
  if (closing) {
    const ids = (await groupedIn(store, 'live', last.name)).filter((id) => places.has(id));
    const lines = await store.weekLines('live', last.name, ids);
    ids.forEach((id, i) => {
      if (!lines[i] || lines[i]!.readAt < last.to) finals.add(id);
    });
  }
  const due = [...places.keys()]
    .filter((id) => finals.has(id) || now - (times.get(id) ?? 0) >= RUN.liveFreshMs)
    .sort((a, c) => Number(finals.has(c)) - Number(finals.has(a)) || (times.get(a) ?? 0) - (times.get(c) ?? 0))
    .slice(0, RUN.livePerRun);
  let read = 0;
  let failed = 0;
  let spentInRow = 0;
  let busy = false;
  for (const id of due) {
    if (!left(b)) break;
    const week = finals.has(id) ? last : weekOf(now);
    try {
      const line = await readLiveWeek(info, id, week, now, places.get(id)?.joinedAt);
      // Left while it was read: nothing is kept.
      const place = await store.place('live', id);
      if (place) {
        await store.putWeekLine('live', id, line);
        await store.putReadTime(id, now);
        // A week traded is a player still here.
        if (line.activeDays > 0 && now - (place.seenAt ?? place.joinedAt) > DAY) await store.putPlace('live', id, { ...place, seenAt: now });
      }
      read += 1;
      spentInRow = 0;
    } catch (e) {
      await store.putReadTime(id, now);
      if (spent(e)) {
        busy = true;
        spentInRow += 1;
        if (spentInRow >= 2) break;
      } else failed += 1;
    }
  }
  return { read, failed, busy };
}

/** A closed week's mark: a result under a name no player has. */
export const CLOSED = '#closed';
export const closedOf = async (store: LeagueStore, league: LeagueKind, week: string): Promise<boolean> => (await store.result(league, week, CLOSED)) !== null;

/** Everyone seated in a week's groups. */
export async function groupedIn(store: LeagueStore, league: LeagueKind, week: string): Promise<string[]> {
  const out: string[] = [];
  for (const tier of TIERS) {
    const n = await store.groupCount(league, week, tier);
    for (let i = 1; i <= n; i += 1) out.push(...(await store.members(league, week, { tier, n: i })));
  }
  return out;
}

/** A week's groups, in the order a closing goes through them. */
async function groupsOf(store: LeagueStore, league: LeagueKind, week: string): Promise<{ tier: Tier; n: number }[]> {
  const out: { tier: Tier; n: number }[] = [];
  for (const tier of TIERS) {
    const n = await store.groupCount(league, week, tier);
    for (let i = 1; i <= n; i += 1) out.push({ tier, n: i });
  }
  return out;
}

export type CloseSaid = 'closed' | 'working' | 'waiting' | null;

/**
 * Closes a league's last week when it is due, in steps that go on from where the last call stopped: `closed` — done
 * now; `working` — the time ran out, the next run goes on; `waiting` — lines to check, hours to read or wallets to read
 * first; null — nothing to do. `opts.batch` — players a step takes at once (`RUN.closeBatch`).
 */
export async function closeWeek(store: LeagueStore, league: LeagueKind, now: number, minFeeRate: number, opts: Readonly<{ budget?: Budget; batch?: number }> = {}): Promise<CloseSaid> {
  const last = lastWeekOf(now);
  const current = weekOf(now);
  const b = opts.budget ?? budgetOf(Number.POSITIVE_INFINITY);
  const batch = opts.batch ?? RUN.closeBatch;
  if (now < last.to + RUN.closeAfterMs) return null;
  if (await closedOf(store, league, last.name)) return null;
  if (!(await store.once(`closing:${league}:${last.name}`, 55_000))) return null;
  const late = now >= last.to + RUN.closeByMs;
  try {
    let st: CloseState | null = await store.closeState(league, last.name);
    if (!st) {
      // Who closes this week: everyone seated in its groups and still in the league — kept, so every step reads the same.
      const grouped = await groupedIn(store, league, last.name);
      const places = await store.placesOf(league, grouped);
      const ids = grouped.filter((_, i) => places[i] !== null);
      await store.putCloseIds(league, last.name, ids);
      st = { phase: 'count', i: 0, n: ids.length };
      await store.putCloseState(league, last.name, st);
    }
    const save = async (next: CloseState) => {
      st = next;
      await store.putCloseState(league, last.name, next);
    };
    // Read once a call: who closes, the week's groups, and where each one sits next.
    let closingIds: string[] | null = null;
    const allIds = async (n: number) => (closingIds ??= [...(await store.closeIds(league, last.name, 0, n))]);
    let groups: { tier: Tier; n: number }[] | null = null;
    let plan: Seat[] | null = null;

    while (st.phase !== 'done') {
      if (!left(b)) return 'working';
      const s: CloseState = st;
      if (s.phase === 'count') {
        if (s.i >= s.n) {
          await save({ phase: league === 'practice' ? 'farm' : 'rank', i: 0, n: s.n });
          continue;
        }
        const ids = await store.closeIds(league, last.name, s.i, batch);
        if (league === 'live') {
          // Every wallet read after the week's end — or, late, with what there is.
          const lines = await store.weekLines('live', last.name, ids);
          if (!late && lines.some((l) => !l || l.readAt < last.to)) return 'waiting';
          await save({ ...s, i: s.i + ids.length });
          continue;
        }
        const counted = await countPractice(store, ids, last, minFeeRate, late, now);
        if (counted === 'waiting') return 'waiting';
        await save({ ...s, i: s.i + ids.length });
        continue;
      }
      if (s.phase === 'farm') {
        const ids = await allIds(s.n);
        const players = (await store.farmTrades(last.name, ids)).filter((x): x is FarmPlayer => x !== null);
        await save({ phase: 'rank', i: 0, n: s.n, farm: [...farmsOf(players).keys()].sort() });
        continue;
      }
      if (s.phase === 'rank') {
        groups ??= await groupsOf(store, league, last.name);
        if (s.i >= groups.length) {
          await endFarmChallenges(store, s.farm ?? [], last);
          await save({ phase: 'seat', i: 0, n: s.n });
          continue;
        }
        const closing = new Set(await allIds(s.n));
        const farm = new Set(s.farm ?? []);
        for (const g of groups.slice(s.i, s.i + Math.max(1, Math.floor(batch / LEAGUE.groupSize)))) {
          const ids = (await store.members(league, last.name, g)).filter((id) => closing.has(id));
          const lines = await store.weekLines(league, last.name, ids);
          const table = standingsOf(
            ids.map((id, k) => ({ id, line: lines[k] ?? null })),
            g.tier,
            farm,
          );
          const ranked = table.rows.filter((r) => r.rank !== null).length;
          await store.putResults(
            league,
            last.name,
            table.rows.map((row) => ({
              id: row.id,
              result: { tier: g.tier, next: nextTierOf(g.tier, row.zone), zone: row.zone, rank: row.rank, of: ranked, ...(farm.has(row.id) ? { farm: true as const } : {}) },
              line: league === 'practice' && farm.has(row.id) ? row.line : null,
            })),
          );
        }
        await save({ ...s, i: Math.min(groups.length, s.i + Math.max(1, Math.floor(batch / LEAGUE.groupSize))) });
        continue;
      }
      if (s.phase === 'seat') {
        plan ??= await seatPlan(store, league, await allIds(s.n), last.name, current.name, now);
        if (s.i >= plan.length) {
          await store.putResult(league, last.name, CLOSED, { tier: 'bronze', next: 'bronze', zone: 'stay', rank: null, of: s.n });
          await save({ phase: 'done', i: 0, n: s.n });
          return 'closed';
        }
        await seatSome(store, league, current.name, plan.slice(s.i, s.i + batch));
        await save({ ...s, i: s.i + batch });
        continue;
      }
    }
    return null;
  } finally {
    await store.release(`closing:${league}:${last.name}`);
  }
}

/**
 * Each Practice member's week counted once — with every open position marked at the week's last hour — and its closed
 * trades kept for the farm check. `waiting` — before `closeByMs`, a line of the week not checked yet, an order of it gone
 * the market has not decided, an hour of it not read, or the markets' leverage not known.
 */
async function countPractice(store: LeagueStore, ids: readonly string[], week: Readonly<{ from: number; to: number; name: string }>, minFeeRate: number, late: boolean, now: number): Promise<'waiting' | 'counted'> {
  const levs = await store.levs();
  if (!levs && !late) return 'waiting';
  const until = week.to - 1;
  const rows: { id: string; line: WeekLine; farm: FarmPlayer }[] = [];
  const holes: [string, number][] = [];
  let unchecked = false;
  let unlevered = false;
  await inTurn(ids, budgetOf(Number.POSITIVE_INFINITY), async (id) => {
    const [lines, verdicts, player, place, orders, cancels] = await Promise.all([store.lines(id), store.verdicts(id), store.player(id), store.place('practice', id), store.serverOrders(id), store.cancels(id)]);
    // An order of the week the market has not decided yet: its fill may still come. The run takes the player again.
    const undecided = undecidedOrders(orders, cancels, Math.min(until, closedTo(now)));
    if (undecided) await store.setPending(id, now);
    if (uncheckedOf(lines, verdicts).some((l) => l.t <= until) || undecided) unchecked = true;
    const counted = countedLines(lines, verdicts);
    const markets = await marketsFor(store, counted, until, levs);
    const replay = practiceReplayOf(counted, minFeeRate, markets, { base: CHALLENGE.base, until });
    for (const h of replay.holes) if (h[1] >= week.from && h[1] < week.to) holes.push([h[0], h[1]]);
    if (replay.unlevered) unlevered = true;
    const line = practiceWeekOf({ lines: counted, week, minFeeRate, base: CHALLENGE.base, readAt: week.to, replay, from: place?.joinedAt });
    rows.push({ id, line, farm: { id, trades: tradesIn(replay, week.from, week.to), nets: player?.nets ?? [] } });
  });
  if (!late && (unchecked || holes.length || unlevered)) {
    if (holes.length) await store.needMarks(week.name, [...new Set(holes.map(([c]) => c))], week.to);
    return 'waiting';
  }
  await store.putWeekLines(
    'practice',
    rows.map((r) => [r.id, r.line] as const),
  );
  await store.putFarmTrades(
    week.name,
    rows.map((r) => r.farm),
  );
  return 'counted';
}

/** A Challenge a farm passed that week ends, and the pass its wallet holds from it is dropped. */
async function endFarmChallenges(store: LeagueStore, farm: readonly string[], week: Readonly<{ from: number; to: number }>): Promise<void> {
  for (const id of farm) {
    const player = await store.player(id);
    const c = player?.challenge;
    if (!player || c?.state !== 'passed' || c.endedAt === null || c.endedAt < week.from || c.endedAt >= week.to) continue;
    await store.swapChallenge(id, c, { ...c, state: 'failed', why: 'farm' });
    if (player.wallet && (await store.passOf(player.wallet)) === id) await store.dropPass(player.wallet);
  }
}

type Seat = Readonly<{ id: string; tier: Tier; n: number; place: Place | null; idle: boolean }>;

/**
 * Where everyone closed sits this week: at its new tier, the players of a tier shuffled by the week and dealt round the
 * groups that tier needs — groups as even as they can be, never one of 31 and never one of one beside a group with
 * room. The same plan for the same week, whichever run draws it.
 */
async function seatPlan(store: LeagueStore, league: LeagueKind, ids: readonly string[], lastName: string, currentName: string, now: number): Promise<Seat[]> {
  const [results, places] = await Promise.all([store.results(league, lastName, ids), store.placesOf(league, ids)]);
  const byTier = new Map<Tier, { id: string; place: Place | null; idle: boolean }[]>();
  ids.forEach((id, k) => {
    const place = places[k] ?? null;
    const r: Result | null = results[k] ?? null;
    const tier = r?.next ?? place?.tier ?? 'bronze';
    const idle = place !== null && now - (place.seenAt ?? place.joinedAt) > RUN.idleMs;
    byTier.set(tier, [...(byTier.get(tier) ?? []), { id, place, idle }]);
  });
  const out: Seat[] = [];
  for (const tier of TIERS) {
    const list = (byTier.get(tier) ?? []).sort((a, c) => mixOf(currentName, a.id).localeCompare(mixOf(currentName, c.id)));
    const playing = list.filter((x) => x.place && !x.idle);
    const groups = Math.max(1, Math.ceil(playing.length / LEAGUE.groupSize));
    let k = 0;
    for (const x of list) out.push({ id: x.id, tier, n: x.place && !x.idle ? (k++ % groups) + 1 : 0, place: x.place, idle: x.idle });
  }
  return out;
}

/** Part of the plan seated: tiers moved, the idle out of the league, the rest in their groups. */
async function seatSome(store: LeagueStore, league: LeagueKind, currentName: string, part: readonly Seat[]): Promise<void> {
  const fresh = await store.placesOf(
    league,
    part.map((x) => x.id),
  );
  const moved: [string, Place][] = [];
  const seats: { id: string; tier: Tier; n: number }[] = [];
  for (let k = 0; k < part.length; k += 1) {
    const x = part[k]!;
    const place = fresh[k];
    // Left meanwhile: nothing to seat.
    if (!place) continue;
    if (x.idle) {
      await store.drop(league, x.id, currentName);
      continue;
    }
    if (place.tier !== x.tier) moved.push([x.id, { ...place, tier: x.tier }]);
    seats.push({ id: x.id, tier: x.tier, n: x.n });
  }
  await store.putPlaces(league, moved);
  await store.seatAt(league, currentName, seats, LEAGUE.groupSize);
}

/**
 * A player's seat this week, taken now when it has none: a new player, or one whose last week is closed (or who sat in
 * no group of it). One the closing of its last week will seat waits for it — `join` never moves a seat it draws.
 */
export async function ensureSeat(store: LeagueStore, league: LeagueKind, id: string, now: number): Promise<void> {
  const current = weekOf(now);
  if (await store.groupOf(league, current.name, id)) return;
  const place = await store.place(league, id);
  if (!place) return;
  const last = weekOf(current.from - 1);
  if ((await store.groupOf(league, last.name, id)) && !(await closedOf(store, league, last.name))) return;
  await store.seat(league, current.name, id, place.tier, LEAGUE.groupSize);
}

/** A place in a league: one held stays as it is; one left this week comes back from its first entry of the week, at its
 * tier and in its group when there is room — the week goes on from where it was; else a new one at Bronze from now. */
export async function takePlace(store: LeagueStore, league: LeagueKind, id: string, now: number): Promise<void> {
  if (!(await store.place(league, id))) {
    const week = weekOf(now);
    const first = await store.firstOf(league, week.name, id);
    await store.putPlace(league, id, first ? { tier: first.tier, joinedAt: first.at, seenAt: now } : { tier: 'bronze', joinedAt: now, seenAt: now });
    if (first?.n) await store.seatAt(league, week.name, [{ id, tier: first.tier, n: first.n }], LEAGUE.groupSize);
  }
  await ensureSeat(store, league, id, now);
}

/** Out of a league at once; its first entry of the week kept, so a return the same week never starts the week again. */
export async function leaveLeague(store: LeagueStore, league: LeagueKind, id: string, now: number): Promise<void> {
  const week = weekOf(now);
  const place = await store.place(league, id);
  if (place) {
    const g = await store.groupOf(league, week.name, id);
    await store.keepFirst(league, week.name, id, { at: Math.max(place.joinedAt, week.from), tier: place.tier, n: g && g.tier === place.tier ? g.n : null });
  }
  await store.drop(league, id, week.name);
}


/**
 * One background run. Each step reads within its share of the run's weight (`RUN.shares`, `shareOf`): Practice prices
 * first, then the markets' hours with their funding, then live reads — what a step leaves goes to the next.
 */
export async function leagueRun(store: LeagueStore, info: Info, now: number, minFeeRate: number, budget: Budget = budgetOf()): Promise<RunSaid> {
  const practiceInfo = shareOf(info, Math.floor(RUN.weight * RUN.shares.practice));
  const p = await practiceStep(store, practiceInfo, now, minFeeRate, budget);
  const last = lastWeekOf(now);
  const lastClosed = { practice: await closedOf(store, 'practice', last.name), live: await closedOf(store, 'live', last.name) };
  const marksInfo = shareOf(info, Math.floor(RUN.weight * RUN.shares.marks) + practiceInfo.left());
  const m = await markStep(store, marksInfo, now, budget, lastClosed);
  const l = await liveStep(store, shareOf(info, Math.max(0, RUN.weight - practiceInfo.used() - marksInfo.used())), now, budget);
  const recounted = await refreshStep(store, now, minFeeRate, budget);
  const closed: string[] = [];
  const closing: string[] = [];
  for (const league of LEAGUES) {
    const said = await closeWeek(store, league, now, minFeeRate, { budget });
    if (said === 'closed') closed.push(`${league}:${last.name}`);
    else if (said) closing.push(`${league}:${said}`);
  }
  return { checked: p.checked, bad: p.bad, coins: p.coins, players: p.players, booked: p.booked, marks: m.marks, recounted, read: l.read, failed: l.failed, busy: p.busy || m.busy || l.busy, closed, closing };
}

export type { PracticePlayer };
