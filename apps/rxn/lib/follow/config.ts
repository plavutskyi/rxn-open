/**
 * «Follow»'s money: RXN's rate on every order of a copy and the author's share of it — set by configuration,
 * read from the deployment, never a constant of the code. A copy signs the rate and the share it starts with (their sha256
 * is in its mandate, `engine/follow.ts`): a change here moves new copies only, never one already running.
 *
 * - `RXN_FOLLOW_TENTHS` — RXN's rate in Hyperliquid's tenths of a basis point, 0 to 50 (the 5 bps a person approves once).
 *   Unset, or not a whole number in that range — the algorithms' rate on an order that takes, 2 bps (`BOT_TENTHS.taker`):
 *   every order of a copy takes. The research's 5 bps is `50`, once a deployment sets it.
 * - `RXN_FOLLOW_AUTHOR_BPS` — the author's share of RXN's fee, in bps of it, 0 to 10 000, paid only on a fill after which
 *   the copy stands above its best (`engine/copy.ts`, `followBook`). Unset — 0: a leader earns nothing until a share is
 *   set. Nothing pays it yet; the books count it.
 * - `RXN_ARENA_AUTHOR_BPS` — a bot copy's: the author's share of RXN's fee on every fill of a copy of their bot
 *   (`copyShareOf`), 0 to 9 999. Unset — 0.
 * - `RXN_FOLLOW_STORE=fixtures` — made-up leaders and bots to look at the pages on this machine; refused on any deployment.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { BOT_TENTHS } from '../../engine/bot-rates.ts';
import { COPY_SHARE } from '../../engine/copy-share.ts';
import { RYNTRA_PERP_FEE_TENTHS_BPS } from '../../engine/market.ts';

type Env = Readonly<Record<string, string | undefined>>;

export type FollowRates = Readonly<{
  rateTenths: number;
  authorBps: number;
  /** Whether the deployment named each, or the default stands. */
  named: Readonly<{ rate: boolean; author: boolean }>;
}>;

const whole = (value: string | undefined, max: number): number | null => {
  const text = value?.trim() ?? '';
  if (!/^\d+$/.test(text)) return null;
  const n = Number(text);
  return Number.isSafeInteger(n) && n <= max ? n : null;
};

export function followRatesOf(env: Env = process.env): FollowRates {
  const rate = whole(env.RXN_FOLLOW_TENTHS, RYNTRA_PERP_FEE_TENTHS_BPS);
  const author = whole(env.RXN_FOLLOW_AUTHOR_BPS, 10_000);
  return { rateTenths: rate ?? BOT_TENTHS.taker, authorBps: author ?? 0, named: { rate: rate !== null, author: author !== null } };
}

/**
 * A bot copy's money: the share of RXN's fee on every fill of a copy of a published bot that is the bot's author's —
 * `RXN_ARENA_AUTHOR_BPS`, in bps of RXN's fee, 0 to 9 999 — the most Hyperliquid's sub-builders may take of one order's
 * builder fee (`engine/copy-share.ts` `COPY_SHARE`). On every fill of a copy with real money, win or lose: a share of
 * the fee, never of the copy's profit; a copy in Demo pays nothing. Unset, or not a whole number in that range — 0: an
 * author earns nothing until a share is set. A copy keeps the share it started with; a bot of RXN's own pays nobody. Nothing pays
 * it yet: the books count it, and the way it would be paid — a sub-builder on each order — stays behind its own switch.
 */
export function copyShareOf(env: Env = process.env): Readonly<{ bps: number; named: boolean }> {
  const bps = whole(env.RXN_ARENA_AUTHOR_BPS, COPY_SHARE.maxBps);
  return { bps: bps ?? 0, named: bps !== null };
}
