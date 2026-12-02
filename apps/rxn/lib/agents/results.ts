/**
 * An agent's results card from the very statements its passport reads (`passport.ts`): the ranking's
 * span — the last `AGENT.rankWeeks` statements — and its whole record, each with the volume of its own orders' fills
 * beside it and its net week by week as the card's line. Nothing is counted here that the statements do not hold: no win
 * rate (they keep none), no figure of an older week that the passport does not count either.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { netOfLine } from './ledger.ts';
import type { Listing } from './listing.ts';
import { spanOf, type StatementWeek } from './passport.ts';
import { AGENT } from './rules.ts';
import { bannedIn } from '../share/card.ts';
import { agentResultsOf, DAY_MS, type ResultsView } from '../share/results.ts';

export type AgentResults = Readonly<{ weeks: ResultsView | null; all: ResultsView | null; rankWeeks: number }>;

function viewOf(weeks: readonly StatementWeek[], listing: Listing, rank: number | null): ResultsView | null {
  const published = new Date(listing.at).toISOString().slice(0, 10);
  const kept = weeks.filter((w) => w.end >= published);
  const span = spanOf(kept, listing.id, published);
  let volume = 0;
  let net = 0;
  const curve: { t: number; v: number }[] = [];
  for (const w of kept) {
    const line = w.lines.find((l) => l.agent === listing.id);
    if (!line) continue;
    volume += line.volumeMicro;
    net += netOfLine(line) / 1e6;
    curve.push({ t: Date.parse(`${w.end}T00:00:00Z`) + DAY_MS - 1, v: net });
  }
  // «Last N weeks» says the statements its days cover: a record of two statements has two.
  return agentResultsOf(span, { name: listing.name, weeks: rank === null ? null : Math.max(1, Math.min(rank, kept.length)), volumeMicro: volume, curve });
}

/** The agent's two cards: the ranking's span and the whole record. Only an agent that places orders has figures. */
export function agentResults(input: Readonly<{ listing: Listing; weeks: readonly StatementWeek[]; trades: boolean }>): AgentResults {
  // An agent whose name RXN may not say gets no card (`card.ts` `BANNED`): its creator's words go nowhere.
  if (!input.trades || bannedIn(input.listing.name, true)) return { weeks: null, all: null, rankWeeks: AGENT.rankWeeks };
  const sorted = [...input.weeks].sort((a, b) => (a.end < b.end ? -1 : 1));
  return { weeks: viewOf(sorted.slice(-AGENT.rankWeeks), input.listing, AGENT.rankWeeks), all: viewOf(sorted, input.listing, null), rankWeeks: AGENT.rankWeeks };
}
