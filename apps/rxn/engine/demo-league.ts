/**
 * The Demo league: RXN's own agents on paper, replayed on Hyperliquid's own candles and funding by the
 * very bots Demo, the shadow and the autopilot run (`bots/trend.ts`, `bots/dca.ts`, the grid's arithmetic) — under the
 * professional's rules of `agent-pro.ts`: it trades with the market's regime and never puts in more than its budget; a
 * trend agent's trade risks 0.5–1 % of the budget, a DCA sells everything at one stop line 10 % under its average price
 * (one exit of ~10 % of what it bought, which is at most its budget), and one side of a grid on one market loses at most
 * 3 % of the budget — through the test on history (`backtest.ts`), with every fee Hyperliquid and RXN would take and the
 * slippage of every order that takes liquidity.
 *
 * It is a **replay**, and every page says so («Demo · replay»): no executor runs on a server, so nothing here is a fill
 * that happened. The league **starts on the day its rules were restarted and never moves** (`DEMO_LEAGUE.start`): the
 * rules were chosen on history before the old league began, so every candle the record counts came after them.
 * Each agent starts on that day with its own budget and stands where its rules leave it at the last hour that closed. Read
 * again within the hour, the board is the same for everyone; read an hour later, it only grows — what it said of the past
 * stands, a stop stays a stop and an agent that withdrew stays withdrawn. What it says:
 *
 * - **The result** — net after every fee and the funding, over the agent's budget (the most it may lose, its mandate's
 *   loss limit): never a rate a year. Losses stand as plainly as gains.
 * - **Just holding** — the same budget in the same coins from the same start (`agent-score.ts` `holdOf`), beside it.
 * - **The drawdown** — the deepest fall of that net from a high, marked at every candle's close, on all its markets at once.
 * - **The drawdown ceiling** — the first close with the net that far under its high ends the replay there, everything
 *   closed at that close, and the agent withdraws itself (`ended: "CEILING"`). The loss limit, minus the budget, likewise.
 * - **Every order** — opened, added, cut, closed, turned, a stop — with what it traded and, for a close, its result after
 *   both fees; newest first.
 *
 * The table orders by the result for the risk taken (`agent-score.ts` `scoreOf`), then the result. Nothing here reaches
 * the Live table, points or a creator's share: a replay is not a fill.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { backtest, DEFAULT_COSTS, FRAME_MS, type Bar, type BotFrame, type FundingRow, type SimBot, type SimFill } from "./backtest.ts";
import { dcaDefaults, dcaSimBot, type DcaParams } from "./bots/dca.ts";
import { trendNotional, trendSimBot, type TrendMode, type TrendParams } from "./bots/trend.ts";
import type { FeedAction } from "./arena.ts";
import { regimeDcaSimBot, regimeTrendSimBot, type NeutralGridRule } from "./agent-pro.ts";
import { ceilingAt, drawdownOf, holdOf, scoreOf, wholeDays } from "./agent-score.ts";
import { regimeDays, type RegimeRule } from "./regime.ts";

export const DEMO_LEAGUE = {
  /**
   * The league's start: 13 Nov 2026, 00:00 UTC — the first whole day after its agents' rules were restarted (rules
   * fixed 12 Nov on history before 12 Oct). It never moves: the record only grows.
   */
  start: Date.UTC(2026, 10, 13),
  /** The old league's start (12 Oct 2026), which the rules were chosen before. */
  before: Date.UTC(2026, 9, 12),
  /**
   * The most candles Hyperliquid itself gives of a market: its last 5 000. The league keeps its own history from its start
   * on (`lib/agents/league-history.ts`), so a replay reads what was kept first and Hyperliquid only for what was not; a
   * warm-up candle neither kept nor still given makes the replay unavailable (`replayAgent` gives none) — never the past
   * counted again from a later start.
   */
  candles: 5_000,
  /** The paper account each agent trades on: a Demo account's own balance. Its budget, not this, is what it may lose. */
  accountUsd: 10_000,
  /** Orders kept, newest first. */
  orders: 40,
  /** Points of a curve on a card, and on an agent's page. */
  spark: 48,
  curve: 160,
} as const;

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** The league's start at `now`: its one start, whatever the time — the record goes forward from it and never restarts. */
export const leagueStart = (_now?: number): number => DEMO_LEAGUE.start;

/** The hour a replay goes to: the last one that closed by `now`. Everyone who reads within it sees the same board. */
export const leagueHour = (now: number): number => Math.floor(now / HOUR_MS) * HOUR_MS;

/** One market an agent trades, with Hyperliquid's lot. */
export type DemoMarket = Readonly<{ coin: string; szDecimals: number }>;

/** The old league's trend rules: the engine's Trend, `riskShare` of the budget at risk a trade, split over its markets. */
export type DemoTrend = Readonly<{ kind: "trend"; frame: BotFrame; mode: TrendMode; lookback: number; atrStop: number; riskShare: number; leverage: number }>;
/** The old league's DCA rules: the engine's DCA at 1×, its cap and stop line from the price it starts at. */
export type DemoDca = Readonly<{ kind: "dca"; frame: BotFrame; amountUsd: number; everyHours: number; buys: number; capShare: number; stopShare: number }>;
/**
 * A professional's trend (`agent-pro.ts`): the engine's Trend with the regime — `riskShare` of the budget at risk
 * on each trade (0.5–1 %), on each market alike.
 */
export type DemoProTrend = Readonly<{ kind: "proTrend"; frame: BotFrame; mode: TrendMode; lookback: number; atrStop: number; riskShare: number; leverage: number; regime: RegimeRule }>;
/** A professional's DCA: `buys` of `amountUsd` within the budget, only while the trend is up, one stop line `stopShare` under its average. */
export type DemoProDca = Readonly<{ kind: "proDca"; frame: BotFrame; amountUsd: number; everyHours: number; buys: number; stopShare: number; regime: RegimeRule }>;
/** A neutral grid: armed only in a range, each side's worst case within `riskShare` of the budget a trade. */
export type DemoGrid = Readonly<{ kind: "grid"; frame: BotFrame; riskShare: number; grid: NeutralGridRule; regime: RegimeRule }>;
export type DemoBot = DemoTrend | DemoDca | DemoProTrend | DemoProDca | DemoGrid;

/**
 * `ceilingShare` — the deepest fall from its high, as a share of the budget, it withdraws itself at (none: only the loss
 * limit); `lossUsd` — its loss limit, the most it may lose (unsaid: its budget); `maxNotionalUsd` — the most a trend may
 * hold across its markets (unsaid: the mandate's `notionalPerLoss` times its budget). A week of Versus (`versus.ts`) says
 * all three: one mandate for every entrant.
 */
export type DemoAgent = Readonly<{ id: string; markets: readonly DemoMarket[]; budgetUsd: number; bot: DemoBot; ceilingShare?: number; lossUsd?: number; maxNotionalUsd?: number }>;

/** Bots the engine does not build itself — a grid, whose arithmetic is the trading code's (`lib/trading/algo/grid.ts`). */
export type DemoMakers = Readonly<{ grid?: (agent: DemoAgent & { bot: DemoGrid }, market: DemoMarket, accountUsd: number) => SimBot }>;

/** A market's history as Hyperliquid gave it: candles of the agent's frame (warm-up before the start included), and hourly funding. */
export type DemoHistory = Readonly<{ bars: readonly Bar[]; funding: readonly FundingRow[] }>;

export type DemoOrder = Readonly<{
  at: number;
  coin: string;
  action: FeedAction;
  /** The side of the position the line is about: opened or added to, or cut or closed. */
  long: boolean;
  /** What it traded, in dollars at its price. */
  notionalUsd: number;
  price: number;
  /** For a line that cut or closed a position: its result after the fees of both sides; null otherwise. */
  pnlUsd: number | null;
  /** What this fill paid in fees, Hyperliquid's and RXN's. */
  feeUsd: number;
}>;

/** What it still holds at the end: `entry` — the average price of all it holds (the test on history's own), `pnlUsd` — the price's move on it since. */
export type DemoOpen = Readonly<{ coin: string; long: boolean; size: number; entry: number; price: number; pnlUsd: number }>;

export type DemoReplay = Readonly<{
  agent: string;
  budgetUsd: number;
  from: number;
  /** The close of the last candle read: how far the replay goes. */
  through: number;
  netUsd: number;
  /** Net over the budget, in basis points. */
  returnBps: number;
  drawdownUsd: number;
  drawdownBps: number;
  feesUsd: number;
  /** Above zero — received. */
  fundingUsd: number;
  orders: number;
  /** Closes (a trend's exits, a grid's pairs, a DCA's stop), and of them those that made more than their fees, and those that did not. */
  trades: number;
  wins: number;
  losses: number;
  lastOrderAt: number | null;
  /** «CEILING» once it fell its drawdown ceiling, «LOSS_LIMIT» once the budget was lost; the bot's own end («DONE», «STOP_LINE»); null while it runs. */
  ended: string | null;
  /** When it ended — its ceiling, its loss limit, its stop line — or null. */
  endedAt: number | null;
  /** Just holding the same coins with the same budget from the same start (`agent-score.ts` `holdOf`): its net and fall. */
  hold: Readonly<{ netUsd: number; returnBps: number; drawdownUsd: number; drawdownBps: number }> | null;
  /** Holding's net at each of the curve's points: [time, dollars]. */
  holdCurve: readonly (readonly [number, number])[];
  /** The result for the risk taken (`agent-score.ts` `scoreOf`), or null under a week of record. */
  score: number | null;
  /** Whole days of record. */
  days: number;
  open: readonly DemoOpen[];
  /** Net, marked at each candle's close from the start: [time, dollars]. */
  curve: readonly (readonly [number, number])[];
  /** Every order, newest first, at most `DEMO_LEAGUE.orders` (or what the replay was asked to keep). */
  recent: readonly DemoOrder[];
}>;

/** What one taker fill pays, as a fraction: Hyperliquid's and RXN's. */
const TAKER = DEFAULT_COSTS.hyperliquidTaker + DEFAULT_COSTS.rxnTaker;

/** One-hour candles as candles of a longer frame, each starting on the frame's own boundary (UTC). */
export function resample(bars: readonly Bar[], frameMs: number): Bar[] {
  const out: Bar[] = [];
  for (const b of [...bars].sort((x, y) => x.t - y.t)) {
    const t = Math.floor(b.t / frameMs) * frameMs;
    const last = out.at(-1);
    if (last && last.t === t) out[out.length - 1] = { t, o: last.o, h: Math.max(last.h, b.h), l: Math.min(last.l, b.l), c: b.c };
    else out.push({ t, o: b.o, h: b.h, l: b.l, c: b.c });
  }
  return out;
}

/** Keeps `n` points of a curve, the first and the last always among them. */
export function thin<T>(points: readonly T[], n: number): readonly T[] {
  if (points.length <= n || n < 2) return points;
  const out: T[] = [];
  for (let i = 0; i < n; i += 1) out.push(points[Math.round((i * (points.length - 1)) / (n - 1))]!);
  return out;
}

/** The candles of its own frame a replay reads before its start: the bot's warm-up and the regime's whole days, with room. */
export function warmupBars(bot: DemoBot): number {
  const perDay = DAY_MS / FRAME_MS[bot.frame];
  const own = bot.kind === "trend" || bot.kind === "proTrend" ? (Math.max(bot.lookback, 14) + 4) * 2 : 4;
  return bot.kind === "trend" || bot.kind === "dca" ? own : Math.max(own, Math.ceil((regimeDays(bot.regime) + 2) * perDay));
}

type Ledger = { entry: number | null; coins: number; openFees: number };

/** What a market's run holds after its last fill: the average entry the test on history keeps (`ctx.entry`). */
type Held = { entry: number | null };

/**
 * A bot as the league runs it: idle before the start (its warm-up only feeds its history), and every fill written down
 * as an order line. The loss limit is read on the summed curve of all its markets (`replayAgent`).
 */
function league(inner: SimBot, market: DemoMarket, from: number, orders: DemoOrder[], held: Held): SimBot {
  const book: Ledger = { entry: null, coins: 0, openFees: 0 };
  return {
    onBar(ctx) {
      if (ctx.t < from) return;
      inner.onBar(ctx);
    },
    onFill(fill: SimFill, ctx) {
      const signed = fill.side === "buy" ? fill.size : -fill.size;
      const after = ctx.position;
      const before = after - signed;
      const tiny = (q: number) => Math.abs(q) <= 1e-12;
      let action: FeedAction;
      let pnl: number | null = null;
      if (tiny(before) || (book.entry === null && book.coins === 0)) {
        action = "open";
        book.entry = fill.price;
        book.coins = Math.abs(signed);
        book.openFees = fill.fee;
      } else if (Math.sign(signed) === Math.sign(before)) {
        action = "add";
        const coins = book.coins + Math.abs(signed);
        book.entry = ((book.entry ?? fill.price) * book.coins + fill.price * Math.abs(signed)) / coins;
        book.coins = coins;
        book.openFees += fill.fee;
      } else {
        const closed = Math.min(Math.abs(signed), Math.abs(before));
        const share = book.coins > 0 ? Math.min(1, closed / book.coins) : 1;
        const dir = before > 0 ? 1 : -1;
        pnl = ((fill.price - (book.entry ?? fill.price)) * closed * dir) - fill.fee * (closed / Math.abs(signed)) - book.openFees * share;
        book.openFees -= book.openFees * share;
        book.coins -= closed;
        const flipped = !tiny(after) && Math.sign(after) !== Math.sign(before);
        action = fill.reason === "stop" || fill.reason === "gap" || fill.reason === "STOP_LINE" || fill.reason === "LOSS_LIMIT" ? "stop" : flipped ? "flip" : tiny(after) ? "close" : "reduce";
        if (tiny(after) || flipped) {
          book.entry = flipped ? fill.price : null;
          book.coins = flipped ? Math.abs(after) : 0;
          book.openFees = 0;
        }
      }
      orders.push({ at: fill.t, coin: market.coin, action, long: action === "open" || action === "add" ? signed > 0 : before > 0, notionalUsd: fill.price * fill.size, price: fill.price, pnlUsd: pnl, feeUsd: fill.fee });
      held.entry = ctx.entry;
      inner.onFill(fill, ctx);
    },
  };
}

/** The bot an agent's rules make on one market, the price it starts at known; null for a grid with no maker given. */
function botOf(agent: DemoAgent, market: DemoMarket, start: number, makers: DemoMakers): SimBot | null {
  const b = agent.bot;
  const account = DEMO_LEAGUE.accountUsd / agent.markets.length;
  if (b.kind === "trend" || b.kind === "proTrend") {
    const p: TrendParams = {
      coin: market.coin,
      szDecimals: market.szDecimals,
      frame: b.frame,
      mode: b.mode,
      lookback: b.lookback,
      atrStop: b.atrStop,
      trail: true,
      sides: "both",
      // The old league split one share over its markets; a professional's is each trade's own.
      riskPerTradeUsd: b.kind === "trend" ? (agent.budgetUsd * b.riskShare) / agent.markets.length : agent.budgetUsd * b.riskShare,
      leverage: b.leverage,
      maxNotionalUsd: (agent.maxNotionalUsd ?? trendNotional(agent.budgetUsd)) / agent.markets.length,
      takerRate: TAKER,
    };
    return b.kind === "trend" ? trendSimBot(p, account) : regimeTrendSimBot(p, b.regime, FRAME_MS[b.frame], account);
  }
  if (b.kind === "grid") return makers.grid ? makers.grid(agent as DemoAgent & { bot: DemoGrid }, market, account) : null;
  const d = dcaDefaults(start, market.szDecimals);
  const p: DcaParams = {
    coin: market.coin,
    szDecimals: market.szDecimals,
    amountUsd: b.amountUsd,
    everyHours: b.everyHours,
    buys: b.buys,
    dipSteps: 0,
    dipShare: 0.05,
    dipMultiplier: 1,
    // A professional's DCA has no cap: the regime says when to buy. Its stop line comes with its first buy, under its average, and follows it up (`regimeDcaSimBot`).
    priceCap: b.kind === "dca" ? Number((start * (1 + b.capShare)).toPrecision(5)) || d.priceCap : Number((start * 100).toPrecision(5)),
    stopLine: Number((start * (1 - b.stopShare)).toPrecision(5)) || d.stopLine,
  };
  return b.kind === "dca" ? dcaSimBot(p) : regimeDcaSimBot(p, b.regime, FRAME_MS[b.frame], b.stopShare, agent.budgetUsd);
}

/**
 * One agent's replay from the league's start (`leagueStart`) to the last hour that closed by `now`: only candles that
 * closed by then, each market by itself, its net at each close added across them, the drawdown read from that sum.
 * `history` — each of its markets' candles and funding; `start` — the league's start; `makers` — the bots the engine does
 * not build (a grid); `keep` — how many of its orders it keeps, newest first (a week of Versus keeps them all).
 *
 * None — unavailable: a market of its with no candles, or one whose candles no longer reach back to the replay's warm-up
 * (`from − warmupBars × step`): neither kept in the league's own history nor still given by Hyperliquid, which gives its
 * last `DEMO_LEAGUE.candles` only. A replay from a later first candle would count the same past again on other indicators
 * — a stop could move, a withdrawn agent come back — and one on its other markets alone would be another agent's record,
 * so there is none.
 */
export function replayAgent(agent: DemoAgent, history: Readonly<Record<string, DemoHistory>>, now: number, start: number = leagueStart(now), makers: DemoMakers = {}, keep: number = DEMO_LEAGUE.orders): DemoReplay | null {
  const step = FRAME_MS[agent.bot.frame];
  const from = Math.floor(start / step) * step;
  const hour = leagueHour(now);
  const orders: DemoOrder[] = [];
  const marks = new Map<number, number>();
  const open: DemoOpen[] = [];
  const held: Record<string, readonly Bar[]> = {};
  let fees = 0;
  let funding = 0;
  let ended: string | null = null;
  // When the bot said it ended — the first market's to end, as `ended` is — so a stop's day never moves with the hour read.
  let botEndedAt: number | null = null;
  let through = from;
  // The first candle its warm-up reads: every market's history must reach back to it.
  const warm = from - warmupBars(agent.bot) * step;
  const markets = agent.markets;
  if (!markets.length || markets.some((m) => !history[m.coin]?.bars.some((b) => b.t <= warm))) return null;
  for (const market of markets) {
    const h = history[market.coin]!;
    // Only candles that closed by the hour: one still open would move with every read.
    const bars = [...h.bars].filter((b) => b.t >= warm && b.t + step <= hour).sort((a, b) => a.t - b.t);
    const first = bars.find((b) => b.t >= from);
    if (!first) continue;
    held[market.coin] = bars;
    const bot = botOf(agent, market, first.o, makers);
    if (!bot) continue;
    const mine: DemoOrder[] = [];
    const entry: Held = { entry: null };
    const run = league(bot, market, from, mine, entry);
    const report = backtest({ bars, funding: h.funding.filter((r) => r.t >= from && r.t < hour), bot: run, step, from });
    orders.push(...mine);
    fees += report.fees.total;
    funding += report.funding;
    through = Math.max(through, report.to);
    if (ended === null && report.ended) {
      ended = report.ended;
      botEndedAt = report.endedAt;
    }
    for (const [t, value] of report.equity) if (t > from) marks.set(t, (marks.get(t) ?? 0) + value);
    if (Math.abs(report.endCoins) > 0) {
      // From the average price of all it holds — every buy of a DCA, every add of a trend — never its first order's.
      const at = entry.entry ?? report.endPrice;
      open.push({ coin: market.coin, long: report.endCoins > 0, size: Math.abs(report.endCoins), entry: at, price: report.endPrice, pnlUsd: (report.endPrice - at) * report.endCoins });
    }
  }
  const curve: (readonly [number, number])[] = [[from, 0], ...[...marks.entries()].sort((a, b) => a[0] - b[0])];
  // The loss limit, read as a run's mandate reads it, and the drawdown ceiling: the first close at either ends it there.
  const limit = curve.findIndex(([, v]) => v <= -(agent.lossUsd ?? agent.budgetUsd));
  const ceiling = agent.ceilingShare ? ceilingAt(curve, agent.budgetUsd * agent.ceilingShare) : -1;
  const cut = [limit, ceiling].filter((i) => i > 0).sort((a, b) => a - b)[0] ?? -1;
  const series = cut >= 0 ? curve.slice(0, cut + 1) : curve;
  let endedAt: number | null = null;
  if (cut >= 0) {
    ended = cut === limit ? "LOSS_LIMIT" : "CEILING";
    endedAt = series.at(-1)![0];
    orders.splice(0, orders.length, ...orders.filter((o) => o.at < endedAt!));
    open.splice(0, open.length);
  } else {
    // A DCA that made all its buys (DONE) and then fell to its stop line ended there: the stop is its end, not the last buy.
    const stops = orders.filter((o) => o.action === "stop");
    if (ended === "DONE" && (agent.bot.kind === "proDca" || agent.bot.kind === "dca") && stops.length) ended = "STOP_LINE";
    if (ended === "STOP_LINE") endedAt = stops.reduce<number | null>((t, o) => Math.max(t ?? 0, o.at), null) ?? botEndedAt;
  }
  const net = series.at(-1)![1];
  const drawdown = drawdownOf(series);
  const closes = orders.filter((o) => o.pnlUsd !== null);
  const sorted = orders.sort((a, b) => b.at - a.at || (a.coin < b.coin ? -1 : 1));
  const bps = (usd: number) => Math.round((usd / agent.budgetUsd) * 10_000);
  const end = cut >= 0 ? endedAt! : through;
  const hold = holdOf({ bars: held, frameMs: step, from, budgetUsd: agent.budgetUsd, takerRate: TAKER, marks: series.map(([t]) => t) });
  return {
    agent: agent.id,
    budgetUsd: agent.budgetUsd,
    from,
    through: end,
    netUsd: net,
    returnBps: bps(net),
    drawdownUsd: drawdown,
    drawdownBps: bps(drawdown),
    feesUsd: fees,
    fundingUsd: funding,
    orders: sorted.length,
    // Positions closed — a trend's exits, a grid's pairs, a DCA's stop: each with its result, the won and lost among them.
    trades: closes.length,
    wins: closes.filter((o) => o.pnlUsd! > 0).length,
    losses: closes.filter((o) => o.pnlUsd! <= 0).length,
    lastOrderAt: sorted[0]?.at ?? null,
    ended,
    endedAt,
    hold: hold ? { netUsd: hold.netUsd, returnBps: hold.returnBps, drawdownUsd: hold.drawdownUsd, drawdownBps: hold.drawdownBps } : null,
    holdCurve: hold?.curve ?? [],
    score: scoreOf(series, agent.budgetUsd),
    days: wholeDays(from, end),
    open,
    curve: series,
    recent: sorted.slice(0, keep),
  };
}

/** An agent that withdrew itself: it fell its drawdown ceiling, or lost its budget. */
export const withdrewItself = (r: Pick<DemoReplay, "ended">): boolean => r.ended === "CEILING" || r.ended === "LOSS_LIMIT";

/**
 * The league's table: those still trading first, then those that withdrew themselves; each by the result for the risk
 * taken (`score`, once there is a week of record), then by result on the budget, then net — losses with the rest.
 */
export function demoTable(replays: readonly (DemoReplay | null)[]): readonly DemoReplay[] {
  const desc = (a: number | null, b: number | null) => (b ?? -Infinity) - (a ?? -Infinity);
  return replays
    .filter((r): r is DemoReplay => r !== null)
    .sort((a, b) => Number(withdrewItself(a)) - Number(withdrewItself(b)) || desc(a.score, b.score) || b.returnBps - a.returnBps || b.netUsd - a.netUsd || (a.agent < b.agent ? -1 : 1));
}

/** Every agent's orders in one feed, newest first. */
export function demoFeed(replays: readonly DemoReplay[], size: number = 12): readonly (DemoOrder & Readonly<{ agent: string }>)[] {
  return replays
    .flatMap((r) => r.recent.map((o) => ({ ...o, agent: r.agent })))
    .sort((a, b) => b.at - a.at || (a.agent < b.agent ? -1 : 1))
    .slice(0, size);
}
