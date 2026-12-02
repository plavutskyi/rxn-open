/**
 * The Community Cup's own clock: `GET /api/cron/cup`, Vercel Cron every minute (vercel.json), `Authorization:
 * Bearer <CRON_SECRET>` — one run of the cup (`read.ts` `runCup`): the builder's days not read whole yet, the wallets most
 * due on the shared budget, the cup kept whole for the pages, and the final table kept once the organizer confirmed it and
 * nothing is waiting. The pages never wait for Hyperliquid while it runs.
 *
 * Without `CRON_SECRET` the route is closed (503); a wrong one — 401; while the cup is shut here (`wire.ts`) it reads
 * nothing (200, `ran: false`). Its answer is counts — wallets, the oldest reading's age, what the final table waits for —
 * nothing secret. A run that did not take the turn (another one holds it) says so and changes nothing; a run that read the
 * cup only in part (its disqualifications, words on links or links seen did not answer) kept nothing, and says so.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { sameSecret } from '../vendor/rxn-bot/src/http.ts';
import { runCup } from './read.ts';
import type { OpenCup } from './wire.ts';

type Env = Readonly<Record<string, string | undefined>>;

export type CupCronDeps = Readonly<{ open: () => Promise<OpenCup | null>; now: number; log?: (line: string) => void }>;

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8', 'x-robots-tag': 'noindex, nofollow' } });

export async function cupCronRoute(request: Request, deps: CupCronDeps, env: Env = process.env): Promise<Response> {
  const secret = env.CRON_SECRET?.trim();
  if (!secret) return json(503, { ran: false, why: 'closed — CRON_SECRET is not set' });
  const auth = request.headers.get('authorization') ?? '';
  if (!sameSecret(auth.startsWith('Bearer ') ? auth.slice(7) : null, secret)) return json(401, { ran: false });
  const log = deps.log ?? ((line: string) => console.info(line));
  let cup: OpenCup | null;
  try {
    cup = await deps.open();
  } catch (error) {
    // The cup's store did not answer (its moved days are read there): a failure, said as one — never «shut».
    log(JSON.stringify({ job: 'cup', ran: false, failed: (error as Error).message.slice(0, 200) }));
    return json(500, { ran: false, why: 'the cup could not be read: the next run tries again' });
  }
  if (!cup) return json(200, { ran: false, why: 'the cup is shut here' });
  let world;
  try {
    world = await runCup(cup.deps(deps.now));
  } catch (error) {
    log(JSON.stringify({ job: 'cup', ran: false, failed: (error as Error).message.slice(0, 200) }));
    return json(500, { ran: false, why: 'the run failed: the next one goes on from where it stopped' });
  }
  if (!world) return json(200, { ran: false, why: 'another run holds the turn' });
  const said = {
    job: 'cup',
    ran: true,
    phase: world.phase,
    wallets: world.entrants.length,
    unread: world.unread,
    oldestMinutes: world.oldestAt === null ? null : Math.round((deps.now - world.oldestAt) / 60_000),
    scored: world.scored.length,
    waiting: world.waiting,
    final: world.final,
    // Disqualifications, words on links or links seen did not answer: nothing was kept on this run.
    ...(world.partial ? { partial: true } : {}),
  };
  log(JSON.stringify(said));
  return json(200, said);
}
