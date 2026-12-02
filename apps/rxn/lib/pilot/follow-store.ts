import { create } from 'zustand';
import { marketRefusal } from '../../engine/allow.ts';
import type { Cloid } from '../../engine/actions.ts';
import { copyableLive, type SignedCopyable } from '../../engine/copyable.ts';
import { signedCopyableProblem } from '../../engine/copyable-sign.ts';
import { COPY_SEQ_MAX, copyOperation, copyRisk, followProblem, isCopyCloid, type FollowParams } from '../../engine/follow.ts';
import { intentAction, readOrderStatus, type IntentSpec } from '../../engine/intent.ts';
import { launchProblem, revokedKey, type SignedMandate } from '../../engine/mandate.ts';
import { signedMandateProblem } from '../../engine/mandate-sign.ts';
import { HYPERLIQUID_BASE_TAKER_RATE } from '../../engine/market.ts';
import { type OpenOrderLite, type Unclosed } from '../../engine/pilot.ts';
import { copiesCloseAll } from './follow-close.ts';
import { pilotSignProblem, type PilotGate } from '../../engine/pilot-sign.ts';
import { agentFillOf } from '../agents/fills.ts';
import { leaderCapitalOf } from '../follow/window.ts';
import { useMarket } from '../market/store.ts';
import { FOLLOW, HL, NETWORK, PILOT } from '../network.ts';
import { readDexAccount, readOpenOrders } from '../trading/account.ts';
import { builderStanding, useTrading } from '../trading/store.ts';
import { builderRides } from '../trading/tools/tools.ts';
import { info, tradeInfo } from '../trading/venue.ts';
import { parseBook } from '../book/book.ts';
import {
  endFollow,
  followAlive,
  followAnswered,
  followBook,
  followGate,
  followMoneyRead,
  followRefused,
  followTick,
  leaderFillOf,
  listedAnswer,
  mergeFollow,
  moneyDue,
  MONEY_BACK_MS,
  newFollow,
  orphanGate,
  orphanStops,
  parseFollow,
  booksToAsk,
  bookTold,
  stopsToAsk,
  type FollowEnd,
  type FollowGateRead,
  type FollowLegAnswer,
  type FollowMarket,
  type FollowRun,
  type FollowSend,
  type FollowView,
  type StopTold,
} from './follow.ts';
import { actionCloids, actionOids } from './gate.ts';
import { factsOf, holdTop, leverageOf, liteOf, setCopyHooks, usePilot, type CopySent } from './store.ts';
import { bookCleared } from '../../engine/book-close.ts';
import { withBookLock } from '../trading/book-lock.ts';

/**
 * «Follow» on the person's computer, behind its own build flag (`RXN_FOLLOW`) and the autopilot's (`RXN_PILOT`):
 * the page that drives the person's copies (`follow.ts`) — only where the autopilot drives, only in the RXN desktop app.
 *
 * - **One executor, one signer.** A copy runs only while this page's autopilot holds the account's runs (`store.ts`,
 *   `driving`), and its every action goes through the autopilot's own gated engine and lanes (`copySend`): an opening on
 *   the entries' lane, a close and a stop off on the exits'. The signer reads the copy's own gate (`followGate`) — its
 *   markets, its own count and its own stops, every position to its stop, its signed rate — for any action carrying a
 *   copy's cloid (`setCopyHooks`, registered only with `RXN_FOLLOW` and `RXN_PILOT`: without them the autopilot signs as
 *   it did before this module existed).
 * - **What it reads, every 5 s**: the leader's new fills (`userFillsByTime` from the copy's cursor — the earliest fill
 *   still waiting) and their account (`clearinghouseState`: their capital and positions), the person's positions and
 *   open orders; the person's fills and funding for the copy's money every 30 s — and at once after an answer or the
 *   account's own word moved its count (`moneyDue`), from a minute behind the last fill read — and with it, **Hyperliquid's
 *   word on each of the copy's stops in doubt** (`orderStatus` by its oid, or by its cloid with no oid known: filled,
 *   cancelled, cancelled by Hyperliquid when another order closed the position it reduced); whether the leader's
 *   «Copyable» is still listed every 5 minutes, and half a minute after an ask RXN's list did not answer — **no answer is
 *   never a yes** (`listedAnswer`): until the list says so, nothing opens; every minute each market's leverage.
 * - **Started** with the person's signed mandate and the leader's signed «Copyable», each checked again here; the markets
 *   on the bots' list now, none holding a position or an order of the person's; isolated at the copy's leverage on each
 *   before anything opens.
 * - **«Stop all»** of the autopilot stops every copy here too; **«Stop all and close»** closes each copy's own coins by
 *   its own count — never the person's own on the same market (`closeAll`); «Panic» and a key replaced end them.
 * - **A copy that ended keeps its looks** while it holds anything by its own count or its stops still rest: its stops
 *   follow its count down to nothing, and its card cannot be removed before that.
 * - **A copy this page does not hold** — removed here, or run from another computer: its stops on a market the account
 *   holds nothing on are taken off (`orphanStops`), under a gate that only lets a way out go (`orphanGate`).
 * - **Kept in this browser or app** (`rxn.pilot.follow.v1`), only by the page that drives.
 */

export type FollowLaunch = Readonly<{ name: string | null; params: FollowParams; mandate: SignedMandate; copyable: SignedCopyable }>;
export type FollowStartAnswer = Readonly<{ ok: true; runId: string } | { ok: false; code: string; words: string }>;

type State = {
  owner: string | null;
  runs: readonly FollowRun[];
  follow(owner: string | null): void;
  start(launch: FollowLaunch): Promise<FollowStartAnswer>;
  stop(runId: string): void;
  dismiss(runId: string): void;
};

/** Under the autopilot's own keys (`rxn.pilot.*`, the Cookie Policy): the copies are the autopilot's runs. */
const STORE = 'rxn.pilot.follow.v1';
const TICK_MS = 5_000;
const MONEY_MS = 30_000;
const LISTED_MS = 5 * 60_000;
/** After an ask RXN's list did not answer: asked again soon — until it answers nothing opens. */
const LISTED_AGAIN_MS = 30_000;
const LEVERAGE_MS = 60_000;
/** With no copy alive, how often the account is still read for stops of a copy this page does not hold. */
const ORPHAN_MS = 60_000;

type Kept = Record<string, Record<string, FollowRun>>;
function readKept(): Kept {
  try {
    const all = JSON.parse(window.localStorage.getItem(STORE) ?? '{}') as Kept;
    return all && typeof all === 'object' ? all : {};
  } catch {
    return {};
  }
}
function remembered(owner: string): readonly FollowRun[] {
  const mine = readKept()[owner];
  return mine && typeof mine === 'object' ? Object.values(mine).map(parseFollow).filter((r): r is FollowRun => r !== null) : [];
}

const leverages = new Map<string, number | null>();
const leverageAt = new Map<string, number>();
const moneyAt = new Map<string, number>();
const listed = new Map<string, { at: number; listed: boolean | null }>();
/** The markets a copy is setting its leverage on: that action is the copy's. */
const leveraging = new Map<number, string>();
/** What the account holds and rests on each market of a copy — and of any order carrying a copy's mark — as last read. */
let held = new Map<string, { coins: number; orders: OpenOrderLite[] }>();
/** Hyperliquid's list of the account's open orders as last read; null — not read yet. */
let lastOrders: readonly OpenOrderLite[] | null = null;
/**
 * The account's position on each market as last read, moved by every fill this page's answers told since: what a stop the
 * copy places now stands on (`followAnswered`'s `venue`). Null — not read.
 */
let accountNow: Map<string, number> | null = null;
let lookedAt = 0;
let timer: ReturnType<typeof setInterval> | null = null;
let ticking = false;
/** The look of the copies on its way now, if any: «Stop all and close» waits for it (`copiesCloseAll`). */
let looking: Promise<void> | null = null;
/** How long «Stop all and close» waits for a look already on its way: its reads and sends each give up well before. */
const LOOK_WAIT_MS = 30_000;
/** The orders the last look read; null — that read failed. */
let lookedOrders: readonly OpenOrderLite[] | null = null;
/**
 * Markets where a close of a copy's on the book was asked off or sent after the last look read `lookedOrders`:
 * that list no longer says what rests there, so «Stop all and close» sends nothing at the market on them (`stale`).
 */
let lookedOff = new Set<string>();

/** The fee of a copy's exit, and of its every order: Hyperliquid's taker rate for the account and the copy's own rate. */
const exitRateOf = (run: Pick<FollowRun, 'params'>) => (useTrading.getState().profile?.takerRate ?? HYPERLIQUID_BASE_TAKER_RATE) + run.params.rateTenths / 100_000;
const marketOf = (coin: string) => useTrading.getState().markets?.find((m) => m.coin === coin) ?? null;
const markOf = (coin: string) => useMarket.getState().ctx[coin]?.markPx ?? null;
const midOf = (coin: string) => useMarket.getState().ctx[coin]?.midPx ?? marketOf(coin)?.mid ?? null;

/**
 * Whether the leader's «Copyable» is still on RXN's list: asked every 5 minutes. An ask the list did not answer — 429, 503,
 * a failed fetch — is `null`, never the last answer kept: nothing opens on a yes that was not read now (`listedAnswer`).
 */
async function listedOf(leader: string): Promise<boolean | null> {
  const kept = listed.get(leader);
  if (kept && Date.now() - kept.at < (kept.listed === null ? LISTED_AGAIN_MS : LISTED_MS)) return kept.listed;
  let answer: boolean | null = null;
  try {
    const res = await fetch(`/api/follow?leader=${leader}`, { cache: 'no-store' });
    answer = listedAnswer(res.status, res.ok ? await res.json() : null);
  } catch {
    answer = null;
  }
  listed.set(leader, { at: Date.now(), listed: answer });
  return answer;
}

/** Each leader's account mode, read once an hour: whether their spot and perps are one money. */
const leaderModes = new Map<string, { at: number; mode: unknown }>();
const MODE_MS = 60 * 60_000;

/**
 * The leader's account now: their capital — perps and USDC in spot, as the engine sums them (`leaderCapitalOf`) — and
 * their positions (`clearinghouseState`); null — not read. Spot not read: no capital, nothing opens.
 */
async function leaderAccount(leader: string): Promise<Readonly<{ capital: number | null; positions: ReadonlyMap<string, number> }> | null> {
  const kept = leaderModes.get(leader);
  const fresh = kept !== undefined && Date.now() - kept.at < MODE_MS;
  const [state, spot, mode] = await Promise.all([
    info({ type: 'clearinghouseState', user: leader }).catch(() => null),
    info({ type: 'spotClearinghouseState', user: leader }).catch(() => null),
    fresh ? kept.mode : info({ type: 'userAbstraction', user: leader }).catch(() => null),
  ]);
  if (!fresh && typeof mode === 'string') leaderModes.set(leader, { at: Date.now(), mode });
  const body = state as { assetPositions?: readonly { position?: { coin?: unknown; szi?: unknown } }[] } | null;
  if (!body || typeof body !== 'object') return null;
  const positions = new Map<string, number>();
  for (const p of body.assetPositions ?? []) if (typeof p.position?.coin === 'string' && Number.isFinite(Number(p.position.szi))) positions.set(p.position.coin, Number(p.position.szi));
  return { capital: leaderCapitalOf(state, spot, mode), positions };
}

/**
 * Hyperliquid's word on each of a copy's stops in doubt (`orderStatus`, by its oid — or by its cloid with no oid known):
 * the order it knows, its status and what is left of it. A stop it never heard of, or an ask not answered, says nothing:
 * the account's word decides (`followMoneyRead`).
 */
async function stopsTold(owner: string, run: FollowRun): Promise<readonly StopTold[]> {
  return toldOf(owner, stopsToAsk(run));
}

/** Hyperliquid's word on orders by their oid or cloid (`orderStatus`): one not answered, or never heard of, says nothing. */
async function toldOf(owner: string, ids: readonly (number | string)[]): Promise<readonly StopTold[]> {
  const asked = await Promise.all(ids.map((id) => info({ type: 'orderStatus', user: owner, oid: id }).then(readOrderStatus).catch(() => undefined)));
  return asked.flatMap((o) => (o ? [{ oid: o.oid, cloid: o.cloid, status: o.status, size: o.size, origSize: o.originalSize }] : []));
}

/** Hyperliquid's word on the copy's closes gone from the book, by their cloid (`bookTold`): never heard of — that word itself, nothing filled. */
async function booksTold(owner: string, cloids: readonly string[]): Promise<readonly StopTold[]> {
  const asked = await Promise.all(cloids.map((cloid) => info({ type: 'orderStatus', user: owner, oid: cloid }).then(readOrderStatus).catch(() => undefined).then((said) => bookTold(cloid, said))));
  return asked.filter((o): o is StopTold => o !== null);
}

export const useFollow = create<State>((set, get) => {
  const find = (runId: string) => get().runs.find((r) => r.runId === runId) ?? null;
  const remember = () => {
    const owner = get().owner;
    if (!owner || !usePilot.getState().driving) return;
    try {
      const all = readKept();
      const mine: Record<string, FollowRun> = {};
      /* An ended copy is kept a week — and for as long as it holds anything or its stops rest: never let go with a position. */
      for (const r of get().runs) if (followAlive(r, lastOrders) || Date.now() - (r.endedAt ?? 0) < 7 * 86_400_000) mine[r.runId] = r;
      if (Object.keys(mine).length) all[owner] = mine;
      else delete all[owner];
      window.localStorage.setItem(STORE, JSON.stringify(all));
    } catch {
      /* Kept for this visit only. */
    }
  };
  const put = (run: FollowRun) => {
    const merged = mergeFollow(find(run.runId), run);
    set({ runs: [...get().runs.filter((r) => r.runId !== merged.runId), merged] });
    remember();
  };
  const halt = (runId: string, why: FollowEnd) => {
    const run = find(runId);
    if (run && run.status !== 'stopped') put(endFollow(run, why, Date.now()));
  };

  const gateRead = (run: FollowRun): FollowGateRead => {
    const pilot = usePilot.getState();
    const trading = useTrading.getState();
    const revoked = new Set<string>();
    for (const r of get().runs) if (r.status === 'stopped') revoked.add(revokedKey(r.mandate.account, r.runId));
    return {
      now: Date.now(),
      host: pilot.host,
      network: NETWORK,
      agent: trading.agent?.address ?? null,
      open: Boolean(FOLLOW && PILOT && pilot.driving && trading.config?.open && trading.busy !== 'panic' && !pilot.stopping),
      builder: trading.config?.builder ?? null,
      markets: run.markets.map((m) => ({ asset: m.asset, coin: m.coin, facts: factsOf(m.coin), szDecimals: m.szDecimals })),
      mark: markOf,
      exitRate: exitRateOf(run),
      held,
      leverage: (coin) => leverages.get(coin) ?? null,
      revoked,
    };
  };
  /**
   * The gate of an action of a copy: one carrying its cloid, a cancel of its own stop by Hyperliquid's id, its markets'
   * leverage at its start. A copy's mark of a run this page does not hold — a way out only (`orphanGate`). `undefined` —
   * not a copy's at all.
   */
  const gateOf = (action: unknown): PilotGate | null | undefined => {
    for (const cloid of actionCloids(action)) {
      if (!isCopyCloid(cloid)) continue;
      const run = get().runs.find((r) => isCopyCloid(cloid, r.runId));
      if (run) return followGate(run, gateRead(run), action);
      const pilot = usePilot.getState();
      const trading = useTrading.getState();
      const markets = [...held.keys()].flatMap((coin) => {
        const m = marketOf(coin);
        return m ? [{ asset: m.asset, coin, facts: null, szDecimals: m.szDecimals }] : [];
      });
      return orphanGate({ now: Date.now(), host: pilot.host, agent: trading.agent?.address ?? null, builder: trading.config?.builder ?? null, held, mark: markOf, markets });
    }
    const oids = actionOids(action);
    if (oids.size > 0) {
      for (const run of get().runs) {
        const gate = followGate(run, gateRead(run), action);
        if (gate && [...oids].every((oid) => gate.ownOids.has(oid))) return gate;
      }
    }
    const a = action as { type?: unknown; asset?: unknown } | null;
    const runId = a?.type === 'updateLeverage' && typeof a.asset === 'number' ? leveraging.get(a.asset) : undefined;
    const run = runId ? find(runId) : null;
    return run ? followGate(run, gateRead(run), action) : undefined;
  };

  const builderOf = (run: FollowRun) => {
    const standing = builderStanding(useTrading.getState().config, useTrading.getState().profile);
    return standing && builderRides(standing) ? { address: standing.address, tenthsBps: run.params.rateTenths } : null;
  };
  const specOf = (run: FollowRun, send: FollowSend, market: FollowMarket): IntentSpec => {
    if (send.kind === 'cancel' && send.oids?.length) return { kind: 'cancel', by: 'oid', cancels: send.oids.map((oid) => ({ asset: market.asset, coin: market.coin, oid })) };
    if (send.kind === 'cancel') return { kind: 'cancel', by: 'cloid', cancels: send.cloids.map((cloid) => ({ asset: market.asset, coin: market.coin, cloid: cloid as Cloid })) };
    const orders = send.place.orders.map((o) => ({ asset: market.asset, coin: market.coin, szDecimals: market.szDecimals, isBuy: o.isBuy, price: o.price, size: o.size, reduceOnly: o.reduceOnly, kind: o.kind }));
    return { kind: 'place', orders, grouping: send.place.grouping, builder: builderOf(run) };
  };

  /** A send of a copy: checked by the signer's rules first, then through the autopilot's gated engine, answered. What came of it — or null: nothing went. */
  const sendOne = async (runId: string, send: FollowSend): Promise<CopySent> => {
    let run = find(runId);
    const opens = send.kind === 'place' && send.opens;
    if (!run || (opens && run.status !== 'running')) return null;
    const market = run.markets.find((m) => m.coin === send.coin);
    if (!market) return null;
    /* A close on the book asked off or sent: the list read before it no longer says what rests on that market. */
    if ((send.kind === 'cancel' && send.book) || (send.kind === 'place' && send.why === 'book')) lookedOff.add(send.coin);
    const spec = specOf(run, send, market);
    const id = (send.kind === 'place' ? send.op : copyOperation(run.agent, run.runId, COPY_SEQ_MAX)) as Cloid;
    const action = intentAction({ id, spec });
    const gate: PilotGate | null = followGate(run, gateRead(run), action);
    const refusal = gate ? pilotSignProblem(action, gate) : { layer: 'RUN' as const, code: 'NO_GATE', words: 'Nothing signs without the autopilot’s word.' };
    if (refusal) {
      put(followRefused(run, refusal, send, Date.now()));
      return { refused: refusal };
    }
    const sent = await usePilot.getState().copySend(spec, id, opens, run.mandate.maxLeverage);
    run = find(runId);
    if (!run) return sent;
    if (sent && 'refused' in sent) put(followRefused(run, sent.refused, send, Date.now()));
    else {
      const venue = accountNow ? (accountNow.get(send.coin) ?? 0) : null;
      put(followAnswered(run, send, sent?.legs ?? [], sent ? sent.detail : 'silent', Date.now(), markOf, venue));
      const leg = sent?.legs[0];
      if (accountNow && venue !== null && send.kind === 'place' && leg?.kind === 'filled' && typeof leg.size === 'number' && leg.size > 0) accountNow.set(send.coin, venue + (send.place.orders[0]!.isBuy ? leg.size : -leg.size));
      if (send.kind === 'place' && sent) await onBook(runId, send, sent.legs);
    }
    return sent;
  };

  /**
   * What a close of a copy left on the book did, by the close's operation id: what «Stop all and close» says of
   * it — its answer, or why none went (`none`: the band, the book not read, nothing left to close).
   */
  const booked = new Map<string, CopySent | Readonly<{ none: 'unread' | 'band' | 'held' | 'SEQ' | 'stuck' }>>();
  /**
   * A close of a copy's refused at the market for its oracle: the engine's plan for it (`followBook`) on the
   * book, the mark and the orders read now — a close of the copy's left on the book before off first; not taken off,
   * nothing new goes beside it. Each through the copy's own signer and lanes (`sendOne`). One move at a time on the
   * market in this page (`withBookLock`): a Close in the terminal, «Panic» or the autopilot's «Stop all and close» there
   * waits for it.
   */
  const onBook = async (runId: string, send: FollowSend, legs: readonly FollowLegAnswer[]): Promise<void> => {
    if (send.kind !== 'place' || send.opens || !(send.why === 'close' || send.why === 'loss' || send.why === 'stop_all') || !legs.some((leg) => leg.kind === 'error')) return;
    await withBookLock([send.coin], () => onBookHeld(runId, send, legs));
  };
  const onBookHeld = async (runId: string, send: Extract<FollowSend, { kind: 'place' }>, legs: readonly FollowLegAnswer[]): Promise<void> => {
    const owner = get().owner;
    const run = find(runId);
    if (!owner || !run) return;
    /* A way out's own reads: from the reserve kept for it, never the page's budget. */
    const [book, orders] = await Promise.all([
      tradeInfo({ type: 'l2Book', coin: send.coin }).then(parseBook, () => null),
      readOpenOrders(owner, '', undefined, 'trade').then((list) => list.map(liteOf), () => null),
    ]);
    const step = followBook(run, send, legs, { top: book ? { bid: book.bids[0]?.price ?? null, ask: book.asks[0]?.price ?? null } : null, mark: markOf(send.coin), orders }, Date.now());
    put(step.run);
    if (step.none) booked.set(send.op, { none: step.none });
    for (const s of step.sends) {
      const went = await sendOne(runId, s);
      /* Off the book only by Hyperliquid's word on each (`bookCleared`): an action it refused whole took nothing off. */
      if (s.kind === 'cancel' && !(went && 'state' in went && bookCleared(went))) {
        booked.set(send.op, { none: 'stuck' });
        return;
      }
      if (s.kind === 'place') booked.set(send.op, went);
    }
  };

  /** Hyperliquid's word for a look of a copy that reads nothing of the leader: the prices now, the account as last read. */
  const viewOf = (run: FollowRun, over: Partial<FollowView> = {}): FollowView => ({
    now: Date.now(),
    leaderFills: null,
    leaderCapitalUsd: null,
    leaderPositions: null,
    copyableListed: null,
    positions: null,
    orders: null,
    mid: midOf,
    mark: markOf,
    exitRate: exitRateOf(run),
    open: gateRead(run).open,
    ...over,
  });

  /**
   * One look at every copy of the account. `closing` — «Stop all and close» asks for it while the autopilot holds every
   * opening. The look on its way is kept (`looking`), so «Stop all and close» can wait for it.
   */
  const tick = async (closing = false): Promise<void> => {
    if (ticking || looking) return;
    const run = lookOnce(closing);
    looking = run;
    try {
      await run;
    } finally {
      if (looking === run) looking = null;
    }
  };
  const lookOnce = async (closing: boolean) => {
    if (ticking) return;
    const pilot = usePilot.getState();
    const owner = get().owner;
    if (!FOLLOW || !PILOT || !owner || !pilot.driving || pilot.host !== 'desktop' || (pilot.stopping && !closing)) return;
    /* No copy alive: the account is read once a minute, for what a copy this page no longer holds left behind. */
    if (!closing && !get().runs.some((r) => followAlive(r, lastOrders)) && Date.now() - lookedAt < ORPHAN_MS) return;
    ticking = true;
    try {
      lookedAt = Date.now();
      const trading = useTrading.getState();
      const [orders, account] = await Promise.all([readOpenOrders(owner, '', undefined, 'trade').catch(() => null), readDexAccount(owner, '', trading.profile?.mode ?? null, undefined, 'trade').catch(() => null)]);
      const lite = orders ? orders.map(liteOf) : null;
      const positions = account ? new Map(account.account.positions.map((p) => [p.coin, p.size])) : null;
      if (lite) lastOrders = lite;
      lookedOrders = lite;
      lookedOff = new Set();
      accountNow = positions ? new Map(positions) : null;
      /* What the signer is told the account holds: every market of a copy, and of any order carrying a copy's mark. */
      const coins = new Set([...get().runs.flatMap((r) => r.markets.map((m) => m.coin)), ...(lite ?? []).filter((o) => isCopyCloid(o.cloid)).map((o) => o.coin)]);
      held = new Map([...coins].map((coin) => [coin, { coins: positions?.get(coin) ?? 0, orders: (lite ?? []).filter((o) => o.coin === coin) }]));
      for (const { runId } of get().runs) {
        let run = find(runId);
        /* Ended, holding nothing, none of its stops resting: its looks are over. */
        if (!run || !followAlive(run, lite)) continue;
        if (run.status === 'running' && trading.agent?.address.toLowerCase() !== run.mandate.agent.toLowerCase()) halt(runId, 'KEY');
        else if (run.status === 'running' && trading.busy === 'panic') halt(runId, 'PANIC');
        run = find(runId);
        if (!run) continue;
        const running = run.status === 'running';
        for (const m of run.markets) holdTop(m.coin);
        const [fills, leader, listedNow] = running
          ? await Promise.all([info({ type: 'userFillsByTime', user: run.leader, startTime: Math.floor(run.cursor), aggregateByTime: false }).catch(() => null), leaderAccount(run.leader), listedOf(run.leader)])
          : [null, null, null];
        for (const m of running ? run.markets : []) {
          if (Date.now() - (leverageAt.get(m.coin) ?? 0) < LEVERAGE_MS) continue;
          const lev = leverageOf(await info({ type: 'activeAssetData', user: owner, coin: m.coin }).catch(() => null));
          if (lev !== undefined) leverages.set(m.coin, lev);
          leverageAt.set(m.coin, Date.now());
        }
        run = find(runId);
        if (!run) continue;
        const step = followTick(
          run,
          viewOf(run, {
            leaderFills: Array.isArray(fills) ? fills.map((raw) => leaderFillOf(raw as Record<string, unknown>)).filter((f): f is NonNullable<typeof f> => f !== null) : null,
            leaderCapitalUsd: leader?.capital ?? null,
            leaderPositions: leader?.positions ?? null,
            copyableListed: listedNow,
            positions,
            orders: lite,
          }),
        );
        put(step.run);
        for (const s of step.sends) await sendOne(runId, s);
        /* Its money, after its sends: every 30 s — and at once while a count moved and its fill is not read. */
        run = find(runId);
        if (run && (moneyDue(run) || Date.now() - (moneyAt.get(runId) ?? 0) > MONEY_MS)) {
          const readAt = Date.now();
          const [mine, paid, said, books] = await Promise.all([
            info({ type: 'userFillsByTime', user: owner, startTime: Math.floor(Math.max(run.startedAt, run.readTo.fills - MONEY_BACK_MS)), aggregateByTime: false }).catch(() => null),
            info({ type: 'userFunding', user: owner, startTime: Math.floor(run.readTo.funding) }).catch(() => null),
            stopsTold(owner, run),
            /* Its closes gone from the book: what each filled, by its cloid — its market waits until that is read. */
            booksTold(owner, booksToAsk(run)),
          ]);
          if (Array.isArray(mine) && Array.isArray(paid)) {
            moneyAt.set(runId, Date.now());
            const money = {
              fills: mine.flatMap((raw) => {
                const f = agentFillOf(owner, raw as Record<string, unknown>);
                return f && f.side ? [{ time: f.at, coin: f.coin, side: f.side, price: f.px, size: f.sz, fee: (f.feeMicro - f.builderFeeMicro) / 1e6, builderFee: f.builderFeeMicro / 1e6, cloid: f.cloid, oid: f.oid ?? null, key: `${String((raw as { hash?: unknown }).hash ?? '')}:${String((raw as { tid?: unknown }).tid ?? f.at)}` }] : [];
              }),
              funding: paid.flatMap((raw) => {
                const d = (raw as { time?: unknown; delta?: { type?: unknown; coin?: unknown; usdc?: unknown } }) ?? {};
                return d.delta?.type === 'funding' && typeof d.delta.coin === 'string' && Number.isFinite(Number(d.delta.usdc)) ? [{ time: Number(d.time), coin: d.delta.coin, usdc: Number(d.delta.usdc), key: `${d.delta.coin}:${String(d.time)}` }] : [];
              }),
              stops: said,
              books,
            };
            const now = find(runId);
            if (now) put(followMoneyRead(now, money, positions, markOf, readAt));
          }
        }
      }
      /* Stops of a copy this page does not hold, on markets that hold nothing: off — left, they would sell what the person opens by hand. */
      if (lite && positions) {
        const byCoin = new Map<string, OpenOrderLite[]>();
        for (const o of orphanStops(lite, positions, get().runs.map((r) => r.runId))) byCoin.set(o.coin, [...(byCoin.get(o.coin) ?? []), o]);
        for (const [coin, left] of byCoin) {
          const m = marketOf(coin);
          if (m) await usePilot.getState().copySend({ kind: 'cancel', by: 'cloid', cancels: left.map((o) => ({ asset: m.asset, coin, cloid: o.cloid as Cloid })) }, left[0]!.cloid as Cloid, false, 1);
        }
      }
    } finally {
      ticking = false;
    }
  };

  /**
   * «Stop all and close» for the copies (`copiesCloseAll`): the look already on its way first — a copy's limit going on
   * the book in it is known before anything is drawn up — then a look with Hyperliquid's list read fresh, and each copy
   * closes what it holds by its own count, with its own order; a close of its own resting on the book stays and is said.
   */
  const lookDone = async () => {
    const now = looking;
    if (now) await Promise.race([now, new Promise<void>((resolve) => setTimeout(resolve, LOOK_WAIT_MS))]);
  };
  const closeAll = (): Promise<Readonly<{ asked: number; closed: number; unclosed: readonly Unclosed[] }>> =>
    copiesCloseAll({
      idle: lookDone,
      look: async () => {
        /* A look that began meanwhile ends first: this one reads the list afresh. */
        await lookDone();
        lookedOrders = null;
        await tick(true);
        return lookedOrders;
      },
      runIds: () => get().runs.map((r) => r.runId),
      find,
      put,
      view: (run, orders) => viewOf(run, { orders, stale: new Set(lookedOff) }),
      send: (runId, s) => sendOne(runId, s),
      booked: (op) => {
        const book = booked.get(op);
        booked.delete(op);
        return book;
      },
    });
  /** Whether a reduce-only limit is a close of a copy this page holds, left on the book: «Stop all» leaves it — it is that copy's way out. */
  const ownsBook = (cloid: string | null) => get().runs.some((r) => isCopyCloid(cloid, r.runId));
  /* Only a build that names «Follow» and the autopilot hands the autopilot's signer anything: without them it signs as before. */
  if (FOLLOW && PILOT) setCopyHooks({ gate: gateOf, closeAll, ownsBook });

  /* «Stop all» of the autopilot stops the copies too; the account the autopilot follows is the copies' account. */
  usePilot.subscribe((pilot, before) => {
    if (pilot.stopping && !before.stopping) for (const r of get().runs) halt(r.runId, 'STOP_ALL');
    if (pilot.owner !== get().owner) get().follow(pilot.owner);
  });

  return {
    owner: null,
    runs: [],

    follow(owner) {
      const next = owner?.toLowerCase() ?? null;
      if (get().owner === next) return;
      set({ owner: next, runs: next ? remembered(next) : [] });
      if (!next || !FOLLOW || !PILOT) return;
      timer ??= setInterval(() => void tick(), TICK_MS);
    },

    async start(launch) {
      const no = (code: string, words: string): FollowStartAnswer => ({ ok: false, code, words });
      const pilot = usePilot.getState();
      const trading = useTrading.getState();
      const owner = get().owner ?? pilot.owner;
      const agent = trading.agent;
      const { params, mandate, copyable } = launch;
      if (!FOLLOW || !PILOT || !HL.trading) return no('SWITCH', 'Follow is off in this build.');
      if (!owner || !agent) return no('KEY', 'Turn trading on first: the RXN key signs the copy’s orders.');
      if (!pilot.driving || pilot.host !== 'desktop') return no('HOST', 'A copy runs in the RXN desktop app, where the autopilot drives your runs.');
      if (mandate.account.toLowerCase() !== owner || mandate.agent.toLowerCase() !== agent.address.toLowerCase()) return no('KEY', 'The mandate names another account or key: sign it again.');
      const signed = await signedMandateProblem(mandate);
      if (signed) return no(signed.code, signed.words);
      const own = followProblem(params, mandate);
      if (own) return no(own.code, own.words);
      const leaderWord = await signedCopyableProblem(copyable);
      if (leaderWord) return no(leaderWord.code, leaderWord.words);
      if (copyable.leader !== params.leader || copyable.agent !== params.agent || copyableLive(copyable, Date.now()) !== null) return no('NOT_COPYABLE', 'This leader does not let others copy them now.');
      const markets: FollowMarket[] = [];
      for (const coin of mandate.markets) {
        const m = marketOf(coin);
        if (!m) return no('MARKET', `${coin} is not read yet.`);
        holdTop(coin);
        const facts = factsOf(coin);
        const off = facts ? marketRefusal(facts) : 'UNREAD';
        if (off) return no(off, `${coin} is off the bots’ list now (${off}).`);
        markets.push({ coin, asset: m.asset, szDecimals: m.szDecimals });
      }
      const [orders, account] = await Promise.all([readOpenOrders(owner, '', undefined, 'trade').catch(() => null), readDexAccount(owner, '', trading.profile?.mode ?? null, undefined, 'trade').catch(() => null)]);
      if (!orders || !account) return no('READ', 'Hyperliquid did not answer: try again in a moment.');
      const personOnMarket = account.account.positions.some((p) => mandate.markets.includes(p.coin) && p.size !== 0) || orders.some((o) => mandate.markets.includes(o.coin));
      const runs = [...pilot.runs.filter((r) => r.status !== 'stopped'), ...get().runs.filter((r) => r.status !== 'stopped')].map((r) => ({ mandate: r.mandate }));
      const problem = launchProblem(mandate, { risk: copyRisk(mandate, params), runs, revoked: new Set(), accountValueUsd: account.account.accountValue, now: Date.now(), personOnMarket, on: { network: NETWORK, agent: agent.address, chainId: mandate.chainId } });
      if (problem) return no(problem.code, problem.words);
      const run = newFollow({ name: launch.name, params, mandate, copyable, markets, host: pilot.host, now: Date.now() });
      put(run);
      /* Isolated, at the copy's leverage, on each of its markets: a position can lose no more than its margin. */
      for (const m of markets) {
        leveraging.set(m.asset, run.runId);
        const sent = await pilot.copySend({ kind: 'leverage', asset: m.asset, coin: m.coin, isCross: false, leverage: mandate.maxLeverage }, copyOperation(run.agent, run.runId, COPY_SEQ_MAX) as Cloid, true, mandate.maxLeverage);
        leveraging.delete(m.asset);
        if (!sent || 'refused' in sent || sent.state !== 'confirmed') {
          halt(run.runId, 'REFUSED');
          return no('LEVERAGE', `Hyperliquid did not set the leverage on ${m.coin}: the copy did not start.`);
        }
        leverages.set(m.coin, mandate.maxLeverage);
        leverageAt.set(m.coin, Date.now());
      }
      return { ok: true, runId: run.runId };
    },

    stop(runId) {
      halt(runId, 'HAND');
    },

    dismiss(runId) {
      /* Not while it holds anything or its stops rest: a copy let go then would leave them with no one to take them off. */
      set({ runs: get().runs.filter((r) => !(r.runId === runId && r.status === 'stopped' && !followAlive(r, lastOrders))) });
      remember();
    },
  };
});
