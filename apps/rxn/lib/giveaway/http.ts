/**
 * The giveaway's public answers over plain `Request` and `Response` — the route handlers under
 * `app/api/giveaway/` only call these, so the tests run them as they are. Read only: nothing here changes a round.
 *
 *   GET /api/giveaway                        every round: days, prize, phase, commit, beacon, entry count, freeze, draw,
 *                                            who is out
 *   GET /api/giveaway/<month>                one round, with its protocol and whether its chain of hashes holds
 *   GET /api/giveaway/<month>/entries        the list the draw reads, as text — from the freeze on, and only while it
 *                                            hashes as it froze
 *
 * While the giveaway is off — or has no store — each is the site's 404.
 *
 * Server only.
 */

import { MONTH } from '../../engine/giveaway.ts';
import { entriesFile, entriesText, readRound, readRounds, roundJson } from './read.ts';
import type { Giveaway } from './wire.ts';

const HEADERS = { 'Cache-Control': 'public, max-age=30, s-maxage=30', 'Access-Control-Allow-Origin': '*' } as const;

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8' } });
const notFound = () => new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });

export async function listRoute(g: Giveaway | null, now: number = Date.now()): Promise<Response> {
  if (!g) return notFound();
  const rounds = await readRounds(g.store, g.prize, now);
  return json(200, { rounds: rounds.map(roundJson) });
}

export async function roundRoute(g: Giveaway | null, month: string, now: number = Date.now()): Promise<Response> {
  if (!g || !MONTH.test(month)) return notFound();
  const r = await readRound(g.store, month, g.prize, now, true);
  return r ? json(200, roundJson(r)) : notFound();
}

export async function entriesRoute(g: Giveaway | null, month: string): Promise<Response> {
  if (!g || !MONTH.test(month)) return notFound();
  const text = await entriesText(g.store, month);
  if (text === null) return notFound();
  return new Response(text, { status: 200, headers: { ...HEADERS, 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': `inline; filename="${entriesFile(month)}"` } });
}
