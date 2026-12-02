/**
 * The terminal's own read of the market wire: `GET /api/wire?coin=xyz:NVDA&lang=uk` — the items of one market
 * as the line beside the chart and the full feed draw them (`lib/reads/wire.ts` `wireFor`, the same function the MCP tool
 * and `/v1/markets/{coin}/wire` answer with), with what each line says in any language (`say`).
 *
 * - **Off unless the build says so** (`RXN_WIRE`): off, a 404 before anything is read.
 * - **Each address its limit** (`WIRE_LIMITS`), in the REST's window — the project's Redis for every instance, or this
 *   instance's memory: `perMinute` requests a minute, past it 429 with `Retry-After` (and the address answered from this
 *   instance's memory until its wait ends, so a flood costs no store call); and `callerWeightPerMinute` of Hyperliquid's
 *   weight a minute for its misses — past it, what is left unread is said in `unread`, never a hole passed off as
 *   «nothing new».
 * - **The wire's own part of the budget** (`wireCeilingOf`, a part — `lib/v1/budget.ts`): every read of the wire takes
 *   its weight from `WIRE_LIMITS.weightPerMinute` first, for all its callers on every instance, then from the budget the
 *   REST shares — so however many markets are asked for, the wire never spends what `/v1` and its webhooks read with.
 * - **Kept:** an answer is kept a minute for every instance (the REST's kept answers) and a minute on the CDN, so
 *   Hyperliquid is asked for a market's wire at most once a minute however many pages show it; its slow parts are kept
 *   longer (`WIRE_KEEP`). An answer with a part unread is kept ten seconds on the CDN only.
 * - **A language of the site's** (`LOCALES`): anything else is a 400, so no key is made of a word the site has no page in.
 * - Read only: `GET` and `HEAD`.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { ReadError } from '../reads/error.ts';
import { WeightSpentError } from '../reads/hl.ts';
import { COIN_PATTERN } from '../reads/schema.ts';
import { wireFor, type WireDeps } from '../reads/wire.ts';
import type { WireAnswer } from './line.ts';
import { ShareSpentError } from '../v1/fixed.ts';
import { ceilingPart, PartSpentError, withinPart, type Part, type PartBudget } from '../v1/budget.ts';
import { shareOf, withShare } from '../v1/serve.ts';
import type { Window } from '../v1/window.ts';
import { LOCALES } from '../../i18n/config.ts';

/**
 * What the wire's route may spend. A page asks for a market every two minutes while it is in sight, and «All my
 * positions» for up to eight; a market's slow parts cost Hyperliquid 56 of weight when nobody has read them this hour.
 *
 * - `perMinute` — requests a minute per caller's address.
 * - `callerWeightPerMinute` — what one address's misses may cost Hyperliquid a minute: two markets nobody has read this
 *   hour, read whole — a person going from market to market; a market someone read is kept for everyone and costs none.
 * - `weightPerMinute` — the wire's part of the REST's budget (`V1_LIMITS.weightPerMinute`, 600), all its callers on every
 *   instance together: a third of it, so two thirds stay the REST's whatever the wire is asked. With no Redis, or while
 *   it fails, the instance's own budget is smaller (300, or its share of the 600): the part is then a third of that.
 */
export const WIRE_LIMITS = { perMinute: 30, callerWeightPerMinute: 120, weightPerMinute: 200 } as const;
export type WireLimits = Readonly<{ perMinute: number; callerWeightPerMinute: number; weightPerMinute: number }>;

export type WireServeDeps = Readonly<{
  on: boolean;
  reads: WireDeps;
  now: () => number;
  /** The callers' window (`lib/v1/window.ts`, the REST's): their requests and their share. */
  window: Window;
  /** Where the wire's part counts: the shared window, this instance's memory, and this instance's own budget (`lib/v1/server.ts`). */
  budget: PartBudget;
  /** Who is asking, as a key that names no one (`lib/v1/server.ts` `callerKeyOf`). */
  callerOf: (request: Request) => string;
  /** The limits (`WIRE_LIMITS`); a test gives smaller ones. */
  limits?: WireLimits;
}>;

/** How long an answer is kept: on the server for every instance, and on the CDN. */
export const WIRE_ANSWER_MS = 60_000;
export const WIRE_CACHE = 'public, max-age=30, s-maxage=60, stale-while-revalidate=240';

const MINUTE = 60_000;
const COIN = new RegExp(COIN_PATTERN, 'u');
const isLocale = (value: string): boolean => (LOCALES as readonly string[]).includes(value);

export type { WireAnswer } from './line.ts';

/** The wire's part of Hyperliquid's weight, in the window every instance counts in. */
const CEILING_KEY = 'wire:hl-weight';

/**
 * The wire's own ceiling inside the budget everyone shares (a part, `lib/v1/budget.ts` `ceilingPart`): `limit` a minute
 * for all its callers together while the project's Redis answers; with no Redis, or while it fails, a third of this
 * instance's own budget at most (`partCeiling`) — `min(200, 300 / 3)` with none at all. Past it a read is not made — the
 * part it was for is said unread, and the REST never feels it.
 */
export function wireCeilingOf(budget: PartBudget, limit: number, now: () => number): Part {
  return ceilingPart(CEILING_KEY, limit, budget, now, (ceiling, waitMs) => new PartSpentError(waitMs, `The market wire has asked Hyperliquid for its ${ceiling} of weight this minute.`));
}

/** Callers over their request limit, until when — this instance's own memory, asked before any store. */
const blockedOf = new WeakMap<Window, Map<string, number>>();
const MAX_BLOCKED = 20_000;

function json(request: Request, status: number, body: unknown, cache: string, more: Readonly<Record<string, string>> = {}): Response {
  return new Response(request.method === 'HEAD' ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache, 'X-Robots-Tag': 'noindex', ...more } });
}

function tooMany(request: Request, waitMs: number, words: string): Response {
  const wait = Math.max(1, Math.ceil(waitMs / 1000));
  return json(request, 429, { error: `${words} Ask again in ${wait} s.`, retryInSeconds: wait }, 'no-store', { 'Retry-After': String(wait) });
}

export async function serveWire(request: Request, deps: WireServeDeps): Promise<Response> {
  if (!deps.on) return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  if (request.method !== 'GET' && request.method !== 'HEAD') return json(request, 405, { error: 'GET only.' }, 'no-store', { Allow: 'GET, HEAD' });
  const url = new URL(request.url);
  const coin = url.searchParams.get('coin') ?? '';
  const lang = url.searchParams.get('lang') ?? 'en';
  if (!COIN.test(coin) || !isLocale(lang)) return json(request, 400, { error: `coin: a market as Hyperliquid names it (BTC, xyz:NVDA); lang: one of ${LOCALES.join(', ')}.` }, 'no-store');
  const limits = deps.limits ?? WIRE_LIMITS;
  const now = deps.now();

  /* The address's requests: over its limit, answered from memory until its wait ends — a flood never reaches the store. */
  const caller = deps.callerOf(request);
  let blocked = blockedOf.get(deps.window);
  if (!blocked) blockedOf.set(deps.window, (blocked = new Map()));
  const until = blocked.get(caller);
  const words = `Too many requests for the market wire from this address: ${limits.perMinute} a minute.`;
  if (until !== undefined && until > now) return tooMany(request, until - now, words);
  if (until !== undefined) blocked.delete(caller);
  const taken = await deps.window.take(`wire:ip:${caller}`, 1, limits.perMinute, MINUTE, now).catch(() => null);
  if (taken && !taken.ok) {
    if (blocked.size >= MAX_BLOCKED) for (const [k, v] of blocked) if (v <= now) blocked.delete(k);
    if (blocked.size < MAX_BLOCKED) blocked.set(caller, now + taken.waitMs);
    return tooMany(request, taken.waitMs, words);
  }

  const key = `wire:page:${coin}:${lang}`;
  const keep = deps.reads.keep ?? null;
  const hit = keep ? await keep.get(key, now, WIRE_ANSWER_MS).catch(() => null) : null;
  if (hit !== null) return new Response(request.method === 'HEAD' ? null : hit, { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': WIRE_CACHE, 'X-Robots-Tag': 'noindex', 'X-RXN-Cache': 'hit' } });
  try {
    /* Every read inside the wire's part of the budget, and each miss from this address's share of it. */
    const share = shareOf(deps.window, `wire:share:${caller}`, limits.callerWeightPerMinute, deps.now);
    const ceiling = wireCeilingOf(deps.budget, limits.weightPerMinute, deps.now);
    const wire = await withinPart(ceiling, () => withShare(share, () => wireFor(deps.reads, coin, lang)));
    const answer: WireAnswer = { coin: wire.coin, at: wire.at, items: wire.items, line: wire.line?.id ?? null, unread: wire.unread, asked: wire.asked };
    const body = JSON.stringify(answer);
    /* A wire with a part unread is not kept: the next page asks again rather than show a hole for a minute. */
    if (keep && !wire.unread.length) await keep.set(key, body, WIRE_ANSWER_MS, now).catch(() => undefined);
    return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': wire.unread.length ? 'public, max-age=10, s-maxage=10' : WIRE_CACHE, 'X-Robots-Tag': 'noindex', 'X-RXN-Cache': 'miss' } });
  } catch (error) {
    if (error instanceof ReadError) return json(request, error.status, { error: error.message }, error.status === 404 ? 'public, max-age=60, s-maxage=300' : 'no-store');
    if (error instanceof ShareSpentError) return tooMany(request, error.retryInMs, `This address asked Hyperliquid for ${limits.callerWeightPerMinute} of its weight for the market wire this minute.`);
    if (error instanceof WeightSpentError) {
      const wait = Math.max(1, Math.ceil(error.retryInMs / 1000));
      return json(request, 503, { error: 'Hyperliquid’s request weight is spent for now.', retryInSeconds: wait }, 'no-store', { 'Retry-After': String(wait) });
    }
    return json(request, 502, { error: 'Hyperliquid did not answer; ask again.' }, 'no-store');
  }
}
