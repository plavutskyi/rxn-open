/**
 * The RXN Cup's reading, on the clock (`cron.ts`), from Hyperliquid's public reads only — for the wallets that
 * joined, never for anyone else:
 *
 * 1. **Fills** — `userFillsByTime` from the last fill read (`anchor`) up to a moment ago (`LIVE_MARGIN_MS`), a page of at
 *    most 2,000 at a time. Every perp fill adds to the wallet's result at once.
 * 2. **Each order proven by its placing transaction, and by nothing else** (`engine/fill-proof.ts`). A taker's by its own
 *    hash — among the wallet's latest transactions (`userDetails`, one call a reading), else read one by one
 *    (`txDetails`); a maker's, or a fill with no hash, by its order (`orderStatus`) and the markets' ids (`assets`, kept an
 *    hour) among those latest transactions. What a placing transaction says — RXN's, or not — is kept by order (`orders`):
 *    each order is proven once, and nothing overturns it. A fill no placing transaction proves is preliminary at once, with
 *    why (`why`): its order placed before the wallet's latest transactions began (`window`), two that match (`twice`), an
 *    action that is not an order — a modify, a TWAP (`moved`), or no transaction found (`unread`). Listed apart, never
 *    counted: in the cup it earns neither the pool nor cashback.
 * 3. **A reading cut short keeps what it did.** Out of weight or time, or an answer the venue could not give, the fills
 *    decided so far are counted and the next reading goes on from there. A reading out of weight or time before it
 *    counted anything keeps its place in the line: it comes first at the next turn. One the venue could not answer goes
 *    to the back (`triedAt`) and waits `FAIL_WAIT_MS`. A wallet whose transactions outran the explorer's window between
 *    two readings (`busy`) is read first and sooner — on half the turn's weight at most while quiet wallets wait.
 *    A page of fills reserves Hyperliquid's weight by what the wallet's last page held (`rows`; a hundred rows before
 *    any), not by the most a page may hold; what it really weighed is what is kept. Out of the whole window, the turn
 *    goes on with the next wallet — a smaller page may still fit; out of its time, it ends.
 * 4. **A history read whole.** The venue keeps an active account's latest fills only (on mainnet, 01.12: a busy trader's
 *    oldest fill served was under two days old): when it no longer serves the last fill read, fills after it are gone —
 *    the wallet is marked not whole for the season (listed, never placed).
 *
 * **One turn a minute**, however many clocks or pages ask: up to `BATCH` wallets — busy ones first, then the never tried,
 * then the longest since tried; none tried within `FRESH_MS` (`BUSY_FRESH_MS` when busy), none failed within
 * `FAIL_WAIT_MS`; no wallet started past `TURN_START_MS`, no call made past `TURN_CALLS_MS`. Every call is paid first from
 * the cup's own window of Hyperliquid's weight — the explorer's at `EXPLORER_WEIGHT` —, never past what the address has
 * left after the site's other pools (`lib/competitions/address.ts`).
 *
 * **Terms.** A wallet is counted at the season's share and, when it plays in a community's cup or a partner's code ever
 * named it, the partners' most (`PARTNER_RESERVE_BPS`). Terms that change — another share, a partner's code since — count
 * from the moment they changed: what was counted before stands, and nothing is read again from the start.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { CUP_POOL, cupFillOf, cupTallyOn, emptyCupTally, isNewFill, isPerpCoin, notionalMicroOf, seasonOf, type CupFill, type FillVerdict, type Terms } from '../../engine/cup-pool.ts';
import { dexOfCoin } from '../../engine/dexes.ts';
import { assetTablesOf, noHash, placedOrderOf, placedTxOf, placingOf, rxnPlacement, type AssetTables, type PlacedOrder, type PlacedTx, type Window } from '../../engine/fill-proof.ts';
import { PARTNER } from '../partners/rules.ts';
import type { CommunityCup } from './communities.ts';
import type { CupPoolSetup } from './flag.ts';
import type { CupPoolStore, Joined, KeptWallet, UnprovenWhy } from './store.ts';
import { CUP_POOL_WEIGHT } from './weight.ts';

/** Of RXN's fee on a fill of a wallet a partner's code named, what stays a partner's: the most any partner may earn. */
export const PARTNER_RESERVE_BPS = PARTNER.ambassadorMaxBps;

export const TURN_MS = 60_000;
/** A turn starts no wallet past this, and makes no call past `TURN_CALLS_MS`: the clock's run has a minute, the boards after. */
export const TURN_START_MS = 20_000;
export const TURN_CALLS_MS = 30_000;
/** Wallets a turn reads at most, as the weight allows: busy ones take half the places at most, the rest are the others'. */
export const BATCH = 8;
export const FRESH_MS = 15 * 60_000;
/** A wallet whose transactions outran the explorer's window is read this often, so the next ones are still in it. */
export const BUSY_FRESH_MS = 3 * 60_000;
export const FAIL_WAIT_MS = 5 * 60_000;
/**
 * A fill whose proof the venue cannot give — its own call (`txDetails`, `orderStatus`) answered with what cannot be read
 * (`unreadable`), the wallet's latest transactions read — stops the reading this many times and this long at least: then
 * it is preliminary (`unanswered`), and the reading goes on past it. The venue down, slow or busy — 5xx, 429, a timeout,
 * its latest transactions unread, the store failing — counts no try: an outage, however long, takes no fill.
 */
export const STUCK_TRIES = 3;
export const STUCK_MS = 2 * 60 * 60_000;
/** Pages of fills one wallet reads in a turn, at most: the rest is read at its next. */
export const PAGES = 2;
export const FILLS_PAGE = 2_000;
/** The explorer's window of a wallet's latest transactions (`userDetails`). */
export const TX_WINDOW = 300;
/** A call to the explorer's weight (Hyperliquid's rate limits). */
export const EXPLORER_WEIGHT = 40;
/** Verdicts kept by order, at most: the oldest go first. */
export const ORDERS_KEPT = 1_000;
/** The markets' ids are read again after this long. */
export const ASSETS_S = 3_600;
/** Fills are read up to this long ago: what the venue writes in the last moments may still come. */
export const LIVE_MARGIN_MS = 2 * 60_000;
/** Before any anchor, a full page that starts this long after where the count stood has lost what came before. */
export const FIRST_GAP_MS = 60 * 60_000;
const LOCK_MS = 45_000;
const MINUTE = 60_000;

/** What a list's answer weighs: 20, and 1 for each 20 rows (Hyperliquid's rate limits). */
export const weightOf = (rows: number): number => 20 + Math.ceil(rows / 20);

export type Info = (body: unknown) => Promise<unknown>;

/** Whether any partner's code ever named a wallet (the partners' joins). */
export type Named = (address: string) => boolean;

export type ReadDeps = Readonly<{
  store: CupPoolStore;
  setup: CupPoolSetup;
  /** Hyperliquid's `/info`, and its explorer (`txDetails`, `userDetails`). */
  info: Info;
  explorer: Info;
  named: () => Promise<Named>;
  /** What the address has left of Hyperliquid's weight for the cup now (`addressRoom`). */
  room: (now: number) => Promise<number>;
  now: () => number;
  /** No call is made past this moment (a turn's own clock); none — no end. */
  deadline?: number;
  /** A busy wallet's reading while quiet wallets wait: paid from half the cup's window too, so it never takes a whole turn. */
  half?: boolean;
  /**
   * Calls made to Hyperliquid so far by a reading (`paid`) — one that made none did nothing —, and fills it proved: a busy
   * wallet's reading is paid from its half only once it proved one, so it moves at least that far every turn.
   */
  calls?: { made: number; proven: number };
  /** Where the season's cup ends — its close for good, if before its end (`pause.ts` `cupEndOf`): nothing after is read. */
  closedAt?: number | null;
  /** What the clock draws its season's boards with: the communities' cups and RXN's income by day (`wire.ts`). */
  board?: Readonly<{ communities: readonly CommunityCup[]; income: (now: number) => Promise<Record<string, number>> }>;
}>;

/** A reading out of weight this minute, or out of the turn's time: it stops where it is, what it did kept. */
export class Spent extends Error {}
/** Out of the turn's time: the turn ends. */
export class TimeSpent extends Spent {}
/**
 * A fill's own call (`txDetails`, `orderStatus`) answered with what cannot be read — a body that is not JSON, or a refusal
 * of this very ask (4xx, not 429): a try at it. The venue down, slow or busy (5xx, 429, a timeout) is no try.
 */
export class FillUnanswered extends Error {}

/** Whether a call's failure is an answer that came and cannot be read (`FillUnanswered`), not the venue out of reach. */
export function unreadable(error: unknown): boolean {
  if (error instanceof SyntaxError) return true;
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' && status >= 400 && status < 500 && status !== 429;
}
/** Out of the half of the window busy wallets may take: the turn goes on with the others. */
export class HalfSpent extends Spent {}

/**
 * One call to Hyperliquid, its weight (`weight`) reserved first from the minute's window — and, for a busy wallet, from its
 * half too; once answered, a list's reserve (`list`) is given back and what it weighed by its rows is kept, whether less
 * or more. A call that fails gives its reserve back.
 */
async function paid(deps: ReadDeps, call: Info, body: unknown, weight: number, list = false, own = false): Promise<unknown> {
  const now = deps.now();
  if (deps.deadline !== undefined && now >= deps.deadline) throw new TimeSpent();
  const cap = Math.min(CUP_POOL_WEIGHT, await deps.room(now));
  const halfCap = Math.floor(CUP_POOL_WEIGHT / 2);
  const taken = await deps.store.weight.take('hl-weight', weight, cap, MINUTE, now);
  if (!taken.ok) throw new Spent();
  let half: Readonly<{ ok: boolean; id?: string | null }> | null = null;
  if (deps.half) {
    // A busy reading's calls to prove its first fill are only counted in its half, never stopped by it: it proves one fill
    // a turn at least. Its pages keep to the half.
    half = await deps.store.weight.take('hl-weight-busy', weight, halfCap, MINUTE, now, !list && (deps.calls?.proven ?? 1) === 0);
    if (!half.ok) {
      if (taken.id) await deps.store.weight.give('hl-weight', taken.id);
      throw new HalfSpent();
    }
  }
  let answer: unknown;
  if (deps.calls) deps.calls.made += 1;
  try {
    answer = await call(body);
  } catch (error) {
    if (taken.id) await deps.store.weight.give('hl-weight', taken.id);
    if (half?.id) await deps.store.weight.give('hl-weight-busy', half.id);
    // A fill's own call (`own`) answered with what cannot be read: a try at that fill. Anything else is not.
    throw own && unreadable(error) ? new FillUnanswered((error as Error)?.message ?? 'unreadable') : error;
  }
  const used = list && Array.isArray(answer) ? weightOf(answer.length) : weight;
  if (used !== weight) {
    if (taken.id) {
      await deps.store.weight.give('hl-weight', taken.id);
      await deps.store.weight.take('hl-weight', used, cap, MINUTE, now, true);
    }
    if (half?.id) {
      await deps.store.weight.give('hl-weight-busy', half.id);
      await deps.store.weight.take('hl-weight-busy', used, halfCap, MINUTE, now, true);
    }
  }
  return answer;
}

/**
 * The terms a wallet is counted at: no cashback (the cup's pool instead); a community's player, or one a partner's code
 * named, keeps the partners' most back. The share is the season's here; with none set here — switched off, or taken away
 * mid-season — the share it was counted at so far (`was`), else the one its join named: a fill of the cup's time earns
 * no cashback, so it never counts at nothing.
 */
export const termsOf = (setup: CupPoolSetup, joined: Pick<Joined, 'cup' | 'shareBps'>, named: boolean, was: Terms | null = null): Terms => ({
  shareBps: setup.shareBps > 0 ? setup.shareBps : was?.shareBps || joined.shareBps || 0,
  partnerBps: joined.cup !== null || named ? PARTNER_RESERVE_BPS : 0,
  cashback: false,
});

/** Where a wallet's count begins: the moment it joined, or the season's first moment if it joined before. */
export const countFromOf = (setup: CupPoolSetup, joined: Pick<Joined, 'at'>): number => Math.max(seasonOf(setup.from).start, joined.at);

/** A wallet kept fresh, from where its count begins: nothing read. */
export const freshKept = (address: string, start: number, terms: Terms): KeptWallet => ({ tally: emptyCupTally(address, start), terms, readAt: -1, triedAt: -1, failAt: null, anchor: null, orders: {}, why: {}, busy: false, complete: true });

/** Whether a fill asks for a proof: a perp fill of the count with a builder fee. */
const asks = (f: CupFill, start: number): boolean => f.at >= start && isPerpCoin(f.coin) && f.builderFeeMicro > 0;

/** A fill whose own hash names its placing transaction: a taker's, with a hash. */
const byHash = (f: CupFill): boolean => f.crossed && !noHash(f.hash);

const sorted = <T extends Readonly<{ at: number; tid: number }>>(xs: readonly T[]): T[] => [...xs].sort((a, b) => a.at - b.at || a.tid - b.tid);

type Proof = Readonly<{ v: 'rxn' | 'not' | 'preliminary'; why?: UnprovenWhy }>;

/** One reading's proof of fills (`engine/fill-proof.ts`), each call made once and only when a fill needs it. */
function proverOf(deps: ReadDeps, me: string, kept: KeptWallet) {
  const orders: Record<string, 'rxn' | 'not'> = { ...kept.orders };
  const placed = new Map<number, PlacedOrder | null>();
  let window: Window | null = null;
  let busy = kept.busy;
  let tables: AssetTables | null | undefined;

  const latest = async (): Promise<Window> => {
    if (window) return window;
    const raw = (await paid(deps, deps.explorer, { type: 'userDetails', user: me }, EXPLORER_WEIGHT)) as { txs?: unknown } | null;
    if (!raw || !Array.isArray(raw.txs)) throw new Error('userDetails: no transactions');
    const txs = raw.txs.map(placedTxOf).filter((t): t is PlacedTx => t !== null);
    const full = txs.length >= TX_WINDOW;
    // A full window whose oldest is newer than the last reading: transactions between were not seen.
    busy = full && txs.reduce((n, t) => Math.min(n, t.time), Number.POSITIVE_INFINITY) > kept.readAt;
    window = { txs, full };
    return window;
  };
  /** The markets' ids, kept an hour: Hyperliquid's own list, and each HIP-3 dex a fill named. */
  const tablesOf = async (coin: string): Promise<AssetTables | null> => {
    const dex = dexOfCoin(coin);
    if (tables === undefined) tables = await deps.store.kept<AssetTables>('assets');
    if (tables && (dex === '' || tables.dexes[dex])) return tables;
    const listed = (await paid(deps, deps.info, { type: 'perpDexs' }, 20)) as unknown[] | null;
    const main = await paid(deps, deps.info, { type: 'meta' }, 20);
    const needed = new Set([...Object.keys(tables?.dexes ?? {}), dex].filter(Boolean));
    const dexes: { name: string; index: number; meta: unknown }[] = [];
    (Array.isArray(listed) ? listed : []).forEach((d, index) => {
      const name = (d as { name?: unknown } | null)?.name;
      if (index > 0 && typeof name === 'string' && needed.has(name)) dexes.push({ name, index, meta: null });
    });
    for (const d of dexes) d.meta = await paid(deps, deps.info, { type: 'meta', dex: d.name }, 20);
    tables = assetTablesOf(main, dexes);
    if (tables) await deps.store.keepFor('assets', tables, ASSETS_S);
    return tables;
  };
  const orderOf = async (oid: number): Promise<PlacedOrder | null> => {
    if (placed.has(oid)) return placed.get(oid) ?? null;
    const answer = (await paid(deps, deps.info, { type: 'orderStatus', user: me, oid }, 2, false, true)) as { order?: { order?: unknown } } | null;
    const o = placedOrderOf(answer?.order?.order);
    placed.set(oid, o);
    return o;
  };

  /**
   * A fill's proof by its placing transaction: RXN's, not — or preliminary, with why. Out of weight or time it throws
   * `Spent`; an answer the venue could not give, its error: the reading stops there either way.
   */
  const prove = async (f: CupFill): Promise<Proof> => {
    const known = orders[String(f.oid)];
    if (known) return { v: known };
    const w = await latest();
    let placing: PlacedTx | 'ambiguous' | 'moved' | null;
    let why: UnprovenWhy = 'unread';
    if (byHash(f)) {
      placing = placingOf(f, w, null, null);
      if (placing === null) {
        const raw = (await paid(deps, deps.explorer, { type: 'txDetails', hash: f.hash }, EXPLORER_WEIGHT, false, true)) as { tx?: unknown } | null;
        const tx = placedTxOf(raw?.tx);
        placing = tx && tx.hash === f.hash ? tx : null;
      }
    } else {
      const order = await orderOf(f.oid);
      placing = order ? placingOf(f, w, order, await tablesOf(order.coin)) : null;
      // Not found: its order placed before the window's oldest transaction, or nowhere to be seen.
      if (placing === null && order && w.full && order.timestamp < w.txs.reduce((n, t) => Math.min(n, t.time), Number.POSITIVE_INFINITY)) why = 'window';
    }
    if (placing === 'ambiguous') return { v: 'preliminary', why: 'twice' };
    if (placing === 'moved') return { v: 'preliminary', why: 'moved' };
    if (placing === null) return { v: 'preliminary', why };
    const p = rxnPlacement(placing, me, deps.setup.builder, CUP_POOL.maxRxnBps);
    if (p === 'action') return { v: 'preliminary', why: 'moved' };
    const v = p === 'rxn' ? 'rxn' : 'not';
    if (f.oid >= 0) orders[String(f.oid)] = v;
    return { v };
  };

  return {
    prove,
    orders: (): Readonly<Record<string, 'rxn' | 'not'>> => {
      const keys = Object.keys(orders);
      return keys.length <= ORDERS_KEPT ? orders : Object.fromEntries(keys.slice(keys.length - ORDERS_KEPT).map((k) => [k, orders[k]]));
    },
    busy: () => busy,
  };
}

/**
 * One wallet's fills read on from where they stopped, up to a moment ago; `from` — where its count begins (`countFromOf`).
 *
 * - The reading starts at the last fill read (`anchor`); each fill with a builder fee is proven at once or preliminary.
 * - **A hole, not a guess.** The venue keeps a wallet's latest fills and lets the oldest go: the anchor still served means
 *   nothing between was lost. A full page that no longer holds the anchor means fills after it were let go — the wallet
 *   is not whole for the season. Before any anchor (no fill read yet), a full page that starts more than `FIRST_GAP_MS`
 *   after where the count stood is taken the same way.
 * - Cut short — out of weight or time, or an answer the venue could not give —: the fills before the first one not
 *   decided are counted and kept, then the reading stops with what cut it. One that counted nothing keeps the verdicts it
 *   learned; out of weight or time it keeps its place in the line, otherwise only its try is kept.
 */
export async function readWallet(address: string, given: ReadDeps, terms: Terms, from: number = seasonOf(given.setup.from).start): Promise<KeptWallet> {
  const deps: ReadDeps = { ...given, calls: { made: 0, proven: 0 } };
  const me = address.toLowerCase();
  const { end } = seasonOf(deps.setup.from);
  const start = from;
  const before = (await deps.store.wallet(me)) ?? freshKept(me, start, terms);
  // Only another start of the count reads again: another share or partner counts on from here.
  const kept = before.tally.from === start ? before : { ...freshKept(me, start, terms), readAt: before.readAt, triedAt: before.triedAt };
  let tally = kept.tally;
  let anchor = kept.anchor;
  const why: Record<string, number> = { ...kept.why };
  let complete = kept.complete;
  let moved = false;
  let stopped: unknown = null;
  const now = deps.now();
  const until = Math.min(now - LIVE_MARGIN_MS, end, deps.closedAt ?? Number.POSITIVE_INFINITY);
  let rows = kept.rows;
  let stuck = kept.stuck ?? null;
  const prover = proverOf(deps, me, kept);
  try {
    for (let page = 0; stopped === null && page < PAGES && tally.through < until - 1; page += 1) {
      const startTime = page === 0 && anchor ? anchor.at : Math.max(tally.through, start);
      // The first page reserves by what the last one held (twice, a hundred at least — a hundred when none was read yet:
      // what it truly weighs is kept once answered, more or less); the next, after a full one, the most.
      const reserve = page === 0 ? Math.min(FILLS_PAGE, Math.max(100, 2 * (rows ?? 0))) : FILLS_PAGE;
      const raw = await paid(deps, deps.info, { type: 'userFillsByTime', user: me, startTime, endTime: until - 1, aggregateByTime: false }, weightOf(reserve), true);
      if (!Array.isArray(raw)) throw new Error('userFillsByTime: not a list');
      if (page === 0) rows = raw.length;
      const parsed = raw.map(cupFillOf);
      if (parsed.some((f) => f === null)) throw new Error('userFillsByTime: a fill not read');
      const fills = parsed as CupFill[];
      const full = raw.length >= FILLS_PAGE;
      if (page === 0 && full) {
        const served = anchor ? fills.some((f) => f.tid === anchor!.tid) : true;
        const earliest = fills.reduce((n, f) => Math.min(n, f.at), Number.POSITIVE_INFINITY);
        if (anchor ? !served : earliest > Math.max(tally.through, start) + FIRST_GAP_MS) complete = false;
      }
      const last = fills.reduce((n, f) => Math.max(n, f.at), tally.through);
      let pageEnd = full ? Math.min(until, last === tally.through ? last + 2 : last + 1) : until;
      const unread = fills.filter((f) => isNewFill(tally, f) && f.at < pageEnd);
      const proofs = new Map<number, Proof>();
      for (const f of sorted(unread.filter((x) => asks(x, start)))) {
        try {
          proofs.set(f.tid, await prover.prove(f));
          deps.calls!.proven += 1;
          if (stuck?.tid === f.tid) stuck = null;
        } catch (error) {
          // The venue could not answer for this same fill again and again: preliminary, and on past it.
          if (error instanceof FillUnanswered && stuck?.tid === f.tid && stuck.tries + 1 >= STUCK_TRIES && now - stuck.since >= STUCK_MS) {
            proofs.set(f.tid, { v: 'preliminary', why: 'unanswered' });
            stuck = null;
            continue;
          }
          if (error instanceof FillUnanswered) stuck = stuck?.tid === f.tid ? { ...stuck, tries: stuck.tries + 1 } : { tid: f.tid, since: now, tries: 1 };
          // Cut short: what came before this fill is counted; the rest at the next reading.
          stopped = error;
          pageEnd = Math.min(pageEnd, f.at);
          break;
        }
      }
      if (pageEnd <= tally.through) break;
      const counted = unread.filter((f) => f.at < pageEnd);
      for (const f of counted) {
        const p = proofs.get(f.tid);
        if (p?.v === 'preliminary' && p.why) why[p.why] = (why[p.why] ?? 0) + (notionalMicroOf(f.px, f.sz) ?? 0);
      }
      const verdict = (f: CupFill): FillVerdict => proofs.get(f.tid)?.v ?? 'preliminary';
      tally = cupTallyOn(tally, fills, pageEnd, verdict, terms, CUP_POOL);
      const newest = counted.reduce<CupFill | null>((n, f) => (!n || f.at > n.at || (f.at === n.at && f.tid > n.tid) ? f : n), null);
      if (newest) anchor = { at: newest.at, tid: newest.tid };
      moved = true;
      if (!full) break;
    }
  } catch (error) {
    stopped = error;
  }
  if (stopped !== null) {
    if (moved) {
      // What was done is kept, and the wallet goes to the back of the line.
      await deps.store.keep(me, { ...kept, tally, terms, readAt: now, triedAt: now, failAt: null, anchor, orders: prover.orders(), why, busy: prover.busy(), complete, stuck, ...(rows === undefined ? {} : { rows }) });
    } else if (stopped instanceof Spent) {
      // Out of weight or time before anything was counted: it keeps its place, and what the calls made learned.
      if (deps.calls!.made > 0) await deps.store.keep(me, { ...kept, orders: prover.orders(), ...(rows === undefined ? {} : { rows }) });
    } else {
      await deps.store.keep(me, { ...kept, triedAt: now, orders: prover.orders(), stuck });
    }
    throw stopped;
  }
  const next: KeptWallet = { ...kept, tally, terms, readAt: now, triedAt: now, failAt: null, anchor, orders: prover.orders(), why, busy: prover.busy(), complete, stuck, ...(rows === undefined ? {} : { rows }) };
  await deps.store.keep(me, next);
  return next;
}

type Line = Readonly<{ address: string; joined: Joined; kept: KeptWallet | null }>;

/** Whether a wallet is due: never tried, or tried long enough ago, not failed just now, not counted to the cup's end. */
const isDue = (kept: KeptWallet | null, now: number, end: number): boolean =>
  !kept || ((kept.failAt === null || now - kept.failAt >= FAIL_WAIT_MS) && now - kept.triedAt >= (kept.busy ? BUSY_FRESH_MS : FRESH_MS) && kept.tally.through < end - 1);

/**
 * Which wallets a turn reads: busy ones first (their transactions outrun the explorer's window) on half the places at
 * most, the others on the rest, each kind the never tried first, then the longest since tried (`triedAt` — a reading that
 * did nothing still goes to the back); none tried within `FRESH_MS` (`BUSY_FRESH_MS` for a busy one), none failed within
 * `FAIL_WAIT_MS`, none counted to the cup's end (`end`: the season's, or its close).
 */
export function dueOf(all: readonly Line[], now: number, count = BATCH, end = Number.POSITIVE_INFINITY): string[] {
  const due = all
    .filter(({ kept }) => isDue(kept, now, end))
    .sort((a, b) => (a.kept?.triedAt ?? -1) - (b.kept?.triedAt ?? -1) || (a.address < b.address ? -1 : 1));
  const busy = due.filter((l) => l.kept?.busy);
  const quiet = due.filter((l) => !l.kept?.busy);
  // Busy wallets first, but on half the places at most: the others always have theirs, and take the rest when there are
  // fewer busy ones.
  const halfBusy = busy.slice(0, Math.ceil(count / 2));
  const quietTaken = quiet.slice(0, count - halfBusy.length);
  const more = busy.slice(halfBusy.length, halfBusy.length + count - halfBusy.length - quietTaken.length);
  // Read in the order they were last tried, busy or not: neither kind always comes first to a minute's weight.
  const order = (l: Line) => l.kept?.triedAt ?? -1;
  return [...halfBusy, ...quietTaken, ...more].sort((a, b) => order(a) - order(b) || (a.address < b.address ? -1 : 1)).map(({ address }) => address);
}

export type TurnNote = Readonly<{ took: boolean; read: number; failed: number; spent: boolean }>;

/** One turn of reading, at most one a minute however many ask: up to `BATCH` wallets, none started past the turn's start budget. */
export async function turnOf(deps: ReadDeps): Promise<TurnNote> {
  const began = deps.now();
  const token = await deps.store.lock('turn', TURN_MS);
  if (!token) return { took: false, read: 0, failed: 0, spent: false };
  const all = await deps.store.all();
  const byAddress = new Map(all.map((l) => [l.address, l]));
  // Read up to the season's end, or up to its close for good: never past it.
  const closedAt = await deps.store.season.closed();
  const end = Math.min(seasonOf(deps.setup.from).end, closedAt ?? Number.POSITIVE_INFINITY);
  let read = 0;
  let failed = 0;
  let spent = false;
  const due = dueOf(all, deps.now(), BATCH, end);
  if (due.length === 0) return { took: true, read: 0, failed: 0, spent: false };
  // Without the partners' joins the terms of a wallet are not known: nothing is counted on a guess.
  const named = await deps.named().catch(() => null);
  if (!named) return { took: true, read: 0, failed: 0, spent: false };
  // Busy wallets keep to half the window only while quiet ones wait in this turn; alone, they may take it all.
  const quietWait = due.some((a) => !byAddress.get(a)?.kept?.busy);
  let halfOut = false;
  for (const address of due) {
    if (deps.now() - began >= TURN_START_MS) break;
    const line = byAddress.get(address);
    if (!line) continue;
    // Their half spent: the other busy ones wait for the next turn rather than spend weight on a page they cannot prove.
    const half = quietWait && Boolean(line.kept?.busy);
    if (half && halfOut) continue;
    const terms = termsOf(deps.setup, line.joined, named(address), line.kept?.terms ?? null);
    const timed: ReadDeps = { ...deps, deadline: Math.min(deps.deadline ?? Number.POSITIVE_INFINITY, began + TURN_CALLS_MS), half, closedAt };
    const lock = await deps.store.lock(`w:${address}`, LOCK_MS);
    if (!lock) continue;
    try {
      await readWallet(address, timed, terms, countFromOf(deps.setup, line.joined));
      read += 1;
    } catch (error) {
      // A busy wallet out of its half: the others go on. Out of the turn's time: the turn ends. Out of the whole window:
      // the next wallet may need less — a quiet one's page reserves far less than a full one's.
      if (error instanceof HalfSpent) {
        halfOut = true;
        continue;
      }
      if (error instanceof TimeSpent) return { took: true, read, failed, spent: true };
      if (error instanceof Spent) {
        spent = true;
        continue;
      }
      const kept = (await deps.store.wallet(address)) ?? freshKept(address, countFromOf(deps.setup, line.joined), terms);
      await deps.store.keep(address, { ...kept, failAt: deps.now(), triedAt: deps.now() });
      failed += 1;
    } finally {
      await deps.store.unlock(`w:${address}`, lock);
    }
  }
  return { took: true, read, failed, spent };
}
