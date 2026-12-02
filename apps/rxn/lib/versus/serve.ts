/**
 * The answers of Versus. The route files under `app/api/versus/` and the card's only call these.
 *
 * - `POST /api/versus/join` — from a page of this site only: one tap joins this week. Without a wallet — an anonymous
 *   name, and a key only that browser keeps. With a wallet — its signature of the short words of `sign.ts`: one wallet is
 *   one entrant a week (a second join of the same wallet hands that entrant a new key), and the wallet is kept only when
 *   the person shows it — otherwise only as a hash with the week and Versus's own secret (`RXN_VERSUS_SALT`), never on the
 *   board. How many joins a caller makes, how many entrants a week takes, and how fast joins without a wallet come in —
 *   `limits.ts` `LIMITS`.
 * - `POST /api/versus/order` — the entrant's id and key: an order at the market, filled at Hyperliquid's mid as RXN's
 *   server reads it now, through the week's mandate (`engine/versus.ts` `versusOrder`): 201 with the fill, or 200 with
 *   the mandate's reason (`refused`); one order of an entrant at a time.
 * - `GET /api/versus/me` — the entrant's week: its name, fills, what it holds at the mid now and its row on the board — and
 *   in a week with a prize, where it stands for it.
 * - `POST /api/versus/claim` — a week's prize claimed, from a page of this site: the wallet the entrant joined
 *   with signs the words of `sign.ts` `versusClaimMessageOf` once the prize's close has passed and before its claims
 *   close; its age on Hyperliquid is read again then, and the claim kept with the address it is sent to. 200 with where
 *   the claim stands, or with why it is not taken (`refused`). Nothing is paid here: the operator sends a prize by hand.
 *
 * In a week with a prize, a join with a wallet reads that wallet's age on Hyperliquid (`prize.ts` `readWalletAge`) and
 * keeps it with the entrant — never the address of a wallet not shown — so the page can say at once whether it may take
 * the prize; a join again with the same wallet reads it again when it was not read.
 *
 * While the build has no Versus (`RXN_VERSUS`), every one of them is a 404. Nothing here is money: no order reaches
 * Hyperliquid, and nothing is signed but words. Server only. Relative imports only: `node --test` imports this module.
 */

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { claimsUntilOf, walletCutoffOf, type PrizeStatus } from '../../engine/versus-prize.ts';
import { versusLive, versusOrder, weekAt, weekOf, VERSUS, type VersusAsk, type VersusSide, type VersusWeek } from '../../engine/versus.ts';
import { entrantName, rowOf, type VersusBoard } from './board.ts';
import { LIMITS } from './limits.ts';
import { closeOf, closeReadyAt, livePeople, phaseOf, PRIZE_KEEP_DAYS, standingOf, type AgeRead, type PrizeClose, type PrizePhase, type PrizeWeek } from './prize.ts';
import { isSignature, signedFresh, SIGNED_AHEAD_MS, SIGNED_TTL_MS, versusClaimMessageOf, versusMessageOf } from './sign.ts';
import { KEEP_DAYS, type Entrant, type VersusStore } from './store.ts';

const DAY = 86_400_000;
const WINDOW_MS = 10 * 60_000;

export type Deps = Readonly<{
  /** The flag (`RXN_VERSUS`): off, every answer is a 404. */
  on: boolean;
  store: VersusStore | null;
  /** The week's board at a moment (`board.ts` `versusReader`): who a ceiling stopped, as everyone's table says. */
  board: (week: VersusWeek, now: number) => Promise<VersusBoard | null>;
  /** The week's markets at Hyperliquid's mid now; throws when the venue cannot be read. */
  mids: () => Promise<Readonly<Record<string, number>>>;
  now: number;
  /** On Vercel the edge's `x-real-ip` names the caller; elsewhere a header proves nothing. */
  onVercel: boolean;
  /** What the callers' addresses and the wallets are hashed with: Versus's own secret (`versusSaltOf`); null — none, so
   * nothing joins or fills. */
  salt: string | null;
  /** Who signed `message` (EIP-191), or null. */
  recover: (message: string, signature: `0x${string}`) => Promise<string | null>;
  /** A week's prize as the operator set it (`prize.ts` `prizeOf`), or null — no prize that week. */
  prize: (week: string) => PrizeWeek | null;
  /** A wallet's age on Hyperliquid for a prize whose wallets must have filled before `cutoff`; throws when the venue does not answer. */
  walletAge: (address: string, cutoff: number) => Promise<AgeRead>;
  /** The board of one hour already closed (`board.ts` `versusReader(...).at`): a prize is decided on it. */
  boardAt: (week: VersusWeek, hour: number) => Promise<VersusBoard>;
}>;

export { LIMITS };

/**
 * What the page says to a refusal: `off` — no Versus here; `bad` — not this site's page, or a body it cannot read; `busy`
 * — too many tries, or an order of the same entrant still running; `key` — not this entrant's key; `gone` — no such
 * entrant this week; `unsigned`, `signature`, `stale` — the wallet's words; `full` — the week has all the entrants it
 * takes; `crowded` — joins without a wallet are coming in at their most for now; `walletOnly` — the week has all the
 * entrants without a wallet it takes, and still room for wallets; `down` — Hyperliquid or the store did not answer. An
 * order's own refusals are the mandate's (`VersusRefusal`).
 */
export type VersusError = 'off' | 'bad' | 'busy' | 'key' | 'gone' | 'unsigned' | 'signature' | 'stale' | 'full' | 'crowded' | 'walletOnly' | 'down';

/**
 * Why a claim of a week's prize is not taken: `noPrize` — the week has none; `early` — its close has not passed; `late` —
 * its claims have closed; `entry` — this wallet has no entry this week; `unplaced` — its entry was not on the table at the
 * close (no fill before it). A claim taken may still say the wallet cannot take the prize: its status says so.
 */
export type ClaimRefusal = 'noPrize' | 'early' | 'late' | 'entry' | 'unplaced';

const PRIVATE = { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin' } as const;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...PRIVATE, 'Content-Type': 'application/json; charset=utf-8' } });
const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const base64url = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));
/** 96 random bits: an entrant's id, which names nobody. */
export const newEntrantId = (): string => base64url(random(12));
/** 256 random bits: the key an entrant's orders are sent with, kept only by its browser. */
export const newEntrantKey = (): string => base64url(random(32));
const isId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{16}$/.test(value);
const isKey = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const ADDRESS = /^0x[0-9a-f]{40}$/;

/**
 * The network a caller's address stands for: an IPv4 address itself; an IPv6 one written out in full — `::` opened, the
 * zone dropped, an IPv4 address at its end read as two groups — and cut to its /48, which one person or one site holds
 * whole; an IPv4 address inside IPv6 (`::ffff:a.b.c.d`) is that IPv4 address. Anything else, as it came.
 */
export function networkOf(ip: string): string {
  const raw = ip.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0]!;
  if (!raw.includes(':')) return raw;
  let text = raw;
  const v4 = /^(.*:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text);
  if (v4) {
    const b = v4.slice(2).map(Number);
    if (b.some((n) => n > 255)) return raw;
    text = `${v4[1]}${((b[0]! << 8) | b[1]!).toString(16)}:${((b[2]! << 8) | b[3]!).toString(16)}`;
  }
  const halves = text.split('::');
  if (halves.length > 2) return raw;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const fill = 8 - head.length - tail.length;
  if (halves.length === 2 ? fill < 1 : fill !== 0) return raw;
  const groups = [...head, ...Array<string>(halves.length === 2 ? fill : 0).fill('0'), ...tail];
  if (!groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return raw;
  const n = groups.map((g) => parseInt(g, 16));
  if (n.slice(0, 5).every((g) => g === 0) && n[5] === 0xffff) return [n[6]! >> 8, n[6]! & 255, n[7]! >> 8, n[7]! & 255].join('.');
  return `${n.slice(0, 3).map((g) => g.toString(16)).join(':')}::/48`;
}

/** The caller, as the edge names them, hashed with Versus's salt: an IPv6 address by its /48 (`networkOf`). */
export function callerOf(ip: string | null, salt: string): string {
  const raw = ip?.trim() || 'unknown';
  return sha(`${salt}|${networkOf(raw)}`).slice(0, 32);
}

const callerKey = (request: Request, deps: Deps & { salt: string }): string => callerOf(deps.onVercel ? request.headers.get('x-real-ip') : 'here', deps.salt);

type Env = Readonly<Record<string, string | undefined>>;
/** A salt of a person's machine, where nothing is anyone's. */
const HERE_SALT = 'rxn-versus-here';

/**
 * What Versus hashes callers and wallets with: on Vercel, its own secret `RXN_VERSUS_SALT` (32 characters at least) — never
 * the store's token, which is the store's and may change hands; without it, null: nothing joins or fills. On a person's
 * machine, a salt of its own.
 */
export function versusSaltOf(env: Env): string | null {
  const salt = env.RXN_VERSUS_SALT?.trim() ?? '';
  if (salt.length >= 32) return salt;
  return env.VERCEL ? null : HERE_SALT;
}

/** Sent by a page of this very site: the browser says so, and no other site can make it say so. */
function fromPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

/**
 * A wallet as the week's one-wallet-one-entrant key: an HMAC of the week and the address with Versus's salt, so the
 * address is not kept, and the same wallet's hashes of two weeks cannot be matched to each other.
 */
export const walletHashOf = (address: string, salt: string, week: string): string => createHmac('sha256', salt).update(`wallet|${week}|${address.toLowerCase()}`, 'utf8').digest('hex');

async function body(request: Request, most: number): Promise<unknown | Response> {
  const length = Number(request.headers.get('content-length') ?? Number.NaN);
  if (Number.isFinite(length) && length > most) return json(413, { error: 'bad' satisfies VersusError });
  try {
    const text = await request.text();
    if (text.length > most) return json(413, { error: 'bad' satisfies VersusError });
    return text ? JSON.parse(text) : {};
  } catch {
    return json(400, { error: 'bad' satisfies VersusError });
  }
}

const keepUntil = (week: VersusWeek) => week.to + KEEP_DAYS * DAY;

/** What a page is told of an entrant: never its key's hash, and its wallet only when shown; its wallet's age, in a week with a prize. */
const entrantView = (e: Entrant, week: VersusWeek) => ({ id: e.id, name: entrantName(e), joinedAt: e.joinedAt, signed: e.signed, wallet: e.wallet, week: week.key, age: e.age ? { v: e.age.v, first: e.age.first } : null });

/** A prize's records: kept long after the week's own sixty days. */
const prizeKeepUntil = (week: VersusWeek) => week.to + PRIZE_KEEP_DAYS * DAY;

/** A wallet's age for the week's prize, or null when the venue did not answer: the join goes on without it. */
async function ageFor(deps: Deps, address: string, week: VersusWeek): Promise<AgeRead | null> {
  try {
    return await deps.walletAge(address, walletCutoffOf(week));
  } catch (error) {
    console.error('[versus] wallet age', error instanceof Error ? error.message : 'unknown');
    return null;
  }
}

/** Which weeks' closes are being counted on this server just now: one count of a close at a time. */
const counting = new Map<string, Promise<PrizeClose>>();

/**
 * The table a week's prize was decided at: the one kept — for good, whatever the setting says later — or, once its hour
 * has passed and the hour's orders have had their lock's time to land, counted now on that hour's board (`boardAt`) and
 * kept once; the first kept stands on every server. Null before then. Throws when the venue or the store did not answer.
 */
export async function keptClose(deps: Pick<Deps, 'store' | 'boardAt' | 'now'>, week: VersusWeek, prize: PrizeWeek): Promise<PrizeClose | null> {
  const { store } = deps;
  if (!store || deps.now < closeReadyAt(prize, LIMITS.lockMs)) return null;
  const kept = await store.close(week.key);
  if (kept) return kept;
  const name = `${week.key}|${prize.close}`;
  let value = counting.get(name);
  if (!value) {
    value = deps.boardAt(week, prize.close).then((board) => store.keepClose(week.key, closeOf(board), prizeKeepUntil(week)));
    counting.set(name, value);
    value.then(
      () => counting.delete(name),
      () => counting.delete(name),
    );
  }
  return value;
}

/** Where an entrant stands for a week's prize, as its page is told: the prize, its phase, its wallet's age, its status, its claim. */
export type PrizeMe = Readonly<{
  usdc: readonly number[];
  close: number;
  cutoff: number;
  until: number;
  phase: PrizePhase;
  status: PrizeStatus | null;
  /** The place among the prizes it holds, from 0; null — none. */
  prize: number | null;
  claimed: boolean;
  /**
   * The USDC written down as sent to it, every payout together: what was sent, never the place’s full amount, since the
   * owner may send a place in parts and write each one down. 0 — nothing sent yet.
   */
  paidUsdc: number;
}>;

/** An entrant's place in a week's prize: before its close on the board of the hour, after it on the close kept. */
async function prizeMe(deps: Deps, store: VersusStore, week: VersusWeek, prize: PrizeWeek, entrant: Entrant, board: VersusBoard | null): Promise<PrizeMe> {
  const phase = phaseOf(prize, deps.now);
  const base = { usdc: prize.usdc, close: prize.close, cutoff: walletCutoffOf(week), until: claimsUntilOf(prize.close), phase };
  if (phase === 'before') {
    const mine = standingOf(prize, livePeople(board), [], [], deps.now).find((r) => r.person.id === entrant.id);
    return { ...base, status: mine?.line.status ?? null, prize: mine?.line.prize ?? null, claimed: false, paidUsdc: 0 };
  }
  const close = await keptClose(deps, week, prize).catch(() => null);
  if (!close) return { ...base, status: null, prize: null, claimed: false, paidUsdc: 0 };
  const [claims, paid] = await Promise.all([store.claims(week.key), store.paid(week.key)]);
  const mine = standingOf(prize, close.people, claims, paid, deps.now).find((r) => r.person.id === entrant.id);
  const sentMicro = paid.filter((p) => p.id === entrant.id).reduce((sum, p) => sum + p.micro, 0);
  return { ...base, status: mine?.line.status ?? null, prize: mine?.line.prize ?? null, claimed: mine?.claimedAt != null, paidUsdc: sentMicro / 1_000_000 };
}

/** `POST /api/versus/join`: this week joined — the entrant's id and key, its name. */
export async function joinRoute(deps: Deps, request: Request): Promise<Response> {
  if (!deps.on) return json(404, { error: 'off' satisfies VersusError });
  const { store } = deps;
  const { salt } = deps;
  if (!store || !salt) return json(503, { error: 'off' satisfies VersusError });
  if (!fromPage(request)) return json(403, { error: 'bad' satisfies VersusError });
  const raw = await body(request, 1_024);
  if (raw instanceof Response) return raw;
  const week = weekOf(deps.now);
  const caller = callerKey(request, { ...deps, salt });
  try {
    if (!(await store.hit(`join:${caller}`, LIMITS.join.caller, WINDOW_MS, deps.now)) || !(await store.hit(`join:day:${caller}`, LIMITS.join.callerDay, DAY, deps.now)) || !(await store.hit(`join:wk:${week.key}:${caller}`, LIMITS.join.callerWeek, 8 * DAY, deps.now))) return json(429, { error: 'busy' satisfies VersusError });
    const wallet = raw && typeof raw === 'object' ? (raw as { wallet?: unknown }).wallet : undefined;
    let walletHash: string | null = null;
    let shown: string | null = null;
    let walletAge: AgeRead | null = null;
    if (wallet !== undefined && wallet !== null) {
      const w = wallet as Record<string, unknown>;
      const address = typeof w.address === 'string' ? w.address.toLowerCase() : '';
      if (!ADDRESS.test(address) || typeof w.show !== 'boolean' || typeof w.signedAt !== 'string') return json(400, { error: 'bad' satisfies VersusError });
      if (!isSignature(w.signature)) return json(401, { error: 'unsigned' satisfies VersusError });
      if (!signedFresh(w.signedAt, deps.now)) return json(401, { error: 'stale' satisfies VersusError });
      const words = versusMessageOf({ host: new URL(request.url).host, address, week: week.key, show: w.show, signedAt: w.signedAt });
      const signer = await deps.recover(words, w.signature);
      if (signer?.toLowerCase() !== address) return json(403, { error: 'signature' satisfies VersusError });
      // One signature, one join — counted by the words signed, never by the signature's bytes.
      if (!(await store.hit(`sig:${createHmac('sha256', salt).update(`sig|${words}`, 'utf8').digest('hex').slice(0, 32)}`, 1, SIGNED_TTL_MS + SIGNED_AHEAD_MS + 60_000, deps.now))) return json(409, { error: 'stale' satisfies VersusError });
      walletHash = walletHashOf(address, salt, week.key);
      shown = w.show ? address : null;
      const had = await store.byWallet(week.key, walletHash);
      const entrant = had ? await store.entrant(week.key, had) : null;
      if (entrant) {
        // The same wallet again this week: the same entrant, a new key — the old one no longer sends orders. In a week
        // with a prize, its wallet's age is read again when it was not read yet.
        const key = newEntrantKey();
        const age = deps.prize(week.key) && (!entrant.age || entrant.age.v === 'unknown') ? await ageFor(deps, address, week) : null;
        const next: Entrant = { ...entrant, keyHash: sha(key), wallet: shown, ...(age ? { age } : {}) };
        await store.update(week.key, next, keepUntil(week));
        return json(200, { ...entrantView(next, week), key, again: true });
      }
      if (deps.prize(week.key)) walletAge = await ageFor(deps, address, week);
    }
    // Without a wallet a join costs nothing but an address: those come in at a pace, and leave the week room for wallets.
    if (walletHash === null) {
      if (!(await store.hit(`join:anon:pace:${week.key}`, LIMITS.join.anonPace, WINDOW_MS, deps.now))) return json(429, { error: 'crowded' satisfies VersusError });
      if (!(await store.hit(`join:anon:${week.key}`, LIMITS.join.anonWeek, 8 * DAY, deps.now))) return json(429, { error: 'walletOnly' satisfies VersusError });
    }
    if (!(await store.hit(`join:week:${week.key}`, LIMITS.join.week, 8 * DAY, deps.now))) return json(429, { error: 'full' satisfies VersusError });
    const key = newEntrantKey();
    const entrant: Entrant = { v: 1, id: newEntrantId(), joinedAt: deps.now, keyHash: sha(key), signed: walletHash !== null, wallet: shown, ...(walletAge ? { age: walletAge } : {}) };
    if (!(await store.join(week.key, entrant, walletHash, keepUntil(week)))) {
      // Two joins of one wallet at once: the first stands, and this one takes it with a new key.
      const had = walletHash ? await store.byWallet(week.key, walletHash) : null;
      const first = had ? await store.entrant(week.key, had) : null;
      if (!first) return json(503, { error: 'down' satisfies VersusError });
      const next: Entrant = { ...first, keyHash: sha(key), wallet: shown, ...(walletAge && !first.age ? { age: walletAge } : {}) };
      await store.update(week.key, next, keepUntil(week));
      return json(200, { ...entrantView(next, week), key, again: true });
    }
    return json(201, { ...entrantView(entrant, week), key });
  } catch (error) {
    console.error('[versus] join', error instanceof Error ? error.message : 'unknown');
    return json(503, { error: 'down' satisfies VersusError });
  }
}

/** The entrant a request names with its key, this week or the one it names; or the answer that refuses it. */
async function entrantOf(deps: Deps, store: VersusStore, request: Request, week: VersusWeek): Promise<Entrant | Response> {
  const id = request.headers.get('x-versus-id');
  const key = request.headers.get('x-versus-key');
  if (!isId(id) || !isKey(key)) return json(400, { error: 'bad' satisfies VersusError });
  const entrant = await store.entrant(week.key, id);
  if (!entrant) return json(404, { error: 'gone' satisfies VersusError });
  if (!timingSafeEqual(Buffer.from(sha(key), 'hex'), Buffer.from(entrant.keyHash, 'hex'))) return json(403, { error: 'key' satisfies VersusError });
  return entrant;
}

/** An order as a page sends it: a market, and a side with dollars — or a close. */
export function parseOrder(raw: unknown): VersusAsk | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.coin !== 'string' || !/^[A-Z]{2,10}$/.test(o.coin)) return null;
  if (o.close === true && Object.keys(o).length === 2) return { coin: o.coin, close: true };
  if ((o.side !== 'buy' && o.side !== 'sell') || typeof o.usd !== 'number' || !Number.isFinite(o.usd) || o.usd <= 0 || o.usd > 1_000_000 || Object.keys(o).length !== 3) return null;
  return { coin: o.coin, side: o.side as VersusSide, usd: o.usd };
}

/** `POST /api/versus/order`: one order through the week's mandate, filled at the mid now — or the mandate's refusal. */
export async function orderRoute(deps: Deps, request: Request): Promise<Response> {
  if (!deps.on) return json(404, { error: 'off' satisfies VersusError });
  const { store, salt } = deps;
  if (!store || !salt) return json(503, { error: 'off' satisfies VersusError });
  if (!fromPage(request)) return json(403, { error: 'bad' satisfies VersusError });
  const raw = await body(request, 512);
  if (raw instanceof Response) return raw;
  const ask = parseOrder(raw);
  if (!ask) return json(400, { error: 'bad' satisfies VersusError });
  const week = weekOf(deps.now);
  try {
    if (!(await store.hit(`order:${callerKey(request, { ...deps, salt })}`, LIMITS.order.caller, WINDOW_MS, deps.now))) return json(429, { error: 'busy' satisfies VersusError });
    const entrant = await entrantOf(deps, store, request, week);
    if (entrant instanceof Response) return entrant;
    const token = await store.lock(week.key, entrant.id, LIMITS.lockMs);
    if (!token) return json(409, { error: 'busy' satisfies VersusError });
    try {
      const [fills, board, mids] = await Promise.all([store.fills(week.key, entrant.id), deps.board(week, deps.now), deps.mids()]);
      // Who a ceiling stopped is the table's own word: without a board, nothing can say it, so nothing is filled.
      if (!board) return json(503, { error: 'down' satisfies VersusError });
      const ended = rowOf(board, entrant.id)?.run.ended ?? null;
      const answer = versusOrder({ ask, fills, mids, now: deps.now, week, joinedAt: entrant.joinedAt, ended });
      // The mandate's no is an answer, not a failure: 200 with its reason, so a page's console stays clean.
      if (!answer.ok) return json(200, { refused: answer.why });
      const next = [...fills, answer.fill];
      await store.setFills(week.key, entrant.id, next, keepUntil(week));
      return json(201, { fill: answer.fill, live: versusLive(next, mids), orders: next.length });
    } finally {
      await store.unlock(week.key, entrant.id, token).catch(() => undefined);
    }
  } catch (error) {
    console.error('[versus] order', error instanceof Error ? error.message : 'unknown');
    return json(503, { error: 'down' satisfies VersusError });
  }
}

/** `GET /api/versus/me`: the entrant's week — its fills, what it holds at the mid now, and its row on the board. */
export async function meRoute(deps: Deps, request: Request): Promise<Response> {
  if (!deps.on) return json(404, { error: 'off' satisfies VersusError });
  const { store } = deps;
  if (!store) return json(503, { error: 'off' satisfies VersusError });
  const asked = new URL(request.url).searchParams.get('week');
  const week = asked ? weekAt(asked) : weekOf(deps.now);
  if (!week) return json(400, { error: 'bad' satisfies VersusError });
  try {
    const entrant = await entrantOf(deps, store, request, week);
    if (entrant instanceof Response) return entrant;
    const [fills, board, mids] = await Promise.all([store.fills(week.key, entrant.id), deps.board(week, deps.now).catch(() => null), deps.mids().catch(() => null)]);
    const row = rowOf(board, entrant.id);
    const prize = deps.prize(week.key);
    return json(200, {
      ...entrantView(entrant, week),
      over: deps.now >= week.to,
      fills,
      // Orders in the last hour by the server's own clock — the one the mandate counts them by.
      hour: fills.filter((f) => f.at > deps.now - 3_600_000).length,
      live: mids ? versusLive(fills, mids) : null,
      // Its row, wherever it stands on the table, without the curve — and whether it beat RXN's agents.
      row: row ? { place: row.place, of: board!.ranked, at: board!.at, beat: row.beat, run: { ...row.run, curve: undefined } } : null,
      limits: { perHour: VERSUS.perHour, perWeek: VERSUS.perWeek },
      prize: prize ? await prizeMe(deps, store, week, prize, entrant, board) : null,
    });
  } catch (error) {
    console.error('[versus] me', error instanceof Error ? error.message : 'unknown');
    return json(503, { error: 'down' satisfies VersusError });
  }
}

/** `POST /api/versus/claim`: a week's prize claimed by the wallet its entrant joined with — where the claim stands, or why not. */
export async function claimRoute(deps: Deps, request: Request): Promise<Response> {
  if (!deps.on) return json(404, { error: 'off' satisfies VersusError });
  const { store, salt } = deps;
  if (!store || !salt) return json(503, { error: 'off' satisfies VersusError });
  if (!fromPage(request)) return json(403, { error: 'bad' satisfies VersusError });
  const raw = await body(request, 1_024);
  if (raw instanceof Response) return raw;
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const week = typeof o.week === 'string' ? weekAt(o.week) : null;
  const address = typeof o.address === 'string' ? o.address.toLowerCase() : '';
  if (!week || !ADDRESS.test(address) || typeof o.signedAt !== 'string') return json(400, { error: 'bad' satisfies VersusError });
  if (!isSignature(o.signature)) return json(401, { error: 'unsigned' satisfies VersusError });
  const prize = deps.prize(week.key);
  // A claim's own no is an answer, not a failure: 200 with its reason, as an order's is.
  if (!prize) return json(200, { refused: 'noPrize' satisfies ClaimRefusal });
  const phase = phaseOf(prize, deps.now);
  if (phase === 'before' || deps.now < closeReadyAt(prize, LIMITS.lockMs)) return json(200, { refused: 'early' satisfies ClaimRefusal });
  if (phase === 'over') return json(200, { refused: 'late' satisfies ClaimRefusal });
  if (!signedFresh(o.signedAt, deps.now)) return json(401, { error: 'stale' satisfies VersusError });
  const words = versusClaimMessageOf({ host: new URL(request.url).host, address, week: week.key, signedAt: o.signedAt });
  const signer = await deps.recover(words, o.signature);
  if (signer?.toLowerCase() !== address) return json(403, { error: 'signature' satisfies VersusError });
  try {
    if (!(await store.hit(`claim:${callerKey(request, { ...deps, salt })}`, LIMITS.join.caller, WINDOW_MS, deps.now))) return json(429, { error: 'busy' satisfies VersusError });
    // One signature, one claim — counted by the words signed.
    if (!(await store.hit(`csig:${createHmac('sha256', salt).update(`csig|${words}`, 'utf8').digest('hex').slice(0, 32)}`, 1, SIGNED_TTL_MS + SIGNED_AHEAD_MS + 60_000, deps.now))) return json(409, { error: 'stale' satisfies VersusError });
    const id = await store.byWallet(week.key, walletHashOf(address, salt, week.key));
    if (!id) return json(200, { refused: 'entry' satisfies ClaimRefusal });
    const close = await keptClose(deps, week, prize);
    if (!close) return json(503, { error: 'down' satisfies VersusError });
    if (!close.people.some((p) => p.id === id)) return json(200, { refused: 'unplaced' satisfies ClaimRefusal });
    // The wallet's age read again now, with the address it signed with: the one the prize goes by.
    const age = await deps.walletAge(address, walletCutoffOf(week));
    await store.setClaim(week.key, { v: 1, id, address, at: deps.now, age }, prizeKeepUntil(week));
    const entrant = await store.entrant(week.key, id);
    if (entrant && (entrant.age?.v !== age.v || entrant.age?.first !== age.first)) await store.update(week.key, { ...entrant, age }, keepUntil(week));
    const [claims, paid] = await Promise.all([store.claims(week.key), store.paid(week.key)]);
    const mine = standingOf(prize, close.people, claims, paid, deps.now).find((r) => r.person.id === id)!;
    return json(200, { claimed: true, status: mine.line.status, prize: mine.line.prize, usdc: mine.line.prize === null ? null : prize.usdc[mine.line.prize], age: { v: age.v, first: age.first }, cutoff: walletCutoffOf(week) });
  } catch (error) {
    console.error('[versus] claim', error instanceof Error ? error.message : 'unknown');
    return json(503, { error: 'down' satisfies VersusError });
  }
}
