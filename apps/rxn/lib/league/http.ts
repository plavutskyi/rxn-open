/**
 * Leagues' door over plain `Request` and `Response` — the route files only call this, so the tests run it as it
 * is. Every answer is `no-store` and out of search. One address, `POST /api/league`, a `step` a request:
 *
 *   { step: 'me', practice?, live? }                     → the device's Practice place and the wallet's live place —
 *                                                          their groups, weeks, Challenge — from Redis only
 *   { step: 'practice' }                                  → a Practice player for this device, in the Practice league
 *   { step: 'orders', practice, intents }                → what the player wants of the Practice account (`intents.ts`):
 *                                                          orders placed and cancelled, a Reset — stamped with when
 *                                                          they came; a market order filled at once from the market
 *                                                          (`engine/league-exec.ts`), the rest kept for the run; of
 *                                                          Hyperliquid's own perps only (`meta`); while no list of
 *                                                          markets is known: `503 venue`
 *   { step: 'state', practice }                           → the orders the server holds with its word, and its fills
 *   { step: 'challenge', practice }                       → the RXN Challenge started (again) from now — free
 *   { step: 'join', practice }                            → back into the Practice league after leaving it — the same
 *                                                          week: from its first entry, at its tier, in its group
 *   { step: 'leave', practice? | live? }                  → out of that league, at once; its week as counted is kept
 *   { step: 'sign', word, address, signedAt, signature, practice? }
 *                                                          → `join`: a key for the wallet's place in the live league;
 *                                                            `leave`: out of it
 *   GET /api/league/run  Vercel Cron, `Authorization: Bearer <CRON_SECRET>` — one background run (`run.ts`).
 *
 * **Who may take a live place**: a wallet whose RXN Challenge passed (its Practice player's, signed with it — one wallet
 * a Challenge, the first that signs), or one whose account has been in use on Hyperliquid for `YOUNG_DAYS` days
 * (`read.ts` `readAge`: one read of its history at the moment it joins, within the leagues' own budget). Nothing is ever
 * paid to enter. A view reads Redis only; Hyperliquid is read in the background.
 *
 * **Limits** (`LIMITS`, ten minutes): an ask that carries a player's key counts against that player, wherever it comes
 * from — many people behind one address each have their own; an ask without one counts against its network and the
 * wider range around it, and keys that open nothing count against the network too. No limit is shared by everyone.
 * Networks are kept as one-way codes salted with the deployment's own secret.
 *
 * While leagues are off — 404.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { challengeOf, LEAGUE, PRACTICE_REPLAY, practiceNameOf, shortAddressOf, standingsOf, weekOf, zoneOf, type ChallengeState, type LeagueKind, type Tier, type WeekLine, type WeekStatus, type Zone } from '../../engine/league.ts';
import { YOUNG_DAYS } from '../../engine/missions.ts';
import { net64Of } from '../score/feed-http.ts';
import type { Prices } from './mids.ts';
import { accountOf, countedLines, ensureSeat, leaveLeague, leagueRun, levsOf, marketsFor, refreshPractice, RUN, takePlace, uncheckedOf, type RunSaid } from './run.ts';
import { fillLineOf, marketPrice, throughNow, triggerSide, type ServerOrder } from '../../engine/league-exec.ts';
import { PRACTICE_SLIPPAGE_BPS, practiceFees } from '../practice/rules.ts';
import { INTENTS, intentsOf } from './intents.ts';
import { PRACTICE_SYNC, resetLineOf, type KeptLine } from './practice.ts';
import { readAge, type Info } from './read.ts';
import { isAddress, isLeagueWord, isSignature, leagueMessageOf, signedFresh, SIGNED_AHEAD_MS, SIGNED_TTL_MS } from './sign.ts';
import type { LeagueStore, Place, Result } from './store.ts';

export type Deps = Readonly<{
  store: LeagueStore | null;
  /** Hyperliquid's public info, within the leagues' own window of weight (`budget.ts` `leagueInfoOf`). */
  info: Info;
  /** The market's prices now (`mids.ts`): what an on-time fill never counts better than. Null — none known. */
  prices?: Prices | null;
  /** Who signed `message` (EIP-191), or null. */
  recover: (message: string, signature: `0x${string}`) => Promise<string | null>;
  /** A wallet's missions level, read beside its place — never multiplied into anything; null — missions are off. */
  levelOf: ((wallet: string) => Promise<Readonly<{ n: number; name: string }> | null>) | null;
  now: number;
  /** On Vercel the edge's `x-real-ip` names the caller; elsewhere a header proves nothing. */
  onVercel: boolean;
  /** `CRON_SECRET`: the background run's key; none — the run is closed. */
  cronSecret: string | null;
  /** The secret a network's one-way code is made with: the deployment's own. */
  salt?: string;
  /** The least fee a Practice fill pays: Practice's maker rate. */
  minFeeRate: number;
  /** Made-up players on a machine of one's own: a new Practice player arrives with made-up lines (`fixtures.ts`). */
  seed: ((store: LeagueStore, id: string, now: number) => Promise<void>) | null;
}>;

const WINDOW_MS = 10 * 60_000;
const DAY = 86_400_000;
/**
 * Tries in ten minutes: of one player (its Practice key, or its wallet's), of one network without a player and of its
 * wider range, keys that open nothing from one network, new Practice players of a network and of its range, syncs of a
 * player (a browser syncs from one tab at a time, `client.ts`; room for two that do not), signatures of a network,
 * account reads of a network.
 */
export const LIMITS = { player: 300, caller: 60, range: 600, misses: 30, practice: 5, practiceRange: 30, syncs: 240, signs: 10, ages: 4 } as const;
/** Players at most: every live one is read in the background. */
export const MOST = { practice: 20_000, live: 600 } as const;

export const REFUSALS = ['off', 'bad', 'busy', 'nobody', 'stale', 'signer', 'unsigned', 'full', 'young', 'venue', 'passed'] as const;
export type Refusal = (typeof REFUSALS)[number];

const PRIVATE: Readonly<Record<string, string>> = { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...PRIVATE, 'Content-Type': 'application/json; charset=utf-8' } });
const refuse = (status: number, code: Refusal) => json(status, { code });

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const KEY = /^[A-Za-z0-9_-]{43}$/;
const b64 = (n: number) => randomBytes(n).toString('base64url');

/** The caller's network (`/64` of IPv6, one IPv4 address) and the range around it (`/48`, `/24`), as salted codes. */
export function networkOf(request: Request, onVercel: boolean, salt = ''): Readonly<{ net: string; range: string }> {
  const ip = onVercel ? request.headers.get('x-real-ip')?.trim() || 'unknown' : 'here';
  const net = net64Of(ip);
  const range = net.includes(':') ? net.split(':').slice(0, 3).join(':') : net.split('.').slice(0, 3).join('.');
  const code = (text: string) => createHmac('sha256', `rxn-league|${salt}`).update(text, 'utf8').digest('hex').slice(0, 32);
  return { net: code(net), range: code(`range|${range}`) };
}

function fromPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

/** A sync carries up to a hundred lines: 64 KB at most. */
const MAX_BODY = 65_536;

async function bodyOf(request: Request): Promise<Record<string, unknown> | null> {
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return null;
  const length = Number(request.headers.get('content-length') ?? Number.NaN);
  if (Number.isFinite(length) && length > MAX_BODY) return null;
  const text = await request.text().catch(() => '');
  if (!text || text.length > MAX_BODY) return null;
  try {
    const v = JSON.parse(text) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/* ---------------------------------------------------------------- views -- */

export type RowView = Readonly<{
  name: string;
  you: boolean;
  rank: number | null;
  zone: Zone;
  status: WeekStatus | null;
  returnPct: number | null;
  drawdownPct: number | null;
  activeDays: number;
  daysAll: boolean;
  score: number | null;
}>;

export type GroupView = Readonly<{
  week: string;
  /** When the week ends. */
  to: number;
  tier: Tier;
  n: number;
  rows: readonly RowView[];
  upTo: number | null;
  downFrom: number | null;
  /** How many may move each way in this group now: a sixth of those ranked, at least one, at most `LEAGUE.up`. */
  zone: number;
  /** When the numbers were last counted, the newest of the group. */
  readAt: number | null;
}>;

export type PlaceView = Readonly<{
  name: string;
  tier: Tier;
  joinedAt: number;
  /** Null — this week's groups are being drawn (after a week ends, once its results are checked). */
  group: GroupView | null;
  week: WeekLine | null;
  last: Result | null;
}>;

export type ChallengeView = Readonly<{
  state: ChallengeState | 'none';
  /** `farm` — ended for trades that mirrored another Practice account of the same network. */
  why: 'farm' | null;
  startedAt: number | null;
  endedAt: number | null;
  profit: number;
  days: number;
  worstDay: number;
  topShare: number | null;
  missing: readonly string[];
  /** Lines the server holds, and those whose price is not checked yet. */
  lines: number;
  unchecked: number;
}>;

export type MeView = Readonly<{
  practice: (PlaceView & Readonly<{ id: string; challenge: ChallengeView; inLeague: boolean; wallet: string | null }>) | null;
  live: (PlaceView & Readonly<{ wallet: string; address: string; level: Readonly<{ n: number; name: string }> | null }>) | null;
}>;

const nameOf = (league: LeagueKind, id: string) => (league === 'live' ? shortAddressOf(id) : practiceNameOf(id));

async function groupView(store: LeagueStore, league: LeagueKind, id: string, now: number): Promise<GroupView | null> {
  const week = weekOf(now);
  const g = await store.groupOf(league, week.name, id);
  if (!g) return null;
  const members = await store.members(league, week.name, g);
  const places = await store.placesOf(league, members);
  const ids = members.filter((_, i) => places[i] !== null).slice(0, LEAGUE.groupSize);
  const lines = await store.weekLines(league, week.name, ids);
  const table = standingsOf(
    ids.map((m, i) => ({ id: m, line: lines[i] ?? null })),
    g.tier,
  );
  const reads = lines.map((l) => l?.readAt ?? 0).filter((t) => t > 0);
  return {
    week: week.name,
    to: week.to,
    tier: g.tier,
    n: g.n,
    rows: table.rows.map((r) => ({ name: nameOf(league, r.id), you: r.id === id, rank: r.rank, zone: r.zone, status: r.line?.status ?? null, returnPct: r.line?.returnPct ?? null, drawdownPct: r.line?.drawdownPct ?? null, activeDays: r.line?.activeDays ?? 0, daysAll: r.line?.daysAll ?? true, score: r.line?.score ?? null })),
    upTo: table.upTo,
    downFrom: table.downFrom,
    zone: zoneOf(table.rows.filter((r) => r.rank !== null).length, Math.max(LEAGUE.up, LEAGUE.down)),
    readAt: reads.length ? Math.max(...reads) : null,
  };
}

async function placeView(store: LeagueStore, league: LeagueKind, id: string, now: number): Promise<PlaceView | null> {
  const place = await store.place(league, id);
  if (!place) return null;
  // A seat it should have this week, taken now — unless the closing of its last week draws it.
  await ensureSeat(store, league, id, now);
  const week = weekOf(now);
  const [group, line, last] = await Promise.all([groupView(store, league, id, now), store.weekLine(league, week.name, id), store.result(league, weekOf(week.from - 1).name, id)]);
  return { name: nameOf(league, id), tier: place.tier, joinedAt: place.joinedAt, group, week: line, last };
}

async function challengeView(store: LeagueStore, id: string, minFeeRate: number, now: number): Promise<ChallengeView> {
  const [player, lines, verdicts] = await Promise.all([store.player(id), store.lines(id), store.verdicts(id)]);
  const unchecked = uncheckedOf(lines, verdicts).length;
  const c = player?.challenge ?? null;
  if (!c) return { state: 'none', why: null, startedAt: null, endedAt: null, profit: 0, days: 0, worstDay: 0, topShare: null, missing: [], lines: lines.length, unchecked };
  const counted = countedLines(lines, verdicts).filter((l) => l.t >= c.startedAt);
  const r = challengeOf(counted, c.startedAt, minFeeRate, await marketsFor(store, counted, now), c.endedAt ?? now);
  // The state the server wrote stands (a pass or a fail once every line before it was checked); the numbers are now's.
  return { state: c.state, why: c.why ?? null, startedAt: c.startedAt, endedAt: c.endedAt, profit: r.profit, days: r.days, worstDay: r.worstDay, topShare: r.topShare, missing: c.state === 'running' ? r.missing : [], lines: lines.length, unchecked };
}

/** A place seen: its last moment moved on, at most once a day — a place not seen for weeks is dropped (`run.ts`). */
async function seen(store: LeagueStore, league: LeagueKind, id: string, now: number, place?: Place | null): Promise<void> {
  const p = place === undefined ? await store.place(league, id) : place;
  if (p && now - (p.seenAt ?? p.joinedAt) > DAY) await store.putPlace(league, id, { ...p, seenAt: now });
}

export async function meOf(deps: Deps, store: LeagueStore, practice: string | null, wallet: string | null): Promise<MeView> {
  let p: MeView['practice'] = null;
  if (practice) {
    const player = await store.player(practice);
    if (player) {
      const place = await placeView(store, 'practice', practice, deps.now);
      const challenge = await challengeView(store, practice, deps.minFeeRate, deps.now);
      p = { id: practice, ...(place ?? { name: practiceNameOf(practice), tier: 'bronze' as Tier, joinedAt: player.at, group: null, week: null, last: null }), challenge, inLeague: place !== null, wallet: player.wallet ? shortAddressOf(player.wallet) : null };
    }
  }
  let l: MeView['live'] = null;
  if (wallet) {
    const place = await placeView(store, 'live', wallet, deps.now);
    if (place) {
      await seen(store, 'live', wallet, deps.now);
      l = { ...place, wallet: shortAddressOf(wallet), address: wallet, level: deps.levelOf ? await deps.levelOf(wallet).catch(() => null) : null };
    }
  }
  return { practice: p, live: l };
}

/* ---------------------------------------------------------------- steps -- */

async function practiceOf(store: LeagueStore, key: unknown): Promise<string | null> {
  return typeof key === 'string' && KEY.test(key) ? store.practiceByKey(sha(key)) : null;
}

async function walletOf(store: LeagueStore, key: unknown): Promise<string | null> {
  return typeof key === 'string' && KEY.test(key) ? store.walletByKey(sha(key)) : null;
}

async function newPractice(deps: Deps, store: LeagueStore, net: Readonly<{ net: string; range: string }>): Promise<Response> {
  if (!(await store.hit(`practice:${net.net}`, LIMITS.practice, WINDOW_MS, deps.now))) return refuse(429, 'busy');
  if (!(await store.hit(`practice-range:${net.range}`, LIMITS.practiceRange, WINDOW_MS, deps.now))) return refuse(429, 'busy');
  if ((await store.placeCount('practice')) >= MOST.practice) return refuse(409, 'full');
  const id = b64(9);
  const key = b64(32);
  await store.putPlayer({ id, at: deps.now, challenge: null, wallet: null });
  await store.seeNet(id, net.net);
  await store.putPracticeKey(sha(key), id);
  await takePlace(store, 'practice', id, deps.now);
  if (deps.seed) {
    await deps.seed(store, id, deps.now);
    await refreshPractice(store, id, deps.now, deps.minFeeRate);
  }
  return json(200, { key, me: await meOf(deps, store, id, null) });
}

/**
 * The markets a Practice line may be of: Hyperliquid's own perps, by `meta` — kept by the run twice a day (`run.ts`). A
 * market not on the list kept is asked of the prices of the moment (`mids.ts` `listed`, the `allMids` every sync reads
 * already, kept two seconds for everyone): one Hyperliquid prices now among its own perps is a listing newer than the list
 * — taken, and the run reads `meta` anew for its leverage; one it does not price is no market of Practice, and a made-up
 * name costs no read of `meta`. `unsure` — the venue did not answer: such a market may be one too new for the list, and
 * the browser says it again. Null — no list now (read here, at most once a minute for everyone, until the run keeps one).
 */
async function marketsKnown(deps: Deps, store: LeagueStore, coins: readonly string[]): Promise<Readonly<{ known: ReadonlySet<string>; unsure: boolean }> | null> {
  const listed = (l: Readonly<{ max: Readonly<Record<string, number>> }> | null) => l !== null && Object.keys(l.max).length > 0;
  let lev = await store.levs();
  if (!listed(lev)) {
    if (await store.once('meta-read', PRACTICE_SYNC.marketsAgainMs)) {
      try {
        const max = levsOf(await deps.info({ type: 'meta' }));
        if (Object.keys(max).length) {
          await store.putLevs(max, deps.now);
          lev = { at: deps.now, max };
        }
      } catch {
        /* The venue did not answer: the browser says it all again on its next look. */
      }
    } else lev = await store.levs();
  }
  if (!listed(lev)) return null;
  const known = new Set(Object.keys(lev!.max));
  const unknown = coins.filter((c) => !known.has(c));
  if (!unknown.length) return { known, unsure: false };
  const now = deps.prices?.listed ? await deps.prices.listed(unknown) : null;
  if (now === null) return { known, unsure: true };
  for (const c of now) known.add(c);
  // A new listing: the run reads the list anew on its next look, for its leverage — once a minute at most.
  if (now.size && (await store.once('meta-new', PRACTICE_SYNC.marketsAgainMs))) await store.putLevs(lev!.max, Math.min(lev!.at, deps.now - RUN.levFreshMs - 1));
  return { known, unsure: false };
}

/** Why the server took no order of a thing the page said. */
export type OrderRefusal = 'market' | 'taken' | 'full' | 'venue' | 'entry' | 'gone' | 'busy' | 'side' | 'margin' | 'position';

/**
 * What the page of a Practice player says it wants (`intents.ts`): each stamped with when it came by the server's clock
 * and done from the market from then on (`engine/league-exec.ts`) — a market order, or a limit already through the market,
 * at once at the mid read after it came; every other order rests with the server, and the run fills it from the minutes
 * after it came. Nothing the page says of a fill, a price or a moment is read.
 */
async function orders(deps: Deps, store: LeagueStore, id: string, body: Record<string, unknown>, net: string): Promise<Response> {
  if (!(await store.hit(`sync:${id}`, LIMITS.syncs, WINDOW_MS, deps.now))) return refuse(429, 'busy');
  const player = await store.player(id);
  if (!player) return refuse(401, 'nobody');
  const { intents: said, refused: bad } = intentsOf(body.intents);
  if (!said.length) return json(200, { took: [], refused: bad, now: deps.now });
  // At most `INTENTS.perMinute` a minute: what is past it is refused one by one (`busy`), never counted.
  const room = Math.max(0, INTENTS.perMinute - (await store.askedIn(id, deps.now, 0)));
  const intents = said.slice(0, room);
  if (intents.length) await store.askedIn(id, deps.now, intents.length);
  const refusals: { cid: string | null; why: OrderRefusal }[] = said.slice(room).map((i) => ({ cid: 'cid' in i ? i.cid : i.act === 'place' ? i.order.cid : null, why: 'busy' as const }));
  const places = intents.flatMap((i) => (i.act === 'place' ? [i.order] : []));
  const markets = places.length ? await marketsKnown(deps, store, [...new Set(places.map((o) => o.coin))]) : { known: new Set<string>(), unsure: false };
  if (!markets) return refuse(503, 'venue');
  const kept = new Map(await store.serverOrders(id));
  const cancels = new Map(await store.cancels(id));
  // A player's lines are bounded: past `PRACTICE_SYNC.kept`, no order that may open or grow a position is taken until old
  // ones go (`keptMs`) — one that only closes always is.
  const roomy = !places.some((o) => !o.reduceOnly) || (await store.lineCount(id)) < PRACTICE_SYNC.kept;
  const resting = () => [...kept.values()].filter((x) => x.word.state === 'rest' && !cancels.has(x.order.cid));
  const fees = practiceFees();
  const took: Readonly<{ cid: string; state: string; price?: string }>[] = [];
  const lines: KeptLine[] = [];
  let changed = false;
  /**
   * The account's margin, read once for the first order that may open or grow a position: what it is worth, the margin its
   * positions and the orders taken now need (half each at the market's own maximum leverage is what keeps it open — a fill
   * needs the whole of it), and each position's size.
   */
  let margin: { value: number; need: number; size: Map<string, number>; lev: (coin: string) => number | null } | null = null;
  const marginOf = async () => {
    if (margin) return margin;
    const { replay, lev } = await accountOf(store, id, deps.now, deps.minFeeRate);
    const need = replay.positions.reduce((n, p) => n + (Math.abs(p.size) * p.price) / (lev(p.coin) ?? PRACTICE_REPLAY.leverageUnknown), 0);
    margin = { value: replay.value, need, size: new Map(replay.positions.map((p) => [p.coin, p.size])), lev };
    return margin;
  };
  for (const intent of intents) {
    const now = deps.now;
    if (intent.act === 'reset') {
      // Said twice — a sync sent again — it starts the account once.
      if (!(await store.cancelOrder(id, `reset|${intent.cid}`, now))) {
        refusals.push({ cid: intent.cid, why: 'taken' });
        continue;
      }
      // The account starts again now: every position closes (`practiceReplayOf`), every order resting is cancelled.
      lines.push({ ...resetLineOf(now), at: now });
      margin = null;
      for (const x of resting()) if (await store.cancelOrder(id, x.order.cid, now)) cancels.set(x.order.cid, now);
      changed = true;
      continue;
    }
    if (intent.act === 'cancel') {
      const x = kept.get(intent.cid);
      if (!x || x.word.state !== 'rest' || cancels.has(intent.cid)) refusals.push({ cid: intent.cid, why: 'gone' });
      else if (await store.cancelOrder(id, intent.cid, now)) {
        cancels.set(intent.cid, now);
        took.push({ cid: intent.cid, state: 'cancelled' });
        changed = true;
      }
      continue;
    }
    const o: ServerOrder = { ...intent.order, placedAt: now };
    if (!roomy && !o.reduceOnly) {
      refusals.push({ cid: o.cid, why: 'full' });
      continue;
    }
    if (!markets.known.has(o.coin)) {
      refusals.push({ cid: o.cid, why: 'market' });
      continue;
    }
    if (kept.has(o.cid)) {
      refusals.push({ cid: o.cid, why: 'taken' });
      continue;
    }
    if (o.on !== null) {
      const entry = kept.get(o.on)?.order;
      if (!entry || entry.coin !== o.coin || entry.side === o.side || entry.reduceOnly) {
        refusals.push({ cid: o.cid, why: 'entry' });
        continue;
      }
    }
    // A change of an order filled already is no order: the two never both fill.
    const moved = o.replaces === null ? null : (kept.get(o.replaces) ?? null);
    if (moved && moved.word.state === 'filled') {
      refusals.push({ cid: o.cid, why: 'gone' });
      continue;
    }
    // The market's price after it came: a market order fills at it, a limit through it fills at once, a trigger on the
    // wrong side of it is not taken.
    const mid = deps.prices ? ((await deps.prices([o.coin], now).catch(() => new Map<string, number>())).get(o.coin) ?? null) : null;
    if (mid === null && (o.kind === 'market' || o.trigger !== null)) {
      refusals.push({ cid: o.cid, why: 'venue' });
      continue;
    }
    if (mid !== null && !triggerSide(o, mid)) {
      refusals.push({ cid: o.cid, why: 'side' });
      continue;
    }
    // An order that only closes, with no position of the other side to close (but one riding on its entry): no order.
    if (o.reduceOnly && o.on === null) {
      const held = (await marginOf()).size.get(o.coin) ?? 0;
      if (held === 0 || Math.sign(held) === (o.side === 'buy' ? 1 : -1)) {
        refusals.push({ cid: o.cid, why: 'position' });
        continue;
      }
    }
    // An order that may open or grow a position: within what the account can hold, on a market whose leverage is known.
    if (!o.reduceOnly) {
      const m = await marginOf();
      const lev = m.lev(o.coin);
      const held = m.size.get(o.coin) ?? 0;
      const cuts = held !== 0 && Math.sign(held) !== (o.side === 'buy' ? 1 : -1) && (o.size ?? 0) <= Math.abs(held);
      if (!cuts) {
        const px = o.kind === 'market' ? mid! : (o.px ?? o.trigger ?? mid!);
        const need = lev ? ((o.size ?? 0) * px) / lev : Number.POSITIVE_INFINITY;
        if (!lev || m.need + need > Math.max(0, m.value) * (1 + PRACTICE_REPLAY.sizeSlack)) {
          refusals.push({ cid: o.cid, why: lev ? 'margin' : 'market' });
          continue;
        }
        m.need += need;
      }
    }
    // A change: the order it moves is cancelled with it — the new one counts only once that one did not fill (`run.ts`).
    if (moved && moved.word.state === 'rest' && !cancels.has(moved.order.cid) && (await store.cancelOrder(id, moved.order.cid, now))) cancels.set(moved.order.cid, now);
    if (o.kind === 'market' || (mid !== null && throughNow(o, mid))) {
      // At the first read of the market after it came, shared by everyone (`mids.ts`).
      const price = marketPrice(o.side, mid!, PRACTICE_SLIPPAGE_BPS, o.kind === 'limit' ? o.px : null);
      if (!(await store.newOrder(id, o, { state: 'filled', t: now }))) {
        refusals.push({ cid: o.cid, why: 'taken' });
        continue;
      }
      kept.set(o.cid, { order: o, word: { state: 'filled', t: now } });
      lines.push({ ...fillLineOf(o, now, price, 0, now), rate: fees.taker });
      // The position moved now: an order said after it in this sync sees it.
      const known = margin as { size: Map<string, number> } | null;
      if (known) {
        const held = known.size.get(o.coin) ?? 0;
        const move = (o.side === 'buy' ? 1 : -1) * (o.size ?? 0);
        known.size.set(o.coin, o.reduceOnly && Math.abs(move) >= Math.abs(held) ? 0 : held + move);
      }
      took.push({ cid: o.cid, state: 'filled', price: String(price) });
      changed = true;
      continue;
    }
    const mine = resting();
    if (mine.length >= INTENTS.resting || mine.filter((x) => x.order.coin === o.coin).length >= INTENTS.perCoin) {
      refusals.push({ cid: o.cid, why: 'full' });
      continue;
    }
    if (!(await store.newOrder(id, o, { state: 'rest' }))) {
      refusals.push({ cid: o.cid, why: 'taken' });
      continue;
    }
    kept.set(o.cid, { order: o, word: { state: 'rest' } });
    took.push({ cid: o.cid, state: 'rest' });
    changed = true;
  }
  if (lines.length) {
    await store.addLines(id, lines);
    await store.putVerdicts(id, new Map(lines.filter((l) => l.what !== 'reset').map((l) => [l.id, true])));
    await refreshPractice(store, id, deps.now, deps.minFeeRate);
  }
  if (changed) {
    await store.setPending(id, deps.now);
    await store.touchPlayer(id);
    await seen(store, 'practice', id, deps.now);
    // Where it plays from: two accounts of one network that mirror each other are a farm sooner (`engine/league.ts` `farmsOf`).
    await store.seeNet(id, net);
  }
  return json(200, { took, refused: bad + refusals.length, refusals, now: deps.now });
}

/** What the server holds of a Practice player: its account as the league counts it, its orders with their word, and the fills it made. */
async function stateView(deps: Deps, store: LeagueStore, id: string): Promise<Readonly<Record<string, unknown>>> {
  const [kept, cancels, lines, account] = await Promise.all([store.serverOrders(id), store.cancels(id), store.lines(id), accountOf(store, id, deps.now, deps.minFeeRate)]);
  const resting = [...kept.values()].filter((x) => x.word.state === 'rest' && !cancels.has(x.order.cid)).length;
  return {
    account: { value: account.replay.value, positions: account.replay.positions.map((p) => ({ coin: p.coin, size: p.size, entry: p.entry })), resting },
    orders: [...kept.values()].map(({ order, word }) => ({ ...order, state: word.state === 'rest' && cancels.has(order.cid) ? 'cancelled' : word.state, ...(word.state === 'filled' ? { filledAt: word.t } : {}), ...(cancels.has(order.cid) ? { cancelAt: cancels.get(order.cid) } : {}) })),
    fills: lines.filter((l) => l.book).map((l) => ({ id: l.id, coin: l.coin, t: l.t, side: l.side, price: l.price, size: l.size, book: l.book })),
  };
}

async function signWord(deps: Deps, store: LeagueStore, body: Record<string, unknown>, host: string, net: string): Promise<Response> {
  if (!(await store.hit(`sign:${net}`, LIMITS.signs, WINDOW_MS, deps.now))) return refuse(429, 'busy');
  const { word, address, signedAt, signature } = body;
  if (!isLeagueWord(word) || !isAddress(address) || typeof signedAt !== 'string') return refuse(400, 'bad');
  if (!isSignature(signature)) return refuse(400, 'unsigned');
  if (!signedFresh(signedAt, deps.now)) return refuse(400, 'stale');
  const wallet = address.toLowerCase();
  const practice = word === 'join' ? await practiceOf(store, body.practice) : null;
  const signer = await deps.recover(leagueMessageOf({ word, host, address: wallet, signedAt, practice }), signature).catch(() => null);
  if (!signer || signer.toLowerCase() !== wallet) return refuse(400, 'signer');
  if (!(await store.once(`sig:${wallet}:${signedAt}`, SIGNED_TTL_MS + SIGNED_AHEAD_MS + 60_000))) return refuse(400, 'stale');
  if (word === 'leave') {
    await leaveLeague(store, 'live', wallet, deps.now);
    return json(200, { me: await meOf(deps, store, null, null) });
  }
  if (!(await store.place('live', wallet))) {
    if ((await store.placeCount('live')) >= MOST.live) return refuse(409, 'full');
    // A passed Challenge signed with this wallet opens the place — for one wallet only, the first that claims it;
    // without one, an account in use long enough.
    if (practice) {
      const player = await store.player(practice);
      if (player?.challenge?.state === 'passed' && (player.wallet === null || player.wallet === wallet) && (await store.claimWallet(practice, wallet)) === wallet) {
        if (player.wallet !== wallet) await store.putPlayer({ ...player, wallet });
        await store.putPass(wallet, practice);
      }
    }
    if (!(await store.passOf(wallet))) {
      if (!(await store.hit(`age:${net}`, LIMITS.ages, WINDOW_MS, deps.now))) return refuse(429, 'busy');
      let first: number | null;
      try {
        first = await readAge(deps.info, wallet);
      } catch (e) {
        return (e as { code?: unknown } | null)?.code === 'WEIGHT_SPENT' ? refuse(429, 'busy') : refuse(503, 'venue');
      }
      if (first === null || deps.now - first < YOUNG_DAYS * DAY) return refuse(403, 'young');
    }
  }
  await takePlace(store, 'live', wallet, deps.now);
  const key = b64(32);
  await store.putWalletKey(sha(key), wallet);
  return json(200, { key, me: await meOf(deps, store, practice, wallet) });
}

/** `POST /api/league`. */
export async function leagueRoute(deps: Deps, request: Request): Promise<Response> {
  const { store } = deps;
  if (!store) return refuse(404, 'off');
  if (!fromPage(request)) return refuse(403, 'bad');
  const net = networkOf(request, deps.onVercel, deps.salt);
  const body = await bodyOf(request);
  if (!body || typeof body.step !== 'string') return refuse(400, 'bad');
  const step = body.step;
  const hit = (name: string, limit: number) => store.hit(name, limit, WINDOW_MS, deps.now);
  const keyless = async () => (await hit(`call:${net.net}`, LIMITS.caller)) && (await hit(`range:${net.range}`, LIMITS.range));

  if (step === 'practice' || step === 'sign') {
    if (!(await keyless())) return refuse(429, 'busy');
    return step === 'practice' ? newPractice(deps, store, net) : signWord(deps, store, body, new URL(request.url).host, net.net);
  }

  const asked = typeof body.practice === 'string' || typeof body.live === 'string';
  const practice = await practiceOf(store, body.practice);
  const wallet = await walletOf(store, body.live);
  // An ask with a player counts against that player; keys that open nothing count against the network.
  if (practice || wallet) {
    if (!(await hit(`player:${practice ?? wallet}`, LIMITS.player))) return refuse(429, 'busy');
  } else if (asked ? !(await hit(`miss:${net.net}`, LIMITS.misses)) : !(await keyless())) return refuse(429, 'busy');

  if (step === 'me') return json(200, { me: await meOf(deps, store, practice, wallet) });

  if (step === 'orders') return practice ? orders(deps, store, practice, body, net.net) : refuse(401, 'nobody');
  if (step === 'state') return practice ? json(200, await stateView(deps, store, practice)) : refuse(401, 'nobody');

  if (step === 'challenge') {
    if (!practice) return refuse(401, 'nobody');
    for (let tries = 0; tries < 2; tries += 1) {
      const player = await store.player(practice);
      if (!player) return refuse(401, 'nobody');
      if (player.challenge?.state === 'passed') return refuse(409, 'passed');
      if (await store.swapChallenge(practice, player.challenge, { startedAt: deps.now, state: 'running', endedAt: null })) break;
    }
    return json(200, { me: await meOf(deps, store, practice, wallet) });
  }

  if (step === 'join') {
    // Back into the Practice league after leaving it; one in it already keeps its place and its group.
    if (!practice) return refuse(401, 'nobody');
    if (!(await store.place('practice', practice))) {
      if ((await store.placeCount('practice')) >= MOST.practice) return refuse(409, 'full');
      await takePlace(store, 'practice', practice, deps.now);
      await refreshPractice(store, practice, deps.now, deps.minFeeRate);
    }
    return json(200, { me: await meOf(deps, store, practice, wallet) });
  }

  if (step === 'leave') {
    if (body.league === 'practice' && practice) await leaveLeague(store, 'practice', practice, deps.now);
    else if (body.league === 'live' && wallet) await leaveLeague(store, 'live', wallet, deps.now);
    else return refuse(401, 'nobody');
    return json(200, { me: await meOf(deps, store, practice, wallet) });
  }

  return refuse(400, 'bad');
}

/** The run's one line, for the function's log. */
export const runSaid = (r: RunSaid): string =>
  `[league] practice ${r.players} · checked ${r.checked} (bad ${r.bad}) · booked ${r.booked} · markets ${r.coins} · hours ${r.marks} · recounted ${r.recounted} · live read ${r.read} · failed ${r.failed}${r.busy ? ' · budget spent' : ''}${r.closed.length ? ` · closed ${r.closed.join(', ')}` : ''}${r.closing.length ? ` · closing ${r.closing.join(', ')}` : ''}`;

/** `GET /api/league/run`: one background run, for Vercel Cron only. */
export async function runRoute(deps: Deps, request: Request): Promise<Response> {
  if (!deps.store) return refuse(404, 'off');
  if (!deps.cronSecret) return json(503, { ran: false, why: 'closed — CRON_SECRET is not set' });
  const said = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!said || !timingSafeEqual(Buffer.from(sha(said)), Buffer.from(sha(deps.cronSecret)))) return json(401, { ran: false, why: 'unauthorized' });
  const r = await leagueRun(deps.store, deps.info, deps.now, deps.minFeeRate);
  console.log(runSaid(r));
  return json(200, { ran: true, ...r });
}
