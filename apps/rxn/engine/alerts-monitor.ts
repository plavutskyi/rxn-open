/**
 * The Monitor: rules in code, checked every minute, with no
 * model — when RXN tells a person something about their positions and the markets they watch, wherever it is checked:
 * the Telegram bot's tick today, Web Push and the terminal's tab with the same numbers.
 *
 * - **Three watches on every open position**, with no setting: distance to liquidation, funding against the position,
 *   the Guard fired (`DEFAULT_WATCHES`).
 * - **Rules the person sets** — a price level, a move over N minutes, funding — are `alerts.ts` rules, stepped by the
 *   same `stepRule` as the terminal's (`moveWatch` builds a move; `moveOver` reads it from the marks kept).
 * - **A bot that missed its step** — a fill its next order did not follow within its period — is «stalled» (the pulse).
 * - **Quiet at night**: 23:00–07:00 in the person's zone, on by default. The message still comes, without a sound;
 *   liquidation, the Guard and a stalled bot always come with one (`URGENT`).
 * - **One reader for everyone**: the pace when more accounts hold positions than one internet address reads a minute
 *   (`monitorPace`), and the operator's signal before that.
 *
 * A rule only tells. It never signs, sends or changes an order.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { MOVE_MINUTES, inQuiet, sanitizeRule, type AlertRule, type QuietHours } from "./alerts.ts";

export type Side = "long" | "short";

/** What the Monitor tells. */
export type MonitorKind = "liquidation" | "liquidated" | "guard" | "funding" | "price" | "move" | "event" | "stalled" | "listing" | "fill";

/** Said at once, with a sound, even in the quiet hours. */
export const URGENT: ReadonlySet<MonitorKind> = new Set<MonitorKind>(["liquidation", "liquidated", "guard", "stalled"]);

/** The watches every open position has without any setting. */
export const DEFAULT_WATCHES = ["liquidation", "funding", "guard"] as const satisfies readonly MonitorKind[];

/* -------------------------------------------------------------- quiet -- */

/** Quiet from 23:00 to 07:00 — minutes of the day. */
export const QUIET_DEFAULT = { from: 23 * 60, to: 7 * 60 } as const;

/** A zone as a person's device names it (`Europe/Kyiv`), checked; null when the clock does not know it. */
export function zoneOf(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 64 || !/^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(raw)) return null;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: raw });
    /* As the device wrote it: a clock's own spelling may be an older one (`Europe/Kiev`). */
    return raw;
  } catch {
    return null;
  }
}

/** The quiet hours a person starts with: the night in their zone (UTC when it is not known). */
export function quietFor(zone: string | null): QuietHours {
  return { ...QUIET_DEFAULT, zone: zoneOf(zone) ?? "UTC" };
}

/**
 * Hours as a person writes them: «23-7», «23:30-07:00», «22–6». Null when they do not read, or begin where they end.
 */
export function hoursOf(text: string, zone: string): QuietHours | null {
  const match = /^(\d{1,2})(?::(\d{2}))?\s*[-–—]\s*(\d{1,2})(?::(\d{2}))?$/.exec(text.trim());
  if (!match) return null;
  const minute = (h: string | undefined, m: string | undefined) => {
    const hour = Number(h);
    const min = m === undefined ? 0 : Number(m);
    return Number.isInteger(hour) && hour >= 0 && hour <= 24 && min >= 0 && min < 60 && hour * 60 + min <= 1440 ? (hour * 60 + min) % 1440 : null;
  };
  const from = minute(match[1], match[2]);
  const to = minute(match[3], match[4]);
  const z = zoneOf(zone);
  return from === null || to === null || from === to || !z ? null : { from, to, zone: z };
}

/** Whether a message of this kind goes without a sound now: in the quiet hours, and not urgent. */
export function silentNow(kind: MonitorKind, quiet: QuietHours | null, now: number): boolean {
  return !URGENT.has(kind) && inQuiet(quiet, now);
}

/* ------------------------------------------------------------ funding -- */

/**
 * Funding against a position: it pays `high` an hour or more (0.01 % — about 88 % a year), said again only after it went
 * back under `rearm`. The terminal's tab (`lib/pwa/notes.ts`) and the server say it at the same numbers.
 */
export const FUNDING = { high: 0.0001, rearm: 0.00005 } as const;

/** What a position pays in funding an hour, as a fraction: above zero — it pays; below — it is paid. */
export function fundingCost(side: Side, rate: number): number {
  return side === "long" ? rate : -rate;
}

/**
 * One step of a level that is said once per crossing: it fires when the reading passes `at` while armed, and arms
 * again once the reading is back under `rearm`. A reading not known changes nothing.
 */
export function crossing(armed: boolean, reading: number | null, at: number, rearm: number): Readonly<{ fire: boolean; armed: boolean }> {
  if (reading === null || !Number.isFinite(reading)) return { fire: false, armed };
  if (reading >= at) return { fire: armed, armed: false };
  return { fire: false, armed: armed || reading < rearm };
}

export type FundingTell = Readonly<{ coin: string; side: Side; rate: number }>;

/**
 * Which positions now pay funding at `high` or more — said once — and what stays said: by market, the side it was said
 * for, until the cost is back under `rearm`, the position turns or closes. A rate not known keeps what was said.
 */
export function fundingSteps(
  positions: readonly Readonly<{ coin: string; side: Side }>[],
  rateOf: (coin: string) => number | null,
  said: Readonly<Record<string, Side>>,
  levels: Readonly<{ high: number; rearm: number }> = FUNDING,
): Readonly<{ tell: readonly FundingTell[]; said: Readonly<Record<string, Side>> }> {
  const tell: FundingTell[] = [];
  const kept: Record<string, Side> = {};
  for (const p of positions) {
    const was = said[p.coin] === p.side;
    const rate = rateOf(p.coin);
    if (rate === null || !Number.isFinite(rate)) {
      if (was) kept[p.coin] = p.side;
      continue;
    }
    const step = crossing(!was, fundingCost(p.side, rate), levels.high, levels.rearm);
    if (step.fire) tell.push({ coin: p.coin, side: p.side, rate });
    if (!step.armed) kept[p.coin] = p.side;
  }
  return { tell, said: kept };
}

/* -------------------------------------------------------------- moves -- */

/** One mark kept: when, and the price. */
export type Mark = readonly [at: number, mark: number];

/** Marks are kept a little longer than the longest window, so its far end is there to read. */
export const MARKS_KEEP_MS = (MOVE_MINUTES + 3) * 60_000;
/** The latest mark must be this fresh for a move to be known. */
export const MOVE_FRESH_MS = 90_000;
/** The far end of a window may be read this far off its minute: a tick comes a few seconds early or late. */
const WINDOW_SLACK_MS = 30_000;
/** …and no further back than this past it: a gap in the marks is not a window. */
const WINDOW_GAP_MS = 2 * 60_000;

/** The marks with one more, oldest first, the last `keepMs` only; a mark not after the last, or not a price, is not added. */
export function withMark(series: readonly Mark[], at: number, mark: number, keepMs: number = MARKS_KEEP_MS): readonly Mark[] {
  const last = series[series.length - 1];
  const next = !(mark > 0) || !Number.isFinite(mark) || (last && at <= last[0]) ? [...series] : [...series, [at, mark] as Mark];
  return next.filter(([t]) => t > at - keepMs);
}

/**
 * The mark's change over the last `minutes`, a fraction of where it stood: from the mark kept at the window's far end
 * to the latest. Null when the latest is stale, or the marks do not reach back that far without a gap.
 */
export function moveOver(series: readonly Mark[], minutes: number, now: number, freshMs: number = MOVE_FRESH_MS): number | null {
  const last = series[series.length - 1];
  if (!last || now - last[0] > freshMs) return null;
  const target = last[0] - minutes * 60_000;
  let base: Mark | null = null;
  for (const entry of series) if (entry[0] <= target + WINDOW_SLACK_MS) base = entry;
  if (!base || base[0] < target - WINDOW_GAP_MS || base === last) return null;
  return (last[1] - base[1]) / base[1];
}

export type MoveWay = "both" | "up" | "down";

/** A move watch as the person set it (`/watch BTC 2% 15m`): the mark up, down or either by `size` or more within `minutes`. */
export type MoveWatch = Readonly<{ id: string; coin: string; size: number; minutes: number; way: MoveWay; createdAt: number }>;

/**
 * A move watch as rules — one a direction, each with its own state, so a rise and the fall after it are two news. Each
 * fires on its crossing, waits out its window, and fires again only after the move fell back under four fifths of it.
 * Ids: the watch's own with «u» or «d». Empty when the watch does not read.
 */
export function moveRules(watch: MoveWatch): readonly AlertRule[] {
  const size = Math.abs(watch.size);
  const ways: readonly ("up" | "down")[] = watch.way === "both" ? ["up", "down"] : [watch.way];
  const rules: AlertRule[] = [];
  for (const way of ways) {
    const rule = sanitizeRule({
      id: `${watch.id}${way === "up" ? "u" : "d"}`,
      version: 1,
      groups: [[{ kind: "move", coin: watch.coin, minutes: watch.minutes, op: way === "up" ? "above" : "below", value: way === "up" ? size : -size }]],
      holdSeconds: 0,
      hysteresis: 0.2,
      cooldownSeconds: watch.minutes * 60,
      repeat: true,
      expiresAt: null,
      quiet: null,
      channels: { browser: false, telegram: true },
      ticket: null,
      account: null,
      locale: "en",
      on: true,
      createdAt: watch.createdAt,
    });
    if (!rule) return [];
    rules.push(rule);
  }
  return rules;
}

/* --------------------------------------------------------------- bots -- */

/** A bot's period: after a fill, its next order is on the book within this — or it is «stalled». */
export const STALL_MS = 5 * 60_000;

/**
 * The pulse: a bot whose step was due since `dueSince` (its fill) and that has not made it for its period —
 * its orders still rest, but none was placed since — is «stalled». `steppedAt` is when its newest resting order was
 * placed; null when none rests: then the bot was stopped by its owner, which is not news.
 */
export function stalledNow(pulse: Readonly<{ dueSince: number; steppedAt: number | null }>, now: number, periodMs: number = STALL_MS): boolean {
  return pulse.steppedAt !== null && pulse.steppedAt < pulse.dueSince && now - pulse.dueSince >= periodMs;
}

/* --------------------------------------------------------------- pace -- */

/** The weight a tick spends on Hyperliquid (of its 1 200 a minute from one internet address; the rest — commands). */
export const TICK_WEIGHT = 600;
/** What the markets, the fills that move and the dexes take of a tick's weight before the accounts. */
export const MARKETS_WEIGHT = 100;
/** An account with a position: one read of its state (weight 2). */
export const ACCOUNT_WEIGHT = 2;

/** Accounts with positions one internet address reads a minute: (600 − 100) / 2 = 250. */
export const CAPACITY = Math.floor((TICK_WEIGHT - MARKETS_WEIGHT) / ACCOUNT_WEIGHT);
/** From this many the operator sees in the admin: time to start a server outside Vercel. */
export const SIGNAL_AT = 150;

/** How often an account with a position is read, by load: every minute while they fit, then every 2, then 5 minutes. */
export const PACE_STEPS_MS = [60_000, 2 * 60_000, 5 * 60_000] as const;

export type Pace = Readonly<{
  /** How often an account with a position is read now. */
  everyMs: number;
  /** ok — under the signal; signal — the operator is told; slow — the Monitor reads less often than a minute and says so. */
  state: "ok" | "signal" | "slow";
}>;

/** The pace for this many accounts with positions. */
export function monitorPace(withPositions: number, capacity: number = CAPACITY, signalAt: number = SIGNAL_AT): Pace {
  const n = Math.max(0, Math.floor(withPositions));
  const step: number = PACE_STEPS_MS.find((ms) => n <= capacity * (ms / 60_000)) ?? PACE_STEPS_MS[2];
  return { everyMs: step, state: step > 60_000 ? "slow" : n >= signalAt ? "signal" : "ok" };
}
