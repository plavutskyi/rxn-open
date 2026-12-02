import type { OwnFunding } from '../../engine/funding.ts';
import { heldTrades, journalFillsOf, ownFundingKnown, ownFundingSpans, tradeFundingRead, unreadParts, type Span } from '../../engine/trade-journal.ts';
import { readOwnFundingWith, withFunding, type FundingAsk, type KeptFunding } from './own-funding.ts';
import { byOfCloid } from './receipts.ts';

/**
 * The funding of an account's trades for rxn.gg/journal, as the engine plans it for both journals: the spans
 * its trades stand on (`engine/trade-journal.ts` `ownFundingSpans` — a span of more rows than a page cut into pieces, the
 * pieces the newest first), less what an earlier visit read and kept (`unreadParts`); a span with no hour mark in it is
 * read without asking; each piece page by page (`own-funding.ts`). What was read stays with the spans it covers for the
 * next visit, which goes on where this one stopped. A trade is funded only where every hour of it was read and the venue
 * gives its market's funding under its name (`tradeFundingRead`); any other is after fees only, and says so.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

/** An hour's payment shows in `userFunding` a moment after the hour: what was read is kept as read up to this long before. */
export const FUNDING_SETTLE_MS = 5 * 60_000;

export const NO_FUNDING: KeptFunding = { rows: [], read: [] };

/** Which of the account's closed trades a read is for — by market and opening moment; none said — all of them. */
export type FundingOnly = (trade: Readonly<{ coin: string; openedAt: number }>) => boolean;

/** The pieces of `userFunding` the account's trades stand on (`only` — those of them), less what was read, the newest first. */
export function fundingParts(fillsBody: unknown, account: string, kept: KeptFunding, now: number, only?: FundingOnly): readonly Span[] {
  const owner = account.toLowerCase();
  const fills = journalFillsOf(fillsBody, owner, byOfCloid) ?? [];
  const held = heldTrades(owner, fills);
  const own = held.filter((t) => t.closedAt !== null && (!only || only(t)));
  return [...unreadParts(ownFundingSpans(own, held, now - FUNDING_SETTLE_MS), kept.read)].sort((a, b) => b.to - a.to);
}

/** The account's funding (`only` — of those trades) read on top of what was kept, at most `most` reads; `whole` — nothing is left to read. */
export async function readTradesFunding(ask: FundingAsk, account: string, fillsBody: unknown, kept: KeptFunding, now: number, most: number, only?: FundingOnly): Promise<Readonly<{ kept: KeptFunding; whole: boolean; reads: number }>> {
  const parts = fundingParts(fillsBody, account, kept, now, only);
  if (!parts.length) return { kept, whole: true, reads: 0 };
  const got = await readOwnFundingWith(ask, account, parts, most);
  return { kept: withFunding(kept, got), whole: got.whole, reads: got.reads };
}

/** Whether every hour of a trade was read: the engine's own rule. */
export const fundingReadFor = (trade: Readonly<{ coin: string; openedAt: number; closedAt: number }>, kept: KeptFunding, now: number): boolean => tradeFundingRead(trade, kept.read, now - FUNDING_SETTLE_MS);

/**
 * Why a trade's result is after fees only, each said in its own words — a promise only where it comes true:
 *
 * - `venue` — a market whose funding Hyperliquid is not known to give under its name (`ownFundingKnown`: none today —
 *   HIP-3's is shown given whole): never read;
 * - `settling` — closed within `FUNDING_SETTLE_MS` with an hour mark in it: its last hour's payment lands within minutes,
 *   and a visit then reads it first, as the newest;
 * - `unread` — this visit's reads ran out or failed before its hours: the next visit goes on from what was kept;
 * - `old` — a trade kept on RXN's side from fills Hyperliquid no longer serves: nothing plans a read of its hours again.
 */
export type UnfundedWhy = 'venue' | 'settling' | 'unread' | 'old';

/** Why a trade not funded is not (`UnfundedWhy`); `inFills` — the trade is among those the fills read now add up to. */
export function unfundedWhy(trade: Readonly<{ coin: string; closedAt: number }>, now: number, inFills: boolean, known: (coin: string) => boolean = ownFundingKnown): UnfundedWhy {
  if (!known(trade.coin)) return 'venue';
  if (!inFills) return 'old';
  return now - trade.closedAt < FUNDING_SETTLE_MS ? 'settling' : 'unread';
}

/** The rows as `userFunding` answers them: what the journal's trades are built from (`journal-build.ts` `keptOf`). */
export const fundingBodyOf = (rows: readonly OwnFunding[]): readonly unknown[] => rows.map((r) => ({ time: r.time, delta: { type: 'funding', coin: r.coin, usdc: String(r.usdc), szi: String(r.size) } }));

/** The most rows kept for the next visit: the newest. */
export const FUNDING_KEPT_ROWS = 20_000;

/**
 * What is kept for the next visit: the newest rows, and the spans read cut to what the kept rows still cover — a span
 * the cut falls inside keeps its newer part, so the next visit reads only the older hours again, never the whole span.
 * The moment the cut falls on goes whole (several markets pay at one moment), and the spans start just after it.
 */
export function fundingToKeep(kept: KeptFunding): KeptFunding {
  if (kept.rows.length <= FUNDING_KEPT_ROWS) return kept;
  const cut = kept.rows[kept.rows.length - FUNDING_KEPT_ROWS]!.time;
  const rows = kept.rows.filter((r) => r.time > cut);
  const from = cut + 1;
  return { rows, read: kept.read.filter((r) => r.to > from).map((r) => (r.from >= from ? r : { from, to: r.to })) };
}
