/**
 * The last word of a scheduled job — the season's daily round, on this site's own cron or by hand on
 * GitHub Actions, where it posts to `/api/points/publish`; the ladder's weekly measurement — and the admin's
 * system and points pages show when it last came and what it said. Kept beside the overview's own keys (`rxn:stats:`,
 * as `lib/stats/stores.ts` `scoped` names them), one small JSON per job. Here, not under `lib/admin`: the publish route
 * is public code, and no public code imports the admin.
 *
 * At the publish route only a request whose GitHub token was checked is written down: a 401, 403 or 404 is anyone at
 * all, never the run.
 *
 * Server only but for `runNoteOf`. Relative imports only: `node --test` imports this module directly.
 */

import { upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** The overview's keys (`lib/stats/stores.ts`): production under `rxn:stats:`, a preview or a machine apart. */
export const runPrefix = (env: Env): string => (env.VERCEL_ENV === 'production' ? 'rxn:stats:' : `rxn:stats:${env.VERCEL_ENV?.trim() || 'local'}:`);

/** The project's Upstash, as the admin reads it; null — none. */
export function runRedisOf(env: Env): RedisCall | null {
  const url = (env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL)?.trim();
  const token = (env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN)?.trim();
  if (!url || !token) return null;
  try {
    return upstashTransport(url, token);
  } catch {
    return null;
  }
}

/**
 * The season's round, and the ladder's weekly measurement since both run on this site; the partners'
 * weekly statement and the rewards' shadow weeks since they do too.
 */
export const RUN_JOBS = ['points', 'ladder', 'partners', 'rewards'] as const;
export type RunJob = (typeof RUN_JOBS)[number];

/** `ok` — what the run sent was taken; `refused` — the token was the run's, the files were not taken (a week older, not a snapshot). */
export type RunNote = Readonly<{ at: number; ok: boolean; status: number; said: string }>;

/** The note of one answer of the publish route, or null when the caller was never shown to be the run. */
export function runNoteOf(status: number, body: unknown, now: number): RunNote | null {
  if (status === 401 || status === 403 || status === 404) return null;
  const b = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  if (status === 200 && b.checked === true) return { at: now, ok: true, status, said: 'checked: nothing to publish yet' };
  if (status === 200) {
    const p = b.points as { season?: number; week?: number } | undefined;
    return { at: now, ok: true, status, said: p ? `published season ${p.season} week ${p.week}` : 'published' };
  }
  return { at: now, ok: false, status, said: typeof b.error === 'string' ? b.error.slice(0, 200) : `HTTP ${status}` };
}

export const runKey = (prefix: string, job: RunJob) => `${prefix}run:${job}`;

export async function noteRun(call: RedisCall, prefix: string, job: RunJob, note: RunNote): Promise<void> {
  await call(['SET', runKey(prefix, job), JSON.stringify(note), 'EX', 60 * 86_400]);
}

export function parseRun(raw: unknown): RunNote | null {
  if (typeof raw !== 'string') return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    return typeof v.at === 'number' && typeof v.ok === 'boolean' && typeof v.status === 'number' && typeof v.said === 'string' ? { at: v.at, ok: v.ok, status: v.status, said: v.said } : null;
  } catch {
    return null;
  }
}

export async function readRun(call: RedisCall, prefix: string, job: RunJob): Promise<RunNote | null> {
  return parseRun(await call(['GET', runKey(prefix, job)]));
}
