/**
 * The RXN Cup's own clock: `GET /api/cron/cup-pool`, Vercel Cron every minute (vercel.json), `Authorization:
 * Bearer <CRON_SECRET>` — one turn of reading (`read.ts` `turnOf`: the wallets due, each fill proven by its order), then every cup's
 * board drawn (`board.ts`) under RXN's reported daily income (`engine/cup-pool.ts` `dayAllowanceOf`) and kept, so a page
 * reads one board and never waits for Hyperliquid. Every season anyone joined is read up to its end or its close for good
 * — whatever the switch says (`wire.ts` `cupReadersOf`) —, and a week after; the boards then say «review». A cup named
 * closed (`RXN_CUP_POOL=closed`) is closed at once (`pause.ts` `sealCups`): its wallets are read up to that moment.
 *
 * Without `CRON_SECRET` the route is closed (503); a wrong one — 401; with no cup on here and no season left to read it
 * reads nothing (200, `ran: false`). Its answer is counts — wallets, the oldest reading's age —, nothing secret.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { dayAllowanceOf, seasonOf } from '../../engine/cup-pool.ts';
import { sameSecret } from '../vendor/rxn-bot/src/http.ts';
import { boardOf } from './board.ts';
import { countFromOf, turnOf, TURN_CALLS_MS, type ReadDeps, type TurnNote } from './read.ts';
import { excludedOf } from './review.ts';
import type { CupPoolWire } from './wire.ts';

type Env = Readonly<Record<string, string | undefined>>;

export type CupPoolCronDeps = Readonly<{
  open: () => Promise<CupPoolWire | null>;
  now: number;
  log?: (line: string) => void;
  /** The season named closed, closed for good now (`pause.ts` `sealCups`). */
  sweep?: () => Promise<unknown>;
  /** The readers of every season still to read, whatever the switch says (`wire.ts` `cupReadersOf`). */
  readers?: () => Promise<readonly ReadDeps[]>;
}>;

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8', 'x-robots-tag': 'noindex, nofollow' } });

/** Every cup's board drawn from what is kept, under one ceiling of RXN's income for all of them, and kept. */
export async function drawBoards(wire: CupPoolWire, now: number): Promise<Readonly<{ cups: number; wallets: number }>> {
  const lines = await wire.store.all();
  const named = await wire.named();
  const counted = lines.filter((l) => l.kept !== null && l.kept.readAt >= 0 && l.kept.tally.from === countFromOf(wire.setup, l.joined));
  const allowance = dayAllowanceOf(
    counted.map((l) => l.kept!.tally),
    await wire.income(now),
  );
  const excluded = excludedOf(wire.setup.from);
  const cups = [null, ...wire.communities.map((c) => c.code)];
  for (const cup of cups) await wire.store.keepBoard(cup ?? 'main', boardOf(lines, named, cup, wire.setup, now, allowance, excluded, wire.closedAt));
  return { cups: cups.length, wallets: lines.length };
}

export async function cupPoolCronRoute(request: Request, deps: CupPoolCronDeps, env: Env = process.env): Promise<Response> {
  const secret = env.CRON_SECRET?.trim();
  if (!secret) return json(503, { ran: false, why: 'closed — CRON_SECRET is not set' });
  const auth = request.headers.get('authorization') ?? '';
  if (!sameSecret(auth.startsWith('Bearer ') ? auth.slice(7) : null, secret)) return json(401, { ran: false });
  const log = deps.log ?? ((line: string) => console.info(line));
  let wire: CupPoolWire | null;
  let readers: readonly ReadDeps[];
  // A cup named closed is closed for good first: its wallets are read up to that moment, and no further.
  if (deps.sweep) await deps.sweep().catch((error) => log(JSON.stringify({ job: 'cup-pool', sweep: false, failed: (error as Error).message.slice(0, 200) })));
  try {
    wire = await deps.open();
    readers = deps.readers ? await deps.readers() : [];
  } catch (error) {
    log(JSON.stringify({ job: 'cup-pool', ran: false, failed: (error as Error).message.slice(0, 200) }));
    return json(500, { ran: false, why: 'the cup could not be opened: the next run tries again' });
  }
  if (wire?.setup.mode === 'fixtures') return json(200, { ran: false, why: 'a made-up season: nothing is read' });
  // Named closed and begun, the close not written: nothing is read past a moment not known yet — the next run tries again.
  // A season named closed that has not begun has nothing to close: every other season is read on.
  if (wire?.setup.mode === 'closed' && wire.closedAt === null && deps.now >= seasonOf(wire.setup.from).start) return json(503, { ran: false, why: 'the cup could not be closed: the next run tries again' });
  if (!wire && readers.length === 0) return json(200, { ran: false, why: 'the cup is off here, and no season is left to read' });
  try {
    // Every season still to read, whatever the switch says, within one turn's time between them.
    const deadline = deps.now + TURN_CALLS_MS;
    const turns: TurnNote[] = [];
    for (const reader of readers) turns.push(await turnOf({ ...reader, deadline }));
    const turn = { read: turns.reduce((n, t) => n + t.read, 0), failed: turns.reduce((n, t) => n + t.failed, 0), spent: turns.some((t) => t.spent), seasons: turns.length };
    let drawn = wire ? await drawBoards(wire, deps.now) : { cups: 0, wallets: 0 };
    // Every other season still read has its boards drawn too: what the operator checks before paying is fresh.
    for (const r of readers) {
      if (!r.board || r.setup.from === wire?.setup.from) continue;
      const more = await drawBoards({ setup: r.setup, store: r.store, communities: r.board.communities, named: r.named, income: r.board.income, closedAt: await r.store.season.closed() }, deps.now);
      drawn = { cups: drawn.cups + more.cups, wallets: drawn.wallets + more.wallets };
    }
    const said = { job: 'cup-pool', ran: true, ...turn, ...drawn, ...(wire && wire.closedAt !== null ? { closed: true } : {}) };
    log(JSON.stringify(said));
    return json(200, said);
  } catch (error) {
    log(JSON.stringify({ job: 'cup-pool', ran: false, failed: (error as Error).message.slice(0, 200) }));
    return json(500, { ran: false, why: 'the run failed: the next one goes on from where it stopped' });
  }
}
