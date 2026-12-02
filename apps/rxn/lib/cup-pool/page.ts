/**
 * The RXN Cup's pages on the server: rxn.gg/cup — RXN's own cup — and rxn.gg/cup/<code> — a community's. A page
 * reads the board the clock last drew and kept (`cron.ts`): one read, whoever looks, never a wait for Hyperliquid. Before
 * the clock's first board, the board of nothing counted. Under `fixtures` the made-up board is drawn on the spot. Off, no
 * store, or a code that is not a community's cup — null: the site's 404.
 *
 * Server only.
 */

import type { Metadata } from 'next';
import { CUP_POOL } from '../../engine/cup-pool.ts';
import { localePath, type Locale } from '../../i18n/config.ts';
import { getT } from '../../i18n/server.ts';
import { boardBeforeClockOf, boardOf, keptBoardOf, type Board } from './board.ts';
import { communityOf, type CommunityCup } from './communities.ts';
import { CUP_POOL_PATH } from './flag.ts';
import { excludedOf } from './review.ts';
import { overlapsOf } from './pause.ts';
import { cupSeasonsOf } from './store.ts';
import { cupPoolWireOf } from './wire.ts';

export type CupPoolView = Readonly<{ board: Board; community: CommunityCup | null; communities: readonly CommunityCup[]; fixtures: boolean; now: number }>;

/** The page's board, or null — off, no store, no such community. */
export async function cupPoolPage(code: string | null, env = process.env): Promise<CupPoolView | null> {
  const now = Date.now();
  const wire = await cupPoolWireOf(env, now);
  if (!wire) return null;
  const community = code === null ? null : communityOf(code, wire.communities);
  if (code !== null && !community) return null;
  const cup = community?.code ?? null;
  const fixtures = wire.setup.mode === 'fixtures';
  const kept = fixtures ? null : keptBoardOf(await wire.store.board(cup ?? 'main').catch(() => null), wire.setup, cup);
  const drawn = kept ?? (fixtures ? boardOf(await wire.store.all(), await wire.named(), cup, wire.setup, now, null, excludedOf(wire.setup.from)) : boardBeforeClockOf(wire.setup, cup, now, wire.closedAt));
  // A season whose days overlap another season anyone joined takes no join (the door says so too): no button for it.
  const seasons = fixtures ? null : cupSeasonsOf(env);
  const overlap = seasons ? await overlapsOf(seasons, wire.setup.from).catch(() => true) : false;
  const board = overlap ? { ...drawn, joinShareBps: 0, joinClosed: true } : drawn;
  return { board, community, communities: wire.communities, fixtures, now };
}

/** Its title and preview, in the page's language. */
export function cupPoolMetadata(locale: Locale, code: string | null = null): Metadata {
  const t = getT(locale, 'cupPool');
  const url = localePath(locale, code ? `${CUP_POOL_PATH}/${code}` : CUP_POOL_PATH);
  const title = t('metaTitle');
  const description = t('description', { days: CUP_POOL.days });
  return { title: `${title} | RXN`, description, alternates: { canonical: url }, openGraph: { title, description, url, siteName: 'RXN' }, robots: code ? { index: false } : undefined };
}
