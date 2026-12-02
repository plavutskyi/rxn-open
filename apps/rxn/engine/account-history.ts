/**
 * An account over time: Hyperliquid's own `portfolio` answer — the whole account's value and PnL over
 * each window, and the volume traded in it — read once, so every figure a page shows of a period comes from one place.
 *
 * - **Volume** of a period is Hyperliquid's own `vlm` of that window: everything the account traded on any front end,
 *   perps and spot. The portfolio's value card and the fee meter's 30 days both say this one figure (`volumeOf`), never a
 *   sum of the fills one of them happened to read.
 * - **PnL** of a period is the change of Hyperliquid's PnL line over the window: the whole account's value, open positions
 *   at the mark included, deposits and withdrawals aside. It is not the fee meter's «Net result», which is closed trades
 *   only (`lib/share/results.ts`): two figures, two names.
 * - **Max drawdown** is the deepest fall of that PnL line from a high before it, within the window: zero or more.
 * - **Steps**: Hyperliquid samples a window at its own moments. Between two of them nothing is known, so a line drawn
 *   between them holds the last value until the next (`stepsOf`) — never a slope that invents the path.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export type Period = "day" | "week" | "month" | "allTime";
export const HISTORY_PERIODS: readonly Period[] = ["day", "week", "month", "allTime"];
export const isPeriod = (v: unknown): v is Period => HISTORY_PERIODS.some((p) => p === v);

/** `[ms, value]`, oldest first. */
export type Series = readonly (readonly [at: number, value: number])[];
export type Window = Readonly<{ value: Series; pnl: Series; volume: number }>;
export type History = Readonly<Record<Period, Window>>;

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const num = (value: unknown): number | null => {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

function series(raw: unknown): Series | null {
  if (!Array.isArray(raw)) return null;
  const out: [number, number][] = [];
  for (const point of raw) {
    if (!Array.isArray(point)) return null;
    const at = num(point[0]);
    const value = num(point[1]);
    if (at === null || value === null) return null;
    out.push([at, value]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/**
 * `portfolio`: the whole account's value and PnL over each window (perps, spot and vaults), and the volume traded in it.
 * The perps-only windows (`perpDay`…) are not read: the page shows the whole account, as Hyperliquid's does. Null — not
 * the venue's shape, or a window missing: never zeros.
 */
export function parseHistory(body: unknown): History | null {
  if (!Array.isArray(body)) return null;
  const out: Partial<Record<Period, Window>> = {};
  for (const entry of body) {
    if (!Array.isArray(entry) || typeof entry[0] !== "string" || !isPeriod(entry[0])) continue;
    const w = record(entry[1]);
    const value = series(w?.accountValueHistory);
    const pnl = series(w?.pnlHistory);
    const volume = num(w?.vlm);
    if (!value || !pnl || volume === null) return null;
    out[entry[0]] = { value, pnl, volume };
  }
  return HISTORY_PERIODS.every((p) => out[p]) ? (out as History) : null;
}

/** The deepest fall of a line from a high before it: zero or more. */
export function drawdownOf(line: Series): number {
  let peak = Number.NEGATIVE_INFINITY;
  let deepest = 0;
  for (const [, v] of line) {
    peak = Math.max(peak, v);
    deepest = Math.max(deepest, peak - v);
  }
  return deepest;
}

export type Summary = Readonly<{
  /** The account's value now: the newest point of the day's window. */
  value: number | null;
  /** PnL over the period: the change of Hyperliquid's PnL line over it, open positions at the mark included. */
  pnl: number;
  /** PnL over the value the period started with; null when it started empty. */
  pnlPct: number | null;
  /** Hyperliquid's own volume of the window: perps and spot, any front end. */
  volume: number;
  /** The deepest fall of the PnL line from a high within the period: zero or more. */
  drawdown: number;
}>;

export function summaryOf(history: History, period: Period): Summary {
  const w = history[period];
  const value = history.day.value.at(-1)?.[1] ?? w.value.at(-1)?.[1] ?? null;
  const pnl = (w.pnl.at(-1)?.[1] ?? 0) - (w.pnl[0]?.[1] ?? 0);
  const start = w.value[0]?.[1] ?? 0;
  return { value, pnl, pnlPct: start > 0 ? pnl / start : null, volume: w.volume, drawdown: drawdownOf(w.pnl) };
}

/** The volume of a period straight from a `portfolio` answer; null — not that shape. The one volume a page says. */
export function volumeOf(body: unknown, period: Period): number | null {
  return parseHistory(body)?.[period].volume ?? null;
}

/** Whether the account ever held anything: a wallet Hyperliquid has never seen answers flat zeros. */
export const everUsed = (history: History): boolean => history.allTime.value.some(([, v]) => v !== 0) || history.allTime.volume > 0;

/**
 * A line as steps: each value held until the next moment Hyperliquid sampled, then the new one — `[t1, v0]` before
 * every `[t1, v1]`. Two points one moment apart stay as they are.
 */
export function stepsOf(line: Series): Series {
  const out: (readonly [number, number])[] = [];
  for (let i = 0; i < line.length; i += 1) {
    const [t, v] = line[i]!;
    if (i > 0 && line[i - 1]![1] !== v) out.push([t, line[i - 1]![1]]);
    out.push([t, v]);
  }
  return out;
}
