/**
 * A copy of a published bot, bound to the bot's author, and the books of RXN's fee on it: the sum, the author's share of
 * it, and the claim the author would ride on each order of the copy as one of Hyperliquid's sub-builders.
 *
 * - **The binding** (`CopyBinding`): which bot the copy runs, whose bot it is, on which market, in Demo or with real
 *   money, on which account, from when to when, and the share of RXN's fee the author was set to take **when the copy
 *   started** — a later change of the setting moves new copies only, never one already running. The copy's own orders
 *   are told by their id on that account (`key`: the grid's three bytes) once they are known.
 * - **Which fills are the copy's** (`copyOwns`): with real money only — its account, its market, from its start to its
 *   stop, and only its own orders by their key: a trade of the person's own beside it, or a grid of theirs on the same
 *   market, never pays the author anything. A Demo copy's fills are paper: never one of the books' fills.
 * - **The books** (`copyShare`), in whole micro-USDC: RXN's fee on the copy's fills added up, the author's share of that
 *   sum rounded **down** (`sum × bps ÷ 10 000`, without a float), and what RXN keeps. A share of RXN's fee only — never of
 *   the copy's profit, which would be managing someone else's money: a losing copy and a winning one pay the author the
 *   same share of the same fees.
 * - **The bounds**: a share is whole basis points of RXN's fee from 0 to 9 999 — the most Hyperliquid's sub-builders may
 *   take, the builder always keeping a part; a fee is whole micro-USDC, never below zero; a sum that would pass a safe
 *   integer is refused rather than rounded. A bot of RXN's own has no author: its share is 0 whatever the setting.
 * - **The way it would be paid** (`copyAuthorClaim`): the author's claim on an order of the copy in the sub-builders'
 *   own shape (`sub-builders.ts`: the role, the address, the share in units of 0.001 % of the builder fee). Null while
 *   there is nothing to pay — no author, a share of 0, a copy in Demo, or one not bound to an account and its key. Writing it on an order is the sub-builders' module's alone,
 *   behind its own switch; nothing here sends or pays anything.
 * - **RXN's part of a paper fee** (`rxnPartMicro`): Demo charges one of a few known pairs of rates on each fill
 *   (Hyperliquid's and RXN's together); the pair whose total is nearest the fill's own rate says which share of its fee
 *   is RXN's — rounded down.
 *
 * Pure, no words. Relative imports only: `node --test` imports this module directly.
 */

import { SHARE_UNITS_PER_BPS, type ShareClaim } from "./sub-builders.ts";

const BPS = 10_000;
const ADDRESS = /^0x[0-9a-f]{40}$/;
const KEY = /^[0-9a-f]{6}$/;
const BOT_ID = /^[a-z0-9][a-z0-9-]{1,47}$/;

export const COPY_SHARE = {
  /**
   * The largest share of RXN's fee an author may take: 9 999 bps, the most Hyperliquid's sub-builders may take of one
   * order's builder fee. What a deployment sets is its own choice under this.
   */
  maxBps: BPS - 1,
} as const;

export type CopyWhere = "demo" | "live";

export type CopyBinding = Readonly<{
  version: 2;
  /** The bot's id: its page is rxn.gg/bots/<id>. */
  bot: string;
  /** The author's address, lower case; null — a bot of RXN's own, nobody to share with. */
  author: string | null;
  /** The market, as Hyperliquid names it. */
  coin: string;
  where: CopyWhere;
  /** With real money, the copier's account, lower case: only its fills are the copy's. Null in Demo. */
  account: string | null;
  startedAt: number;
  /** When it stopped; null — it runs. */
  stoppedAt: number | null;
  /** The author's share of RXN's fee on the copy, whole bps of that fee, as set when the copy started. */
  shareBps: number;
  /** The copy's own orders on the account: the grid's key, three bytes in hex; null — not known, or Demo. */
  key: string | null;
}>;

export type CopyBindingProblem = "VERSION" | "BOT" | "AUTHOR" | "COIN" | "WHERE" | "ACCOUNT" | "TIME" | "SHARE" | "KEY";

const wholeBps = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= COPY_SHARE.maxBps;

/** Why a binding cannot be kept; null — it can. */
export function copyBindingProblem(b: CopyBinding): CopyBindingProblem | null {
  if (b?.version !== 2) return "VERSION";
  if (typeof b.bot !== "string" || !BOT_ID.test(b.bot)) return "BOT";
  if (b.author !== null && (typeof b.author !== "string" || !ADDRESS.test(b.author))) return "AUTHOR";
  if (typeof b.coin !== "string" || b.coin === "" || b.coin.length > 32) return "COIN";
  if (b.where !== "demo" && b.where !== "live") return "WHERE";
  if (b.where === "demo" ? b.account !== null : typeof b.account !== "string" || !ADDRESS.test(b.account)) return "ACCOUNT";
  if (!Number.isSafeInteger(b.startedAt) || b.startedAt <= 0) return "TIME";
  if (b.stoppedAt !== null && (!Number.isSafeInteger(b.stoppedAt) || b.stoppedAt < b.startedAt)) return "TIME";
  if (!wholeBps(b.shareBps)) return "SHARE";
  if (b.key !== null && (b.where === "demo" || typeof b.key !== "string" || !KEY.test(b.key))) return "KEY";
  return null;
}

/** The share a copy pays its author: the binding's, or 0 for a bot of RXN's own. */
export const shareOfBinding = (b: Pick<CopyBinding, "author" | "shareBps">): number => (b.author === null ? 0 : b.shareBps);

/** «rxngrid» in hex: the first seven bytes of a grid order's id (`lib/trading/algo/grid.ts`), said here so this module stands alone. */
const GRID_TAG = "72786e67726964";

/** A fill as the books read it: on whose account, which market, when, and the order's id. */
export type CopyFill = Readonly<{ account: string; coin: string; time: number; cloid?: string | null }>;

/**
 * Whether a fill is the copy's: a copy with real money only, bound to its account and its grid's key — that account,
 * its market, between its start and its stop, and one of its own orders (the grid's tag and key at the head of the
 * order's id). A Demo copy owns no fill of the books: paper is never money.
 */
export function copyOwns(b: CopyBinding, fill: CopyFill): boolean {
  if (b.where !== "live" || b.account === null || b.key === null) return false;
  if (typeof fill.account !== "string" || fill.account.toLowerCase() !== b.account) return false;
  if (fill.coin !== b.coin || !Number.isFinite(fill.time) || fill.time < b.startedAt) return false;
  if (b.stoppedAt !== null && fill.time > b.stoppedAt) return false;
  return typeof fill.cloid === "string" && fill.cloid.toLowerCase().startsWith(`0x${GRID_TAG}${b.key}`);
}

export type CopyShare = Readonly<{
  /** Fills counted. */
  fills: number;
  /** RXN's fee on them, the author's share of it, and what RXN keeps — whole micro-USDC. */
  rxnFeeMicro: number;
  authorMicro: number;
  rxnKeepsMicro: number;
}>;

/**
 * RXN's fee on a copy's fills and the author's share of it: the fees added up, the share of the sum rounded down. Each
 * fee whole micro-USDC and never below zero; the share whole bps of RXN's fee, 0 to 10 000. Throws on a figure that is
 * not one — a book is never kept on a guess.
 */
export function copyShare(fees: readonly Readonly<{ rxnFeeMicro: number }>[], shareBps: number): CopyShare {
  if (!wholeBps(shareBps)) throw new Error(`copy share: the author's share must be whole bps of RXN's fee, 0 to ${COPY_SHARE.maxBps}, not ${shareBps}`);
  let sum = 0n;
  for (const f of fees) {
    const fee = f.rxnFeeMicro;
    if (typeof fee !== "number" || !Number.isSafeInteger(fee) || fee < 0) throw new Error(`copy share: RXN's fee on a fill must be whole micro-USDC, 0 or more, not ${String(fee)}`);
    sum += BigInt(fee);
  }
  if (sum > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("copy share: the fees pass what a book can hold");
  const author = (sum * BigInt(shareBps)) / BigInt(BPS);
  return { fills: fees.length, rxnFeeMicro: Number(sum), authorMicro: Number(author), rxnKeepsMicro: Number(sum - author) };
}

/**
 * A copy's books from its binding and the fills read: only the copy's own fills count (`copyOwns`), at the share it
 * started with. A binding that is not whole books nothing; a Demo copy books nothing.
 */
export function copyBooks(b: CopyBinding, fills: readonly (CopyFill & Readonly<{ rxnFeeMicro: number }>)[]): CopyShare {
  if (copyBindingProblem(b) !== null) return copyShare([], 0);
  return copyShare(
    fills.filter((f) => copyOwns(b, f)),
    shareOfBinding(b),
  );
}

/**
 * The author's claim on an order of the copy, in the shape Hyperliquid's sub-builders take (`sub-builders.ts`
 * `ShareClaim`): the author's address and the share in the wire's units — exact, 1 bp of the fee is 10 units. `user` —
 * whether Hyperliquid knows the address as a user, when read. Null — nothing to claim: a bot of RXN's own, or a share of 0.
 */
export function copyAuthorClaim(b: CopyBinding, user: boolean | null = null): ShareClaim | null {
  const bps = shareOfBinding(b);
  if (b.author === null || bps === 0 || copyBindingProblem(b) !== null || b.where !== "live" || b.account === null || b.key === null) return null;
  return { role: "author", address: b.author, units: bps * SHARE_UNITS_PER_BPS, user };
}

/** A pair of rates a paper fill may be charged: the total of Hyperliquid's and RXN's, and RXN's part of it — fractions. */
export type RatePair = Readonly<{ total: number; rxn: number }>;

/**
 * RXN's part of a paper fill's fee, in whole micro-USDC: the fill's own rate (`feeMicro ÷ notionalMicro`) is matched to
 * the nearest of the `pairs` Demo charges, and its RXN share of the fee kept, rounded down. 0 for a fill with no fee or
 * no notional; never more than the fee.
 */
export function rxnPartMicro(feeMicro: number, notionalMicro: number, pairs: readonly RatePair[]): number {
  if (!Number.isSafeInteger(feeMicro) || !Number.isSafeInteger(notionalMicro) || feeMicro <= 0 || notionalMicro <= 0) return 0;
  const usable = pairs.filter((p) => Number.isFinite(p.total) && Number.isFinite(p.rxn) && p.total > 0 && p.rxn >= 0 && p.rxn <= p.total);
  if (usable.length === 0) return 0;
  const rate = feeMicro / notionalMicro;
  const pair = usable.reduce((a, b) => (Math.abs(b.total - rate) < Math.abs(a.total - rate) ? b : a));
  return Math.min(feeMicro, Math.floor((feeMicro * pair.rxn) / pair.total + 1e-9));
}
