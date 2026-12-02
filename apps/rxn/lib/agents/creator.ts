/**
 * A creator's page: what one wallet published, the versions of their code, the runs, and what they earned —
 * read from the very statements the payouts are made from (`../partners/books.ts`): each week's agent lines, their RXN
 * fee from Hyperliquid's builder file and the creator's share of it (`AGENT.creatorShareBps`), as the weekly job wrote
 * them. Nothing here works a share out again: it only adds up the lines of one creator, week by week.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { AgentLine, Run } from './ledger.ts';
import { runsByVersion, type Version } from './source.ts';

/** A wallet as a creator's page reads it: lower case, or null when it is not one. */
export function creatorAddressOf(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const t = text.trim().toLowerCase();
  return /^0x[0-9a-f]{40}$/.test(t) ? t : null;
}

/** The creator's page on the English site; `localePath` puts it into a language. */
export const creatorPath = (address: string): string => `/agents/creator/${address.toLowerCase()}`;

/** One week of a creator's agents, as the statement holds it. */
export type CreatorWeek = Readonly<{
  start: string;
  end: string;
  /** RXN's fee their agents' runs paid that week, from the builder file. */
  feesMicro: number;
  /** The creator's share of it, as the statement credits it. */
  earnedMicro: number;
  /** Their agents with a line that week. */
  agents: number;
}>;

/** The weeks a creator's agents have lines in, newest first, and their sums over every week kept. */
export function creatorWeeksOf(weeks: readonly Readonly<{ start: string; end: string; lines: readonly AgentLine[] }>[], address: string): Readonly<{ weeks: readonly CreatorWeek[]; feesMicro: number; earnedMicro: number }> {
  const who = address.toLowerCase();
  const out: CreatorWeek[] = [];
  for (const w of weeks) {
    const own = w.lines.filter((l) => l.creator === who);
    if (!own.length) continue;
    out.push({ start: w.start, end: w.end, feesMicro: own.reduce((a, l) => a + l.feesMicro, 0), earnedMicro: own.reduce((a, l) => a + l.earnedMicro, 0), agents: new Set(own.map((l) => l.agent)).size });
  }
  out.sort((a, b) => (a.start < b.start ? 1 : -1));
  return { weeks: out, feesMicro: out.reduce((a, w) => a + w.feesMicro, 0), earnedMicro: out.reduce((a, w) => a + w.earnedMicro, 0) };
}

/** An agent's runs on its creator's page: how many, how many still within their days, the last one signed, and by version. */
export type AgentRuns = Readonly<{
  total: number;
  running: number;
  lastAt: number | null;
  byVersion: ReturnType<typeof runsByVersion>;
}>;

export function agentRunsOf(runs: readonly Run[], agent: string, versions: readonly Version[], now: number): AgentRuns {
  const own = runs.filter((r) => r.agent === agent);
  return {
    total: own.length,
    running: own.filter((r) => r.from <= now && now < r.until).length,
    lastAt: own.length ? Math.max(...own.map((r) => r.from)) : null,
    byVersion: runsByVersion(versions, own),
  };
}
