/**
 * The RXN Cup's board as a page draws it: one cup — RXN's own, or a community's — from the wallets that joined
 * it, every figure the engine's (`engine/cup-pool.ts`). A wallet plays in the cup it signed for, and only there. A wallet
 * never read yet is not on the board until it is, and the board says how many wait; terms that changed (another share, a
 * partner's code since) count from the moment they changed, what came before stands. The season is in review only once
 * every wallet is counted to its last day.
 *
 * The clock draws the boards (`cron.ts`) and keeps them; a page reads the one kept — one read, whoever looks.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { CASHBACK } from '../../engine/cashback.ts';
import { CUP_POOL, payoutsOf, perMillionOf, phaseOf, poolOf, seasonOf, standingsOf, type DayAllowance, type Entry, type GateMiss, type Pool, type QualityMiss, type SeasonPhase } from '../../engine/cup-pool.ts';
import type { CupPoolSetup } from './flag.ts';
import { countFromOf, PARTNER_RESERVE_BPS, type Named } from './read.ts';
import { UNPROVEN_WHY, type Joined, type KeptWallet, type UnprovenWhy } from './store.ts';

/** A wallet's line on the board. */
export type BoardRow = Readonly<{
  address: string;
  place: number | null;
  miss: GateMiss | null;
  volumeMicro: number;
  days: number;
  /** The result of all its perp fills of the season and its deepest fall. */
  pnlMicro: number;
  drawdownMicro: number;
  qualityPlace: number | null;
  qualityMiss: QualityMiss | null;
  /** Its share of the pool as the season stands, if it ended now — paid only once the table is checked by hand. */
  prizeMicro: number;
  /** Volume of its fills no placing transaction proved — never counted —, and the main why (`UnprovenWhy`). */
  unprovenMicro: number;
  why: UnprovenWhy | null;
}>;

export type Board = Readonly<{
  v: 4;
  /** When the season's cup was closed for good before its end (null — it was not): the page says so. */
  closedAt: number | null;
  /** Null — RXN's own cup; else the community's code. */
  community: string | null;
  from: string;
  last: string;
  start: number;
  end: number;
  phase: SeasonPhase;
  /**
   * The share of RXN's fee the joined wallets fill the pool at: the season's here, or — with none set here (switched off,
   * or taken away mid-season) — the most any of this cup's wallets is counted at, or its join named; 0 — none.
   */
  shareBps: number;
  /** The share a new join would be counted at: the season's here; 0 — no join now. */
  joinShareBps: number;
  /**
   * No join in this season whatever its share — the cup reads as closed (the word, sub-builders), was closed for good, or
   * its days overlap another season's (`page.ts`): the page says so, not «once a share is set».
   */
  joinClosed: boolean;
  /** Every wallet's fills are counted up to (not including) this moment: the oldest of the wallets' counts. */
  through: number;
  /** The oldest reading of a wallet on the board — every wallet was read since; null — none read yet. */
  oldestAt: number | null;
  /** Wallets that joined but are not counted yet. */
  waiting: number;
  pool: Pool;
  /** What a million of taker volume gives, at the nominal rates — the projection before any volume. */
  perMillion: ReturnType<typeof perMillionOf>;
  rows: readonly BoardRow[];
  placed: number;
  paidMicro: number;
  /** When the clock drew it. */
  at: number;
}>;

/** The share a new join would be counted at under a setup: none while the cup reads as closed. */
export const joinShareOf = (setup: CupPoolSetup): number => (setup.mode === 'closed' ? 0 : setup.shareBps);

/** Hidden past this many lines. */
export const ROWS_MAX = 300;

export type KeptLine = Readonly<{ address: string; joined: Joined; kept: KeptWallet | null }>;

/**
 * The board of one cup: `community` — its code, or null for RXN's own. `allowance` — RXN's income each day, across every
 * cup (`engine/cup-pool.ts` `dayAllowanceOf`; null — no ceiling: a made-up season). `excluded` — wallets the check by hand
 * took out of this season.
 */
export function boardOf(lines: readonly KeptLine[], named: Named, community: string | null, setup: CupPoolSetup, now: number, allowance: DayAllowance | null, excluded: ReadonlySet<string> = new Set(), closedAt: number | null = null): Board {
  const { start, end, last } = seasonOf(setup.from);
  const mine = lines.filter((l) => l.joined.cup === community);
  const read = mine.filter((l): l is KeptLine & { kept: KeptWallet } => l.kept !== null && l.kept.tally.from === countFromOf(setup, l.joined) && l.kept.readAt >= 0);
  const entries: Entry[] = read.map((l) => ({ address: l.address, tally: l.kept.tally, complete: l.kept.complete }));
  const pool = poolOf(entries.map((e) => e.tally), CUP_POOL, allowance);
  const standings = standingsOf(entries, CUP_POOL, excluded);
  const paid = payoutsOf(pool.poolMicro, standings);
  const prizeOf = new Map(paid.payouts.map((p) => [p.address, p.micro]));
  const keptOf = new Map(read.map((l) => [l.address, l.kept]));
  const whyOf = (address: string): UnprovenWhy | null => {
    const w = keptOf.get(address)?.why ?? {};
    return UNPROVEN_WHY.filter((k) => (w[k] ?? 0) > 0).sort((a, b) => (w[b] ?? 0) - (w[a] ?? 0))[0] ?? null;
  };
  const rows = standings.slice(0, ROWS_MAX).map(
    (s): BoardRow => ({
      address: s.address,
      place: s.place,
      miss: s.miss,
      volumeMicro: s.volumeMicro,
      days: s.days,
      pnlMicro: s.quality.pnlMicro,
      drawdownMicro: s.quality.drawdownMicro,
      qualityPlace: s.qualityPlace,
      qualityMiss: s.qualityMiss,
      prizeMicro: prizeOf.get(s.address) ?? 0,
      unprovenMicro: keptOf.get(s.address)?.tally.unprovenMicro ?? 0,
      why: whyOf(s.address),
    }),
  );
  const phase = phaseOf(setup.from, now, CASHBACK.settleMs);
  // In review only once every wallet is counted to the last day.
  const limit = closedAt !== null ? Math.min(end, closedAt) : end;
  // The share the joined wallets are counted at (`read.ts` `termsOf`): the season's here, else their own — and their own
  // once the cup is closed, whatever is set here: nothing counts at it any more.
  const own = mine.reduce((n, l) => Math.max(n, l.kept?.terms.shareBps || l.joined.shareBps || 0), 0);
  const shut = setup.mode === 'closed' || closedAt !== null;
  const shareBps = shut ? own : setup.shareBps > 0 ? setup.shareBps : own;
  const whole = mine.length === read.length && read.every((l) => l.kept.tally.through >= limit - 1);
  return {
    v: 4,
    // Closed at the season's end is not closed early: the page says nothing of it then.
    closedAt: closedAt !== null && closedAt < end ? closedAt : null,
    community,
    from: setup.from,
    last,
    start,
    end,
    phase: phase === 'review' && !whole ? 'settling' : phase,
    shareBps,
    joinShareBps: joinShareOf(setup),
    joinClosed: setup.mode === 'closed' || closedAt !== null,
    through: read.length ? Math.max(start, Math.min(end, ...read.map((l) => l.kept.tally.through + 1))) : start,
    oldestAt: read.length ? Math.min(...read.map((l) => l.kept.readAt)) : null,
    waiting: mine.length - read.length,
    pool,
    perMillion: perMillionOf(shareBps, community === null ? 0 : PARTNER_RESERVE_BPS, CUP_POOL, false),
    rows,
    placed: standings.filter((s) => s.place !== null).length,
    paidMicro: paid.paidMicro,
    at: now,
  };
}

/**
 * The board a page shows before the clock's first one fits: nothing counted, under this switch — and the close for good
 * written already (`closedAt`), so it offers no join the door would refuse.
 */
export const boardBeforeClockOf = (setup: CupPoolSetup, community: string | null, now: number, closedAt: number | null): Board => boardOf([], () => false, community, setup, now, {}, new Set(), closedAt);

/** A board kept by the clock, read back: null — none, or one of another version or season. */
export function keptBoardOf(raw: unknown, setup: CupPoolSetup, community: string | null): Board | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Board;
  return b.v === 4 && b.from === setup.from && b.community === community && b.joinShareBps === joinShareOf(setup) && Number.isFinite(b.shareBps) && Array.isArray(b.rows) && Number.isFinite(b.at) ? b : null;
}
