/**
 * What rxn.gg/bots/<id> draws, decided before anything is drawn: a public page — its listing, its record and the shelf
 * without it — or nothing at all. A bot never listed, never published by its author, or taken down is `null`: the route
 * answers 404, and no listing, address, account or figure reaches the browser.
 *
 * Pure: the reader is handed in. Relative imports only: `node --test` imports this module directly.
 */

import type { ArenaReader, ArenaRecord, ShelfCard } from './bot-read.ts';
import type { BotListing } from './bots.ts';

export type BotPageData = Readonly<{ listing: BotListing; record: ArenaRecord | null; others: readonly ShelfCard[] }>;

export async function botPageOf(reader: ArenaReader, id: string): Promise<BotPageData | null> {
  const listing = reader.bot(id);
  if (!listing) return null;
  if ((await reader.status(listing)) !== 'public') return null;
  const [record, shelf] = await Promise.all([reader.record(listing), reader.shelf()]);
  return { listing, record, others: shelf.filter((card) => card.id !== listing.id) };
}
