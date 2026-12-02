/**
 * The bots page's board — every bot that runs said the same way, whatever its kind: the money it holds, its
 * result now and over the last seven days, the shape of that result, how long it has run and the most it may lose by its
 * own rules; and the four tiles over all of them. With the new grid's own sums: the range «Auto» lays out around the
 * price from where the price has been, the lines that range fits, the dollars an order an investment comes to, and a
 * test on history said as shares of that investment.
 *
 * - **Seven days** (`botSeries`): a bot's window starts seven days ago, or at its start when it is younger. What it made
 *   in the window is its whole result now — what it realised and its open position at the mark — less what it had
 *   realised when the window began. A bot younger than the window counts from nothing: its result now, whole.
 * - **Its rows** are the realised changes of its dollars with their times — fills' PnL less fees, funding. Where they no
 *   longer reach back to the window's start (a journal that kept only its newest lines), the window would start on a
 *   figure nobody knows: the bot then counts from its own start instead, and says so (`sinceStart`). Never a guess.
 * - **The curve** is that result along the window: what was realised by each moment, and at the end the result now at
 *   the mark — an open position's past marks are not kept, so only the last point holds one.
 * - **Worst case, all bots** is the sum of each bot's own loss limit: the most each may lose before its rules stop it.
 *   A gap past a stop can cost more; the page says so beside it.
 * - **Three numbers, never one** (`resultParts`): a bot's whole result now is what it closed (a grid's pairs, the trades
 *   of the others — after every fee, with funding) and what its open position would make or lose at the mark. The page
 *   says the two apart beside their sum, so a grid's closed pairs never hide the fall of what it holds.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

const DAY = 86_400_000;

export const BOARD = {
  /** The window of «Profit · 7 days» and of each bot's curve. */
  windowMs: 7 * DAY,
  /** Points on a curve, its two ends among them. */
  points: 28,
} as const;

export type BoardState = "running" | "paused" | "stopping";

/** A realised change of a bot's dollars and when it came. */
export type BoardRow = Readonly<{ t: number; pnl: number }>;

export type BoardBot = Readonly<{
  id: string;
  state: BoardState;
  startedAt: number;
  /** The margin its orders put up at most, dollars. */
  inUsd: number;
  /** The most it may lose before its rules stop it, dollars, above zero. */
  maxLossUsd: number;
  /** Its whole result now: realised, funding, every fee, and its open position at the mark. */
  net: number;
  /** Of `net`, what its open position would make or lose at the mark now; none — it holds nothing, or it is not known. */
  unrealised?: number;
  /** Its realised changes since it began, any order. */
  rows: readonly BoardRow[];
  /** Whether `rows` reach back to its start: false where a journal let its oldest lines go. */
  complete: boolean;
}>;

export type BotSeries = Readonly<{
  /** Where its window starts: seven days ago, or its start — younger, or its rows not reaching back. */
  from: number;
  /** It counts from its own start although it is older than the window: its rows do not reach back. */
  sinceStart: boolean;
  /** What it made in the window. */
  profit: number;
  /** Its result in the window from `from` to now, starting at nothing: `[t, dollars]`. */
  points: readonly (readonly [t: number, value: number])[];
}>;

const finite = (v: number) => (Number.isFinite(v) ? v : 0);

/** What a bot had realised by `t`: its rows up to that moment. */
function realisedBy(rows: readonly BoardRow[], t: number): number {
  let sum = 0;
  for (const row of rows) if (row.t <= t) sum += finite(row.pnl);
  return sum;
}

/** A bot's window, what it made in it and its curve. `count` — points on the curve, two at least. */
export function botSeries(bot: BoardBot, now: number, windowMs: number = BOARD.windowMs, count: number = BOARD.points): BotSeries {
  const start = Math.min(bot.startedAt, now);
  const wanted = Math.max(start, now - windowMs);
  const sinceStart = wanted > start && !bot.complete;
  const from = sinceStart ? start : wanted;
  const base = from <= start ? 0 : realisedBy(bot.rows, from);
  const net = finite(bot.net);
  const n = Math.max(2, Math.floor(count));
  const points: (readonly [number, number])[] = [];
  for (let i = 0; i < n; i += 1) {
    const t = i === n - 1 ? now : from + ((now - from) * i) / (n - 1);
    const value = i === n - 1 ? net - base : i === 0 ? 0 : realisedBy(bot.rows, t) - base;
    points.push([t, value]);
  }
  return { from, sinceStart, profit: net - base, points };
}

export type BoardTiles = Readonly<{
  /** Bots that run; bots paused (a day's loss, or «Pause»); bots whose stop is on its way — not running, not yet stopped. */
  running: number;
  paused: number;
  stopping: number;
  /** The margin all of them put up at most. */
  inUsd: number;
  /** What all of them made in the window. */
  profit: number;
  /** Their whole result now, and its two parts: what they closed and what their open positions hold at the mark. */
  net: number;
  realised: number;
  unrealised: number;
  /** The sum of their loss limits, above zero: the page writes it with its minus. */
  worstUsd: number;
  /** Some bot counts from its own start, not from seven days ago. */
  sinceStart: boolean;
}>;

/**
 * A bot's result now in its three numbers: what it closed (`realised` — a grid's closed pairs, the other bots' closed
 * trades, after every fee and with funding), what its open position would make or lose at the mark (`unrealised`), and
 * the two together (`total`, its whole result). A figure that is not a number counts as nothing.
 */
export function resultParts(net: number, unrealised: number = 0): Readonly<{ realised: number; unrealised: number; total: number }> {
  const total = finite(net);
  const open = finite(unrealised);
  return { realised: total - open, unrealised: open, total };
}

/** The tiles over every bot that runs. */
export function boardTiles(bots: readonly BoardBot[], now: number, windowMs: number = BOARD.windowMs): BoardTiles {
  let running = 0;
  let paused = 0;
  let stopping = 0;
  let inUsd = 0;
  let profit = 0;
  let net = 0;
  let unrealised = 0;
  let worstUsd = 0;
  let sinceStart = false;
  for (const bot of bots) {
    if (bot.state === "paused") paused += 1;
    else if (bot.state === "stopping") stopping += 1;
    else running += 1;
    inUsd += Math.max(0, finite(bot.inUsd));
    worstUsd += Math.max(0, finite(bot.maxLossUsd));
    const series = botSeries(bot, now, windowMs, 2);
    profit += series.profit;
    sinceStart ||= series.sinceStart;
    const parts = resultParts(bot.net, bot.unrealised);
    net += parts.total;
    unrealised += parts.unrealised;
  }
  return { running, paused, stopping, inUsd, profit, net, realised: net - unrealised, unrealised, worstUsd, sinceStart };
}

/** How long a bot has run, in whole days, hours and minutes: «3d 4h». */
export function runFor(startedAt: number, now: number): Readonly<{ days: number; hours: number; minutes: number }> {
  const ms = Math.max(0, now - startedAt);
  const minutes = Math.floor(ms / 60_000);
  return { days: Math.floor(minutes / 1_440), hours: Math.floor((minutes % 1_440) / 60), minutes: minutes % 60 };
}

/** A bot's result as a share of the money it holds: 0 when it holds none. */
export const shareOf = (value: number, of: number): number => (of > 0 && Number.isFinite(value) ? value / of : 0);

/* ------------------------------------------------------------- the new grid -- */

export const GRID_AUTO = {
  /** «Auto» reads where the price has been over these last hours: a week of hourly closes. */
  hours: 7 * 24,
  /** The range holds the closes between these shares of them: a tenth at each end is left out as a spike. */
  low: 0.1,
  high: 0.9,
  /** The price stays at least this far inside either end. */
  edge: 0.005,
  /** The range is never narrower than this share of the price, and never wider. */
  minWidth: 0.04,
  maxWidth: 0.5,
  /** A step is at least this share, and at least this many round trips of the maker's fee. */
  minStep: 0.004,
  feeTimes: 5,
  linesMin: 3,
  linesMax: 41,
} as const;

/** The share of a sorted list at `q` (0…1), between its two nearest values. */
function quantile(sorted: readonly number[], q: number): number {
  const at = (sorted.length - 1) * q;
  const lo = Math.floor(at);
  const hi = Math.ceil(at);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (at - lo);
}

/**
 * «Auto»: a range around the price that holds where the price has been — the closes between a tenth and nine tenths of
 * them — never closer to the price than `edge`, never narrower or wider than the bounds; and the most equal-$ lines it
 * fits whose step pays its fees several times over. `makerRate` — one side's fee as a fraction. Null without a price or
 * closes. The ends are raw: the app puts them on the market's tick.
 */
export function gridAuto(input: Readonly<{ closes: readonly number[]; price: number; makerRate: number }>): Readonly<{ lower: number; upper: number; lines: number }> | null {
  const { price } = input;
  const closes = input.closes.filter((c) => Number.isFinite(c) && c > 0);
  if (!(price > 0) || closes.length < 2) return null;
  const sorted = [...closes].sort((a, b) => a - b);
  let lower = Math.min(quantile(sorted, GRID_AUTO.low), price * (1 - GRID_AUTO.edge));
  let upper = Math.max(quantile(sorted, GRID_AUTO.high), price * (1 + GRID_AUTO.edge));
  const width = (upper - lower) / price;
  if (width < GRID_AUTO.minWidth) {
    const add = ((GRID_AUTO.minWidth - width) * price) / 2;
    lower -= add;
    upper += add;
  } else if (width > GRID_AUTO.maxWidth) {
    /* Cut back toward the price, each end by its own share of the overshoot. */
    const over = (width - GRID_AUTO.maxWidth) * price;
    const below = price - lower;
    const above = upper - price;
    lower += (over * below) / (below + above);
    upper -= (over * above) / (below + above);
  }
  const step = Math.max(GRID_AUTO.minStep, 2 * Math.max(0, input.makerRate) * GRID_AUTO.feeTimes);
  const fit = Math.floor((upper - lower) / (lower * step)) + 1;
  const lines = Math.min(GRID_AUTO.linesMax, Math.max(GRID_AUTO.linesMin, fit));
  return { lower, upper, lines };
}

/**
 * The dollars an order is worth so that the margin of every opening order filled at once, at `leverage`, is the
 * investment: a long grid opens with buys on each slot's lower line, a short one with sells on its upper line, all of the
 * same size in coins — the size the grid lays out from its lowest line, raised to the lot (`perOrderUsd ÷ lowest`). The
 * coins are cut to whole lots and the dollars to the cent, so that raise lands back on them: the grid never holds more
 * than the investment. Zero where not one lot fits.
 */
export function gridOrderUsd(input: Readonly<{ side: "long" | "short"; lines: readonly number[]; investmentUsd: number; leverage: number; szDecimals: number }>): number {
  const { lines } = input;
  if (lines.length < 2 || !(input.investmentUsd > 0) || !(input.leverage > 0)) return 0;
  const opening = input.side === "long" ? lines.slice(0, -1) : lines.slice(1);
  const sum = opening.reduce((a, b) => a + b, 0);
  if (!(sum > 0) || !(lines[0]! > 0)) return 0;
  const lot = 10 ** Math.max(0, Math.floor(input.szDecimals));
  const lots = Math.floor(((input.investmentUsd * input.leverage) / sum) * lot + 1e-9);
  if (lots < 1) return 0;
  return Math.floor((lots / lot) * lines[0]! * 100 + 1e-6) / 100;
}

/** A share of what is free, in whole dollars, never above it: the investment's 25 · 50 · 75 · 100 %. */
export function shareOfFree(free: number, share: number): number {
  if (!(free > 0) || !(share > 0)) return 0;
  return Math.floor(free * Math.min(1, share));
}

/** A test on history said against the investment: its net and its deepest fall as shares of it. */
export function testShares(report: Readonly<{ net: number; maxDrawdown: number }>, investmentUsd: number): Readonly<{ result: number; drop: number }> {
  return { result: shareOf(report.net, investmentUsd), drop: -Math.abs(shareOf(report.maxDrawdown, investmentUsd)) };
}

/**
 * What one closed pair of the grid makes after both maker fees, as a share of its buy — the least of its steps: a step
 * `l → h` makes `h − l` and pays `makerRate × (l + h)`. Known from the lines alone, before any money is in it; null with
 * fewer than two lines.
 */
export function gridStepNet(lines: readonly number[], makerRate: number): number | null {
  if (lines.length < 2) return null;
  let least = Number.POSITIVE_INFINITY;
  for (let i = 0; i + 1 < lines.length; i += 1) {
    const low = lines[i]!;
    const high = lines[i + 1]!;
    if (!(low > 0)) return null;
    least = Math.min(least, (high - low - Math.max(0, makerRate) * (low + high)) / low);
  }
  return least;
}
