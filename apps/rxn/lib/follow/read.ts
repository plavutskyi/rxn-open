/**
 * What the follow window reads: the leaders of an agent from RXN's server (`/api/follow`), and one leader's account
 * and last 30 days of fills from Hyperliquid's public info — the same answers anyone can read, no key, no wallet.
 *
 * Browser. Relative imports only.
 */

import type { SignedCopyable } from '../../engine/copyable.ts';
import { info } from '../portfolio/read.ts';
import { fillPages, leaderOf, type LeaderRead } from './window.ts';

const DAY_MS = 86_400_000;

/** Through the page's one reader of Hyperliquid (`lib/portfolio/read.ts`): its limits and its keeping. */
const post = (body: unknown, signal?: AbortSignal): Promise<unknown> => info(body, undefined, signal);

/** The leaders of agent n (0 — traders) who let others copy them now; null — not read. */
export async function readLeaders(agent: number, signal?: AbortSignal): Promise<readonly SignedCopyable[] | null> {
  try {
    const res = await fetch(`/api/follow?agent=${agent}`, { cache: 'no-store', signal });
    if (!res.ok) return null;
    const body = (await res.json()) as { leaders?: unknown };
    return Array.isArray(body.leaders) ? (body.leaders as SignedCopyable[]) : null;
  } catch {
    return null;
  }
}

/**
 * One leader's account now — perps, USDC in spot and the account's mode — and their last 30 days of fills — every page of them (`fillPages`), each fill as Hyperliquid
 * wrote it, so an agent's own are told by their cloid; null — not read. `agent` above zero — the month is that agent's.
 */
export async function readLeader(leader: string, agent: number, now: number, signal?: AbortSignal): Promise<LeaderRead | null> {
  try {
    const [state, spot, mode, month] = await Promise.all([
      post({ type: 'clearinghouseState', user: leader }, signal),
      post({ type: 'spotClearinghouseState', user: leader }, signal),
      /* The mode decides only whether spot and perps are one money: not read — both summed, a smaller copy. */
      post({ type: 'userAbstraction', user: leader }, signal).catch(() => null),
      fillPages((startTime) => post({ type: 'userFillsByTime', user: leader, startTime, aggregateByTime: false }, signal), now - 30 * DAY_MS),
    ]);
    return month ? leaderOf(state, month.fills, now, { agent, through: month.whole ? now : month.through, spot, mode }) : null;
  } catch {
    return null;
  }
}
