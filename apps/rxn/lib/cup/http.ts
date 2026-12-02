/**
 * The Community Cup's door over plain `Request` and `Response` — the route handler only calls this, so
 * the tests run it as it is. A join is the team's competition's own (`/api/competitions`, with the cup's door,
 * `gate.ts`); this answers the rest:
 *
 *   GET  /api/cup                                                   → { on, live, href }      (the bar's cup button)
 *   POST /api/cup  { step: 'place', address, locale }               → { place }                (a person's place, worded)
 *   POST /api/cup  { step: 'prepare', kind: 'claim', address }      → { message, address, nonce, issuedAt }
 *   POST /api/cup  { kind: 'claim', address, nonce, issuedAt, signature } → { ok, claimed }
 *
 * - **A place** — a joined wallet's own row as the cup was last read (just joined: in its team, not read yet), or where a
 *   wallet's open history would put it: one `portfolio` from the competitions' join budget, at most `LIMITS.place` per
 *   caller in ten minutes. Public data of a public address; nothing is kept of who asked.
 * - **A claim** — only once the organizer confirmed the final table and the days to claim are not over, only for a wallet
 *   that holds a prize of it (the captains as the final table names them), only with the wallet's signature over the words
 *   the server wrote; a signed message is taken once (its nonce). It writes down that the wallet claimed; the payout is the
 *   organizer's, by hand. A day's prize needs no claim: it goes to the wallet that traded.
 *
 * While the cup is shut — 404. Every answer is out of search.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash, randomBytes } from 'node:crypto';
import type { AccountWindows } from '../../engine/competition.ts';
import { nonceOf } from '../partners/sign.ts';
import { awardsFor, awardsOf } from './awards.ts';
import { CUP_PATH } from './flag.ts';
import { claimsOpen, cupPhaseOf, spanOf } from './plan.ts';
import { cupPlace, historyPlace, joinedPlace, type Place } from './place.ts';
import { cupView, type CupWorld } from './read.ts';
import { CUP_SIGNED_TTL_MS, claimAskOf, claimFreshAt, claimMessageOf } from './sign.ts';
import { cupHeld, type OpenCup } from './wire.ts';

/** The wallet that signed `message`, or null. */
export type Recover = (message: string, signature: `0x${string}`) => Promise<string | null>;
/** A wallet's `portfolio`, read from the join budget: its windows, `spent` — no budget now. Throws when the venue does not answer. */
export type ReadWindows = (address: string) => Promise<AccountWindows | null | 'spent'>;
/** A place in the page's language. */
export type SayPlace = (place: Place, world: CupWorld, locale: string) => unknown;

export type CupHttpDeps = Readonly<{
  open: () => Promise<OpenCup | null>;
  windows: ReadWindows;
  say: SayPlace;
  recover: Recover;
  checksum: (address: string) => string;
  now: number;
  onVercel: boolean;
}>;

const PRIVATE: Readonly<Record<string, string>> = { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin' };
const json = (status: number, body: unknown, headers: Readonly<Record<string, string>> = PRIVATE) => new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });

const WINDOW_MS = 10 * 60_000;
export const LIMITS = { caller: 40, place: 12, all: 4_000 } as const;

export const CUP_HTTP_REFUSALS = ['closed', 'bad', 'busy', 'venue', 'stale', 'signer', 'notFinal', 'over', 'noPrize'] as const;
export type CupHttpRefusal = (typeof CUP_HTTP_REFUSALS)[number];

const WORDS: Readonly<Record<CupHttpRefusal, string>> = {
  closed: 'The Community Cup is not open.',
  bad: 'That request is not one RXN takes.',
  busy: 'Too many requests. Try again in a few minutes.',
  venue: 'Hyperliquid did not answer. Try again in a minute.',
  stale: 'The signature is too old. Sign again.',
  signer: 'The signature is not from this wallet.',
  notFinal: 'The table is not final yet: claims open once the review is done.',
  over: 'The days to claim are over.',
  noPrize: 'This wallet holds no prize of this cup.',
};

const refuse = (status: number, why: CupHttpRefusal) => json(status, { error: WORDS[why], code: why });

const callerKey = (request: Request, onVercel: boolean): string => createHash('sha256').update(onVercel ? request.headers.get('x-real-ip')?.trim() || 'unknown' : 'here').digest('hex').slice(0, 32);

function fromPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

async function bodyOf(request: Request, max = 2_048): Promise<Record<string, unknown> | null> {
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return null;
  if (!(Number(request.headers.get('content-length') ?? Number.NaN) <= max)) return null;
  const text = await request.text().catch(() => '');
  if (!text || text.length > max) return null;
  try {
    const v = JSON.parse(text) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * `GET /api/cup`: whether a cup is on here and live now — the bar's one button, cached a minute at the edge. A cup held at
 * its first day (too few captains or wallets) is not live: no button until the desk moves its days.
 */
export async function cupStatus(deps: Pick<CupHttpDeps, 'open' | 'now'>): Promise<Response> {
  const cup = await deps.open().catch(() => null);
  const edge = { 'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=60', 'X-Robots-Tag': 'noindex, nofollow' };
  if (!cup) return json(200, { on: false, live: false, href: null }, edge);
  const { end } = spanOf(cup.plan);
  // The button stands while the teams gather and while the cup runs, until the table is confirmed final — never once held.
  const held = await cupHeld(cup);
  const live = !held && cupPhaseOf(cup.plan, deps.now) !== 'final';
  return json(200, { on: true, live, href: CUP_PATH, end }, edge);
}

/** `POST /api/cup`. */
export async function cupRoute(deps: CupHttpDeps, request: Request): Promise<Response> {
  const cup = await deps.open().catch(() => null);
  if (!cup) return refuse(404, 'closed');
  if (!fromPage(request)) return refuse(403, 'bad');
  const caller = callerKey(request, deps.onVercel);
  if (!(await cup.store.hit(`cup:${caller}`, LIMITS.caller, WINDOW_MS, deps.now)) || !(await cup.store.hit('cup:all', LIMITS.all, WINDOW_MS, deps.now))) return refuse(429, 'busy');
  const body = await bodyOf(request);
  const ask = claimAskOf(body);
  if (!body || !ask) return refuse(400, 'bad');
  const address = deps.checksum(ask.address);
  const wallet = address.toLowerCase();

  if (body.step === 'place') {
    const locale = typeof body.locale === 'string' && /^[a-z]{2}$/.test(body.locale) ? body.locale : 'en';
    const world = await cupView(cup.deps(deps.now), (w) => w, false);
    const own = cupPlace(world, wallet);
    if (own) return json(200, { place: deps.say(own, world, locale) });
    // Joined since the cup was last read: in its team, its figures not read yet.
    for (const team of cup.plan.teams) if (await cup.competitions.isMember(team, wallet).catch(() => false)) return json(200, { place: deps.say(joinedPlace(world, wallet, team), world, locale) });
    if (!(await cup.store.hit(`place:${caller}`, LIMITS.place, WINDOW_MS, deps.now))) return refuse(429, 'busy');
    let windows: AccountWindows | null | 'spent';
    try {
      windows = await deps.windows(wallet);
    } catch {
      return refuse(503, 'venue');
    }
    if (windows === 'spent') return refuse(429, 'busy');
    return json(200, { place: deps.say(historyPlace(world, wallet, windows, deps.now), world, locale) });
  }

  if (body.kind !== 'claim') return refuse(400, 'bad');
  if (cupPhaseOf(cup.plan, deps.now) !== 'final') return refuse(409, 'notFinal');
  if (!claimsOpen(cup.plan, deps.now)) return refuse(409, 'over');
  const world = await cupView(cup.deps(deps.now), (w) => w, false);
  if (!world.final) return refuse(409, 'notFinal');
  const mine = awardsFor(awardsOf(cup.plan, world), wallet);
  if (!mine.awards.length) return refuse(409, 'noPrize');
  const host = new URL(request.url).host;

  if (body.step === 'prepare') {
    const nonce = nonceOf((n) => new Uint8Array(randomBytes(n)));
    const issuedAt = new Date(deps.now).toISOString();
    return json(200, { message: claimMessageOf({ cup: cup.plan.id, address, host, nonce, issuedAt }), address, nonce, issuedAt });
  }

  const nonce = typeof body.nonce === 'string' && /^[0-9a-f]{16}$/.test(body.nonce) ? body.nonce : null;
  const issuedAt = typeof body.issuedAt === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(body.issuedAt) ? body.issuedAt : null;
  const signature = body.signature;
  if (!nonce || !issuedAt || typeof signature !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(signature)) return refuse(400, 'bad');
  if (!claimFreshAt(issuedAt, deps.now)) return refuse(400, 'stale');
  const signer = await deps.recover(claimMessageOf({ cup: cup.plan.id, address, host, nonce, issuedAt }), signature as `0x${string}`).catch(() => null);
  if (!signer || signer.toLowerCase() !== wallet) return refuse(400, 'signer');
  if (!(await cup.store.turn(`nonce:${nonce}`, CUP_SIGNED_TTL_MS + 2 * 60_000))) return refuse(400, 'stale');
  await cup.store.claim(cup.plan.id, { address: wallet, at: deps.now });
  return json(200, { ok: true, claimed: true });
}
