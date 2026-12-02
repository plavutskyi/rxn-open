import { createHash } from 'node:crypto';
import { JOURNAL_PAGE } from '../network.ts';
import { recoverSigner } from '../partners/recover.ts';
import { projectRedisOf } from '../redis/quiet.ts';
import { replayInfoOf, weightPrefixOf } from '../replay/serve.ts';
import { V1_LIMITS } from '../v1/limits.ts';
import { redisWindow } from '../v1/window.ts';
import { networkOf, type JournalDeps, type JournalInfo } from './journal-serve.ts';
import { journalStoreOf } from './journal-store.ts';

/**
 * The trader journal's answers as a deployment runs them: the page's flag, the project's Redis, viem's recovery
 * of a signer, the host the request came to — the one the page signed on — and the keeping's reads of the venue within
 * the public REST's window, the replays' own. Server only.
 */
export function journalDepsOf(request: Request): JournalDeps {
  /* Where the request came from, as Vercel's edge writes it (`x-real-ip`, the same as `x-forwarded-for`, set by the edge
     itself — never the client's own); an IPv6 address by its /64 (`networkOf`). Kept only hashed, for a pace. */
  const ip = (process.env.VERCEL ? request.headers.get('x-real-ip') : 'here')?.trim() || 'unknown';
  const caller = createHash('sha256').update(`rxn-journal|${networkOf(ip)}`).digest('hex').slice(0, 32);
  return { on: JOURNAL_PAGE, store: journalStoreOf(process.env), recover: recoverSigner, host: new URL(request.url).host, caller, now: Date.now() };
}

type Env = Readonly<Record<string, string | undefined>>;

/** The keeping's reads, and what the REST's window has left this minute — the run takes no more (`keepRun`'s `ceiling`). */
export type JournalKeeping = Readonly<{ info: JournalInfo; room: (now: number) => Promise<number> }>;

let keeping: JournalKeeping | null = null;

/**
 * This instance's reads of Hyperliquid for the journal's keeping, made once: the replays' reader (`replayInfoOf`), within
 * the public REST's window of 600 a minute every instance shares — never past it, so the keeping adds nothing to what the
 * server's address may spend. What that window has left this minute is the run's room; a run takes at most `RUN_WEIGHT`
 * of it, so with the heaviest replay (two thirds of the window) the two fit together. Without Redis — the REST's own
 * half in this instance (`V1_LIMITS.localWeightPerMinute`).
 */
export function journalKeepingOf(env: Env = process.env): JournalKeeping {
  if (keeping) return keeping;
  const redis = projectRedisOf(env, fetch, 3_000);
  const window = redis ? redisWindow(redis, weightPrefixOf(env)) : null;
  const room = async (now: number): Promise<number> => {
    if (!window) return V1_LIMITS.localWeightPerMinute;
    try {
      const { used } = await window.take('hl-weight', 0, V1_LIMITS.weightPerMinute, 60_000, now);
      return Math.max(0, V1_LIMITS.weightPerMinute - used);
    } catch {
      /* The window cannot be read: the reader keeps to its own half of it. */
      return V1_LIMITS.localWeightPerMinute;
    }
  };
  keeping = { info: replayInfoOf(env), room };
  return keeping;
}
