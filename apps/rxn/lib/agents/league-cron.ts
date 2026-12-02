/**
 * The Demo league's history job:
 *
 *   GET /api/cron/league   Vercel Cron, every hour at minute 7 (vercel.json), `Authorization: Bearer <CRON_SECRET>` — the
 *                          league's closed candles and funding of the hour into its own history (`recordLeague`)
 *
 * Without `CRON_SECRET` the route is closed (503); a wrong one — 401; without the project's Redis it keeps nothing (200,
 * `ran: false`). Its answer is counts for each series — asks, rows added, what the series covers — nothing secret; a
 * series that failed makes it 500, so the cron's log shows it, and the next run asks for it again. Called by hand with the
 * same bearer it backfills: a first run keeps the whole window, a later one all that was missed while Hyperliquid still
 * gives it; again, it changes nothing.
 *
 * It keeps the history whether the build shows the arena or not: a stretch not kept while the arena is off would be lost
 * for good once Hyperliquid no longer gives it.
 *
 * Every run that reached the store writes one line to the log (`ran`, `failed`, rows added by series) — a 200 alone
 * says the same for a run that kept the hour and one with no store — and leaves that word for the admin's list of jobs
 * (`LeagueStore.noteRun`). A refused call writes nothing: anyone can make one.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { sameSecret } from '../vendor/rxn-bot/src/http.ts';
import { recordLeague, type HistoryRead, type Series, type SeriesRun } from './league-history.ts';
import type { LeagueStore } from './league-store.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** `log` — where the run's one line goes (the function's log on Vercel). */
export type LeagueCronDeps = Readonly<{ store: LeagueStore | null; read: HistoryRead; now: number; series?: readonly Series[]; log?: (line: string) => void }>;

/** What one run did, in a line: rows added by series, and the series that failed. */
export function runSaid(series: readonly SeriesRun[]): string {
  const added = series.map((s) => `${s.series} +${s.added}`).join(' · ');
  const failed = series.filter((s) => s.error !== undefined).map((s) => s.series);
  return `${added || 'no series'}${failed.length ? ` · failed ${failed.join(', ')}` : ''}`.slice(0, 300);
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8', 'x-robots-tag': 'noindex, nofollow' } });

export async function leagueCronRoute(request: Request, deps: LeagueCronDeps, env: Env = process.env): Promise<Response> {
  const secret = env.CRON_SECRET?.trim();
  if (!secret) return json(503, { ran: false, why: 'closed — CRON_SECRET is not set' });
  const auth = request.headers.get('authorization') ?? '';
  if (!sameSecret(auth.startsWith('Bearer ') ? auth.slice(7) : null, secret)) return json(401, { ran: false });
  const log = deps.log ?? ((line: string) => console.info(line));
  if (!deps.store) {
    log(JSON.stringify({ job: 'league', ran: false, why: 'no store' }));
    return json(200, { ran: false, why: 'no store' });
  }
  const store = deps.store;
  try {
    const series = await recordLeague(deps.read, store, deps.now, deps.series);
    const failed = series.filter((s) => s.error !== undefined).length;
    log(JSON.stringify({ job: 'league', ran: true, failed, added: Object.fromEntries(series.map((s) => [s.series, s.added])), ...(failed ? { errors: Object.fromEntries(series.filter((s) => s.error !== undefined).map((s) => [s.series, s.error])) } : {}) }));
    // The admin's word is no reason for the run to fail: the rows are kept either way.
    await store.noteRun({ at: deps.now, ok: !failed, said: runSaid(series) }).catch(() => undefined);
    return json(failed ? 500 : 200, { ran: true, at: deps.now, failed, series });
  } catch (error) {
    const why = error instanceof Error ? error.message.slice(0, 200) : 'failed';
    log(JSON.stringify({ job: 'league', ran: false, why }));
    await store.noteRun({ at: deps.now, ok: false, said: why }).catch(() => undefined);
    return json(500, { ran: false, why });
  }
}
