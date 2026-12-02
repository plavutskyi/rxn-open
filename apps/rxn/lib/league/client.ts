/**
 * Leagues in the browser: this device's keys — its Practice player's, given at once, and a wallet's live place,
 * given once the wallet signed — kept under `rxn.league.v1`, the asks of `http.ts`, and what the player wants of the
 * Practice account said as it happens (`syncPractice`): orders placed and cancelled, market orders and closes, a Reset —
 * never a fill: the server fills each from the market itself after it came (`intents.ts`). Keys never leave the device but
 * with its own asks. The wallet signs words only (`sign.ts`): no transaction, no approval, no gas, no entry fee.
 *
 * A sync is asked only when something is new — and from one tab of the browser at a time (`oneTab`, the browser's own
 * locks): two tabs of Demo share what was said, so the second finds nothing new. It goes the moment the page keeps a
 * change, and once more as the page is hidden or goes away, in an ask that outlives it (`syncerOf`).
 *
 * `keptOf`, `nameOf`, `wantedOf`, `marketsOf`, `syncedOf`, `syncOf`, `syncedAfter`, `oneTab` and `syncerOf` are pure; the
 * rest touch the browser or a wallet.
 * Relative imports only: `node --test` imports this module.
 */

import { parseStored, type Stored } from '../practice/ledger.ts';
import type { MeView, Refusal } from './http.ts';
import { isSignature, leagueMessageOf, signedAtOf, type LeagueWord } from './sign.ts';

export const KEPT_KEY = 'rxn.league.v1';
export const SYNCED_KEY = 'rxn.league.v2.synced';
/** The last orders the server did not take, and why: shown on the league's page. */
export const REFUSED_KEY = 'rxn.league.v2.refused';
const PRACTICE_KEY = 'rxn.practice.v1';
/** How far back the journal is looked at for market orders not said yet. */
const LOOK_BACK_MS = 24 * 3_600_000;
const SENT_KEPT = 2_000;

export type Kept = Readonly<{ practice: string | null; live: string | null; wallet: string | null }>;

const NOTHING: Kept = { practice: null, live: null, wallet: null };
const KEY = /^[A-Za-z0-9_-]{43}$/;

/** What the device keeps, checked; anything else is nothing. */
export function keptOf(raw: string | null): Kept {
  if (!raw) return NOTHING;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    const key = (k: unknown) => (typeof k === 'string' && KEY.test(k) ? k : null);
    const wallet = typeof v.wallet === 'string' && /^0x[0-9a-f]{40}$/.test(v.wallet) ? v.wallet : null;
    const live = key(v.live);
    return { practice: key(v.practice), live: live && wallet ? live : null, wallet: live ? wallet : null };
  } catch {
    return NOTHING;
  }
}

function read(name: string): string | null {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}

function write(name: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(name);
    else localStorage.setItem(name, value);
  } catch {
    /* private mode: kept while the page is open */
  }
}

export const loadKept = (): Kept => keptOf(read(KEPT_KEY));
const keep = (k: Kept) => write(KEPT_KEY, k.practice || k.live ? JSON.stringify(k) : null);

export type LeagueError = Refusal | 'declined' | 'noAnswer';

const KNOWN: readonly string[] = ['off', 'bad', 'busy', 'nobody', 'stale', 'signer', 'unsigned', 'full', 'young', 'venue', 'passed'];

type Posted = { ok: true; value: Record<string, unknown> } | { ok: false; error: LeagueError };

/** `keepalive` — the ask outlives the page: one said as the page is hidden or goes away still reaches RXN. */
async function post(body: unknown, keepalive = false): Promise<Posted> {
  try {
    const res = await fetch('/api/league', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin', cache: 'no-store', ...(keepalive ? { keepalive: true } : {}) });
    const value = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok) return { ok: true, value };
    return { ok: false, error: KNOWN.includes(value.code as string) ? (value.code as Refusal) : 'noAnswer' };
  } catch {
    return { ok: false, error: 'noAnswer' };
  }
}

type Answer = { ok: true; me: MeView; kept: Kept } | { ok: false; error: LeagueError };

const asks = (k: Kept) => ({ practice: k.practice ?? undefined, live: k.live ?? undefined });

/** The device's places; a key that opens nothing any more is forgotten. */
export async function loadMe(k: Kept): Promise<Answer> {
  if (!k.practice && !k.live) return { ok: true, me: { practice: null, live: null }, kept: k };
  const r = await post({ step: 'me', ...asks(k) });
  if (!r.ok) return r;
  const me = r.value.me as MeView;
  const next: Kept = { practice: me.practice ? k.practice : null, live: me.live ? k.live : null, wallet: me.live ? k.wallet : null };
  keep(next);
  return { ok: true, me, kept: next };
}

/** A Practice player for this device, in the Practice league. */
export async function joinPractice(k: Kept): Promise<Answer> {
  const r = await post({ step: 'practice' });
  if (!r.ok) return r;
  const next = { ...k, practice: String(r.value.key) };
  keep(next);
  return { ok: true, me: r.value.me as MeView, kept: next };
}

/** A step of a place the device holds: back in, out, the Challenge started. */
export async function step(k: Kept, name: 'join' | 'leave' | 'challenge', league: 'practice' | 'live' = 'practice'): Promise<Answer> {
  const r = await post({ step: name, league, ...asks(k) });
  if (!r.ok) return r;
  const me = r.value.me as MeView;
  const next: Kept = league === 'live' && name === 'leave' ? { ...k, live: null, wallet: null } : k;
  keep(next);
  return { ok: true, me, kept: next };
}

/** A wallet's provider (EIP-1193), as far as signing words needs it. */
export type Signer = Readonly<{ request(args: Readonly<{ method: string; params?: readonly unknown[] }>): Promise<unknown> }>;

const hexOf = (text: string) => `0x${Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('')}`;

/** The wallet signs `join` (with this device's Practice player, whose passed Challenge it takes) or `leave`. */
export async function signWord(k: Kept, word: LeagueWord, signer: Signer, address: string, practiceId: string | null, host: string = location.host, now: number = Date.now()): Promise<Answer> {
  const wallet = address.toLowerCase();
  const signedAt = signedAtOf(now);
  const practice = word === 'join' && k.practice ? practiceId : null;
  let signature: unknown;
  try {
    signature = await signer.request({ method: 'personal_sign', params: [hexOf(leagueMessageOf({ word, host, address: wallet, signedAt, practice })), address] });
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    return { ok: false, error: code === 4001 || code === 'ACTION_REJECTED' ? 'declined' : 'unsigned' };
  }
  if (!isSignature(signature)) return { ok: false, error: 'unsigned' };
  const r = await post({ step: 'sign', word, address: wallet, signedAt, signature, ...(practice ? { practice: k.practice } : {}) });
  if (!r.ok) return r;
  const next: Kept = word === 'join' && typeof r.value.key === 'string' ? { ...k, live: r.value.key, wallet } : { ...k, live: null, wallet: null };
  keep(next);
  return { ok: true, me: r.value.me as MeView, kept: next };
}

/* ------------------------------------------------------------------ sync -- */

/** What the page may say: an order placed, one cancelled, the account started again — never a fill (`intents.ts`). */
export type PlaceSent = Readonly<{ act: 'place'; cid: string; coin: string; kind: 'market' | 'limit' | 'stop' | 'stop_limit' | 'take_profit' | 'stop_loss'; side: 'buy' | 'sell'; size: string | null; px?: string; trigger?: string; reduceOnly?: boolean; on?: string; replaces?: string }>;
export type IntentSent = PlaceSent | Readonly<{ act: 'cancel'; cid: string }> | Readonly<{ act: 'reset'; cid: string }>;

/** At most this many a sync: the server's own bound. */
const PER_SYNC = 20;

/**
 * A short name of the page's own for an order: the same order, the same name; any change of it, another — `stable`, what
 * stays the same through a change (the order's own key), before the dot: a change is told by it (`replaces`).
 */
export const orderNameOf = (prefix: string, stable: string, shape: string): string => `${nameOf(prefix, stable)}.${nameOf('', shape)}`;

/** The part of an order's name a change keeps (`orderNameOf`). */
const stableOf = (cid: string): string | null => (cid.includes('.') ? cid.slice(0, cid.indexOf('.')) : null);

export function nameOf(prefix: string, text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
  }
  return `${prefix}${a.toString(36)}${b.toString(36)}`;
}

const opposite = (side: 'buy' | 'sell'): 'buy' | 'sell' => (side === 'buy' ? 'sell' : 'buy');

/**
 * The orders the Demo account rests now, as the server takes them: each entry of its kind, side, size and price or
 * trigger, with the take profit and stop loss it carries riding on it (`on`); a position's own take profit and stop loss
 * of the whole position. Each named by its key and shape (`nameOf`): moved, it is another order.
 */
export function wantedOf(stored: Stored): PlaceSent[] {
  const out: PlaceSent[] = [];
  for (const [coin, book] of Object.entries(stored.books))
    for (const o of book.orders) {
      if (!o.key) continue;
      if (o.type === 'entry') {
        const shape = { coin, kind: o.kind, side: o.side, size: o.size, price: o.price, trigger: o.trigger };
        const cid = orderNameOf('o', o.key, JSON.stringify(shape));
        if (o.kind === 'limit' && o.price) out.push({ act: 'place', cid, coin, kind: 'limit', side: o.side, size: o.size, px: o.price });
        else if (o.kind === 'stop' && o.trigger) out.push({ act: 'place', cid, coin, kind: 'stop', side: o.side, size: o.size, trigger: o.trigger });
        else if (o.kind === 'stop_limit' && o.trigger && o.price) out.push({ act: 'place', cid, coin, kind: 'stop_limit', side: o.side, size: o.size, px: o.price, trigger: o.trigger });
        else continue;
        for (const [kind, at] of [['take_profit', o.tp], ['stop_loss', o.sl]] as const)
          if (at) out.push({ act: 'place', cid: orderNameOf('r', `${o.key}|${kind}`, `${cid}|${at}`), coin, kind, side: opposite(o.side), size: o.size, trigger: at, on: cid });
      } else {
        const side = book.position ? (Number(book.position.size) > 0 ? 'sell' : 'buy') : o.side;
        for (const [kind, at] of [['take_profit', o.tp], ['stop_loss', o.sl]] as const)
          if (at) out.push({ act: 'place', cid: orderNameOf('x', `${o.key}|${kind}`, `${at}|${side}`), coin, kind, side, size: null, trigger: at });
      }
    }
  return out;
}

/** The Demo journal's market orders and closes not said yet, of the last day: each as a market order — a close's reduce only. */
export function marketsOf(stored: Stored, sent: ReadonlySet<string>, now: number): (PlaceSent & Readonly<{ line: string }>)[] {
  return stored.ledger
    .filter((l) => (l.what === 'market' || l.what === 'close') && l.side !== null && l.size !== null && l.t >= now - LOOK_BACK_MS && !sent.has(l.id))
    .sort((a, b) => a.t - b.t)
    .map((l) => ({ act: 'place' as const, cid: nameOf('m', l.id), coin: l.coin, kind: 'market' as const, side: l.side!, size: l.size, ...(l.what === 'close' ? { reduceOnly: true } : {}), line: l.id }));
}

/** What the last sync left on the device: the orders the server holds of this page, the journal lines said, the account's start. */
export type Synced = Readonly<{ orders: readonly string[]; sent: readonly string[]; since: number | null }>;

const NEVER: Synced = { orders: [], sent: [], since: null };

export function syncedOf(raw: string | null): Synced {
  try {
    const v = JSON.parse(raw ?? '') as Record<string, unknown>;
    const names = (x: unknown) => (Array.isArray(x) ? x.filter((y): y is string => typeof y === 'string') : []);
    return { orders: names(v.orders), sent: names(v.sent), since: typeof v.since === 'number' ? v.since : null };
  } catch {
    return NEVER;
  }
}

/**
 * What a sync says now, from the Demo account as the page keeps it: a Reset when the account started again, every order
 * the server holds that the account no longer rests cancelled, every market order or close of the journal not said yet,
 * every order resting not said yet — `PER_SYNC` at most, the rest next time. The first look says nothing of before: it
 * learns the account's start and its journal so far. Nothing new: no ask at all.
 */
export function syncOf(stored: Stored, last: Synced, now: number): Readonly<{ intents: IntentSent[]; first: boolean }> | null {
  if (last.since === null) return { intents: [], first: true };
  const reset = stored.since > last.since;
  const held = reset ? [] : last.orders;
  const wanted = wantedOf(stored);
  const ids = new Set(wanted.map((w) => w.cid));
  // A change of an order — the same key, another shape — is one order moving (`replaces`), never a cancel and a new one:
  // the two never both fill.
  const gone = held.filter((cid) => !ids.has(cid));
  const movedFrom = new Map(gone.flatMap((cid) => (stableOf(cid) ? [[stableOf(cid)!, cid] as const] : [])));
  const placed = wanted.filter((w) => !held.includes(w.cid)).map((w) => {
    const from = stableOf(w.cid) ? movedFrom.get(stableOf(w.cid)!) : undefined;
    return from ? { ...w, replaces: from } : w;
  });
  const replaced = new Set(placed.flatMap((w) => (w.replaces ? [w.replaces] : [])));
  const intents: IntentSent[] = [
    ...(reset ? [{ act: 'reset' as const, cid: `reset-${stored.since}` }] : []),
    ...gone.filter((cid) => !replaced.has(cid)).map((cid) => ({ act: 'cancel' as const, cid })),
    ...marketsOf(stored, new Set(last.sent), now).map(({ line: _line, ...m }) => m),
    ...placed,
  ];
  return intents.length ? { intents: intents.slice(0, PER_SYNC), first: false } : null;
}

/**
 * What a sync the server answered leaves on the device: an order it took — or refused for good — is held, one cancelled
 * goes; a journal line said is said; one refused because the venue did not answer goes again next time.
 */
export function syncedAfter(stored: Stored, last: Synced, said: readonly IntentSent[], answer: Readonly<Record<string, unknown>>, now: number): Synced {
  const again = new Set(
    (Array.isArray(answer.refusals) ? answer.refusals : []).flatMap((r) => (r && typeof r === 'object' && (r as { why?: unknown }).why === 'venue' && typeof (r as { cid?: unknown }).cid === 'string' ? [(r as { cid: string }).cid] : [])),
  );
  const reset = said.some((i) => i.act === 'reset');
  const cancelled = new Set(said.flatMap((i) => (i.act === 'cancel' ? [i.cid] : i.act === 'place' && i.replaces && !again.has(i.cid) ? [i.replaces] : [])));
  const placed = said.flatMap((i) => (i.act === 'place' && i.kind !== 'market' && !again.has(i.cid) ? [i.cid] : []));
  const lines = marketsOf(stored, new Set(last.sent), now).filter((m) => said.some((i) => i.act === 'place' && i.cid === m.cid) && !again.has(m.cid)).map((m) => m.line);
  const orders = [...(reset ? [] : last.orders).filter((cid) => !cancelled.has(cid)), ...placed];
  return { orders: [...new Set(orders)], sent: [...last.sent, ...lines].slice(-SENT_KEPT), since: stored.since };
}

/** The browser's locks (Web Locks), as far as one sync at a time needs them. */
export type Locks = Readonly<{ request(name: string, options: Readonly<{ ifAvailable: true }>, run: (lock: unknown) => Promise<unknown>): Promise<unknown> }>;
export const SYNC_LOCK = 'rxn.league.sync';

const browserLocks = (): Locks | null => (typeof navigator !== 'undefined' ? ((navigator as { locks?: Locks }).locks ?? null) : null);

/**
 * `run` in one tab of the browser at a time: while another tab runs it, this one skips (`undefined`); a browser without
 * locks runs it.
 */
export async function oneTab<T>(run: () => Promise<T>, locks: Locks | null = browserLocks()): Promise<T | undefined> {
  if (!locks) return run();
  let out: T | undefined;
  await locks.request(SYNC_LOCK, { ifAvailable: true }, async (lock) => {
    if (lock) out = await run();
  });
  return out;
}

/**
 * How a sync goes: `stored` — the Practice account as the page just kept it (else read from the browser); `keepalive` —
 * its ask outlives the page; `lock: false` — not waiting on the one tab that syncs.
 */
export type SyncHow = Readonly<{ stored?: Stored; keepalive?: boolean; lock?: boolean }>;

/**
 * One sync: what is new in the Practice account since the last one — nothing is asked when nothing is new, and nothing
 * while another tab of this browser syncs.
 */
export async function syncPractice(k: Kept, now: number = Date.now(), how: SyncHow = {}): Promise<Readonly<{ sent: number }> | null> {
  if (!k.practice) return null;
  const r = how.lock === false ? await syncOnce(k, now, how) : await oneTab(() => syncOnce(k, now, how));
  return r === undefined ? { sent: 0 } : r;
}

async function syncOnce(k: Kept & { practice: string | null }, now: number, how: SyncHow): Promise<Readonly<{ sent: number }> | null> {
  if (!k.practice) return null;
  // No Demo account on this device: nothing to say — never a new start of an account that is not here.
  const raw = how.stored ? null : read(PRACTICE_KEY);
  if (!how.stored && raw === null) return { sent: 0 };
  const stored = how.stored ?? parseStored(raw, now);
  const last = syncedOf(read(SYNCED_KEY));
  const next = syncOf(stored, last, now);
  if (!next) return { sent: 0 };
  // The first look only learns the account's start and its journal so far: nothing of before is said.
  if (next.first) {
    write(SYNCED_KEY, JSON.stringify({ orders: [], sent: stored.ledger.map((l) => l.id).slice(-SENT_KEPT), since: stored.since }));
    return { sent: 0 };
  }
  const r = await post({ step: 'orders', practice: k.practice, intents: next.intents }, how.keepalive === true);
  if (!r.ok) return null;
  write(SYNCED_KEY, JSON.stringify(syncedAfter(stored, last, next.intents, r.value, now)));
  const said = refusedAfter(next.intents, r.value, now);
  if (said.length) write(REFUSED_KEY, JSON.stringify([...said, ...refusedOf()].slice(0, REFUSED_KEPT)));
  return { sent: next.intents.length };
}

/**
 * The sync's rhythm on a page (`LeagueSync.tsx`): `soon` — a sync now (of the account as the page just kept it, if given),
 * or, while one is on its way, once more right after it (a cancel said meanwhile is never skipped); `urgent` — the page is
 * hidden or goes away: the account kept at once (`flush`) and a sync that outlives the page, without waiting for the one
 * on its way. Nothing for a device out of the Practice league.
 */
export function syncerOf(deps: Readonly<{ kept: () => Kept; sync: (k: Kept, how: SyncHow) => Promise<unknown>; flush: () => void }>): Readonly<{ soon: (stored?: Stored) => void; urgent: () => void }> {
  let busy = false;
  let again = false;
  let flushing = false;
  let newest: Stored | undefined;
  const soon = (stored?: Stored): void => {
    const k = deps.kept();
    if (!k.practice) return;
    if (stored) newest = stored;
    // The account kept by `urgent` itself: that sync carries it.
    if (flushing) return;
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    const how: SyncHow = newest ? { stored: newest } : {};
    newest = undefined;
    void deps
      .sync(k, how)
      .catch(() => null)
      .finally(() => {
        busy = false;
        if (again) {
          again = false;
          soon();
        }
      });
  };
  const urgent = (): void => {
    const k = deps.kept();
    if (!k.practice) return;
    flushing = true;
    try {
      deps.flush();
    } finally {
      flushing = false;
    }
    const how: SyncHow = { keepalive: true, lock: false, ...(newest ? { stored: newest } : {}) };
    newest = undefined;
    // Sent whether or not a sync is on its way — the page may not live to see it end; a sync asked meanwhile waits for it.
    const mine = !busy;
    busy = true;
    void deps
      .sync(k, how)
      .catch(() => null)
      .finally(() => {
        if (!mine) return;
        busy = false;
        if (again) {
          again = false;
          soon();
        }
      });
  };
  return { soon, urgent };
}

/** An order the server did not take, and why (`http.ts` `OrderRefusal`): its market, and when. */
export type Refused = Readonly<{ why: string; coin: string | null; at: number }>;

const REFUSED_KEPT = 5;
/** Refusals worth the player's eye: not one said again on its own (`venue`), nor one of an order already there or gone. */
const SHOWN = new Set(['margin', 'side', 'full', 'busy', 'market', 'position', 'entry']);

/** Of an answer to a sync, the orders the server did not take — those worth showing. */
export function refusedAfter(said: readonly IntentSent[], answer: Readonly<Record<string, unknown>>, now: number): Refused[] {
  const coins = new Map(said.flatMap((i) => (i.act === 'place' ? [[i.cid, i.coin] as const] : [])));
  return (Array.isArray(answer.refusals) ? answer.refusals : []).flatMap((r) => {
    const why = r && typeof r === 'object' ? (r as { why?: unknown }).why : null;
    const cid = r && typeof r === 'object' ? (r as { cid?: unknown }).cid : null;
    return typeof why === 'string' && SHOWN.has(why) ? [{ why, coin: typeof cid === 'string' ? (coins.get(cid) ?? null) : null, at: now }] : [];
  });
}

/** The last orders the server did not take, kept on this device. */
export function refusedOf(): Refused[] {
  try {
    const v = JSON.parse(read(REFUSED_KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is Refused => !!x && typeof x === 'object' && typeof (x as Refused).why === 'string' && typeof (x as Refused).at === 'number').slice(0, REFUSED_KEPT) : [];
  } catch {
    return [];
  }
}

/** The Practice account as the league counts it — RXN's own fills, not Demo's. */
export type LeagueAccount = Readonly<{ value: number; positions: readonly Readonly<{ coin: string; size: number; entry: number }>[]; resting: number }>;

/** The league's account of this device's Practice player; null — none, or no answer. */
export async function loadState(k: Kept): Promise<LeagueAccount | null> {
  if (!k.practice) return null;
  const r = await post({ step: 'state', practice: k.practice });
  const a = r.ok ? (r.value.account as LeagueAccount | undefined) : undefined;
  return a && typeof a.value === 'number' && Array.isArray(a.positions) ? a : null;
}
