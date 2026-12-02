/**
 * A community competition's door over plain `Request` and `Response` — the route handler only calls this, so the
 * tests run it as it is. Every answer is `no-store` and out of search.
 *
 *   POST /api/competitions  { step: 'prepare', kind, code, address }              → { message, address, nonce, issuedAt }
 *   POST /api/competitions  { kind, code, address, nonce, issuedAt, signature }   → { ok, joined }
 *
 * `join` puts the wallet on the table and, when the competition carries a live partner's code that is not the wallet's
 * own, joins the partner's link too — the same words signed say both (`sign.ts`). `leave` takes it off. Only from this
 * site's own page, only with the wallet's signature over the words the server wrote, tries counted per caller and for
 * everyone before the signature is looked at (as the partners' door); a signed message is taken once (its nonce).
 *
 * A new wallet: never one that left after the start (`left`), then a live account on Hyperliquid — $100 in it or a trade
 * ever (`engine/competition.ts` `isLiveAccount`, one `portfolio` from the shared budget), at most `LIMITS.live` such
 * checks per caller in ten minutes — and only then one of the competition's `LIMITS.joins` new places in ten minutes:
 * an empty wallet spends none of them, so empty wallets cannot keep real people out. A full competition makes way for a
 * live wallet by letting go of one it does not count (`thin`), looked at again first. No join on the last day: no whole day is left to count its
 * volume (`late`). While the competitions are closed — 404.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash, randomBytes } from 'node:crypto';
import { nonceOf } from '../partners/sign.ts';
import { REVOKED_CODES } from '../partners/rules.ts';
import type { PartnerStore } from '../partners/store.ts';
import { joinBlock, periodOf, type Competition } from './model.ts';
import { COMPETITION_SIGNED_TTL_MS, competitionAskOf, competitionFreshAt, competitionMessageOf, signedPartsOf, type CompetitionSigned } from './sign.ts';
import type { ReadIdle, ReadLive } from './read.ts';
import type { CompetitionStore } from './store.ts';

/** The wallet that signed `message`, or null — viem's `recoverMessageAddress` in the route; the same in tests. */
export type Recover = (message: string, signature: `0x${string}`) => Promise<string | null>;

export type Deps = Readonly<{
  store: CompetitionStore | null;
  partners: PartnerStore | null;
  /** Whether a wallet is a live account on Hyperliquid (`read.ts` `hyperliquidLive`). */
  live: ReadLive;
  /** A thin wallet looked at again before it makes way (`read.ts` `hyperliquidIdle`). */
  idle: ReadIdle;
  recover: Recover;
  checksum: (address: string) => string;
  now: number;
  onVercel: boolean;
  /**
   * Another door a join must pass besides the competition's own — a team of the Community Cup asks its own (where from,
   * which day, one team a wallet: `lib/cup/gate.ts`). Its refusal is said as it comes; none — the competition's alone.
   */
  gate?: JoinGate;
  /**
   * What that other door holds at the join itself, all at once, after the signature is checked — the cup's one team a
   * wallet (`lib/cup/gate.ts` `cupHold`): its refusal is said as it comes, and a hold this join took is let go when the
   * join does not go through.
   */
  hold?: JoinHold;
  /**
   * What that other door writes down before a leave goes through — the cup keeps who left which team after its start, so
   * leaving never undoes a fair-play check (`lib/cup/gate.ts` `cupLeave`). Its refusal is said as it comes, and the
   * wallet stays in: a leave never goes through without its record.
   */
  leave?: LeaveRecord;
}>;

/** A refusal of another door: its status, its code and its words. */
export type GateRefusal = Readonly<{ status: number; code: string; error: string }>;
export type JoinGate = (c: Competition, wallet: string, request: Request) => Promise<GateRefusal | null>;
/** A hold taken at the join: a refusal, or what lets go of it (null — nothing to let go). */
export type JoinHold = (c: Competition, wallet: string) => Promise<Readonly<{ refusal: GateRefusal | null; undo: (() => Promise<void>) | null }>>;
/** A record written before a signed leave goes through: a refusal (the leave waits), or null. */
export type LeaveRecord = (c: Competition, wallet: string, at: number) => Promise<GateRefusal | null>;

const PRIVATE: Readonly<Record<string, string>> = { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...PRIVATE, 'Content-Type': 'application/json; charset=utf-8' } });

const WINDOW_MS = 10 * 60_000;
export const LIMITS = { caller: 30, all: 6_000, live: 10, joins: 60 } as const;

/** The refusals, by name: a page says each in its language (`competitions` words, `errors`). */
export const REFUSALS = ['closed', 'bad', 'stale', 'signer', 'unknown', 'over', 'full', 'busy', 'empty', 'venue', 'left', 'late'] as const;
export type Refusal = (typeof REFUSALS)[number];

const WORDS: Readonly<Record<Refusal, string>> = {
  closed: 'Community competitions are not open yet.',
  bad: 'That request is not one RXN takes.',
  stale: 'The signature is too old. Sign again.',
  signer: 'The signature is not from this wallet.',
  unknown: 'There is no competition at this link.',
  over: 'This competition takes no new people.',
  full: 'This competition is full.',
  busy: 'Too many requests. Try again in a few minutes.',
  empty: 'This wallet has no account on Hyperliquid yet. Deposit or trade first, then join.',
  venue: 'Hyperliquid did not answer. Try again in a minute.',
  left: 'This wallet left this competition after it started, so it cannot join it again.',
  late: 'Joining closes when no whole day is left: this competition ends today.',
};

const refuse = (status: number, why: Refusal) => json(status, { error: WORDS[why], code: why });

const callerKey = (request: Request, onVercel: boolean): string => createHash('sha256').update(onVercel ? request.headers.get('x-real-ip')?.trim() || 'unknown' : 'here').digest('hex').slice(0, 32);

function fromPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

async function bodyOf(request: Request, max = 2_048): Promise<unknown> {
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return null;
  if (!(Number(request.headers.get('content-length') ?? Number.NaN) <= max)) return null;
  const text = await request.text().catch(() => '');
  if (!text || text.length > max) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/**
 * The partner's code a join of this wallet carries: the competition's, while the partner programme knows it and has not
 * taken it back, and never the wallet's own link. Null — none.
 */
export async function partnerFor(partners: PartnerStore | null, c: Competition, address: string | null): Promise<string | null> {
  if (!c.partner || !partners || REVOKED_CODES.includes(c.partner)) return null;
  const partner = await partners.byCode(c.partner).catch(() => null);
  if (!partner) return null;
  return address && partner.address.toLowerCase() === address.toLowerCase() ? null : c.partner;
}

/** Thin wallets looked at again before one makes way, at most. */
export const MAKE_WAY_TRIES = 3;

/**
 * A full competition's place freed for a live wallet: a wallet the table does not count (`thin`: no fill in its period,
 * under $100), the longest-read first — but only after a fresh look at it (`idle`, from the join checks' budget) says it
 * is still idle; a reading can be most of an hour old. Not barred: it may come back with money.
 */
export async function makeWay(store: CompetitionStore, code: string, idle: ReadIdle): Promise<boolean> {
  const readings = await store.readings(code);
  const thin = Object.entries(readings)
    .filter(([, r]) => r.account?.thin && r.account.fills === 0)
    .sort((a, b) => a[1].readAt - b[1].readAt || (a[0] < b[0] ? -1 : 1))
    .slice(0, MAKE_WAY_TRIES);
  for (const [address] of thin) {
    const now = await idle(address).catch(() => 'active' as const);
    if (now === 'spent') return false;
    if (now === 'idle') {
      await store.leave(code, address, false);
      return true;
    }
  }
  return false;
}

/** `POST /api/competitions`. */
export async function competitionRoute(deps: Deps, request: Request): Promise<Response> {
  const { store } = deps;
  if (!store) return refuse(404, 'closed');
  if (!fromPage(request)) return refuse(403, 'bad');
  const caller = callerKey(request, deps.onVercel);
  if (!(await store.hit(`sign:${caller}`, LIMITS.caller, WINDOW_MS, deps.now)) || !(await store.hit('sign:all', LIMITS.all, WINDOW_MS, deps.now))) return refuse(429, 'busy');
  const body = await bodyOf(request);
  const ask = competitionAskOf(body);
  if (!ask) return refuse(400, 'bad');
  const c = await store.get(ask.code);
  if (!c) return refuse(404, 'unknown');
  const block = ask.kind === 'join' ? joinBlock(c, deps.now) : null;
  if (block) return refuse(409, block === 'lastDay' ? 'late' : 'over');
  const host = new URL(request.url).host;
  const address = deps.checksum(ask.address);
  if (ask.kind === 'join' && deps.gate) {
    const no = await deps.gate(c, address.toLowerCase(), request);
    if (no) return json(no.status, { error: no.error, code: no.code });
  }
  const partner = ask.kind === 'join' ? await partnerFor(deps.partners, c, address) : null;

  if ((body as { step?: unknown }).step === 'prepare') {
    const signed: CompetitionSigned = { kind: ask.kind, code: c.code, partner, address, host, nonce: nonceOf((n) => new Uint8Array(randomBytes(n))), issuedAt: new Date(deps.now).toISOString() };
    return json(200, { message: competitionMessageOf(signed), address, nonce: signed.nonce, issuedAt: signed.issuedAt });
  }

  const parts = signedPartsOf(body);
  const signature = (body as { signature?: unknown }).signature;
  if (!parts || typeof signature !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(signature)) return refuse(400, 'bad');
  if (!competitionFreshAt(parts.issuedAt, deps.now)) return refuse(400, 'stale');
  const message = competitionMessageOf({ kind: ask.kind, code: c.code, partner, address, host, ...parts });
  const signer = await deps.recover(message, signature as `0x${string}`).catch(() => null);
  const wallet = address.toLowerCase();
  if (!signer || signer.toLowerCase() !== wallet) return refuse(400, 'signer');
  // A signed message is taken once: the same words sent again change nothing and cost nothing.
  if (!(await store.turn(`nonce:${parts.nonce}`, COMPETITION_SIGNED_TTL_MS + 2 * 60_000))) return refuse(400, 'stale');

  if (ask.kind === 'leave') {
    // Another door's record first (the cup's: who left which team after its start); without it the wallet stays in.
    const no = deps.leave ? await deps.leave(c, wallet, deps.now) : null;
    if (no) return json(no.status, { error: no.error, code: no.code });
    // After the start a leave is for good: leaving and joining again would wipe a bad start.
    await store.leave(c.code, wallet, deps.now >= periodOf(c).start);
    return json(200, { ok: true, joined: false });
  }
  const held = deps.hold ? await deps.hold(c, wallet) : null;
  if (held?.refusal) return json(held.refusal.status, { error: held.refusal.error, code: held.refusal.code });
  const answer = await joinOf(deps, c, wallet, caller, partner);
  // A join that did not go through lets go of the hold it took for it.
  if (answer.status !== 200 && held?.undo) await held.undo().catch(() => {});
  return answer;
}

/** A signed join, the words checked: a new wallet's checks, a place, the partner's link. */
async function joinOf(deps: Deps, c: Competition, wallet: string, caller: string, partner: string | null): Promise<Response> {
  const store = deps.store!;
  if (!(await store.isMember(c.code, wallet))) {
    if (await store.hasLeft(c.code, wallet)) return refuse(409, 'left');
    // A new wallet: its account on Hyperliquid first (so many checks a caller), then one of the competition's places.
    if (!(await store.hit(`live:${caller}`, LIMITS.live, WINDOW_MS, deps.now))) return refuse(429, 'busy');
    let live: Awaited<ReturnType<ReadLive>>;
    try {
      live = await deps.live(wallet);
    } catch {
      return refuse(503, 'venue');
    }
    if (live === 'spent') return refuse(429, 'busy');
    if (live === 'empty') return refuse(409, 'empty');
    if (!(await store.hit(`join:${c.code}`, LIMITS.joins, WINDOW_MS, deps.now))) return refuse(429, 'busy');
  }
  let joined = await store.join(c.code, wallet, deps.now);
  // Full: a wallet the table does not count (under $100 before a first trade, `thin`) makes way for a live one.
  if (joined === 'full' && (await makeWay(store, c.code, deps.idle))) joined = await store.join(c.code, wallet, deps.now);
  if (joined === 'left') return refuse(409, 'left');
  if (joined === 'full') return refuse(409, 'full');
  // The partner's link, as `/api/partners` keeps a join: the words just signed said what the partner sees (`told`). The
  // competition's page is the partner's own place, so the join counts under the plain link.
  if (partner && deps.partners) await deps.partners.join({ referee: wallet, code: partner, at: deps.now, source: 'direct', told: true }).catch(() => {});
  return json(200, { ok: true, joined: true });
}
