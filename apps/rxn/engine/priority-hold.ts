/**
 * Whether the account's priority may be held off by what is happening on the whole account — read from
 * Hyperliquid, never from what one page remembers.
 *
 * Hyperliquid's rule (for-developers/api/optimizing-latency, item 6, read 2026-11-14): any action of the account but
 * `noop`, `scheduledCancel`, `cancel`, `cancelByCloid`, `order`, `modify` and `batchModify` takes the priority off every
 * action of the account while it is not yet committed — whoever sends it: this page, another tab, a TWAP started
 * elsewhere, a transfer, a bot or an app with its own key. The engine already knows its own such actions while they are
 * on their way (`intent.ts`, `priorityHeld`). What no reader can see is an action of someone else's not yet committed:
 * Hyperliquid answers only about what is committed. So the account is read, and a priority is promised only while the
 * account is seen to be quiet — otherwise, or while nothing fresh was read, it is not promised at all:
 *
 * - **`UNREAD`** — no two reads of the account in a row, the last older than `HOLD_FRESH_MS`, or a part of it not
 *   answered: what happens on the account is not known, and a priority is not promised on a guess;
 * - **`TWAP`** — a TWAP of the account may still be running (`twapHistory`): Hyperliquid's docs do not say whether its
 *   slices hold the priority off, so none is promised while one runs;
 * - **`CLOCK`** — Hyperliquid's clock was not seen lately as the read was asked for (`venueAt`): the ledger's times are
 *   Hyperliquid's, and against this machine's clock alone a transfer of a moment ago may look old — a clock that runs a
 *   minute or more fast is not seen from here. So no priority is promised until Hyperliquid's clock is seen again;
 * - **`MOVED`** — the account's ledger (`userNonFundingLedgerUpdates`: transfers, withdrawals, sends, staking and vault
 *   moves) has an action of the account's own committed less than `HOLD_QUIET_MS` before the read, on Hyperliquid's clock
 *   as this page last saw it (`venueAt`): actions of that kind are being sent on it;
 * - **`ELSEWHERE`** — between the two reads Hyperliquid counted more actions of the address (`userRateLimit`,
 *   `nRequestsUsed` — every action, whatever sent it) than this page could have sent (`OwnRequests`): something else acts
 *   on the account — another tab, a bot, an app — and its next action may be one that takes the priority off.
 *
 * What stays unseen is said, not hidden: an action of someone else's sent after the last read and still not committed as
 * an order lands; and an account whose actions do not count where Hyperliquid's counter is read. A stricter rule only
 * takes a priority away — the order goes as it always did and pays nothing for it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { keepsPriority } from "./priority.ts";
import { parseTwapHistory, twapHistoryCut, twapPhase } from "./twap-state.ts";

/** After the first read of the account, the second — the pair that says whether anything else acts on it — comes this soon. */
export const HOLD_PAIR_MS = 10_000;
/** While a rate is chosen, the account is read again this often: three reads of `/info`, about 60 of the minute's 1 200. */
export const HOLD_EVERY_MS = 45_000;
/** A read older than this says nothing of the account now: one read may fail and be asked again before it is too old. */
export const HOLD_FRESH_MS = 75_000;
/** How long after an action that takes the priority off the account is not taken for quiet. */
export const HOLD_QUIET_MS = 60_000;
/**
 * How far ahead of Hyperliquid this machine's clock is allowed to run where Hyperliquid's own clock was not seen: a
 * transfer's age is counted as if the clock were this much fast — never younger than it is, at worst a minute older.
 */
export const HOLD_SKEW_MS = 60_000;
/** The ledger is read this far back: the quiet window, the clock's allowance, and as much again. */
export const HOLD_LEDGER_MS = 2 * HOLD_QUIET_MS + HOLD_SKEW_MS;
/**
 * An action that takes the priority off and that Hyperliquid did not answer may still be committed this long after: its
 * expiry, the engine's grace past it, and more for an action that carries none.
 */
export const HOLD_SILENT_MS = 45_000;

/**
 * Requests of the address this page sent, as Hyperliquid counts them (a batch of n orders, cancels or modifies is n):
 * `left` — every one that went out, `answered` — those whose answer is in (or that failed).
 */
export type OwnRequests = Readonly<{ left: number; answered: number }>;

/** One read of the whole account. Times are this machine's, ms; `lastOffAt` and `venueAt` are Hyperliquid's. */
export type AccountRead = Readonly<{
  /** When the read was asked for, and when its last part came back. */
  askedAt: number;
  answeredAt: number;
  /** Hyperliquid's clock as the read was asked for, as this page last saw it; null (or absent) — not seen lately. */
  venueAt?: number | null;
  /** `userRateLimit.nRequestsUsed`: every action of the address Hyperliquid has counted. */
  used: number;
  /** This page's own requests as the read was asked for, and as it came back. */
  ownAtAsk: OwnRequests;
  ownAtAnswer: OwnRequests;
  /** When the newest action of the account's own that takes the priority off was committed (ledger); null — none in the window read. */
  lastOffAt: number | null;
  /** The account's TWAPs that may still be running. */
  twaps: number;
}>;

/** Why the account's priority is not promised now; null — the account is seen quiet. */
export type PriorityHold = "UNREAD" | "TWAP" | "CLOCK" | "MOVED" | "ELSEWHERE" | null;

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const num = (value: unknown): number | null => {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/** How many requests an action is to Hyperliquid's counter: n for a batch of n orders, cancels or modifies; one for any other. */
export function actionRequests(action: unknown): number {
  const body = record(action);
  for (const key of ["orders", "cancels", "modifies"]) {
    const list = body?.[key];
    if (Array.isArray(list) && list.length > 0) return list.length;
  }
  return 1;
}

/** `userRateLimit`'s count of the address's actions; null when the answer is not one. */
export function parseUsed(body: unknown): number | null {
  const used = num(record(body)?.nRequestsUsed);
  return used !== null && used >= 0 ? used : null;
}

/** Ledger entries that are not an action of the account: money that came to it, or what Hyperliquid did by itself. */
const NOT_SENT: ReadonlySet<string> = new Set(["deposit", "liquidation", "vaultDistribution", "vaultLeaderCommission", "spotGenesis", "accountActivationGas", "funding"]);
/** Moves that name who sent them: one another account sent to this one is not this account's action. A move between a master and its sub-account holds both, so it is not here. */
const SENT_BY: ReadonlySet<string> = new Set(["internalTransfer", "spotTransfer", "send"]);

/**
 * The newest action of `user`'s own in `userNonFundingLedgerUpdates` that takes the priority off — a transfer, a
 * withdrawal, a send, a staking or vault move — Hyperliquid's ms; null when there is none; undefined when the answer is
 * not a ledger. A kind not known here counts: unknown is never «nothing there».
 */
export function lastOffPriority(body: unknown, user: string): number | null | undefined {
  if (!Array.isArray(body)) return undefined;
  const me = user.toLowerCase();
  let newest: number | null = null;
  for (const raw of body) {
    const entry = record(raw);
    const time = num(entry?.time);
    if (!entry || time === null) return undefined;
    const delta = record(entry.delta);
    const type = typeof delta?.type === "string" ? delta.type : "";
    if (NOT_SENT.has(type)) continue;
    if (SENT_BY.has(type) && typeof delta?.user === "string" && delta.user.toLowerCase() !== me) continue;
    if (newest === null || time > newest) newest = time;
  }
  return newest;
}

/** The account's TWAPs that may still run, by `twapHistory`; null when the answer is not one, or is cut short so a long one may be missing. */
export function twapsRunning(body: unknown): number | null {
  const history = parseTwapHistory(body);
  if (!history || twapHistoryCut(body)) return null;
  return history.filter((word) => twapPhase(word.status) !== "ended").length;
}

/** One read of the account from its three answers; null when any of them is not an answer — the read says nothing then. */
export function accountRead(input: Readonly<{ user: string; askedAt: number; answeredAt: number; venueAt?: number | null; rateLimit: unknown; ledger: unknown; twapHistory: unknown; ownAtAsk: OwnRequests; ownAtAnswer: OwnRequests }>): AccountRead | null {
  const used = parseUsed(input.rateLimit);
  const lastOffAt = lastOffPriority(input.ledger, input.user);
  const twaps = twapsRunning(input.twapHistory);
  if (used === null || lastOffAt === undefined || twaps === null) return null;
  const venueAt = typeof input.venueAt === "number" && Number.isFinite(input.venueAt) && input.venueAt > 0 ? input.venueAt : null;
  return { askedAt: input.askedAt, answeredAt: input.answeredAt, venueAt, used, ownAtAsk: input.ownAtAsk, ownAtAnswer: input.ownAtAnswer, lastOffAt, twaps };
}

/**
 * How long before `read` was asked for the account's newest action that takes the priority off was committed, ms — on
 * Hyperliquid's clock where the read carries it; else on this machine's, taken as `HOLD_SKEW_MS` fast. Without
 * Hyperliquid's clock that is a guess — a machine more than a minute fast makes a transfer of a moment ago look old — so
 * `priorityHold` never weighs it: such a read holds the priority off (`CLOCK`). Null — none in the window read.
 */
export function offAge(read: AccountRead): number | null {
  if (read.lastOffAt === null) return null;
  const venue = typeof read.venueAt === "number" && Number.isFinite(read.venueAt) ? read.venueAt : null;
  return (venue ?? read.askedAt - HOLD_SKEW_MS) - read.lastOffAt;
}

/**
 * Where on Hyperliquid's clock to start the ledger a read asks for: `HOLD_LEDGER_MS` before Hyperliquid's time now, or
 * this machine's where Hyperliquid's was not seen — the window holds the quiet one with room for a clock that is off.
 */
export function ledgerSince(askedAt: number, venueAt: number | null): number {
  return Math.max(0, Math.floor((venueAt ?? askedAt) - HOLD_LEDGER_MS));
}

/**
 * Every action of this page that takes the account's priority off (any type outside `PRIORITY_ACTIONS`), whoever sent it
 * — the trade tools, the autopilot, «Follow», a transfer — from the moment it leaves until Hyperliquid answers; one it
 * did not answer for `HOLD_SILENT_MS` more, as it may still be committed. An engine knows only its own (`intent.ts`); the
 * page's one place every action leaves through (`lib/trading/venue.ts`) keeps this one for all of them.
 */
export type OffPriorityFlight = Readonly<{
  /**
   * An action leaves at `now`: the call to make once its answer is in (`answered`) or it went silent; null — it keeps the
   * priority. Every record drops what is past its silent window, whether anything reads the register or not.
   */
  leaving: (action: unknown, now?: number) => ((answered: boolean, now: number) => void) | null;
  /** Whether such an action may still be on its way, at `now` on this machine's clock. */
  held: (now: number) => boolean;
  /** How many records it keeps as they stand, nothing dropped by this look: those out, and silent ones not yet past their window. */
  kept: () => number;
}>;

export function offPriorityFlight(): OffPriorityFlight {
  /* By a number of its own: until when it holds — forever while it is out, the silent window once it went silent. */
  const out = new Map<number, number>();
  let next = 0;
  /* What is past its window goes on every record and every look: a build where nothing reads the register keeps none. */
  const prune = (now: number) => {
    for (const [id, until] of out) if (until <= now) out.delete(id);
  };
  return {
    leaving: (action, now = Date.now()) => {
      prune(now);
      const type = action && typeof action === "object" && !Array.isArray(action) ? (action as Record<string, unknown>).type : undefined;
      if (keepsPriority(type)) return null;
      const id = (next += 1);
      out.set(id, Number.POSITIVE_INFINITY);
      return (answered, at) => {
        prune(at);
        if (!out.has(id)) return;
        if (answered) out.delete(id);
        else out.set(id, at + HOLD_SILENT_MS);
      };
    },
    held: (now) => {
      prune(now);
      return out.size > 0;
    },
    kept: () => out.size,
  };
}

/**
 * The most requests this page can have added to Hyperliquid's count between two reads: every one that left before the
 * later read came back, less those already answered when the earlier read was asked — those were committed (or refused)
 * before it.
 */
export function ownBetween(before: AccountRead, last: AccountRead): number {
  return Math.max(0, last.ownAtAnswer.left - before.ownAtAsk.answered);
}

/**
 * Whether the account's priority is held off by the account as read — `before` and `last`, two reads in a row of the
 * same account, `now` on this machine's clock. In this order: not known (`UNREAD`), a TWAP that may run, Hyperliquid's
 * clock not seen as the last read was asked for (`CLOCK`), an action of that kind committed lately (`MOVED`), more
 * actions counted than this page sent (`ELSEWHERE`); null — quiet.
 */
export function priorityHold(input: Readonly<{ now: number; last: AccountRead | null; before: AccountRead | null }>): PriorityHold {
  const { last, before, now } = input;
  if (!last || !before || before.askedAt >= last.askedAt || !(now - last.askedAt <= HOLD_FRESH_MS) || last.used < before.used) return "UNREAD";
  if (last.twaps > 0) return "TWAP";
  /* The ledger's times weigh only against Hyperliquid's own clock: this machine's may be a minute or more fast. */
  if (typeof last.venueAt !== "number" || !Number.isFinite(last.venueAt)) return "CLOCK";
  const age = offAge(last);
  if (age !== null && age < HOLD_QUIET_MS) return "MOVED";
  if (last.used - before.used > ownBetween(before, last)) return "ELSEWHERE";
  return null;
}
