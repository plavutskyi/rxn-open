/**
 * The agents' arena: a public season of agents, each ranked by what its runs really did on
 * Hyperliquid — the math of its tables and its feed. What the agents did is read elsewhere (`apps/rxn/lib/agents/`:
 * the fills of the accounts that signed a run, each counted for the agent whose tag it carries or whose position it
 * closed, `ledger.ts`); here only what follows from those figures, so the page and a script that checks it give one
 * answer.
 *
 * - **A season** is RXN's own: its first day (`RXN_SEASON_START`) and its weeks — `seasonOf(n, now, first, weeks)`,
 *   chosen by `apps/rxn/lib/agents/view.ts` `arenaSeasonOf`. Until RXN's season opens, the arena counts one
 *   stretch from the agent market's first week (`ARENA.firstSeason`), never reset — `sinceLaunch`, number 0, said as no
 *   season. Nothing carries over into a season: it starts at zero. The arena's own `ARENA.seasonWeeks`-week seasons from
 *   `ARENA.firstSeason` stay only as `seasonAt`'s default, for the tests that count inside one.
 * - **Two leagues, never mixed.** `live` — real money, every figure from fills Hyperliquid recorded; `practice` — paper.
 *   A table takes the entries of one league only and refuses any other (`arenaTable`); nothing here adds one league to
 *   the other, and no point, share or payout is counted from either.
 * - **The result** — PnL after every fee and the funding, over the budget at work: the average, day by day, of the loss
 *   limits the runs at work signed — and what the agent still holds, valued at the price now. The PnL is the agent's own:
 *   from its own entry, never more than its part of a shared account (`agent-position.ts`). Never a rate a year.
 * - **Beside it, always** — the deepest fall of that PnL from a top (in dollars and on the budget), fills a day at work,
 *   the fees as a share of the result before fees, and Sortino: the mean daily return on the budget over the spread of
 *   the losing days, that spread taken as at least `ARENA.downsideFloor` (the season quality table's own rule,
 *   `apps/rxn-points/src/boards.ts`).
 * - **Who is ranked** — an agent with `ARENA.minOrders` orders of its own in the season, run by `ARENA.minRunners`
 *   accounts or more, on an average budget of `ARENA.minBudgetUsd` or more (short of any — «New»), whose runs never held
 *   more than `ARENA.maxExposure` times their budget (more — shown, not ranked). Losses stay in the table, ranked as any
 *   result is; an agent whose run accounts were not all read, or whose open part has no price, is ranked and «partial».
 *   What the points' rules against farming flag (`arena-farm.ts`) and the creator's own accounts are left out before.
 * - **The feed** — what each agent did, from its fills: opened, added, reduced, closed, flipped, a stop, a take-profit,
 *   a liquidation; one line an order, and the same step of the same agent on the same market in the same minute on
 *   several accounts one line with its runs counted; newest first. No account is named.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export const DAY_MS = 86_400_000;

export const ARENA = {
  /** Monday 00:00 UTC on which season 1 starts, `YYYY-MM-DD`: the week the agent market opened. */
  firstSeason: "2026-11-02",
  /** A season's weeks. */
  seasonWeeks: 4,
  /** Orders of its own an agent needs in the season to be ranked — the agent market's floor in number (`AGENT.rankMinTrades`, a test holds the two), counted in orders, not fills. */
  minOrders: 10,
  /** Accounts that ran it and filled, at the least, in Live: one wallet cannot rank an agent alone. */
  minRunners: 2,
  /** The least average budget at work, in dollars: a tiny budget makes any result huge. */
  minBudgetUsd: 50,
  /** The most a run may hold, in times its budget, and be ranked: the season quality table's 10×, over the loss limit people signed. */
  maxExposure: 10,
  /** The least spread of the losing days Sortino divides by: 1 % of the budget a day. */
  downsideFloor: 0.01,
  /** Lines the feed keeps. */
  feedSize: 30,
} as const;

export type League = "live" | "practice";
export const LEAGUES: readonly League[] = ["live", "practice"];

/* -------------------------------------------------------------- season -- */

export type Season = Readonly<{
  n: number;
  /** Its first moment and the moment after its last, ms. */
  from: number;
  to: number;
  /** How far it is counted: now, or its end once it is over. */
  through: number;
  /** Today's day of it, from 1; its days in all. */
  day: number;
  days: number;
  ended: boolean;
}>;

/**
 * The arena's own first moment (`ARENA.firstSeason`), the week the agent market opened: nothing ran before it. A deployment
 * that opens RXN's season (`RXN_SEASON_START`) makes the arena's season RXN's — its first day and its weeks
 * (`first`, `weeks` below); until then the arena counts one stretch from this moment, never reset (`sinceLaunch`). The
 * counting inside a season — rows, ranks — is the same either way.
 */
export const ARENA_FIRST = Date.parse(`${ARENA.firstSeason}T00:00:00Z`);
const weekMs = (weeks: number) => weeks * 7 * DAY_MS;

/** Season `n` as it stands at `now`, the first from `first`, `weeks` long; null for a number that is not a season or one that has not started. */
export function seasonOf(n: number, now: number, first: number = ARENA_FIRST, weeks: number = ARENA.seasonWeeks): Season | null {
  if (!Number.isSafeInteger(n) || n < 1 || !Number.isFinite(first) || !Number.isSafeInteger(weeks) || weeks < 1) return null;
  const from = first + (n - 1) * weekMs(weeks);
  if (now < from) return null;
  const to = from + weekMs(weeks);
  const through = Math.min(now, to);
  const days = weeks * 7;
  return { n, from, to, through, day: Math.min(days, Math.floor((through - from) / DAY_MS) + 1), days, ended: now >= to };
}

/** The season that holds `now`, the first from `first`, each `weeks` long; null before the first. */
export function seasonAt(now: number, first: number = ARENA_FIRST, weeks: number = ARENA.seasonWeeks): Season | null {
  if (!Number.isFinite(now) || !Number.isFinite(first) || now < first || !Number.isSafeInteger(weeks) || weeks < 1) return null;
  return seasonOf(Math.floor((now - first) / weekMs(weeks)) + 1, now, first, weeks);
}

/** How long the stretch before RXN's season can run: a hundred years — no end a person meets, and every day still a day. */
const STRETCH_MS = 100 * 365 * DAY_MS;

/**
 * The arena before RXN's season opens: one stretch from the agent market's first week (`ARENA_FIRST`) to now — every run
 * counted from the first one, nothing reset on a date nobody named. Its number is 0: no page says it as a season.
 */
export function sinceLaunch(now: number): Season {
  const from = ARENA_FIRST;
  const through = Math.max(from, now);
  const days = Math.round(STRETCH_MS / DAY_MS);
  return { n: 0, from, to: from + STRETCH_MS, through, day: Math.floor((through - from) / DAY_MS) + 1, days, ended: false };
}

/** The first moment of each of the season's days so far — the last one is today's, while it runs. */
export function seasonDays(season: Season): readonly number[] {
  const out: number[] = [];
  for (let at = season.from; at < season.through && out.length < season.days; at += DAY_MS) out.push(at);
  return out;
}

/** A moment's day, `YYYY-MM-DD` (UTC). */
export const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/* --------------------------------------------------------------- table -- */

/**
 * What an agent's runs did on one UTC day, in whole micro-USDC — as the ledger counts a window (`agentLines`):
 * `highMicro`, `lowMicro` and `drawdownMicro` are the day's run of its net PnL from zero, fill by fill.
 */
export type ArenaDay = Readonly<{
  day: string;
  fills: number;
  closes: number;
  netMicro: number;
  feesMicro: number;
  fundingMicro: number;
  highMicro: number;
  lowMicro: number;
  drawdownMicro: number;
  /** The loss limits of the runs at work that day, summed. */
  budgetMicro: number;
  stops: number;
  liquidations: number;
  /** Its own orders that filled (by `oid`), distinct. */
  orders: number;
}>;

/**
 * An hour of an agent on one account, as the arena keeps it (totals, never the fills): what filled and was paid,
 * and the run of its net within the hour from where the hour began — its top (≥ 0) and bottom (≤ 0).
 */
export type ArenaHour = Readonly<{
  at: number;
  fills: number;
  closes: number;
  orders: number;
  netMicro: number;
  feesMicro: number;
  fundingMicro: number;
  highMicro: number;
  lowMicro: number;
  stops: number;
  liquidations: number;
}>;

/**
 * An agent's days from its hours on every account (several entries an hour — one an account) and the budget at work
 * each day. Within an hour the accounts' tops and bottoms add up — as if they came at once, the worse case — and from
 * hour to hour the net runs on: the day's top, bottom and deepest fall at that grain.
 */
export function daysOf(hours: readonly ArenaHour[], budgets: ReadonlyMap<string, number>, dayStarts: readonly number[]): readonly ArenaDay[] {
  const byHour = new Map<number, ArenaHour[]>();
  for (const h of hours) if (Number.isFinite(h.at)) byHour.set(h.at, [...(byHour.get(h.at) ?? []), h]);
  const out: ArenaDay[] = [];
  for (const from of dayStarts) {
    const day = dayOf(from);
    const own = [...byHour.keys()].filter((at) => at >= from && at < from + DAY_MS).sort((a, b) => a - b);
    let net = 0;
    let high = 0;
    let low = 0;
    let peak = 0;
    let drawdown = 0;
    const sum = { fills: 0, closes: 0, orders: 0, fees: 0, funding: 0, stops: 0, liquidations: 0 };
    for (const at of own) {
      const hs = byHour.get(at)!;
      const h = (k: keyof ArenaHour) => hs.reduce((s, x) => s + (x[k] as number), 0);
      const top = net + Math.max(0, h("highMicro"));
      const bottom = net + Math.min(0, h("lowMicro"));
      drawdown = Math.max(drawdown, peak - bottom);
      peak = Math.max(peak, top);
      high = Math.max(high, top);
      low = Math.min(low, bottom);
      net += h("netMicro");
      high = Math.max(high, net);
      low = Math.min(low, net);
      drawdown = Math.max(drawdown, peak - net);
      peak = Math.max(peak, net);
      sum.fills += h("fills");
      sum.closes += h("closes");
      sum.orders += h("orders");
      sum.fees += h("feesMicro");
      sum.funding += h("fundingMicro");
      sum.stops += h("stops");
      sum.liquidations += h("liquidations");
    }
    const budget = budgets.get(day) ?? 0;
    if (!own.length && budget <= 0) continue;
    out.push({ day, fills: sum.fills, closes: sum.closes, orders: sum.orders, netMicro: net, feesMicro: sum.fees, fundingMicro: sum.funding, highMicro: high, lowMicro: low, drawdownMicro: drawdown, budgetMicro: budget, stops: sum.stops, liquidations: sum.liquidations });
  }
  return out;
}

/** An agent in a league, with its days of the season. */
export type ArenaEntry = Readonly<{
  agent: string;
  league: League;
  /** Run accounts at work in the season, and of them the ones not read whole: what was read of them still counts. */
  accounts: number;
  unread: number;
  days: readonly ArenaDay[];
  /** What its open parts are worth now against their own entries (micro-USDC, signed), and how many have no price. */
  openMicro?: number;
  unvalued?: number;
  /** The most a run of it held, in times that run's budget; null — none held anything. */
  exposure?: number | null;
  /** Accounts that ran it and filled. */
  runners?: number;
  /** Accounts left out: its creator's own, and the ones the rules against farming flagged or linked to its creator. */
  left?: number;
}>;

/** How the row was checked: every run account read, some not, or nothing to read (no run at work, or no source). */
export type ArenaProof = "read" | "partial" | "none";
/** Ranked; short of a floor; held more than the arena's ceiling. */
export type ArenaStanding = "ranked" | "new" | "over";
/** Which floor or ceiling keeps it out of the ranking. */
export type ArenaWhy = "orders" | "runners" | "budget" | "exposure" | null;

export type ArenaRow = Readonly<{
  agent: string;
  league: League;
  /** Its place among the ranked, from 1; null when not ranked. */
  place: number | null;
  standing: ArenaStanding;
  why: ArenaWhy;
  proof: ArenaProof;
  fills: number;
  closes: number;
  orders: number;
  /** Days with a budget at work, and days with a fill. */
  daysAtWork: number;
  daysTraded: number;
  netMicro: number;
  feesMicro: number;
  fundingMicro: number;
  /** The average budget at work over those days. */
  budgetMicro: number;
  /** Net over the budget at work, in basis points; null with no budget. */
  returnBps: number | null;
  /** The deepest fall of the net from a top, fill by fill across the days: zero or more; and on the budget. */
  drawdownMicro: number;
  drawdownBps: number | null;
  /** Fills a day at work; null with no day at work. */
  fillsPerDay: number | null;
  /** Fees over the result before them (net + fees), in basis points; null when there is no result before fees. */
  feeShareBps: number | null;
  /** The mean daily return on the budget over the spread of the losing days (at least `ARENA.downsideFloor`); null with no day at work. */
  sortino: number | null;
  stops: number;
  liquidations: number;
  accounts: number;
  unread: number;
  /** Of `netMicro`, what its open parts are worth now; and the open parts with no price. */
  openMicro: number;
  unvalued: number;
  exposure: number | null;
  runners: number;
  left: number;
}>;

const finiteDay = (d: ArenaDay): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(d.day) &&
  [d.fills, d.closes, d.orders, d.netMicro, d.feesMicro, d.fundingMicro, d.highMicro, d.lowMicro, d.drawdownMicro, d.budgetMicro, d.stops, d.liquidations].every((v) => Number.isFinite(v)) &&
  d.fills >= 0 &&
  d.budgetMicro >= 0;

/** One agent's row: its days added up — the fall carried from day to day, each day's run starting where the last one ended. */
export function rowOf(entry: ArenaEntry): ArenaRow {
  const days = entry.days.filter(finiteDay).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  let net = 0;
  let peak = 0;
  let drawdown = 0;
  let fills = 0;
  let closes = 0;
  let orders = 0;
  let fees = 0;
  let funding = 0;
  let stops = 0;
  let liquidations = 0;
  let budget = 0;
  let daysAtWork = 0;
  let daysTraded = 0;
  const returns: number[] = [];
  for (const d of days) {
    drawdown = Math.max(drawdown, d.drawdownMicro, peak - (net + d.lowMicro));
    peak = Math.max(peak, net + d.highMicro);
    net += d.netMicro;
    fills += d.fills;
    closes += d.closes;
    orders += d.orders;
    fees += d.feesMicro;
    funding += d.fundingMicro;
    stops += d.stops;
    liquidations += d.liquidations;
    if (d.fills > 0) daysTraded += 1;
    if (d.budgetMicro > 0) {
      budget += d.budgetMicro;
      daysAtWork += 1;
      returns.push(d.netMicro / d.budgetMicro);
    }
  }
  // What it still holds, at the price now: in its result, and in its deepest fall.
  const open = Number.isFinite(entry.openMicro) ? Math.round(entry.openMicro!) : 0;
  if (open !== 0) {
    net += open;
    drawdown = Math.max(drawdown, peak - net);
    if (returns.length) returns[returns.length - 1] += open / Math.max(1, days.filter((d) => d.budgetMicro > 0).at(-1)!.budgetMicro);
  }
  const average = daysAtWork > 0 ? budget / daysAtWork : 0;
  const onBudget = (micro: number) => (average > 0 ? Math.round((micro / average) * 10_000) : null);
  const before = net + fees;
  const unvalued = Math.max(0, entry.unvalued ?? 0);
  const proof: ArenaProof = entry.accounts <= 0 ? "none" : entry.unread > 0 || unvalued > 0 ? "partial" : "read";
  const exposure = entry.exposure ?? null;
  const runners = Math.max(0, entry.runners ?? 0);
  const why: ArenaWhy =
    exposure !== null && !(exposure <= ARENA.maxExposure)
      ? "exposure"
      : orders < ARENA.minOrders
        ? "orders"
        : entry.league === "live" && runners < ARENA.minRunners
          ? "runners"
          : average < ARENA.minBudgetUsd * 1_000_000
            ? "budget"
            : null;
  const standing: ArenaStanding = why === "exposure" ? "over" : why ? "new" : "ranked";
  return {
    agent: entry.agent,
    league: entry.league,
    place: null,
    standing,
    why,
    proof,
    fills,
    closes,
    orders,
    daysAtWork,
    daysTraded,
    netMicro: net,
    feesMicro: fees,
    fundingMicro: funding,
    budgetMicro: Math.round(average),
    returnBps: onBudget(net),
    drawdownMicro: drawdown,
    drawdownBps: onBudget(drawdown),
    fillsPerDay: daysAtWork > 0 ? fills / daysAtWork : null,
    feeShareBps: before !== 0 ? Math.round((fees / Math.abs(before)) * 10_000) : fees > 0 ? null : 0,
    sortino: sortinoOf(returns),
    stops,
    liquidations,
    accounts: Math.max(0, entry.accounts),
    unread: Math.max(0, Math.min(entry.unread, entry.accounts)),
    openMicro: open,
    unvalued,
    exposure,
    runners,
    left: Math.max(0, entry.left ?? 0),
  };
}

/** Sortino of daily returns: their mean over the downside deviation (returns under 0, over all days), never under the floor. */
export function sortinoOf(returns: readonly number[]): number | null {
  const kept = returns.filter((r) => Number.isFinite(r));
  if (!kept.length) return null;
  const mean = kept.reduce((s, r) => s + r, 0) / kept.length;
  const downside = Math.sqrt(kept.reduce((s, r) => s + Math.min(r, 0) ** 2, 0) / kept.length);
  return mean / Math.max(downside, ARENA.downsideFloor);
}

const STANDING_ORDER: Readonly<Record<ArenaStanding, number>> = { ranked: 0, new: 1, over: 2 };
const desc = (a: number | null, b: number | null) => (b ?? -Infinity) - (a ?? -Infinity);

/**
 * One league's table: the ranked first — by result on the budget, then net PnL, then Sortino, losses with the rest —
 * then the ones too new to rank by fills, then the ones over the leverage ceiling. Entries of another league are refused:
 * the leagues are never mixed.
 */
export function arenaTable(league: League, entries: readonly ArenaEntry[]): readonly ArenaRow[] {
  if (!LEAGUES.includes(league)) throw new Error(`arena: no league «${String(league)}»`);
  const stranger = entries.find((e) => e.league !== league);
  if (stranger) throw new Error(`arena: the ${league} table takes no ${stranger.league} entry («${stranger.agent}»): the leagues are never mixed`);
  const seen = new Set<string>();
  for (const e of entries) {
    if (seen.has(e.agent)) throw new Error(`arena: «${e.agent}» twice in the ${league} table`);
    seen.add(e.agent);
  }
  const rows = entries.map(rowOf).sort((a, b) => {
    const k = STANDING_ORDER[a.standing] - STANDING_ORDER[b.standing];
    if (k) return k;
    if (a.standing === "ranked") return desc(a.returnBps, b.returnBps) || b.netMicro - a.netMicro || desc(a.sortino, b.sortino) || (a.agent < b.agent ? -1 : 1);
    return b.orders - a.orders || b.fills - a.fills || b.netMicro - a.netMicro || (a.agent < b.agent ? -1 : 1);
  });
  let place = 0;
  return rows.map((r) => (r.standing === "ranked" ? { ...r, place: (place += 1) } : r));
}

/** The ranked rows' split: how many are up and how many down, and the leader, if any. */
export function tableSummary(rows: readonly ArenaRow[]): Readonly<{ ranked: number; up: number; down: number; leader: string | null }> {
  const ranked = rows.filter((r) => r.standing === "ranked");
  return {
    ranked: ranked.length,
    up: ranked.filter((r) => (r.returnBps ?? 0) >= 0).length,
    down: ranked.filter((r) => (r.returnBps ?? 0) < 0).length,
    leader: ranked[0]?.agent ?? null,
  };
}

/* ---------------------------------------------------------------- feed -- */

/**
 * A fill the ledger counted for an agent: one of its own orders (`close: false`, all of it) or a fill without its tag that
 * closed its part of a position (`close: true`, in `share` of it — a close by hand, a stop, the Guard, a liquidation).
 */
export type FeedFill = Readonly<{
  agent: string;
  /** The account, only to tell its orders apart: no line of the feed names it. */
  account: string;
  /** The order the fill belongs to: its `oid`, or the market and moment when Hyperliquid gave none. */
  order: string;
  at: number;
  coin: string;
  side: "B" | "A";
  sz: number;
  px: number;
  /** The account's position on the market before the fill, signed, in coins; null when Hyperliquid did not say. */
  start: number | null;
  /** The PnL of what it closed of the agent's own part, from its own entry, and the fees in its share: micro-USDC. */
  pnlMicro: number;
  feeMicro: number;
  /** The agent's share of the fill. */
  share: number;
  close: boolean;
  /** A protective exit's: the Guard, or a TP or SL leg. */
  protective: "guard" | "exit" | null;
  liquidation: boolean;
}>;

export type FeedAction = "open" | "add" | "reduce" | "close" | "flip" | "stop" | "take" | "liquidation";

export type FeedEvent = Readonly<{
  agent: string;
  at: number;
  coin: string;
  action: FeedAction;
  /** The side of the position the line is about: the one opened or added to, or the one reduced or closed. */
  long: boolean;
  /** What the order traded, in the agent's share, micro-USDC. */
  notionalMicro: number;
  /** For a line that closed or cut a position: its closed PnL less the fees, in the agent's share; null otherwise. */
  pnlMicro: number | null;
  fills: number;
  /** Accounts that took the same step in the same minute: one line. */
  runs: number;
}>;

const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0);
const tiny = (q: number, of: number) => Math.abs(q) <= 1e-9 * Math.max(1, Math.abs(of));

/** What an order did to the position, from the position before it and what it traded (bought above zero). */
export function actionOf(o: Readonly<{ start: number | null; delta: number; close: boolean; protective: "guard" | "exit" | null; liquidation: boolean; closedPnlMicro: number }>): Readonly<{ action: FeedAction; long: boolean }> {
  const before = o.start ?? 0;
  const after = before + o.delta;
  const was = sign(before) || -sign(o.delta);
  if (o.liquidation) return { action: "liquidation", long: was > 0 };
  if (o.protective === "guard" || (o.protective === "exit" && o.closedPnlMicro < 0)) return { action: "stop", long: was > 0 };
  if (o.protective === "exit") return { action: "take", long: was > 0 };
  if (o.close) return { action: tiny(after, before) || sign(after) !== sign(before) ? "close" : "reduce", long: was > 0 };
  if (o.start === null || tiny(before, o.delta)) return { action: "open", long: o.delta > 0 };
  if (sign(o.delta) === sign(before)) return { action: "add", long: before > 0 };
  if (tiny(after, before)) return { action: "close", long: before > 0 };
  if (sign(after) === sign(before)) return { action: "reduce", long: before > 0 };
  return { action: "flip", long: after > 0 };
}

const CLOSING: ReadonlySet<FeedAction> = new Set(["reduce", "close", "flip", "stop", "take", "liquidation"]);

/**
 * The feed: each order one line — its fills summed, its action from the position before its first fill — then the same
 * step of one agent on one market in one minute, across the accounts that ran it, one line; newest first.
 */
export function feedOf(fills: readonly FeedFill[], size: number = ARENA.feedSize): readonly FeedEvent[] {
  const orders = new Map<string, FeedFill[]>();
  for (const f of fills) {
    if (!(f.sz > 0) || !(f.px > 0) || !Number.isFinite(f.at) || !(f.share > 0) || (f.side !== "B" && f.side !== "A")) continue;
    const key = `${f.agent}|${f.account.toLowerCase()}|${f.order}|${f.close ? "c" : "o"}`;
    orders.set(key, [...(orders.get(key) ?? []), f]);
  }
  const events: FeedEvent[] = [];
  for (const group of orders.values()) {
    group.sort((a, b) => a.at - b.at);
    const first = group[0];
    const delta = group.reduce((s, f) => s + (f.side === "B" ? f.sz : -f.sz), 0);
    const closedPnl = group.reduce((s, f) => s + f.pnlMicro, 0);
    const fees = group.reduce((s, f) => s + f.feeMicro, 0);
    const { action, long } = actionOf({
      start: first.start,
      delta,
      close: first.close,
      protective: group.find((f) => f.protective)?.protective ?? null,
      liquidation: group.some((f) => f.liquidation),
      closedPnlMicro: closedPnl,
    });
    events.push({
      agent: first.agent,
      at: group[group.length - 1].at,
      coin: first.coin,
      action,
      long,
      notionalMicro: Math.round(group.reduce((s, f) => s + f.px * f.sz * f.share * 1_000_000, 0)),
      pnlMicro: CLOSING.has(action) ? Math.round(closedPnl - fees) : null,
      fills: group.length,
      runs: 1,
    });
  }
  const steps = new Map<string, FeedEvent>();
  for (const e of events) {
    const key = `${e.agent}|${e.coin}|${e.action}|${e.long}|${Math.floor(e.at / 60_000)}`;
    const had = steps.get(key);
    steps.set(
      key,
      had
        ? { ...had, at: Math.max(had.at, e.at), notionalMicro: had.notionalMicro + e.notionalMicro, pnlMicro: had.pnlMicro === null || e.pnlMicro === null ? null : had.pnlMicro + e.pnlMicro, fills: had.fills + e.fills, runs: had.runs + 1 }
        : e,
    );
  }
  return [...steps.values()].sort((a, b) => b.at - a.at || (a.agent < b.agent ? -1 : a.agent > b.agent ? 1 : a.coin < b.coin ? -1 : 1)).slice(0, Math.max(0, size));
}
