/**
 * What rxn.gg/agents/arena says, decided apart from how it is drawn: the season's facts only once RXN's
 * season is open; an untouched board as one action, not a table of dashes; a Demo table only when it has something
 * counted; the read line under «How the arena counts», never over the table. `components/agents/Arena.tsx`
 * draws exactly this, so a test of it is a test of the page. Pure; relative imports only.
 */

import type { ArenaRow, Season } from '../../engine/arena.ts';
import type { ArenaSnapshot } from './arena-read.ts';
import type { ArenaAgent } from './view.ts';

export type ArenaData = Readonly<{ season: Season; open: boolean; snapshot: ArenaSnapshot | null; agents: Readonly<Record<string, ArenaAgent>> }>;

export type ArenaPage = Readonly<{
  /** The season's facts over the page, or none before RXN's season opens: no «Season 1», no dates, no day. */
  head: Readonly<{ n: number; from: number; to: number; day: number; days: number }> | null;
  /** The live board: not read just now, untouched (one action), a table, or no agent at all. */
  live: 'unavailable' | 'first' | 'table' | 'empty';
  /** The untouched board's one action: the agent to run first, and whether «All agents» stands quietly beside it. */
  first: Readonly<{ agent: string; others: boolean }> | null;
  /** Demo: a table only with something counted; else one short line; or no agent there; or, the board not read, said so. */
  practice: 'table' | 'none' | 'empty' | 'unread';
  /** The words that would say «this season» before there is one. */
  idle: 'row.idle' | 'row.idlePlain';
  /** An empty feed's words — or, the board not read just now, that it was not read: never «Nothing has filled yet». */
  feedEmpty: 'feed.empty' | 'feed.emptyPlain' | 'unread';
  /** How the stretch is counted: RXN's season, or every run from the first before it. */
  rule: 'rules.season' | 'rules.before';
  /** When the board was read, from how many accounts — under «How the arena counts». */
  read: Readonly<{ at: number; accounts: number; unread: number; checked: string | null }> | null;
}>;

/** A row no run has touched yet: no account, no fill — a line of dashes says nothing. */
export const untouched = (row: ArenaRow): boolean => row.accounts === 0 && row.fills === 0;

/** Whether an agent takes a run now: on the market, trading. */
export function runnableOf(agents: ArenaData['agents'], id: string): boolean {
  const known = agents[id];
  return known?.standing === 'open' && (known.listing.mode ?? 'trade') === 'trade';
}

export function arenaPageOf(view: ArenaData | null): ArenaPage {
  const snap = view?.snapshot ?? null;
  const live = snap?.board.live ?? [];
  const practice = snap?.board.practice ?? [];
  const open = Boolean(view?.open);
  const season = open && view ? view.season : null;
  const fresh = live.length > 0 && live.every(untouched);
  // The board not read just now: nothing below may say «no agent» or «nothing filled» — it was not read.
  const unread = !snap && view !== null;
  const runnable = view ? live.filter((row) => runnableOf(view.agents, row.agent)) : [];
  return {
    head: season ? { n: season.n, from: season.from, to: season.to, day: season.day, days: season.days } : null,
    live: unread ? 'unavailable' : fresh ? 'first' : live.length ? 'table' : 'empty',
    first: fresh && runnable.length ? { agent: runnable[0]!.agent, others: runnable.length > 1 } : null,
    practice: unread ? 'unread' : !practice.length ? 'empty' : practice.some((row) => row.proof !== 'none' || !untouched(row)) ? 'table' : 'none',
    idle: open ? 'row.idle' : 'row.idlePlain',
    feedEmpty: unread ? 'unread' : open ? 'feed.empty' : 'feed.emptyPlain',
    rule: open ? 'rules.season' : 'rules.before',
    read: snap && snap.readThrough !== null && !fresh ? { at: snap.readThrough, accounts: snap.accounts, unread: snap.unread, checked: snap.checkedThrough ?? null } : null,
  };
}
