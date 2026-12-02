/**
 * A person's place in the Community Cup, the moment their wallet connects:
 *
 * - **joined** — their own row: their team, return, every gate with what they have and what it needs, their streak points
 *   and place; joined since the cup was last read — their team, and nothing read yet (`joinedPlace`);
 * - **not yet** — where their open Hyperliquid history would put them (`historyPlace`): their account's return over the
 *   cup's days so far (before the cup starts, over the last seven days), set among the returns of the cup's entrants. Only
 *   a look: the cup counts a wallet from the moment it joins, and nothing before.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { accountPnlBetween, drawdownBetween, peakValueBetween, type AccountWindows } from '../../engine/competition.ts';
import { gateChecks, missOf, type CupMiss, type GateCheck } from '../../engine/cup.ts';
import { spanOf } from './plan.ts';
import type { CupWorld } from './read.ts';

const DAY_MS = 86_400_000;
/** Before the cup starts, a history is read over this many days. */
export const HISTORY_DAYS = 7;

export type Place = Readonly<{
  /** The wallet, lower case. */
  address: string;
  joined: boolean;
  team: string | null;
  returnBps: number | null;
  pnlUsd: number | null;
  capitalUsd: number | null;
  drawdownBps: number | null;
  /** Its place by return among the entrants with one, and how many those are; null — no return, or no place of its own. */
  rank: number | null;
  of: number;
  /** Joined: every gate; not yet — null. */
  checks: readonly GateCheck[] | null;
  miss: CupMiss | null;
  streak: number | null;
  streakRank: number | null;
  /** Not yet: the days the history was read over. */
  from: number | null;
  until: number | null;
}>;

/** Where a return would stand among the entrants' own returns (a group of linked entrants has none): 1 + how many are higher. */
function rankAmong(world: CupWorld, returnBps: number | null, self: string | null): Readonly<{ rank: number | null; of: number }> {
  const others = world.entrants.filter((e) => e.returnBps !== null && e.address !== self && !e.teamOnly).map((e) => e.returnBps!);
  if (returnBps === null) return { rank: null, of: others.length + (self ? 1 : 0) };
  return { rank: 1 + others.filter((r) => r > returnBps).length, of: others.length + 1 };
}

/** A joined wallet's own place; null — it is not in the cup. */
export function cupPlace(world: CupWorld, address: string): Place | null {
  const e = world.entrants.find((x) => x.address === address.toLowerCase());
  if (!e) return null;
  const s = world.streak.find((x) => x.address === e.address);
  return {
    address: e.address,
    joined: true,
    team: e.team,
    returnBps: e.returnBps,
    pnlUsd: e.pnlUsd,
    capitalUsd: e.capitalUsd,
    drawdownBps: e.drawdownBps,
    // A group of linked entrants of its team counts for the team only: no place of its own.
    ...rankAmong(world, e.teamOnly ? null : e.returnBps, e.address),
    checks: gateChecks(e),
    miss: missOf(e) ?? (e.teamOnly ? 'linked' : null),
    streak: s?.points ?? 0,
    streakRank: s?.rank ?? null,
    from: null,
    until: null,
  };
}

/** A wallet that joined since the cup was last read: its team, every figure still to read. */
export function joinedPlace(world: CupWorld, address: string, team: string): Place {
  return { address: address.toLowerCase(), joined: true, team, returnBps: null, pnlUsd: null, capitalUsd: null, drawdownBps: null, rank: null, of: world.entrants.filter((e) => e.returnBps !== null).length + 1, checks: null, miss: 'unread', streak: 0, streakRank: null, from: null, until: null };
}

/** Where a wallet's open history would put it: over the cup's days so far, or the last week before the cup starts. */
export function historyPlace(world: CupWorld, address: string, windows: AccountWindows | null, now: number): Place {
  const { start, end } = spanOf(world.plan);
  const from = now < start ? now - HISTORY_DAYS * DAY_MS : start;
  const until = Math.min(now, end);
  const pnl = accountPnlBetween(windows, from, until);
  const capital = peakValueBetween(windows, from, until);
  const base = capital !== null && capital > 0 ? capital : null;
  const dd = drawdownBetween(windows, from, until, base);
  const returnBps = pnl !== null && base !== null ? Math.round((pnl / base) * 10_000) : null;
  const among = now < start ? { rank: null, of: world.entrants.length } : rankAmong(world, returnBps, null);
  return {
    address: address.toLowerCase(),
    joined: false,
    team: null,
    returnBps,
    pnlUsd: pnl === null ? null : Math.round(pnl * 100) / 100,
    capitalUsd: capital === null ? null : Math.round(capital * 100) / 100,
    drawdownBps: dd === null ? null : Math.round(dd * 10_000),
    ...among,
    checks: null,
    miss: null,
    streak: null,
    streakRank: null,
    from,
    until,
  };
}
