/**
 * `/api/cashback`:
 *
 *   GET  ?user=0x… → the trader's cashback: the terms, what is counted (`Tally`), the balance and their own claims.
 *   POST { user }  → a claim of all that is available, from $10, one open at a time — counted afresh first.
 *
 * A claim needs no signature: it is paid only ever to the address that earned it, by the operator, so a claim pressed for
 * someone else moves nothing anywhere else — it only puts their own money in the operator's queue. A POST must come from a
 * page of this site; tries are counted per caller and for everyone. With cashback off — the site's 404.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { createHash, randomBytes } from 'node:crypto';
import { balanceOf, CASHBACK, claimFor, type CashbackClaim, type Tally } from '../../engine/cashback.ts';
import { countNow, type CountDeps } from './count.ts';
import type { CashbackStore } from './store.ts';

export type CashbackDeps = Readonly<{
  store: CashbackStore | null;
  /** The counter's readers, without the store and the moment (`count.ts`); null — off. */
  count: Omit<CountDeps, 'store' | 'now' | 'fresh'> | null;
  now: number;
  onVercel: boolean;
}>;

/** Tries in ten minutes, per caller and for everyone: a ceiling on what the counter reads of Hyperliquid. */
export const CASHBACK_LIMITS = { read: { caller: 30, all: 1_500 }, claim: { caller: 10, all: 500 } } as const;
const WINDOW_MS = 10 * 60_000;

const PRIVATE = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow' };
const answer = (status: number, body: unknown) => new Response(`${JSON.stringify(body)}\n`, { status, headers: PRIVATE });
const notFound = () => new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const callerOf = (request: Request, onVercel: boolean) => createHash('sha256').update(onVercel ? request.headers.get('x-real-ip')?.trim() || 'unknown' : 'here').digest('hex').slice(0, 32);

/** Sent by a page of this very site. */
function fromPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

async function allowed(store: CashbackStore, kind: keyof typeof CASHBACK_LIMITS, caller: string, now: number): Promise<boolean> {
  const limit = CASHBACK_LIMITS[kind];
  if (!(await store.hit(`${kind}:${caller}`, limit.caller, WINDOW_MS, now))) return false;
  return store.hit(`${kind}:all`, limit.all, WINDOW_MS, now);
}

/** What the page draws: whole micro-USDC, the trader's own claims only. */
export type CashbackView = Readonly<{
  v: 1;
  terms: Readonly<{ feeBps: number; minClaimMicro: number; settleDays: number; from: number }>;
  counted: Readonly<{ through: number; creditedMicro: number; fills: number; volumeMicro: number }>;
  balance: Readonly<{ creditedMicro: number; paidMicro: number; askedMicro: number; availableMicro: number }>;
  claims: readonly Readonly<{ id: string; micro: number; at: number; paid: Readonly<{ at: number; tx: string }> | null }>[];
}>;

export function viewOf(tally: Tally, claims: readonly CashbackClaim[], from: number): CashbackView {
  const b = balanceOf(tally.user, tally.creditedMicro, claims);
  return {
    v: 1,
    terms: { feeBps: CASHBACK.feeBps, minClaimMicro: CASHBACK.minClaimMicro, settleDays: Math.round(CASHBACK.settleMs / 86_400_000), from },
    counted: { through: tally.through, creditedMicro: tally.creditedMicro, fills: tally.fills, volumeMicro: tally.volumeMicro },
    balance: { creditedMicro: b.creditedMicro, paidMicro: b.paidMicro, askedMicro: b.askedMicro, availableMicro: b.availableMicro },
    claims: claims.filter((c) => c.user === tally.user).map((c) => ({ id: c.id, micro: c.micro, at: c.at, paid: c.paid ?? null })),
  };
}

export async function cashbackRoute(deps: CashbackDeps, request: Request): Promise<Response> {
  if (!deps.count) return notFound();
  const store = deps.store;
  if (!store) return answer(503, { error: 'closed' });
  const caller = callerOf(request, deps.onVercel);
  const counter = (fresh: boolean): CountDeps => ({ ...deps.count!, store, now: deps.now, fresh });
  // Hyperliquid silent: what was counted before still stands — credited only ever grows, so it is a floor, never more.
  const counted = async (user: string, fresh: boolean): Promise<Tally | null> => {
    try {
      return await countNow(user, counter(fresh));
    } catch {
      return (await store.tally(user))?.tally ?? null;
    }
  };

  if (request.method === 'GET' || request.method === 'HEAD') {
    const user = new URL(request.url).searchParams.get('user')?.trim() ?? '';
    if (!ADDRESS.test(user)) return answer(400, { error: 'user' });
    if (!(await allowed(store, 'read', caller, deps.now))) return answer(429, { error: 'busy' });
    const tally = await counted(user, false);
    if (!tally) return answer(502, { error: 'hyperliquid' });
    return answer(200, viewOf(tally, await store.claimsOf(user), deps.count.from));
  }

  if (request.method !== 'POST') return answer(405, { error: 'method' });
  if (!fromPage(request)) return answer(403, { error: 'origin' });
  const body = (await request.json().catch(() => null)) as { user?: unknown } | null;
  const user = typeof body?.user === 'string' ? body.user.trim().toLowerCase() : '';
  if (!ADDRESS.test(user)) return answer(400, { error: 'user' });
  if (!(await allowed(store, 'claim', caller, deps.now))) return answer(429, { error: 'busy' });
  const tally = await counted(user, true);
  if (!tally) return answer(502, { error: 'hyperliquid' });
  const claims = await store.claimsOf(user);
  const made = claimFor(balanceOf(user, tally.creditedMicro, claims), user, randomBytes(8).toString('hex'), deps.now);
  if (!made.ok) return answer(409, { error: made.why, view: viewOf(tally, claims, deps.count.from) });
  if ((await store.ask(made.claim)) !== 'ok') return answer(409, { error: 'open', view: viewOf(tally, await store.claimsOf(user), deps.count.from) });
  return answer(200, { ok: true, claim: made.claim, view: viewOf(tally, await store.claimsOf(user), deps.count.from) });
}
