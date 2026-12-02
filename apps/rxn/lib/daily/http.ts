/**
 * Daily Call's door over plain `Request` and `Response` — the route handler only calls this, so the tests run
 * it as it is. Every answer is `no-store` and out of search. One address, `POST /api/daily`, a `step` a request:
 *
 *   { step: 'me', key? }                                     → the player's day: its answer, streak, pair, yesterday
 *   { step: 'answer', key?, pick }                           → 201: the answer kept, the streak after it (and a new
 *                                                              guest's key when it came without one)
 *   { step: 'sign', address, signedAt, signature, key? }     → a key for the wallet's streak; a guest's own streak moves
 *                                                              to a wallet that has none yet
 *   { step: 'invite', key }                                  → a code for one friend to play together, a week long
 *   { step: 'accept', key?, code }                           → the two paired from today
 *   { step: 'unpair', key }                                  → apart again: either may end it
 *
 * RXN's Telegram bot asks for its people with its own key (`RXN_DAILY_BOT_KEY`, `Authorization: Bearer`): `{ step:
 * 'me' | 'answer', telegram, pick? }`, and `{ step: 'today' }` for its morning message. Anything else comes only from
 * this site's own page.
 *
 * An answer is taken while the day's window is open (`engine/daily-call.ts`), once a player a day, stamped with the
 * reference the server reads then (`source.ts`). Nothing here is a trade, an order or money: the page never asks for one.
 * Tries are counted per caller and for everyone (`LIMITS`). While Daily Call is off — 404.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  addDays,
  advance,
  dayOf,
  dayResultOf,
  nextMilestone,
  outcomeTakesAnswers,
  pairStreakOf,
  phaseOf,
  pickFits,
  SETTLE_BACK_DAYS,
  settlesAt,
  streakNow,
  verdictOf,
  weekOf,
  windowOf,
  type Answer,
  type Day,
  type DayResult,
  type Question,
  type Verdict,
  type Via,
} from '../../engine/daily-call.ts';
import { isAddress, isSignature, signedFresh, dailyMessageOf, SIGNED_AHEAD_MS, SIGNED_TTL_MS } from './sign.ts';
import type { Source } from './source.ts';
import { isPlayerId, newPlayer, type DailyStore, type Player } from './store.ts';

export type Deps = Readonly<{
  store: DailyStore | null;
  source: Source;
  /** Who signed `message` (EIP-191), or null. */
  recover: (message: string, signature: `0x${string}`) => Promise<string | null>;
  now: number;
  /** On Vercel the edge's `x-real-ip` names the caller; elsewhere a header proves nothing. */
  onVercel: boolean;
  /** The bot's own key (`RXN_DAILY_BOT_KEY`); null — no bot asks. */
  botKey: string | null;
}>;

const WINDOW_MS = 10 * 60_000;
/** Tries per caller and for everyone in ten minutes; new guests apart, so a crowd of them cannot crowd out the rest. */
export const LIMITS = { caller: 60, all: 20_000, guests: 10, allGuests: 3_000, signs: 10 } as const;
/** How long a browser's key opens its streak: a guest's as long as the history, a wallet's a season. */
export const KEY_MS = { guest: 400 * 86_400_000, wallet: 90 * 86_400_000 } as const;
export const INVITE_MS = 7 * 86_400_000;

export const REFUSALS = ['off', 'bad', 'busy', 'shut', 'answered', 'venue', 'nobody', 'stale', 'signer', 'unsigned', 'code', 'self', 'paired'] as const;
export type Refusal = (typeof REFUSALS)[number];

const WORDS: Readonly<Record<Refusal, string>> = {
  off: 'Daily Call is not open yet.',
  bad: 'That request is not one RXN takes.',
  busy: 'Too many requests. Try again in a few minutes.',
  shut: 'Today’s question is closed. The next one opens at 00:00 UTC.',
  answered: 'You already answered today.',
  venue: 'Hyperliquid did not answer. Try again in a minute.',
  nobody: 'Answer once first: this browser has no streak yet.',
  stale: 'The signature is too old. Sign again.',
  signer: 'The signature is not from this wallet.',
  unsigned: 'The wallet did not sign.',
  code: 'That invitation is not valid any more.',
  self: 'That is your own invitation.',
  paired: 'One of you already plays with someone.',
};

const PRIVATE: Readonly<Record<string, string>> = { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...PRIVATE, 'Content-Type': 'application/json; charset=utf-8' } });
const refuse = (status: number, why: Refusal) => json(status, { error: WORDS[why], code: why });

export const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
/** The caller as the edge names it; an IPv6 address by its /64, the block one home or one server holds. */
export const callerOf = (request: Request, onVercel: boolean): string => {
  const ip = onVercel ? request.headers.get('x-real-ip')?.trim() || 'unknown' : 'here';
  return sha(ip.includes(':') ? ip.toLowerCase().split(':').slice(0, 4).join(':') : ip).slice(0, 32);
};
/** How long two players are held while they pair: a second accept in that time is turned away, not raced. */
const PAIRING_MS = 5_000;

const KEY = /^[A-Za-z0-9_-]{43}$/;
const CODE = /^[A-Za-z0-9_-]{12}$/;
const TELEGRAM = /^\d{1,15}$/;
const b64 = (n: number) => randomBytes(n).toString('base64url');
export const newKey = (): string => b64(32);

export function fromPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

function fromBot(request: Request, botKey: string | null): boolean {
  const said = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!botKey || !said) return false;
  const a = Buffer.from(sha(said));
  const b = Buffer.from(sha(botKey));
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function bodyOf(request: Request, max = 2_048): Promise<Record<string, unknown> | null> {
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return null;
  const text = await request.text().catch(() => '');
  if (!text || text.length > max) return null;
  try {
    const v = JSON.parse(text) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** A wallet's address shortened, as the board and a pair show it. */
export const shortOf = (address: string): string => `${address.slice(0, 6)}…${address.slice(-4)}`;

/** The day's question, written once from the source. */
export async function questionFor(store: DailyStore, source: Source, day: Day, now: number): Promise<Question> {
  return (await store.question(day)) ?? store.keepQuestion(await source.question(day, now));
}

/**
 * A day's result, settled once it can be: the store's when kept; else, once its time has come, read from the venue by
 * the one caller that takes the turn and kept for everyone. Null — not yet (or the venue did not answer).
 */
export async function settled(store: DailyStore, source: Source, day: Day, now: number): Promise<DayResult | null> {
  const kept = await store.result(day);
  if (kept) return kept;
  const q = await store.question(day);
  if (!q || now < settlesAt(q)) return null;
  if (!(await store.once(`settle:${day}:${Math.floor(now / 60_000)}`, 60_000))) return null;
  const settle = await source.settle(q, now).catch(() => null);
  if (!settle) return null;
  const result = dayResultOf(q, await store.answers(day), settle, now);
  await store.keepResult(result);
  return (await store.result(day)) ?? result;
}

export type Me = Readonly<{
  player: string;
  kind: Player['kind'];
  answer: Answer | null;
  streak: Readonly<{ current: number; best: number; freezes: number; covering: number; atRisk: boolean; next: number | null }>;
  week: ReturnType<typeof weekOf>;
  pair: Readonly<{ with: string; current: number; since: Day }> | null;
  yesterday: Readonly<{ answer: Answer; verdict: Verdict | null }> | null;
}>;

const nameOf = (id: string): string => (id.startsWith('w:') ? shortOf(id.slice(2)) : id.startsWith('t:') ? 'Telegram' : 'Guest');

/** What a player sees of its own day. */
export async function meOf(store: DailyStore, source: Source, p: Player, now: number): Promise<Me> {
  const today = dayOf(now);
  const yesterday = addDays(today, -1);
  const [answer, last, result, partner] = await Promise.all([store.answerOf(today, p.id), store.answerOf(yesterday, p.id), settled(store, source, yesterday, now).catch(() => null), p.pair ? store.player(p.pair.with) : Promise.resolve(null)]);
  const s = streakNow(p.streak, today);
  return {
    player: nameOf(p.id),
    kind: p.kind,
    answer,
    streak: { current: s.current, best: p.streak.best, freezes: p.streak.freezes, covering: s.covering, atRisk: s.atRisk, next: nextMilestone(s.current) },
    week: weekOf(p.streak, today),
    pair: p.pair && partner ? { with: nameOf(partner.id), current: pairStreakOf(p.streak, partner.streak, p.pair.since, today), since: p.pair.since } : null,
    yesterday: last ? { answer: last, verdict: result ? verdictOf(last, result.settle) : null } : null,
  };
}

/** Today's question, whether it takes answers and when it shuts — what the bot asks with; null when the venue gave none. */
export async function todayOf(store: DailyStore, source: Source, now: number): Promise<Readonly<{ question: Question; open: boolean; closes: number }> | null> {
  const day = dayOf(now);
  const question = await questionFor(store, source, day, now).catch(() => null);
  return question ? { question, open: phaseOf(day, now) === 'open', closes: windowOf(day).closes } : null;
}

/** The player a browser's key opens. */
export async function playerByKey(store: DailyStore, key: unknown): Promise<Player | null> {
  if (typeof key !== 'string' || !KEY.test(key)) return null;
  const id = await store.owner(sha(key));
  return id ? store.player(id) : null;
}

/**
 * A new guest, counted against the guests' limits; nothing written yet — the guest and its key are kept only once its
 * first answer is (a refused answer leaves nothing behind).
 */
async function newGuest(store: DailyStore, caller: string, now: number): Promise<{ player: Player; key: string } | null> {
  if (!(await store.hit(`guest:${caller}`, LIMITS.guests, WINDOW_MS, now)) || !(await store.hit('guest:all', LIMITS.allGuests, WINDOW_MS, now))) return null;
  return { player: newPlayer(`g:${b64(12)}`, now), key: newKey() };
}

/** An answer of a player today: kept once, its streak moved on, a wallet's place on the board. */
async function answerOf(deps: Deps, store: DailyStore, p: Player, pick: unknown, via: Via): Promise<Response> {
  const today = dayOf(deps.now);
  if (phaseOf(today, deps.now) !== 'open') return refuse(409, 'shut');
  const q = await questionFor(store, deps.source, today, deps.now).catch(() => null);
  if (!q) return refuse(503, 'venue');
  if (!pickFits(q, pick)) return refuse(400, 'bad');
  if (await store.answerOf(today, p.id)) return refuse(409, 'answered');
  let ref: number;
  try {
    ref = await deps.source.ref(q);
  } catch {
    return refuse(503, 'venue');
  }
  // An outcome market that has all but decided asks nothing any more: a late answer would only read it.
  if (q.kind === 'outcome' && !outcomeTakesAnswers(ref)) return refuse(409, 'shut');
  const answer: Answer = { pick, at: deps.now, ref, via };
  if (!(await store.answer(today, p.id, answer))) return refuse(409, 'answered');
  const step = advance(p.streak, today);
  const after: Player = step ? { ...p, streak: step.streak } : p;
  await store.putPlayer(after);
  if (after.kind === 'wallet') await store.putBoard(p.id.slice(2), after.streak.current, today, after.streak.freezes);
  return json(201, {
    answer,
    milestone: step?.milestone ?? null,
    spent: step?.spent ?? 0,
    earned: step?.earned ?? false,
    broke: step?.broke ?? false,
    me: await meOf(store, deps.source, after, deps.now),
  });
}

/** The wallet's own streak; a guest's moves to it when the wallet has none, with today's answer and its pair. */
async function signIn(deps: Deps, store: DailyStore, body: Record<string, unknown>, host: string, caller: string): Promise<Response> {
  if (!(await store.hit(`sign:${caller}`, LIMITS.signs, WINDOW_MS, deps.now))) return refuse(429, 'busy');
  const { address, signedAt, signature } = body;
  if (!isAddress(address) || typeof signedAt !== 'string') return refuse(400, 'bad');
  if (!isSignature(signature)) return refuse(400, 'unsigned');
  if (!signedFresh(signedAt, deps.now)) return refuse(400, 'stale');
  const wallet = address.toLowerCase();
  const signer = await deps.recover(dailyMessageOf({ host, address: wallet, signedAt }), signature).catch(() => null);
  if (!signer || signer.toLowerCase() !== wallet) return refuse(400, 'signer');
  // Taken once by the words signed — the wallet and the moment — not by the signature's bytes: the same signature
  // written another way (its `v`, its high `s`) is the same signing.
  if (!(await store.once(`sig:${wallet}:${signedAt}`, SIGNED_TTL_MS + SIGNED_AHEAD_MS))) return refuse(400, 'stale');
  const id = `w:${wallet}`;
  let player = await store.player(id);
  if (!player) {
    const guest = await playerByKey(store, body.key);
    player = guest && guest.kind === 'guest' ? { ...guest, id, kind: 'wallet' } : newPlayer(id, deps.now);
    if (guest && guest.kind === 'guest') {
      const today = dayOf(deps.now);
      const moved = await store.answerOf(today, guest.id);
      if (moved) await store.moveAnswer(today, guest.id, id, { ...moved, via: 'wallet' });
      if (guest.pair) {
        const partner = await store.player(guest.pair.with);
        if (partner?.pair?.with === guest.id) await store.putPlayer({ ...partner, pair: { ...partner.pair, with: id } });
      }
      await store.putPlayer({ ...guest, streak: { ...guest.streak, days: [], frozen: [], current: 0, best: 0, last: null }, pair: null });
      // The guest's key opens nothing now — else it could answer again today, or hand today's answer to another wallet —
      // and its invitation goes with it: the wallet invites anew.
      await store.dropKey(sha(body.key as string));
      await store.dropInvites(guest.id);
    }
    await store.putPlayer(player);
    if (player.streak.last) await store.putBoard(wallet, player.streak.current, player.streak.last, player.streak.freezes);
  }
  const key = newKey();
  await store.putKey(sha(key), id, KEY_MS.wallet);
  return json(200, { key, me: await meOf(store, deps.source, player, deps.now) });
}

/** `POST /api/daily`. */
export async function dailyRoute(deps: Deps, request: Request): Promise<Response> {
  const { store } = deps;
  if (!store) return refuse(404, 'off');
  const bot = fromBot(request, deps.botKey);
  if (!bot && !fromPage(request)) return refuse(403, 'bad');
  const caller = bot ? 'bot' : callerOf(request, deps.onVercel);
  if (!bot && !(await store.hit(`call:${caller}`, LIMITS.caller, WINDOW_MS, deps.now))) return refuse(429, 'busy');
  if (!(await store.hit('call:all', LIMITS.all, WINDOW_MS, deps.now))) return refuse(429, 'busy');
  const body = await bodyOf(request);
  if (!body || typeof body.step !== 'string') return refuse(400, 'bad');
  const step = body.step;

  if (bot) {
    // The day's question for the bot's morning message: nobody's own.
    if (step === 'today') return json(200, { today: await todayOf(store, deps.source, deps.now) });
    if (typeof body.telegram !== 'string' || !TELEGRAM.test(body.telegram)) return refuse(400, 'bad');
    const id = `t:${body.telegram}`;
    const player = (await store.player(id)) ?? newPlayer(id, deps.now);
    if (step === 'me') return json(200, { me: await meOf(store, deps.source, player, deps.now), today: await todayOf(store, deps.source, deps.now) });
    if (step === 'answer') return answerOf(deps, store, player, body.pick, 'telegram');
    return refuse(400, 'bad');
  }

  if (step === 'sign') return signIn(deps, store, body, new URL(request.url).host, caller);

  const player = await playerByKey(store, body.key);
  if (step === 'me') return json(200, { me: player ? await meOf(store, deps.source, player, deps.now) : null });

  if (step === 'answer') {
    if (player) return answerOf(deps, store, player, body.pick, player.kind === 'wallet' ? 'wallet' : 'guest');
    const today = dayOf(deps.now);
    if (phaseOf(today, deps.now) !== 'open') return refuse(409, 'shut');
    // A request that cannot be an answer is turned away before it counts as a new guest.
    const q = await questionFor(store, deps.source, today, deps.now).catch(() => null);
    if (!q) return refuse(503, 'venue');
    if (!pickFits(q, body.pick)) return refuse(400, 'bad');
    const guest = await newGuest(store, caller, deps.now);
    if (!guest) return refuse(429, 'busy');
    const res = await answerOf(deps, store, guest.player, body.pick, 'guest');
    if (res.status !== 201) return res;
    await store.putKey(sha(guest.key), guest.player.id, KEY_MS.guest);
    return json(201, { ...((await res.json()) as object), key: guest.key });
  }

  if (step === 'invite') {
    if (!player) return refuse(400, 'nobody');
    if (player.pair) return refuse(409, 'paired');
    // One live invitation a player: asked again, the same link — so an old link never pairs a stranger later.
    const live = await store.inviteOf(player.id);
    if (live) return json(200, live);
    const code = b64(9);
    const until = deps.now + INVITE_MS;
    await store.putInvite(code, player.id, until, INVITE_MS);
    return json(200, { code, until });
  }

  if (step === 'accept') {
    if (!player) return refuse(400, 'nobody');
    if (typeof body.code !== 'string' || !CODE.test(body.code)) return refuse(400, 'code');
    const from = await store.inviter(body.code);
    if (!from || !isPlayerId(from)) return refuse(404, 'code');
    if (from === player.id) return refuse(409, 'self');
    // Both held while they pair: two accepting at once, or one pairing elsewhere meanwhile, are turned away.
    if (!(await store.once(`pairing:${from}`, PAIRING_MS)) || !(await store.once(`pairing:${player.id}`, PAIRING_MS))) return refuse(409, 'paired');
    const [inviter, me] = await Promise.all([store.player(from), store.player(player.id)]);
    if (!inviter || !me) return refuse(404, 'code');
    if (inviter.pair || me.pair) return refuse(409, 'paired');
    // Taken once: whoever comes second finds it gone.
    if ((await store.takeInvite(body.code)) !== from) return refuse(404, 'code');
    await store.dropInvites(me.id);
    const since = dayOf(deps.now);
    await store.putPlayer({ ...inviter, pair: { with: me.id, since } });
    const after: Player = { ...me, pair: { with: inviter.id, since } };
    await store.putPlayer(after);
    return json(200, { me: await meOf(store, deps.source, after, deps.now) });
  }

  if (step === 'unpair') {
    if (!player) return refuse(400, 'nobody');
    if (player.pair) {
      const partner = await store.player(player.pair.with);
      if (partner?.pair?.with === player.id) await store.putPlayer({ ...partner, pair: null });
    }
    const after: Player = { ...player, pair: null };
    await store.putPlayer(after);
    return json(200, { me: await meOf(store, deps.source, after, deps.now) });
  }

  return refuse(400, 'bad');
}

/* ------------------------------------------------------------------ the page's day */

export type DayView = Readonly<{
  today: Day;
  question: Question | null;
  phase: 'open' | 'shut';
  closes: number;
  /** Answers so far today. */
  count: number;
  /** The last settled day's result, and its question. */
  last: DayResult | null;
  /** The longest live streaks of wallets, the longest first. */
  board: readonly Readonly<{ wallet: string; current: number }>[];
}>;

export const BOARD_ROWS = 10;

/**
 * What the page says of the day for everyone: no player's own. A question the venue could not give yet reads as null.
 * Each read settles the last `SETTLE_BACK_DAYS` days that can be (a HIP-4 market may be due days after its own day, and
 * nobody asks for a day by name), and the newest settled one is the crowd's card. Board rows of ended streaks are dropped.
 */
export async function dayView(store: DailyStore, source: Source, now: number): Promise<DayView> {
  const today = dayOf(now);
  const back = Array.from({ length: SETTLE_BACK_DAYS }, (_, i) => addDays(today, -(i + 1)));
  const [question, count, results, rows] = await Promise.all([
    questionFor(store, source, today, now).catch(() => null),
    store.count(today).catch(() => 0),
    Promise.all(back.map((day) => settled(store, source, day, now).catch(() => null))),
    store.board().catch(() => []),
  ]);
  const last = results.find((r) => r !== null) ?? null;
  const live = (r: (typeof rows)[number]) => streakNow({ current: r.current, best: r.current, last: r.last, freezes: r.freezes, days: [], frozen: [] }, today).current > 0;
  const ended = rows.filter((r) => !live(r)).map((r) => r.wallet);
  if (ended.length) await store.dropBoard(ended).catch(() => undefined);
  const board = rows
    .filter(live)
    .sort((a, b) => b.current - a.current || (a.last > b.last ? -1 : a.last < b.last ? 1 : a.wallet < b.wallet ? -1 : 1))
    .slice(0, BOARD_ROWS)
    .map((r) => ({ wallet: shortOf(r.wallet), current: r.current }));
  return { today, question, phase: phaseOf(today, now), closes: windowOf(today).closes, count, last, board };
}
