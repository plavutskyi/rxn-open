/**
 * Missions' door over plain `Request` and `Response` — the route handler only calls this, so the tests run it
 * as it is. Every answer is `no-store` and out of search. One address, `POST /api/missions`, a `step` a request:
 *
 *   { step: 'me', key? }                                  → the wallet's XP, level, missions, friends — Redis only
 *   { step: 'sign', address, signedAt, signature }        → a key for the wallet's missions on this browser
 *   { step: 'verify', key, mission, answers?, login?, friend? }
 *                                                         → 201 credited · 200 already · 200 not yet, with the reason
 *   { step: 'invite', key }                               → the wallet's one live invitation code
 *   { step: 'accept', key, code }                         → this wallet is that wallet's friend, from now on
 *
 * **A click credits nothing by itself.** Verify checks the fact on the server: a trade mission reads the wallet's public
 * fills and orders on Hyperliquid (`read.ts`) — on that click only, never on a view, at most `LIMITS.reads` times in ten
 * minutes a wallet, within the score's own window of Hyperliquid's weight (`lib/score/budget.ts`, never the REST's and
 * push's); a lesson's three answers are checked against
 * `lessons.ts`; Daily Call's are its own store's; Telegram is the channel's answer about a login Telegram signed; an
 * invitation is the friend's deposits and fills since it took the invitation. What passes is written once to the
 * wallet's journal (`engine/missions.ts` `nextXpEntry`): a second Verify of the same mission and period gives nothing.
 * A lesson passed adds a Daily Call freeze through Daily Call's own hook (`grantFreeze`), when Daily Call is on.
 *
 * One wallet, one person: a wallet's missions open only to a browser its signature gave a key; a friend is invited once,
 * by one wallet, never by its own friend; a Telegram account stands for one wallet. Nothing here is a trade, an order or
 * money. While missions are off — 404.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash, randomBytes } from 'node:crypto';
import { dayOf as dailyDayOf, grantFreeze, NEW_STREAK, streakNow } from '../../engine/daily-call.ts';
import {
  checkDailyStreak,
  checkDailyToday,
  checkGuard,
  checkInvite,
  checkStop,
  checkTelegram,
  checkWeek,
  claimKeyOf,
  dayOf,
  INVITE_MOST,
  lastWeekOf,
  lessonPasses,
  levelOf,
  missionOf,
  MISSIONS,
  moneyOf,
  nextXpEntry,
  statesOf,
  xpOf,
  type CheckResult,
  type LevelNow,
  type Mission,
  type MissionState,
  type Reason,
  type XpEntry,
} from '../../engine/missions.ts';
import type { DailyStore } from '../daily/store.ts';
import { quizOf } from './lessons.ts';
import { readFriend, readTradeFacts, type Info } from './read.ts';
import { isAddress, isSignature, missionsMessageOf, signedFresh, SIGNED_AHEAD_MS, SIGNED_TTL_MS } from './sign.ts';
import type { MissionsStore } from './store.ts';
import { botIsAdmin, loginOf, memberOf, type BotCall } from './telegram.ts';

export type TelegramDeps = Readonly<{ call: BotCall; channel: string; botId: string; token: string }>;

export type Deps = Readonly<{
  store: MissionsStore | null;
  /** Hyperliquid's public info, within the score's own window of weight (`scoreInfoOf`). */
  info: Info;
  /** Daily Call's store, while Daily Call is on; null — its missions say so. */
  daily: DailyStore | null;
  /** RXN's bot, when set; null — the Telegram mission is hidden. */
  telegram: TelegramDeps | null;
  /** Who signed `message` (EIP-191), or null. */
  recover: (message: string, signature: `0x${string}`) => Promise<string | null>;
  now: number;
  /** On Vercel the edge's `x-real-ip` names the caller; elsewhere a header proves nothing. */
  onVercel: boolean;
}>;

const WINDOW_MS = 10 * 60_000;
/**
 * Tries in ten minutes: per caller, for everyone, signatures per caller, and Verifies that read Hyperliquid per wallet
 * (an active wallet's fills and orders about 240 of weight, a new one's about 45) and for everyone — a count of clicks, not
 * of weight: the weight itself is the window's (`scoreInfoOf`), past it a Verify says «busy».
 */
export const LIMITS = { caller: 60, all: 20_000, signs: 10, reads: 4, allReads: 600 } as const;
/** How long a browser's key opens a wallet's missions: a season. */
export const KEY_MS = 90 * 86_400_000;
export const INVITE_MS = 30 * 86_400_000;
/** How many times a Verify tries to write after another came first. */
const APPEND_TRIES = 4;

export const REFUSALS = ['off', 'bad', 'busy', 'nobody', 'stale', 'signer', 'unsigned', 'device', 'hidden', 'venue', 'daily-off', 'code', 'self', 'invited', 'circle', 'login', 'taken', 'friend'] as const;
export type Refusal = (typeof REFUSALS)[number];

const WORDS: Readonly<Record<Refusal, string>> = {
  off: 'Missions are not open yet.',
  bad: 'That request is not one RXN takes.',
  busy: 'Too many requests. Try again in a few minutes.',
  nobody: 'Sign in with your wallet first.',
  stale: 'The signature is too old. Sign again.',
  signer: 'The signature is not from this wallet.',
  unsigned: 'The wallet did not sign.',
  device: 'This mission lives on your device: RXN cannot check it yet.',
  hidden: 'This mission is not open here.',
  venue: 'Hyperliquid did not answer. Try again in a minute.',
  'daily-off': 'Daily Call is not open yet.',
  code: 'That invitation is not valid any more.',
  self: 'That is your own invitation.',
  invited: 'This wallet already took an invitation.',
  circle: 'You invited this wallet yourself.',
  login: 'Telegram did not confirm the login. Try again.',
  taken: 'This Telegram account already counts for another wallet.',
  friend: 'That wallet is not one of your friends here.',
};

const PRIVATE: Readonly<Record<string, string>> = { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...PRIVATE, 'Content-Type': 'application/json; charset=utf-8' } });
const refuse = (status: number, why: Refusal) => json(status, { error: WORDS[why], code: why });

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const callerOf = (request: Request, onVercel: boolean): string => {
  const ip = onVercel ? request.headers.get('x-real-ip')?.trim() || 'unknown' : 'here';
  return sha(ip.includes(':') ? ip.toLowerCase().split(':').slice(0, 4).join(':') : ip).slice(0, 32);
};

const KEY = /^[A-Za-z0-9_-]{43}$/;
const CODE = /^[A-Za-z0-9_-]{12}$/;
const b64 = (n: number) => randomBytes(n).toString('base64url');

function fromPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

async function bodyOf(request: Request, max = 4_096): Promise<Record<string, unknown> | null> {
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

/** A wallet's address shortened, as the page shows it. */
export const shortOf = (address: string): string => `${address.slice(0, 6)}…${address.slice(-4)}`;

/** Missions the page does not show here: Telegram without RXN's bot as an admin of the channel. */
export async function hiddenOf(deps: Deps): Promise<ReadonlySet<string>> {
  const hidden = new Set<string>();
  if (!deps.telegram || !(await botIsAdmin(deps.telegram.call, deps.telegram.channel, deps.telegram.botId, deps.now))) hidden.add('telegram');
  return hidden;
}

export type FriendView = Readonly<{ wallet: string; address: string; credited: boolean }>;

export type MeView = Readonly<{
  wallet: string;
  address: string;
  xp: number;
  level: LevelNow;
  states: readonly MissionState[];
  /** The last entries, newest first. */
  recent: readonly Readonly<{ mission: string; xp: number; at: number; period: string }>[];
  entries: number;
  /** Daily Call's streak of this wallet, when Daily Call is on. */
  daily: Readonly<{ current: number; best: number; freezes: number }> | null;
  invite: Readonly<{ code: string; until: number }> | null;
  friends: readonly FriendView[];
  invitedBy: string | null;
}>;

export const RECENT = 8;

/** What a wallet sees of its own missions: from Redis only — no read of Hyperliquid. */
export async function meOf(deps: Deps, store: MissionsStore, wallet: string): Promise<MeView> {
  const [journal, hidden, invite, friends, bound, player] = await Promise.all([
    store.journal(wallet),
    hiddenOf(deps),
    store.inviteOf(wallet),
    store.friends(wallet),
    store.inviterOf(wallet),
    deps.daily ? deps.daily.player(`w:${wallet}`).catch(() => null) : Promise.resolve(null),
  ]);
  const xp = xpOf(journal);
  const credited = new Set(journal.filter((e) => e.mission === 'invite').map((e) => e.period));
  const s = player ? streakNow(player.streak, dailyDayOf(deps.now)) : null;
  return {
    wallet: shortOf(wallet),
    address: wallet,
    xp,
    level: levelOf(xp),
    states: statesOf(journal, deps.now, hidden),
    recent: journal
      .slice(-RECENT)
      .reverse()
      .map((e) => ({ mission: e.mission, xp: e.xp, at: e.at, period: e.period })),
    entries: journal.length,
    daily: deps.daily ? { current: s?.current ?? 0, best: player?.streak.best ?? 0, freezes: player?.streak.freezes ?? 0 } : null,
    invite: invite && invite.until > deps.now ? invite : null,
    friends: friends.slice(0, INVITE_MOST * 2).map((f) => ({ wallet: shortOf(f), address: f, credited: credited.has(f) })),
    invitedBy: bound ? shortOf(bound.inviter) : null,
  };
}

/** The wallet a browser's key opens. */
async function walletByKey(store: MissionsStore, key: unknown): Promise<string | null> {
  if (typeof key !== 'string' || !KEY.test(key)) return null;
  const w = await store.owner(sha(key));
  return w && isAddress(w) ? w.toLowerCase() : null;
}

async function signIn(deps: Deps, store: MissionsStore, body: Record<string, unknown>, host: string, caller: string): Promise<Response> {
  if (!(await store.hit(`sign:${caller}`, LIMITS.signs, WINDOW_MS, deps.now))) return refuse(429, 'busy');
  const { address, signedAt, signature } = body;
  if (!isAddress(address) || typeof signedAt !== 'string') return refuse(400, 'bad');
  if (!isSignature(signature)) return refuse(400, 'unsigned');
  if (!signedFresh(signedAt, deps.now)) return refuse(400, 'stale');
  const wallet = address.toLowerCase();
  const signer = await deps.recover(missionsMessageOf({ host, address: wallet, signedAt }), signature).catch(() => null);
  if (!signer || signer.toLowerCase() !== wallet) return refuse(400, 'signer');
  // Taken once by the words signed — the wallet and the moment — never by the signature's bytes: the same signing written
  // another way (its `v`, a high `s`) is the same signing.
  if (!(await store.once(`sig:${wallet}:${signedAt}`, SIGNED_TTL_MS + SIGNED_AHEAD_MS))) return refuse(400, 'stale');
  const key = b64(32);
  await store.putKey(sha(key), wallet, KEY_MS);
  return json(200, { key, me: await meOf(deps, store, wallet) });
}

/** The period a mission's claim would be for before any read, when it is known: a once, today, last week. */
function periodBefore(m: Mission, now: number): string | null {
  if (m.repeat === 'once') return 'once';
  if (m.repeat === 'daily') return dayOf(now);
  if (m.repeat === 'weekly') return lastWeekOf(now).name;
  return null;
}

const isVenueDown = (e: unknown) => (e as { code?: unknown } | null)?.code !== 'WEIGHT_SPENT';

type Checked = Readonly<{ result: CheckResult; facts: unknown; firstFill: number | null }> | Refusal;

/** The fact behind a mission, checked; a refusal when it cannot be asked. */
async function checkOf(deps: Deps, store: MissionsStore, wallet: string, m: Mission, body: Record<string, unknown>, journal: readonly XpEntry[]): Promise<Checked> {
  const readsLeft = async () => (await store.hit(`read:${wallet}`, LIMITS.reads, WINDOW_MS, deps.now)) && (await store.hit('read:all', LIMITS.allReads, WINDOW_MS, deps.now));
  switch (m.check) {
    case 'device':
      return 'device';
    case 'lesson': {
      const quiz = quizOf(m.id);
      if (!quiz) return 'bad';
      return { result: lessonPasses(body.answers, quiz.right), facts: { lesson: quiz.slug, answers: body.answers }, firstFill: null };
    }
    case 'daily-today':
    case 'daily-streak': {
      if (!deps.daily) return 'daily-off';
      const id = `w:${wallet}`;
      if (m.check === 'daily-today') {
        const answer = await deps.daily.answerOf(dailyDayOf(deps.now), id);
        return { result: checkDailyToday(answer !== null, deps.now), facts: { day: dailyDayOf(deps.now), answered: answer !== null }, firstFill: null };
      }
      const player = await deps.daily.player(id);
      const best = player?.streak.best ?? 0;
      return { result: checkDailyStreak(best, m.days ?? 7), facts: { best }, firstFill: null };
    }
    case 'telegram': {
      const tg = deps.telegram;
      if (!tg || !(await botIsAdmin(tg.call, tg.channel, tg.botId, deps.now))) return 'hidden';
      const login = loginOf(body.login, tg.token, Math.floor(deps.now / 1_000));
      if (!login) return 'login';
      const bound = await store.bindTelegram(login.id, wallet);
      if (bound !== wallet) return 'taken';
      let member;
      try {
        member = await memberOf(tg.call, tg.channel, login.id);
      } catch {
        return 'venue';
      }
      return { result: checkTelegram(member.status, member.isMember), facts: { telegram: sha(`tg|${login.id}`).slice(0, 16), status: member.status }, firstFill: null };
    }
    case 'trade-stop':
    case 'trade-guard':
    case 'week-clean': {
      if (!(await readsLeft())) return 'busy';
      try {
        const f = await readTradeFacts(deps.info, wallet, deps.now);
        const result = m.check === 'trade-stop' ? checkStop(f) : m.check === 'trade-guard' ? checkGuard(f) : checkWeek(f, deps.now);
        return { result, facts: result.ok ? result.proof : { reason: result.reason }, firstFill: f.firstFill };
      } catch (e) {
        return isVenueDown(e) ? 'venue' : 'busy';
      }
    }
    case 'invite': {
      const friend = typeof body.friend === 'string' && isAddress(body.friend) ? body.friend.toLowerCase() : null;
      if (!friend) return 'bad';
      const bound = await store.inviterOf(friend);
      if (!bound || bound.inviter !== wallet) return 'friend';
      if (journal.some((e) => claimKeyOf(e.mission, e.period) === claimKeyOf(m.id, friend))) return { result: { ok: true, period: friend, proof: { friend } }, facts: null, firstFill: null };
      if (!(await readsLeft())) return 'busy';
      try {
        const r = await readFriend(deps.info, wallet, friend, deps.now);
        const counted = journal.filter((e) => e.mission === m.id).length;
        const result = checkInvite({ inviter: wallet, friend, ledger: r.ledger, friendFills: [r.friendFills], inviterFills: [r.inviterFills], counted, since: bound.at });
        return { result, facts: result.ok ? result.proof : { reason: result.reason }, firstFill: null };
      } catch (e) {
        return isVenueDown(e) ? 'venue' : 'busy';
      }
    }
  }
}

/** A lesson's freeze on Daily Call, through its own hook — only while Daily Call is on; never twice (the entry is once). */
async function freezeFor(deps: Deps, wallet: string): Promise<boolean> {
  if (!deps.daily) return false;
  try {
    const id = `w:${wallet}`;
    const player = (await deps.daily.player(id)) ?? { id, kind: 'wallet' as const, streak: NEW_STREAK, pair: null, at: deps.now };
    const streak = grantFreeze(player.streak);
    if (streak === player.streak) return false;
    await deps.daily.putPlayer({ ...player, streak });
    return true;
  } catch {
    return false;
  }
}

async function verify(deps: Deps, store: MissionsStore, wallet: string, body: Record<string, unknown>): Promise<Response> {
  const m = missionOf(body.mission);
  if (!m) return refuse(400, 'bad');
  if ((await hiddenOf(deps)).has(m.id)) return refuse(404, 'hidden');
  let journal = await store.journal(wallet);
  const before = periodBefore(m, deps.now);
  const had = before ? journal.find((e) => claimKeyOf(e.mission, e.period) === claimKeyOf(m.id, before)) : undefined;
  if (had) return json(200, { result: 'already', entry: had, me: await meOf(deps, store, wallet) });
  const checked = await checkOf(deps, store, wallet, m, body, journal);
  if (typeof checked === 'string') return refuse(checked === 'busy' ? 429 : checked === 'venue' ? 503 : checked === 'device' || checked === 'hidden' ? 404 : 400, checked);
  const { result } = checked;
  if (!result.ok) return json(200, { result: 'not-yet', reason: result.reason as Reason, have: result.have ?? null, need: result.need ?? null });
  for (let i = 0; i < APPEND_TRIES; i++) {
    const next = nextXpEntry(journal, { wallet, mission: m, result, facts: checked.facts, money: moneyOf(checked.firstFill, deps.now), at: deps.now });
    if (next.kind === 'refused') return json(200, { result: 'not-yet', reason: next.reason, have: INVITE_MOST, need: INVITE_MOST });
    if (next.kind === 'already') return json(200, { result: 'already', entry: next.entry, me: await meOf(deps, store, wallet) });
    if (await store.append(wallet, next.entry)) {
      const froze = m.freeze ? await freezeFor(deps, wallet) : false;
      return json(201, { result: 'credited', entry: next.entry, freeze: froze, me: await meOf(deps, store, wallet) });
    }
    // Another Verify of this wallet wrote first: read again, and the same claim is found there.
    journal = await store.journal(wallet);
  }
  return refuse(429, 'busy');
}

/** `POST /api/missions`. */
export async function missionsRoute(deps: Deps, request: Request): Promise<Response> {
  const { store } = deps;
  if (!store) return refuse(404, 'off');
  if (!fromPage(request)) return refuse(403, 'bad');
  const caller = callerOf(request, deps.onVercel);
  if (!(await store.hit(`call:${caller}`, LIMITS.caller, WINDOW_MS, deps.now))) return refuse(429, 'busy');
  if (!(await store.hit('call:all', LIMITS.all, WINDOW_MS, deps.now))) return refuse(429, 'busy');
  const body = await bodyOf(request);
  if (!body || typeof body.step !== 'string') return refuse(400, 'bad');
  const step = body.step;

  if (step === 'sign') return signIn(deps, store, body, new URL(request.url).host, caller);

  const wallet = await walletByKey(store, body.key);
  if (step === 'me') return json(200, { me: wallet ? await meOf(deps, store, wallet) : null });
  if (!wallet) return refuse(401, 'nobody');

  if (step === 'verify') return verify(deps, store, wallet, body);

  if (step === 'invite') {
    // One live invitation a wallet: asked again, the same code.
    const live = await store.inviteOf(wallet);
    if (live && live.until > deps.now) return json(200, live);
    const code = b64(9);
    const until = deps.now + INVITE_MS;
    await store.putInvite(code, wallet, until, INVITE_MS);
    return json(200, { code, until });
  }

  if (step === 'accept') {
    if (typeof body.code !== 'string' || !CODE.test(body.code)) return refuse(400, 'code');
    const from = await store.inviter(body.code);
    if (!from || !isAddress(from)) return refuse(404, 'code');
    if (from === wallet) return refuse(409, 'self');
    if (await store.inviterOf(wallet)) return refuse(409, 'invited');
    // Never the friend of one's own friend: two wallets cannot invite each other.
    if ((await store.inviterOf(from))?.inviter === wallet) return refuse(409, 'circle');
    const bound = await store.bindFriend(wallet, from, deps.now);
    if (bound.inviter !== from) return refuse(409, 'invited');
    return json(200, { me: await meOf(deps, store, wallet) });
  }

  return refuse(400, 'bad');
}

/** The missions as the page lists them for everyone: the ones shown here, in their groups. */
export async function boardOf(deps: Deps): Promise<readonly Mission[]> {
  const hidden = await hiddenOf(deps);
  return MISSIONS.filter((m) => !hidden.has(m.id));
}

