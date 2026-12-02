/**
 * What a partner's widgets read on this server: the markets' own reads (`lib/markets/read.ts`, kept and shared
 * in memory) and the arena's board as its page reads it (`lib/agents/view.ts`) — with a read after the answer when the
 * board is old (`after`), never one per visitor. Each read of the venue rests half a minute after it fails (`serve.ts`
 * `resting`): one place for the whole server, not one a request. Server only; `serve.ts` takes these as its `deps`.
 */

import { after } from 'next/server';
import { arenaView } from '../agents/view.ts';
import { readAllMarkets, readDexes, readDexMarkets, readHip3Weekend } from '../markets/read.ts';
import { AGENT_ARENA, EMBED } from '../network.ts';
import { arenaBoardOf, type ArenaLine } from './pages.ts';
import { resting, type EmbedDeps } from './serve.ts';

/** The widgets' reads of the venue, each resting after a failure: made once, shared by every request this server answers. */
const dexes = resting(readDexes);
const dexMarkets = resting(readDexMarkets, (dex) => dex);
const allMarkets = resting(readAllMarkets);
const hip3Weekend = resting(readHip3Weekend);

/** The arena's ranked agents of the live league, as its page reads them (`arenaBoardOf`: the season named only once RXN's is open). */
async function arenaLines(): Promise<Readonly<{ season: number; at: number | null; lines: readonly ArenaLine[] | null }> | null> {
  const view = await arenaView((task) => after(task));
  return view ? arenaBoardOf(view) : null;
}

export function embedDeps(env: Readonly<Record<string, string | undefined>> = process.env): EmbedDeps {
  return {
    on: EMBED,
    arenaOn: AGENT_ARENA,
    dexes,
    dexMarkets,
    allMarkets,
    hip3Weekend,
    arena: arenaLines,
    now: () => new Date(),
    dev: env.NODE_ENV === 'development',
  };
}
