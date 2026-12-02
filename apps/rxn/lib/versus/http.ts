/**
 * Versus on rxn.gg's server: the one board reader every page and answer shares, the week's mids (`mids.ts`:
 * one read shared while it is on its way, its answer for 250 ms), and the deps of a request (`serve.ts`) — the salt
 * Versus's own secret (`RXN_VERSUS_SALT`, `versusSaltOf`). Hyperliquid is read through the same public info the Demo league reads
 * (`lib/markets/read.ts` `info`); the week's best and worst trade's replays go to the replays' own store
 * (`lib/replay/store.ts`) only while replays are on (`NEXT_PUBLIC_RXN_REPLAY`). A week's prize is the operator's
 * setting `RXN_VERSUS_PRIZE` (`prize.ts`), read on every request: a page says it as soon as a deployment has it. Server only.
 */

import { createHash } from 'node:crypto';
import { VERSUS_MARKETS, type VersusWeek } from '../../engine/versus.ts';
import type { ReplayView } from '../../engine/replay.ts';
import { info } from '../markets/read.ts';
import { NETWORK, VERSUS_ON } from '../network.ts';
import { recoverSigner } from '../partners/recover.ts';
import { REPLAY } from '../replay/flag.ts';
import { newReplayId, newReplayKey } from '../replay/serve.ts';
import { parseReplayRecord, replayStoreOf, type ReplayRecord } from '../replay/store.ts';
import { versusReader, type ReplayMaker, type VersusBoard } from './board.ts';
import { midsReader } from './mids.ts';
import { phaseOf, prizeOf, prizeViewOf, readWalletAge, type PrizeView } from './prize.ts';
import { keptClose, versusSaltOf, type Deps } from './serve.ts';
import { versusStoreOf } from './store.ts';

type Env = Readonly<Record<string, string | undefined>>;

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

/** A Demo trade's replay kept as any replay is — a year, under an id no one guesses — with a key nobody holds. */
function replayMaker(env: Env = process.env): ReplayMaker | null {
  const store = REPLAY ? replayStoreOf(env) : null;
  if (!store) return null;
  return {
    network: NETWORK,
    async keep(view: ReplayView) {
      const made: ReplayRecord = { v: 1, replay: view, keyHash: sha(newReplayKey()), day: new Date().toISOString().slice(0, 10) };
      const record = parseReplayRecord(JSON.stringify(made));
      if (!record) return null;
      const id = newReplayId();
      await store.put(id, record);
      return id;
    },
  };
}

/** The board of a week now, for rxn.gg's pages and answers: null when Hyperliquid could not be read, or no Versus here. */
const reader = versusReader({ read: info, store: () => versusStoreOf(), replays: () => replayMaker() });

export async function versusBoard(week: VersusWeek, now: number = Date.now(), on: boolean = VERSUS_ON): Promise<VersusBoard | null> {
  return on ? reader(week, now) : null;
}

/** The week's markets at Hyperliquid's mid now (`allMids`): one read for the orders that arrive while it is on its way. */
export const midsNow = midsReader(() =>
  info({ type: 'allMids' }).then((body) => {
    const all = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const m of VERSUS_MARKETS) {
      const v = Number(all[m.coin]);
      if (Number.isFinite(v) && v > 0) out[m.coin] = v;
    }
    if (!Object.keys(out).length) throw new Error('no mids');
    return out;
  }),
);

/** The deps of a request: the flag, the store, the board, the mids, the salt, the week's prize. Server only. */
export function depsOf(env: Env = process.env): Deps {
  return {
    on: VERSUS_ON,
    store: versusStoreOf(env),
    board: (week, now) => versusBoard(week, now),
    mids: () => midsNow(),
    now: Date.now(),
    onVercel: Boolean(env.VERCEL),
    salt: versusSaltOf(env),
    recover: recoverSigner,
    prize: (week) => prizeOf(week, env),
    walletAge: (address, cutoff) => readWalletAge(info, address, cutoff, Date.now()),
    boardAt: (week, hour) => reader.at(week, hour),
  };
}

/**
 * A week's prize for its page: null — none set, or no Versus here. Before its close, who stands to take it on the board
 * of the hour (`board`); after, on the table it was decided at, kept once, with the claims and payouts written since. A
 * store that does not answer leaves the prize's own words and an empty standing.
 */
export async function versusPrize(week: VersusWeek, board: VersusBoard | null, now: number = Date.now(), env: Env = process.env): Promise<PrizeView | null> {
  const prize = VERSUS_ON ? prizeOf(week.key, env) : null;
  if (!prize) return null;
  const store = versusStoreOf(env);
  if (phaseOf(prize, now) === 'before' || !store) return prizeViewOf(prize, week, null, board, [], [], now);
  try {
    const close = await keptClose({ store, boardAt: (w, hour) => reader.at(w, hour), now }, week, prize);
    const [claims, paid] = close ? await Promise.all([store.claims(week.key), store.paid(week.key)]) : [[], []];
    return prizeViewOf(prize, week, close, board, claims, paid, now);
  } catch (error) {
    console.error('[versus] prize', error instanceof Error ? error.message : 'unknown');
    return prizeViewOf(prize, week, null, board, [], [], now);
  }
}
