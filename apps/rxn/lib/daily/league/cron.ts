/**
 * The forecasters' league's minute:
 *
 *   GET /api/cron/forecast   Vercel Cron, every minute (vercel.json), `Authorization: Bearer <CRON_SECRET>`
 *
 * While the league is on, each minute: a turn of reading the witnesses' and the money league's fills for the venue's
 * settles (`fills.ts` `readSome`) — the turn a view of the page may take instead, one a minute in all — so a market's
 * settle is read minutes after it happened, whether anyone opens the page or not. In the first minute of every ten, also
 * the live list every instance shares (`shared.ts`) and every live market's due time kept: the money league holds a
 * wallet's buys to it. The list is not read every minute here — the page reads it while people look at it.
 *
 * Without `CRON_SECRET` the route is closed (503); a wrong one — 401; with the league off it does nothing (200,
 * `ran: false`). Its answer and its one line in the log say what the turn read, spent and found void — nothing secret.
 * A list the venue did not give is said too; the turn still runs.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { sameSecret } from '../../vendor/rxn-bot/src/http.ts';
import { readSome, type Turn } from './fills.ts';
import { keepSeen, liveListOf, SEEN_EVERY_MS } from './shared.ts';
import type { League } from './wire.ts';

type Env = Readonly<Record<string, string | undefined>>;

export type ForecastCronDeps = Readonly<{ league: Pick<League, 'league' | 'read' | 'witnesses'> | null; now: number; log?: (line: string) => void }>;

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8', 'x-robots-tag': 'noindex, nofollow' } });

export async function forecastCronRoute(request: Request, deps: ForecastCronDeps, env: Env = process.env): Promise<Response> {
  const secret = env.CRON_SECRET?.trim();
  if (!secret) return json(503, { ran: false, why: 'closed — CRON_SECRET is not set' });
  const auth = request.headers.get('authorization') ?? '';
  if (!sameSecret(auth.startsWith('Bearer ') ? auth.slice(7) : null, secret)) return json(401, { ran: false });
  const log = deps.log ?? ((line: string) => console.info(line));
  const l = deps.league;
  if (!l) return json(200, { ran: false, why: 'the league is off' });
  let markets: number | null = null;
  if (deps.now % SEEN_EVERY_MS < 60_000) {
    try {
      const list = await liveListOf(l.league, l.read, deps.now);
      markets = list.value.length;
      await keepSeen(l.league, list.value, deps.now).catch(() => false);
    } catch {
      /* The venue gave no list this minute: the settles are read all the same. */
    }
  }
  let turn: Turn | null = null;
  let failed: string | null = null;
  try {
    turn = await readSome(l.league, l.read, l.witnesses, deps.now);
  } catch (error) {
    failed = error instanceof Error ? error.message.slice(0, 200) : 'failed';
  }
  log(JSON.stringify({ job: 'forecast', ran: true, markets, turn, ...(failed ? { failed } : {}) }));
  return json(failed ? 500 : 200, { ran: true, at: deps.now, markets, turn, ...(failed ? { failed } : {}) });
}
