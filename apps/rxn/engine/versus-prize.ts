/**
 * A week's prize in Versus: who may take it and who stands to, decided on the week's own table (`versus.ts`).
 * No money moves here: a prize is sent by hand, and RXN only writes down that it went.
 *
 * - **The close** (`prizeCloseOf`) — a prize is decided by the table at one hourly close of its week: a whole hour after
 *   Monday 00:00 and no later than the week's end (by default, its end). Everyone at that close, as the table counts them.
 * - **Who may take it** — only an entry made with a wallet's signature, and only a wallet whose first fill on Hyperliquid
 *   came before `walletCutoffOf`: `PRIZE.walletDays` days before the week began (`walletAgeOf`). A fill is a trade the
 *   wallet made: the venue's own conversions of spot dust, which come to any wallet that holds a token, are not one.
 *   Hyperliquid serves only an account's last `PRIZE.venueFills` fills, so a wallet with that many since the cutoff and
 *   none served before it cannot be told apart, and is said to be so (`unknown`) — never guessed.
 * - **Who stands to** (`prizeStanding`) — the people of the table at the close, in its order: each prize, in order, to the
 *   highest who may take one. One whose wallet was not read yet holds its place (`pending`) until its claim reads it, or
 *   until the claims close (`claimsUntilOf`, `PRIZE.claimDays` after the close) without one: then it gives the place up.
 * - **Beat the bots** stays the table's own mark (`versus.ts` `beatsBots`); a prize does not need it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { VersusWeek } from "./versus.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const PRIZE = {
  /** A wallet's first fill on Hyperliquid must come this many days before its week began. */
  walletDays: 14,
  /** A prize is claimed within this many days of its close; one not claimed by then is not paid. */
  claimDays: 14,
  /** A claimed prize is sent within this many days: what the page promises, nothing here counts it. */
  payDays: 7,
  /** Hyperliquid serves an account's last this many fills, no more. */
  venueFills: 10_000,
  /** The most places one week's prize pays. */
  places: 10,
  /** The most one place pays, in USDC. */
  maxUsdc: 10_000,
} as const;

/** The moment a wallet's first fill must come before to take a week's prize: `PRIZE.walletDays` before Monday 00:00. */
export const walletCutoffOf = (week: VersusWeek): number => week.from - PRIZE.walletDays * DAY;

/**
 * A wallet's age for a week's prize: `old` — a fill before the cutoff (it may take a prize); `new` — fills, none of them
 * before it; `none` — no fill on Hyperliquid at all; `unknown` — none served before the cutoff, and as many since as
 * Hyperliquid serves at all, so an earlier one cannot be ruled out.
 */
export type WalletAge = "old" | "new" | "none" | "unknown";

/**
 * A wallet's age from what Hyperliquid served of its fills: `before` — its trades before the cutoff; `after` — its trades
 * since; `capped` — the venue served as many fills since the cutoff as it serves at all, so older ones may be hidden.
 */
export function walletAgeOf(served: Readonly<{ before: number; after: number; capped: boolean }>): WalletAge {
  if (served.before > 0) return "old";
  if (served.capped) return "unknown";
  return served.after > 0 ? "new" : "none";
}

/** The venue's own fills that are not a trade the wallet made: its conversions of spot dust. */
export const NOT_A_TRADE: readonly string[] = ["Spot Dust Conversion"];

/** Whether a wallet of this age may take a prize. */
export const ageTakes = (age: WalletAge | null): boolean => age === "old";

/** The close a week's prize is decided at — `at`, or the week's end — when it is a whole hour in the week; else null. */
export function prizeCloseOf(week: VersusWeek, at: number | null = null): number | null {
  const t = at ?? week.to;
  if (!Number.isSafeInteger(t) || t % HOUR !== 0 || t <= week.from || t > week.to) return null;
  return t;
}

/** The last moment a prize decided at `close` is claimed. */
export const claimsUntilOf = (close: number): number => close + PRIZE.claimDays * DAY;

/** One person of the table at the close, as the prize reads them: a wallet or none, its age as last read, a claim or none. */
export type PrizeEntrant = Readonly<{ id: string; signed: boolean; age: WalletAge | null; claimed: boolean }>;

/**
 * What a prize says of one person: `won` — may take it, and holds the prize `prize` (its place among the prizes, from 0);
 * `pending` — a wallet not read yet, or one Hyperliquid cannot tell: it holds the place `prize` until its claim reads it;
 * `out` — may take one, but every prize is held by someone above; `anon` — joined without a wallet; `young` — its first
 * fill on Hyperliquid came after the cutoff; `none` — no fill on Hyperliquid at all; `lapsed` — never read, and the
 * claims closed without its claim: it holds nothing.
 */
export type PrizeStatus = "won" | "pending" | "out" | "anon" | "young" | "none" | "lapsed";
export type PrizeLine = Readonly<{ id: string; status: PrizeStatus; prize: number | null }>;

/**
 * Each person of the table at the close, in the table's order, with what the prize says of them (`PrizeStatus`): the
 * prizes in order to the highest who may take one. `places` — how many prizes; `over` — the claims have closed.
 */
export function prizeStanding(people: readonly PrizeEntrant[], places: number, over: boolean): PrizeLine[] {
  let next = 0;
  return people.map((p): PrizeLine => {
    if (!p.signed) return { id: p.id, status: "anon", prize: null };
    if (p.age === "new") return { id: p.id, status: "young", prize: null };
    if (p.age === "none") return { id: p.id, status: "none", prize: null };
    if (p.age !== "old" && over && !p.claimed) return { id: p.id, status: "lapsed", prize: null };
    if (next >= places) return { id: p.id, status: "out", prize: null };
    return { id: p.id, status: p.age === "old" ? "won" : "pending", prize: next++ };
  });
}

/** Micro-USDC of a USDC amount as a prize writes it (two places at most). */
export const microOf = (usdc: number): number => Math.round(usdc * 1_000_000);
