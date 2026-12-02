/**
 * «Follow»'s leaders over plain `Request` and `Response` — the route only calls these, so the tests run them as
 * they are. Every answer is `no-store`. Behind `RXN_FOLLOW`: without it every answer is a 404 and nothing is taken.
 *
 *   GET  /api/follow?agent=<n>        → { leaders } — the accounts that let others copy them running agent n (0 — traders)
 *   GET  /api/follow?leader=<address> → { leader } — one leader's word, standing or not; null — never said
 *   POST /api/follow { kind: 'copyable', copyable }        → { leader } — a leader's signed «Copyable» (`engine/copyable.ts`)
 *   POST /api/follow { kind: 'withdraw', withdraw, signature } → { ok } — its withdrawal, signed by the leader
 *
 * A «Copyable» is taken only signed by its leader (`copyable-sign.ts`), for this build's network, said within the last
 * ten minutes, and — for an agent — from an account with a run of that agent in the agents' store. Tries are counted per
 * caller and for everyone before a signature is looked at.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash } from 'node:crypto';
import type { CopyableRevoke, SignedCopyable } from '../../engine/copyable.ts';
import type { MandateNetwork, MandateProblem } from '../../engine/mandate.ts';
import type { Listing } from '../agents/listing.ts';
import type { AgentStore } from '../agents/store.ts';
import { listedLeaders, type LeaderStore } from './leaders.ts';

export type FollowDeps = Readonly<{
  on: boolean;
  store: LeaderStore | null;
  /** The agents' store: its runs say who runs which agent; its counter limits the tries. */
  agents: AgentStore | null;
  /** RXN's own agents and the published ones, to tell an agent's number from its id. */
  listings: () => Promise<readonly Listing[]>;
  network: MandateNetwork;
  now: number;
  onVercel: boolean;
  verify: (c: SignedCopyable) => Promise<MandateProblem | null>;
  verifyWithdraw: (r: CopyableRevoke, signature: string) => Promise<boolean>;
}>;

const PRIVATE: Readonly<Record<string, string>> = { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...PRIVATE, 'Content-Type': 'application/json; charset=utf-8' } });
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const WINDOW_MS = 10 * 60_000;
/** How fresh a leader's word must be when it arrives: said now, not a copy of an old one. */
export const FRESH_MS = 10 * 60_000;
export const FOLLOW_LIMITS = { sign: { caller: 20, all: 3_000 }, read: { caller: 240, all: 60_000 } } as const;

const callerKey = (request: Request, onVercel: boolean): string => createHash('sha256').update(onVercel ? request.headers.get('x-real-ip')?.trim() || 'unknown' : 'here').digest('hex').slice(0, 32);

async function allowed(deps: FollowDeps, kind: keyof typeof FOLLOW_LIMITS, request: Request): Promise<boolean> {
  if (!deps.agents) return true;
  const limit = FOLLOW_LIMITS[kind];
  const caller = callerKey(request, deps.onVercel);
  if (!(await deps.agents.hit(`follow:${kind}:${caller}`, limit.caller, WINDOW_MS, deps.now))) return false;
  return deps.agents.hit(`follow:${kind}:all`, limit.all, WINDOW_MS, deps.now);
}

const publicOf = (c: SignedCopyable) => ({ leader: c.leader, agent: c.agent, network: c.network, chainId: c.chainId, issuedAt: c.issuedAt, validUntil: c.validUntil, signature: c.signature });

export async function followRead(deps: FollowDeps, request: Request): Promise<Response> {
  if (!deps.on) return json(404, { error: 'not-found' });
  if (!deps.store) return json(503, { error: 'store' });
  if (!(await allowed(deps, 'read', request))) return json(429, { error: 'busy' });
  const url = new URL(request.url);
  const leader = url.searchParams.get('leader');
  if (leader !== null) {
    if (!ADDRESS.test(leader)) return json(400, { error: 'leader' });
    const entry = await deps.store.leader(leader);
    return json(200, { leader: entry ? { ...publicOf(entry.copyable), withdrawnAt: entry.withdrawnAt, listed: listedLeaders([entry], deps.now).length === 1 } : null });
  }
  const agent = Number(url.searchParams.get('agent'));
  if (!Number.isInteger(agent) || agent < 0 || agent > 0xff_ffff) return json(400, { error: 'agent' });
  return json(200, { leaders: listedLeaders(await deps.store.ofAgent(agent), deps.now).filter((c) => c.network === deps.network).map(publicOf) });
}

/** Whether the account has a run of agent n signed in the agents' store. */
async function runsAgent(deps: FollowDeps, account: string, n: number): Promise<boolean> {
  if (!deps.agents) return false;
  const listing = (await deps.listings()).find((l) => l.n === n);
  if (!listing) return false;
  return (await deps.agents.runs()).some((r) => r.agent === listing.id && r.account.toLowerCase() === account.toLowerCase());
}

export async function followSign(deps: FollowDeps, request: Request): Promise<Response> {
  if (!deps.on) return json(404, { error: 'not-found' });
  if (!deps.store) return json(503, { error: 'store' });
  const site = request.headers.get('sec-fetch-site');
  if (site !== null ? site !== 'same-origin' : request.headers.get('origin') !== new URL(request.url).origin) return json(403, { error: 'origin' });
  if (!(await allowed(deps, 'sign', request))) return json(429, { error: 'busy' });
  let body: Readonly<Record<string, unknown>>;
  try {
    body = (await request.json()) as Readonly<Record<string, unknown>>;
  } catch {
    return json(400, { error: 'body' });
  }
  if (body?.kind === 'copyable') {
    const c = body.copyable as SignedCopyable;
    if (!c || typeof c !== 'object' || typeof c.signature !== 'string') return json(400, { error: 'copyable' });
    const problem = await deps.verify(c);
    if (problem) return json(400, { error: problem.code });
    if (c.network !== deps.network) return json(400, { error: 'NETWORK' });
    if (Math.abs(deps.now - c.issuedAt) > FRESH_MS) return json(400, { error: 'STALE' });
    if (c.agent > 0 && !(await runsAgent(deps, c.leader, c.agent))) return json(400, { error: 'NO_RUN' });
    await deps.store.put({ version: 1, leader: c.leader.toLowerCase(), agent: c.agent, network: c.network, chainId: c.chainId, issuedAt: c.issuedAt, validUntil: c.validUntil, signature: c.signature });
    return json(200, { leader: publicOf(c) });
  }
  if (body?.kind === 'withdraw') {
    const r = body.withdraw as CopyableRevoke;
    const signature = body.signature;
    if (!r || typeof r !== 'object' || !ADDRESS.test(String(r.leader)) || !Number.isSafeInteger(r.revokedAt) || !Number.isSafeInteger(r.chainId) || typeof signature !== 'string') return json(400, { error: 'withdraw' });
    if (Math.abs(deps.now - r.revokedAt) > FRESH_MS) return json(400, { error: 'STALE' });
    if (!(await deps.verifyWithdraw(r, signature))) return json(400, { error: 'SIGNER' });
    await deps.store.withdraw(r.leader.toLowerCase(), r.revokedAt);
    return json(200, { ok: true });
  }
  return json(400, { error: 'kind' });
}
