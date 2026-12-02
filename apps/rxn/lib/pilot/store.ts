import { create } from 'zustand';
import { marketRefusal } from '../../engine/allow.ts';
import type { Cloid } from '../../engine/actions.ts';
import { candlesOf, FRAME_MS } from '../../engine/backtest.ts';
import { botTenths } from '../../engine/bot-rates.ts';
import type { DcaParams } from '../../engine/bots/dca.ts';
import { trendWarmup, type TrendParams } from '../../engine/bots/trend.ts';
import { parseAgents, type PerpOrder } from '../../engine/info.ts';
import { dexOfCoin } from '../../engine/dexes.ts';
import { COPY_TAG } from '../../engine/follow.ts';
import { IntentEngine, intentAction, type IntentOrder, type IntentSpec, type LegOutcome } from '../../engine/intent.ts';
import { launchProblem, revokedKey, type LaunchRisk, type MandateProblem, type SignedMandate } from '../../engine/mandate.ts';
import { signedMandateProblem } from '../../engine/mandate-sign.ts';
import { HYPERLIQUID_BASE_TAKER_RATE } from '../../engine/market.ts';
import { bookDepthUsd, botRates, closeAsked, closeOrders, closeOutcome, hostProblem, leftStops, PILOT_TAG, runOfCloid, stopAllKept, stopAllPlan, taggedWith, tpslOf, type OpenOrderLite, type PilotHost, type PilotOrder, type Unclosed } from '../../engine/pilot.ts';
import { PilotRefused, pilotSignProblem, type PilotGate, type PilotRefusal } from '../../engine/pilot-sign.ts';
import { askOwnAlgosStop } from '../bots-where.ts';
import { chartFeed } from '../chart/feed.ts';
import { openInterestUsd } from '../market/hyperliquid.ts';
import { useMarket } from '../market/store.ts';
import { hlFetchTick } from '../market/info.ts';
import { DAY_LIMIT, HL, NETWORK, PILOT, VENUE_RULES } from '../network.ts';
import { botEngine } from './bot-engine.ts';
import { ALGO_PASSIVE_TENTHS } from '../trading/algo/fee.ts';
import { GRID_TAG } from '../trading/algo/grid.ts';
import { isRateLimited } from '../trading/algo/budget.ts';
import { readDexAccount, readOpenOrders } from '../trading/account.ts';
import { approveKey, KEY_CHANGED_STORE } from '../trading/approvals.ts';
import { venueIo } from '../trading/io.ts';
import type { StoredAgent } from '../trading/key.ts';
import { accessOf, builderStanding, useTrading } from '../trading/store.ts';
import { builderRides, ORDER_TENTHS } from '../trading/tools/tools.ts';
import { createDay, heldKey, type Day } from '../trading/tools/day.ts';
import { dayLimitFor } from '../trading/day-limit-kept.ts';
import { problemWords } from '../trading/words.ts';
import { info, tradeInfo } from '../trading/venue.ts';
import { parseBook } from '../book/book.ts';
import { bookStop } from './book-stop.ts';
import { cancelUntilGone as cancelsUntilGone, STOP_PAUSE_MS } from './cancel-until-gone.ts';
import type { Eip1193 } from '../wallet/providers.ts';
import { actionCloids, actionOids, runGate, type GateRead } from './gate.ts';
import { claimExecutor, desktopPilotOf, hostOf, type Executor } from './lease.ts';
import { answeredRun, endRun, lined, mergeRun, moneyFrom, moneyMore, moneyRead, newRun, openingCloids, parseRun, pilotTick, refusedRun, restingRead, runBusy, runLive, runSettling, runStopsOf, sentRun, SETTLE_BUSY_MS, startSends, stopsLeft, stopsOffSends, type LegAnswer, type MoneyAnswer, type PilotBot, type PilotEnd, type PilotRun, type PilotSend, type PilotView } from './runner.ts';

/**
 * The autopilot on the person's computer, behind its own build flag (`RXN_PILOT`, off by default;
 * `lib/network.ts`): the page that drives the person's runs — DCA and Trend (`runner.ts`) — on Hyperliquid, and «Stop all».
 *
 * - **One executor.** The page claims the account's runs (`lease.ts`): a Web Lock, and in the desktop app the shell's
 *   lease. A page that does not hold them shows them and can stop them, and takes over when the driving one closes.
 * - **Its own signer.** The runs' orders go through an intent engine of their own whose signing call is the engine's
 *   gate (`engine/pilot-sign.ts`), built for each signature from what was read last (`gate.ts`) and the run the action
 *   names by its cloids. The same check runs before each send, so a refusal is a clean line in the journal; the one in
 *   the signing call is the one that holds.
 * - **Two lanes.** Entries go one at a time; a way out — a stop for a bare fill, a close, «Stop», «Stop all» — has a lane
 *   of its own and never waits behind an entry.
 * - **A stop is final.** A run stopped while a step of it awaited Hyperliquid stays stopped (`mergeRun`), and from that
 *   moment its mandate reads as revoked to the signer.
 * - **What it reads**, whether the window is in front or not: the account's open orders and position on Hyperliquid's own
 *   perps every 3 s while something of a run is on its way, every 20 s otherwise — a run on hold or paused for the day
 *   opens nothing and waits at the calm pace (`runBusy`); each run's fills, funding and the market's leverage every 15 s
 *   while an entry is on its way, every 45 s otherwise, and at once after its position changed — nothing opens until they
 *   are read. A refused or failed read waits 5 s, then longer, up to a minute.
 * - **A run's money is read to its end.** A run that ended is not let go with its last fills unread: the close of «Stop
 *   all and close» fills after the run's end, a stop it left may fire days later. Its fills and funding are read until its
 *   market holds nothing (`runner.ts`, `endedMoney`) — every few seconds right after its end, seldom while it still holds
 *   something — and then it is settled: the card shows what it realised, and nothing of its market is read for it again.
 *   Every read goes on from the last row Hyperliquid gave (`moneyRead`), never again from the run's start: the venue cuts
 *   each answer at 2 000 fills, oldest first, and an account with a long history would never show the newest. A cut
 *   answer is read on at the next step, and nothing opens meanwhile.
 * - **No stop left behind.** A run that ended with nothing held has its stops taken off — by their cloid, or by the price
 *   it set where Hyperliquid kept none — through the same signer, which lets a stop go only while nothing is held: left,
 *   they would sell a position the person opens there by hand. Ended runs whose stops still rest are read every minute
 *   until they are gone; «Stop», «Stop all» and a new run do the same at once.
 * - **A key replaced elsewhere** ends the runs here: the account's approved keys are read every minute, the window in front
 *   or not, and a mandate whose key is no longer among them opens nothing more.
 * - **«Stop all»** works from Hyperliquid's list, not from what this page remembers: the steps wait; every order of a bot
 *   that could open is cancelled by its cloid (the live grid's too), read again and cancelled again until two reads a
 *   moment apart find none; the bots' reduce-only stops stay while their positions do; its second step closes the bots'
 *   positions, their markets read off the exchange; then a bot's stop on a market that holds nothing is taken off.
 *   A close is «closed» only when Hyperliquid filled all of it: an order it refused — too far from its oracle, no match in
 *   the book — or a market not read leaves the position open, and the answer names each one and why (`unclosed`).
 *   Where this page runs no bot, the person may also replace the RXN key by their wallet: the key on the other device
 *   stops signing, and its runs end there.
 * - **Kept in this browser or app** (`rxn.pilot.v1`), only by the page that drives.
 */

export type PilotLaunch = Readonly<{ bot: PilotBot; coin: string; params: DcaParams | TrendParams; mandate: SignedMandate; leverage: number; risk: LaunchRisk | null }>;
export type PilotStartAnswer = Readonly<{ ok: true; runId: string } | { ok: false; code: string; words: string }>;
/**
 * `asked` — the positions «…and close» was asked to close; `unclosed` — those still open, each with why (`engine/pilot.ts`,
 * `closeOutcome`). `books` — «Stop all» without the close only: the copies' closes left resting on the book —
 * reduce-only limits, each a copy's way out, kept there until they fill; absent — none (with the close, each such market
 * is in `unclosed` as `ON_BOOK`).
 */
export type StopAllAnswer = Readonly<{ ok: boolean; cancelled: number; kept: number; closed: number; asked: number; unclosed: readonly Unclosed[]; grids: number; rounds: number; left: number; detail: string | null; books?: number }>;
export type KeyAnswer = Readonly<{ ok: boolean; reason: string | null }>;

type State = {
  owner: string | null;
  runs: readonly PilotRun[];
  /** This page drives the account's runs: it holds the one executor. */
  driving: boolean;
  host: PilotHost;
  /** «Stop all» on its way, and what it last did. */
  stopping: boolean;
  lastStop: StopAllAnswer | null;
  /** What each market holds on Hyperliquid, as this page last read the account; null — not read here (a page that does not drive). */
  holds: Readonly<Record<string, number>> | null;
  /** The RXN key being replaced by the wallet, and how it went. */
  replacing: boolean;
  lastKey: KeyAnswer | null;
  follow(owner: string | null): void;
  start(launch: PilotLaunch): Promise<PilotStartAnswer>;
  stop(runId: string): Promise<void>;
  /**
   * `alsoClose` — with `close`, markets to close beside those Hyperliquid's list names: the grids this page stopped itself
   * just before (`desktop-wire.ts` `stopEverything`), whose lines that list no longer holds.
   */
  stopAll(close: boolean, alsoClose?: readonly string[]): Promise<StopAllAnswer>;
  /** Replace the RXN key by the wallet: the key on every other device stops signing, and the bots there end. */
  replaceKey(provider: Eip1193): Promise<KeyAnswer>;
  dismiss(runId: string): void;
  /**
   * A copy's send («Follow», `follow-store.ts`): through this page's gated engine — the copy's own gate — on the
   * entries' lane when it opens (the day limit asked as every opening asks it), on the exits' otherwise. While «Stop all»
   * runs nothing opens; what only reduces still goes.
   */
  copySend(spec: IntentSpec, id: Cloid, opens: boolean, leverage: number): Promise<CopySent>;
};

const STORE = 'rxn.pilot.v1';
const TICK_MS = 3_000;
/** The account read while something of a run is on its way, and otherwise. */
const READ_BUSY_MS = 3_000;
const READ_CALM_MS = 20_000;
/** Only ended runs' stops left to watch: once a minute. */
const READ_WATCH_MS = 60_000;
/** A run's fills, funding and leverage (`userFillsByTime` and the rest, weight 20 and more): often while an entry is on its way, seldom otherwise. */
const MONEY_BUSY_MS = 15_000;
const MONEY_CALM_MS = 45_000;
/** An ended run not settled yet: its market flat — its last fills are due, read again this soon; still held — its stop or the person closes it some day. */
const MONEY_SETTLE_MS = 4_000;
const MONEY_ENDED_MS = 5 * 60_000;
/** The account's approved keys read again (`extraAgents`, weight 20): a key replaced on another device ends the runs here. */
const AGENTS_EVERY_MS = 60_000;
const CANDLES_AGAIN_MS = 20_000;
/** A failed or refused read waits this long, doubling each time, up to a minute. */
const BACKOFF_FIRST_MS = 5_000;
const BACKOFF_MAX_MS = 60_000;
/* «Stop all» reads and cancels again until no bot order that could open is left: `cancel-until-gone.ts`. */

type Kept = Record<string, Record<string, PilotRun>>;

function readKept(): Kept {
  try {
    const all = JSON.parse(window.localStorage.getItem(STORE) ?? '{}') as Kept;
    return all && typeof all === 'object' ? all : {};
  } catch {
    return {};
  }
}

function remembered(owner: string): readonly PilotRun[] {
  const mine = readKept()[owner];
  if (!mine || typeof mine !== 'object') return [];
  return Object.values(mine)
    .map(parseRun)
    .filter((r): r is PilotRun => r !== null);
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let executor: Executor | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let ticking = false;
let followed: string | null = null;
let readAt = 0;
let backoffUntil = 0;
let backoffMs = 0;
let agentsAt = 0;
/** Ended runs' stops are looked for once after the page takes the runs, whatever was read before. */
let sweepOnce = true;
let clearing = false;
const moneyAt = new Map<string, number>();
/** When an ended run's market was first read holding nothing: its last fills are due — read often for a moment (a close pressed again, its stop firing days later). */
const flatAt = new Map<string, number>();
const flatFresh = (runId: string) => Date.now() - (flatAt.get(runId) ?? 0) < SETTLE_BUSY_MS;
const candles = new Map<string, { bars: ReturnType<typeof candlesOf>; at: number; loading: boolean }>();
const tops = new Map<string, { bid: number | null; ask: number | null; depth: number | null; release: () => void }>();
/** What each market holds and its open orders, as last read from Hyperliquid. */
const held = new Map<string, { coins: number; orders: readonly OpenOrderLite[] }>();
/** Each run market's isolated leverage on Hyperliquid; null — not isolated. */
const leverages = new Map<string, number | null>();
/** Runs whose position changed and whose fills are not read since: nothing of theirs opens. */
const stale = new Set<string>();
/** Runs stopped on this device: their mandates read as revoked to the signer from that moment. */
const revoked = new Set<string>();
/** Markets a bot's order was last seen on in Hyperliquid's list — the live grid's too. */
const botCoins = new Set<string>();
const channel: BroadcastChannel | null = typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('rxn.pilot') : null;

const failedRead = () => {
  backoffMs = Math.min(BACKOFF_MAX_MS, backoffMs ? backoffMs * 2 : BACKOFF_FIRST_MS);
  backoffUntil = Date.now() + backoffMs;
};
const goodRead = () => {
  backoffMs = 0;
  backoffUntil = 0;
};

/** Each market's top and depth from the page's one socket, held while a run trades it. */
export function holdTop(coin: string): void {
  if (tops.has(coin)) return;
  const entry = { bid: null as number | null, ask: null as number | null, depth: null as number | null, release: () => {} };
  tops.set(coin, entry);
  entry.release = chartFeed().holdBook(coin, 'full', (view) => {
    entry.bid = view.top?.bid?.price ?? view.book.bids[0]?.price ?? null;
    entry.ask = view.top?.ask?.price ?? view.book.asks[0]?.price ?? null;
    entry.depth = bookDepthUsd(view.book.bids, view.book.asks);
  });
}
function letTops(keep: ReadonlySet<string>): void {
  for (const [coin, entry] of tops) {
    if (keep.has(coin)) continue;
    entry.release();
    tops.delete(coin);
  }
}

/** A trend's closed candles of its frame, read again once a new one should have closed. */
function closedBars(p: TrendParams, now: number): ReturnType<typeof candlesOf> | null {
  const frame = FRAME_MS[p.frame];
  const key = `${p.coin}:${p.frame}`;
  const kept = candles.get(key);
  const due = !kept || (Math.floor(now / frame) > Math.floor(kept.at / frame) && now - kept.at > CANDLES_AGAIN_MS);
  if (due && !kept?.loading) {
    candles.set(key, { bars: kept?.bars ?? [], at: kept?.at ?? 0, loading: true });
    const startTime = now - (trendWarmup(p) + 4) * frame;
    info({ type: 'candleSnapshot', req: { coin: p.coin, interval: p.frame, startTime, endTime: now } })
      .then((body) => candles.set(key, { bars: candlesOf(body) ?? kept?.bars ?? [], at: Date.now(), loading: false }))
      .catch(() => {
        candles.set(key, { bars: kept?.bars ?? [], at: Date.now(), loading: false });
        failedRead();
      });
  }
  const bars = candles.get(key)?.bars ?? [];
  return bars.length ? bars.filter((b) => b.t + frame <= now) : null;
}

export const liteOf = (o: PerpOrder): OpenOrderLite => ({ coin: o.coin, oid: o.oid, cloid: o.cloid?.toLowerCase() ?? null, side: o.side, size: o.size, filled: Math.max(0, o.originalSize - o.size), reduceOnly: o.reduceOnly, trigger: o.type !== 'limit' && o.type !== 'market', triggerPx: o.triggerPrice, tpsl: tpslOf(o.type) });

/** The facts the signer reads of a market now: the day from the market data, the depth from the book. */
export function factsOf(coin: string) {
  const ctx = useMarket.getState().ctx[coin];
  const depth = tops.get(coin)?.depth ?? null;
  if (!ctx || depth === null) return null;
  return { coin, openInterestUsd: openInterestUsd(ctx), dayVolumeUsd: ctx.dayNtlVlm, depthUsd: depth };
}

/** The bot's fees for this account (`engine/pilot.ts`, `botRates`): the exit's is the taker's. */
export function rates() {
  const profile = useTrading.getState().profile;
  return botRates({ venueMaker: profile?.makerRate ?? 0.00015, venueTaker: profile?.takerRate ?? HYPERLIQUID_BASE_TAKER_RATE, makerTenths: ALGO_PASSIVE_TENTHS, takerTenths: ORDER_TENTHS });
}

/** The account's fills and funding as Hyperliquid gave them, every market's, in the shape the run reads (`runner.ts`, `moneyRead`). */
function moneyAnswer(
  fills: readonly Readonly<{ coin: string; time: number; side: 'buy' | 'sell'; size: number; closedPnl: number; fee: number; builderFee: number; orderId: number; tradeId: number }>[],
  funding: readonly Readonly<{ coin: string; time: number; usdc: number }>[],
): MoneyAnswer {
  return {
    fills: fills.map((f) => ({ coin: f.coin, time: f.time, side: f.side, size: f.size, closedPnl: f.closedPnl, fee: f.fee, builderFee: f.builderFee, key: `${f.orderId}:${f.tradeId}` })),
    funding: funding.map((f) => ({ coin: f.coin, time: f.time, usdc: f.usdc, key: `${f.time}` })),
  };
}

/** A market's leverage as Hyperliquid has it for the account (`activeAssetData`): isolated, its value — or null; undefined — not read. */
export function leverageOf(body: unknown): number | null | undefined {
  const leverage = (body as { leverage?: { type?: unknown; value?: unknown } } | null)?.leverage;
  if (!leverage || typeof leverage !== 'object') return undefined;
  return leverage.type === 'isolated' && typeof leverage.value === 'number' && leverage.value >= 1 ? leverage.value : null;
}

/**
 * What the copies hand the autopilot («Follow», `follow-store.ts`) — registered only in a build that names
 * `RXN_FOLLOW`, so without it this page signs and closes exactly as it did before:
 *
 * - `gate` — an action of a copy (its cloid, a stop of its own by Hyperliquid's id, its markets' leverage at its start) is
 *   signed under the copy's own gate (`follow.ts`, `followGate`), through this very engine and its lanes; an action
 *   carrying the mark of a copy this page does not hold — under a gate that only lets a way out go (`orphanGate`);
 *   `undefined` — not a copy's: a bot's, as ever.
 * - `closeAll` — «Stop all and close» for the copies: each closes **its own coins**, by its own count, with its own
 *   orders — never the whole of a market the person also trades by hand — and takes its stops off after.
 * - `ownsBook` — whether a reduce-only limit is a close of a copy this page holds, left on the book after Hyperliquid
 *   refused its close at the market: «Stop all» leaves it on the book — it is that copy's way out.
 */
export type CopyHooks = Readonly<{
  gate(action: unknown): PilotGate | null | undefined;
  closeAll(): Promise<Readonly<{ asked: number; closed: number; unclosed: readonly Unclosed[] }>>;
  ownsBook(cloid: string | null): boolean;
}>;
let copyHooks: CopyHooks | null = null;
export function setCopyHooks(hooks: CopyHooks | null): void {
  copyHooks = hooks;
}
/** What a copy's send came to: Hyperliquid's answer, the signer's refusal — or null, nothing went (no key, not driving, no answer). */
export type CopySent = Readonly<{ state: string; legs: readonly LegAnswer[]; detail: string | null }> | Readonly<{ refused: PilotRefusal }> | null;

export const usePilot = create<State>((set, get) => {
  /** The account's runs, kept by the page that drives them. */
  const remember = () => {
    const owner = get().owner;
    if (!owner || !get().driving) return;
    try {
      const all = readKept();
      const mine: Record<string, PilotRun> = {};
      for (const r of get().runs) if (r.status !== 'stopped' || Date.now() - (r.endedAt ?? 0) < 7 * 86_400_000) mine[r.runId] = r;
      if (Object.keys(mine).length) all[owner] = mine;
      else delete all[owner];
      window.localStorage.setItem(STORE, JSON.stringify(all));
    } catch {
      /* Kept for this visit only. */
    }
  };
  const find = (runId: string) => get().runs.find((r) => r.runId === runId) ?? null;
  /** A run written back: never alive again once stopped meanwhile; a stopped one is revoked to the signer at once. */
  const put = (run: PilotRun) => {
    const merged = mergeRun(find(run.runId), run);
    if (merged.status === 'stopped') revoked.add(revokedKey(merged.mandate.account, merged.runId));
    set({ runs: get().runs.map((r) => (r.runId === merged.runId ? merged : r)) });
    remember();
  };
  /** Stop a run here and now, before anything awaits: the signer refuses its entries from this line on. */
  const halt = (runId: string, why: PilotEnd) => {
    const run = find(runId);
    if (!run || run.status === 'stopped') return;
    revoked.add(revokedKey(run.mandate.account, run.runId));
    put(endRun(run, why, Date.now()));
  };

  // ---------- The signer ----------

  let engine: Readonly<{ address: string; engine: IntentEngine }> | null = null;
  const marketOf = (coin: string) => useTrading.getState().markets?.find((m) => m.coin === coin) ?? null;
  const gateRead = (): GateRead => {
    const config = useTrading.getState().config;
    const coins = new Set([...get().runs.map((r) => r.coin), ...botCoins]);
    return {
      now: Date.now(),
      host: get().host,
      network: NETWORK,
      agent: useTrading.getState().agent?.address ?? null,
      open: Boolean(PILOT && executor && get().driving && config?.open && useTrading.getState().busy !== 'panic' && !get().stopping),
      builder: config?.builder ?? null,
      markets: [...coins].flatMap((coin) => {
        const m = marketOf(coin);
        return m ? [{ asset: m.asset, coin, facts: factsOf(coin), growth: m.growth === true, szDecimals: m.szDecimals }] : [];
      }),
      mark: (coin) => useMarket.getState().ctx[coin]?.markPx ?? null,
      exitRate: rates().taker,
      held,
      leverage: (coin) => leverages.get(coin) ?? null,
      stale,
      revoked,
      tags: [PILOT_TAG, GRID_TAG],
    };
  };
  /** The run an action belongs to: by its cloids; by Hyperliquid's ids of its stops (a stop leg whose cloid was not kept); or — a leverage — by its market. */
  const runOfAction = (action: unknown): PilotRun | null => {
    for (const cloid of actionCloids(action)) {
      const runId = runOfCloid(cloid);
      const run = runId ? find(runId) : null;
      if (run) return run;
    }
    const oids = actionOids(action);
    if (oids.size > 0) {
      const run = get().runs.find((r) => (typeof r.stopOid === 'number' && oids.has(r.stopOid)) || runStopsOf(r, held.get(r.coin)?.orders ?? []).some((o) => oids.has(o.oid)));
      if (run) return run;
    }
    const a = action as { type?: unknown; asset?: unknown } | null;
    const asset = a?.type === 'updateLeverage' && typeof a.asset === 'number' ? a.asset : null;
    return asset === null ? null : (get().runs.find((r) => r.asset === asset && r.status !== 'stopped') ?? null);
  };
  /** The gate as it stands at the moment of the signature. */
  const gateNow = (action: unknown): PilotGate | null => {
    const copy = copyHooks?.gate(action);
    return copy !== undefined ? copy : runGate(runOfAction(action), gateRead(), actionCloids(action));
  };
  const engineFor = (agent: StoredAgent): IntentEngine => {
    if (engine?.address === agent.address) return engine.engine;
    const io = venueIo(agent);
    /* Hyperliquid's own rules on every order a bot sends: only where the build names them. */
    const made = botEngine(io, gateNow, VENUE_RULES, (body, signal) => info(body, signal, hlFetchTick));
    engine = { address: agent.address, engine: made };
    return made;
  };
  /** Two lanes: entries one at a time; ways out on their own, never behind an entry. */
  const lane = () => {
    let queue: Promise<unknown> = Promise.resolve();
    return <T,>(fn: () => Promise<T>): Promise<T> => {
      const next = queue.then(fn, fn);
      queue = next.catch(() => undefined);
      return next;
    };
  };
  const entryLane = lane();
  const exitLane = lane();

  /* RXN's rate on a bot's order is the engine's (`botTenths`) — the very one its signer holds the action's builder fee to. */
  const builderFor = (taker: boolean, growth: boolean) => {
    const standing = builderStanding(useTrading.getState().config, useTrading.getState().profile);
    if (!standing || !builderRides(standing)) return null;
    return { address: standing.address, tenthsBps: botTenths(taker ? 'ioc' : 'alo', growth) };
  };
  const intentOrder = (coin: string, o: PilotOrder): IntentOrder | null => {
    const m = marketOf(coin);
    return m ? { asset: m.asset, coin, szDecimals: m.szDecimals, isBuy: o.isBuy, price: o.price, size: o.size, reduceOnly: o.reduceOnly, kind: o.kind } : null;
  };
  const specOf = (run: PilotRun, send: PilotSend): IntentSpec | null => {
    const m = marketOf(run.coin);
    if (!m) return null;
    if (send.kind === 'cancel') return { kind: 'cancel', by: 'cloid', cancels: send.cloids.map((cloid) => ({ asset: m.asset, coin: run.coin, cloid: cloid as Cloid })) };
    if (send.kind === 'cancelOid') return { kind: 'cancel', by: 'oid', cancels: send.oids.map((oid) => ({ asset: m.asset, coin: run.coin, oid })) };
    if (send.kind === 'modify') {
      const order = intentOrder(run.coin, send.order);
      /* By its cloid it keeps it; by Hyperliquid's id (its cloid not kept) it carries none. */
      const keep = typeof send.target === 'string' ? (send.target as Cloid) : null;
      return order ? { kind: 'modify', target: typeof send.target === 'number' ? send.target : (send.target as Cloid), order, keepCloid: keep } : null;
    }
    const orders = send.place.orders.map((o) => intentOrder(run.coin, o));
    if (orders.some((o) => !o)) return null;
    const first = send.place.orders[0]!.kind;
    const rests = 'limit' in first && first.limit.tif === 'Alo';
    /* A stop alone carries no builder: it is the bot's guard, not a trade of its own. */
    const guard = send.place.orders.every((o) => 'trigger' in o.kind);
    return { kind: 'place', orders: orders as IntentOrder[], grouping: send.place.grouping, builder: guard ? null : builderFor(!rests, m.growth === true) };
  };
  const legsOf = (legs: readonly LegOutcome[]): readonly LegAnswer[] =>
    legs.map((l) => (l.kind === 'filled' ? { kind: 'filled', size: l.size, averagePrice: l.averagePrice } : l.kind === 'error' ? { kind: 'error', detail: l.detail } : l.kind === 'resting' ? { kind: 'resting', oid: l.oid } : { kind: l.kind }));

  /**
   * The account's day limit, the same the ticket's orders and an agent's ask (`lib/trading/tools/day.ts`): the day
   * of the account the page trades, read from Hyperliquid, the limit kept on this device. One reader per account: the
   * page's own trade tools keep it — their look at the dexes and their read of the day serve the autopilot too, never a
   * second look beside them. Without them (no key on this page — then nothing is sent) a day of its own, told only what
   * the autopilot reads.
   */
  let days: Readonly<{ owner: string; day: Day }> | null = null;
  const dayOf = (owner: string): Day => {
    const page = useTrading.getState();
    const shared = page.owner === owner ? page.tools()?.day : undefined;
    if (shared) return shared;
    if (days?.owner !== owner) days = { owner, day: createDay({ info: (body) => info(body), user: () => owner, now: () => Date.now(), limit: () => (DAY_LIMIT ? dayLimitFor(owner) : null) }) };
    return days.day;
  };

  /**
   * An order of the autopilot's own filled — an entry, an exit, «Stop all» — on the dexes of its orders: the day limit
   * reads its new fills before the next order that opens, and those dexes' positions as last seen no longer stand.
   */
  const filledOwn = (owner: string | null, spec: IntentSpec, intent: Readonly<{ legs: readonly Readonly<{ kind: string }>[] }>): void => {
    if (DAY_LIMIT && owner && intent.legs.some((leg) => leg.kind === 'filled')) dayOf(owner).filled(spec.kind === 'place' ? [...new Set(spec.orders.map((o) => dexOfCoin(o.coin)))] : []);
  };

  /** A send of a run: checked by the signer's own rules first, written down, sent through the gated engine, answered. */
  const send = (runId: string, what: PilotSend): Promise<void> => {
    const opens = what.kind === 'place' && what.opens;
    return (opens ? entryLane : exitLane)(async () => {
      const agent = useTrading.getState().agent;
      let run = find(runId);
      if (!agent || !run || (opens && run.status !== 'running')) return;
      /* The account's day limit: an entry asks it as every order that opens does; reached, the run opens nothing
         and says why in its journal — its stops, its exits and «Stop all» never ask it. */
      const owner = useTrading.getState().owner;
      if (opens && DAY_LIMIT && owner && what.kind === 'place') {
        const valueUsd = what.place.orders.filter((o) => !o.reduceOnly).reduce((sum, o) => sum + Number(o.price) * Number(o.size), 0);
        const limited = await dayOf(owner).problems({ opens: true, valueUsd, leverage: run.leverage });
        run = find(runId);
        if (!run || run.status !== 'running') return;
        if (limited.length > 0) return put(refusedRun(run, { layer: 'RUN', code: limited[0]!, words: problemWords(limited[0]!) }, Date.now(), what));
      }
      const spec = specOf(run, what);
      if (!spec) return put(lined(run, Date.now(), 'not_placed', { detail: 'market' }));
      const id = (what.kind === 'place' ? what.op : `0x${PILOT_TAG}${run.runId.slice(2)}ffffff00`) as Cloid;
      const action = intentAction({ id, spec });
      const gate = runGate(run, gateRead(), actionCloids(action));
      const refusal: PilotRefusal | null = gate ? pilotSignProblem(action, gate) : { layer: 'RUN', code: 'NO_GATE', words: 'Nothing signs without the autopilot’s word.' };
      /* Refused before it went: a line, and what the run wrote of it as on its way let go. */
      if (refusal) return put(refusedRun(run, refusal, Date.now(), what));
      run = sentRun(run, what, Date.now());
      put(run);
      try {
        const m = marketOf(run.coin);
        const coin = run.coin;
        const intent = await engineFor(agent).run(spec, { midOf: (c) => (c === coin ? (useMarket.getState().ctx[c]?.midPx ?? m?.mid ?? null) : null), builderApproved: useTrading.getState().profile?.builderApproved ?? null }, undefined, what.kind === 'place' ? id : undefined);
        filledOwn(owner, spec, intent);
        if (isRateLimited(intent.detail)) failedRead();
        const now = find(runId);
        if (now) put(answeredRun(now, what, legsOf(intent.legs), intent.state === 'rejected' || intent.state === 'expired' ? (intent.detail ?? intent.state) : null, Date.now()));
      } catch (error) {
        const now = find(runId);
        if (now) put(error instanceof PilotRefused ? refusedRun(now, error.refusal, Date.now(), what) : answeredRun(now, what, [], 'silent', Date.now()));
      }
    });
  };

  /** A way out of no run («Stop all», «Stop»): on the exits' lane, through the same gate — and what Hyperliquid said of it; null — nothing went, or no answer. */
  const wayOutSaid = (spec: IntentSpec, id?: Cloid): Promise<Readonly<{ state: string; legs: readonly LegOutcome[]; detail: string | null }> | null> =>
    exitLane(async () => {
      const agent = useTrading.getState().agent;
      if (!agent) return null;
      try {
        const intent = await engineFor(agent).run(spec, { midOf: () => null, builderApproved: useTrading.getState().profile?.builderApproved ?? null }, undefined, id);
        filledOwn(useTrading.getState().owner, spec, intent);
        return { state: intent.state, legs: intent.legs, detail: intent.detail };
      } catch {
        return null;
      }
    });
  const wayOut = async (spec: IntentSpec): Promise<boolean> => (await wayOutSaid(spec))?.state === 'confirmed';
  /** The account as just read: what each market holds, for the cards of ended runs. */
  const seen = (positions: readonly Readonly<{ coin: string; size: number }>[]) => {
    const next = Object.fromEntries(positions.filter((p) => p.size !== 0).map((p) => [p.coin, p.size]));
    const now = get().holds;
    if (now && Object.keys(now).length === Object.keys(next).length && Object.entries(next).every(([coin, size]) => now[coin] === size)) return;
    set({ holds: next });
  };
  const cancelCloids = async (orders: readonly OpenOrderLite[]): Promise<number> => {
    let done = 0;
    const byCoin = new Map<string, OpenOrderLite[]>();
    for (const o of orders) byCoin.set(o.coin, [...(byCoin.get(o.coin) ?? []), o]);
    for (const [coin, list] of byCoin) {
      const m = marketOf(coin);
      if (!m) continue;
      for (let i = 0; i < list.length; i += 20) {
        const part = list.slice(i, i + 20);
        if (await wayOut({ kind: 'cancel', by: 'cloid', cancels: part.map((o) => ({ asset: m.asset, coin, cloid: o.cloid as Cloid })) })) done += part.length;
      }
    }
    return done;
  };
  /** Read Hyperliquid's list and cancel what matches, again and again until nothing of it is left (`cancel-until-gone.ts`). */
  const cancelUntilGone = (owner: string, pick: (orders: readonly OpenOrderLite[]) => readonly OpenOrderLite[], seen?: (orders: readonly OpenOrderLite[]) => void) =>
    cancelsUntilGone({ read: () => readOpenOrders(owner, '', undefined, 'trade').then((orders) => orders.map(liteOf)), cancel: cancelCloids, pause: (ms) => pause(ms).then(() => undefined) }, pick, seen);

  /**
   * The bots' stops left on markets that hold nothing, from one read of Hyperliquid: the runs ended here — by their cloid,
   * or by the price they set where Hyperliquid kept no cloid — through their own run and its journal; another device's
   * runs, by their tag. A market where a run still lives keeps every stop but the ended runs' own tagged ones. Returns how
   * many went.
   */
  const clearLeft = async (lite: readonly OpenOrderLite[], positions: ReadonlyMap<string, number>): Promise<number> => {
    /* One at a time: the tick, «Stop», «Stop all» and a start may each ask; a stop is taken off once. */
    if (clearing) return 0;
    clearing = true;
    try {
      const runs = get().runs;
      const liveCoins = new Set(runs.filter((r) => r.status !== 'stopped').map((r) => r.coin));
      /* The signer's word on what each market holds and rests is this read — on every market no run of this page drives. */
      const coins = new Set([...lite.map((o) => o.coin), ...positions.keys(), ...held.keys(), ...runs.map((r) => r.coin)]);
      for (const coin of coins) if (!liveCoins.has(coin)) held.set(coin, { coins: positions.get(coin) ?? 0, orders: lite.filter((o) => o.coin === coin) });
      let gone = 0;
      for (const run of runs.filter((r) => r.status === 'stopped')) {
        const left = stopsLeft(run, lite, positions.get(run.coin) ?? 0, liveCoins.has(run.coin));
        if (left.length === 0) continue;
        for (const x of stopsOffSends(left)) await send(run.runId, x);
        gone += left.length;
      }
      const known = new Set(runs.map((r) => r.runId));
      const live = new Set(runs.filter((r) => r.status !== 'stopped').map((r) => r.runId));
      gone += await cancelCloids(leftStops(lite, positions, live).filter((o) => !known.has(runOfCloid(o.cloid) ?? '')));
      return gone;
    } finally {
      clearing = false;
    }
  };
  /** The same, read off Hyperliquid now: how many went, and the list as it was read — before they went; null — not read. */
  const sweepLeft = async (owner: string): Promise<Readonly<{ off: number; orders: readonly OpenOrderLite[] | null }>> => {
    const [orders, account] = await Promise.all([readOpenOrders(owner, '', undefined, 'trade').catch(() => null), readDexAccount(owner, '', useTrading.getState().profile?.mode ?? null, undefined, 'trade').catch(() => null)]);
    if (!orders || !account) return { off: 0, orders: null };
    seen(account.account.positions);
    const lite = orders.map(liteOf);
    return { off: await clearLeft(lite, new Map(account.account.positions.map((p) => [p.coin, p.size]))), orders: lite };
  };

  // ---------- The tick ----------

  const tick = async () => {
    const owner = get().owner;
    if (ticking || !owner || !executor || !get().driving || get().stopping) return;
    if (Date.now() < backoffUntil) return;
    const agent = useTrading.getState().agent;
    const live = get().runs.filter((r) => runLive(r) || r.status === 'stopping');
    const ids = live.map((r) => r.runId);
    letTops(new Set(live.map((r) => r.coin)));
    /* Ended runs whose stops the list last showed — and, once after the page took the runs, every ended run. */
    const watched = get().runs.filter((r) => r.status === 'stopped' && (sweepOnce || runStopsOf(r, held.get(r.coin)?.orders ?? []).length > 0));
    /* Ended runs whose money is not read whole: their last fills — a close after the end — are still to be counted. */
    const unsettled = get().runs.filter((r) => r.status === 'stopped' && !r.settledAt);
    if (!agent || (ids.length === 0 && watched.length === 0 && unsettled.length === 0)) return;
    /* Read often only while something of a run is on its way — or one just ended; otherwise every 20 s; only ended runs — every minute. */
    const busy = live.some((r) => runBusy(r, Date.now(), stale.has(r.runId)));
    const settling = unsettled.some((r) => runSettling(r, Date.now()) || flatFresh(r.runId));
    if (Date.now() - readAt < (busy || settling ? READ_BUSY_MS : ids.length > 0 ? READ_CALM_MS : READ_WATCH_MS)) return;
    ticking = true;
    try {
      readAt = Date.now();
      const [orders, account] = await Promise.all([readOpenOrders(owner, '', undefined, 'trade').catch(() => null), readDexAccount(owner, '', useTrading.getState().profile?.mode ?? null, undefined, 'trade').catch(() => null)]);
      if (!orders || !account) return failedRead();
      goodRead();
      seen(account.account.positions);
      const lite = orders.map(liteOf);
      for (const o of lite) if (taggedWith(o.cloid, [PILOT_TAG, GRID_TAG])) botCoins.add(o.coin);
      const tools = useTrading.getState().tools();
      /* The key may be replaced on another device by a new one of the same name — with this window in the back too. */
      let keyGone = false;
      if (Date.now() - agentsAt > AGENTS_EVERY_MS) {
        const approved = parseAgents(await info({ type: 'extraAgents', user: owner }).catch(() => null));
        if (approved) {
          agentsAt = Date.now();
          keyGone = !approved.some((a) => a.address === agent.address.toLowerCase());
        } else failedRead();
      }
      for (const runId of ids) {
        if (get().stopping) return;
        let run = find(runId);
        if (!run || run.status === 'stopped') continue;
        /* Its key replaced — here, or on another device by a new key of the same name: the mandate names the old one. */
        if (keyGone || agent.address.toLowerCase() !== run.mandate.agent.toLowerCase() || accessOf(useTrading.getState()) === 'replaced') {
          halt(runId, 'KEY');
          continue;
        }
        if (useTrading.getState().busy === 'panic') {
          halt(runId, 'PANIC');
          continue;
        }
        holdTop(run.coin);
        const coin = run.coin;
        const position = account.account.positions.find((p) => p.coin === coin)?.size ?? 0;
        const before = held.get(coin)?.coins;
        held.set(coin, { coins: position, orders: lite.filter((o) => o.coin === coin) });
        /* The position moved: nothing opens until the fills behind it are read. */
        if (before !== undefined && Math.abs(position - before) > 10 ** -run.szDecimals / 2) {
          stale.add(runId);
          moneyAt.set(runId, 0);
        }
        /* The account's positions as just read: one moved — a stop, the Guard, a liquidation — the day limit reads its day again. */
        if (DAY_LIMIT) dayOf(owner).observe('', heldKey(account.account));
        if (tools && Date.now() - (moneyAt.get(runId) ?? 0) > (runBusy(run, Date.now(), stale.has(runId)) ? MONEY_BUSY_MS : MONEY_CALM_MS)) {
          /* On from the last row seen — Hyperliquid cuts each answer at 2 000 fills, oldest first (`runner.ts`, `moneyRead`). */
          const from = moneyFrom(run);
          const [fills, funding, asset] = await Promise.all([tools.fillsSince(from.fills), tools.fundingSince(from.funding), info({ type: 'activeAssetData', user: owner, coin }).catch(() => null)]);
          const leverage = leverageOf(asset);
          if (leverage !== undefined) leverages.set(coin, leverage);
          run = find(runId);
          if (!run || run.status === 'stopped') continue;
          if (fills && funding) {
            const answer = moneyAnswer(fills, funding);
            const more = moneyMore(answer);
            /* A cut answer: read on at the next step — and nothing opens until the run's money is whole. */
            moneyAt.set(runId, more ? 0 : Date.now());
            put(moneyRead(run, answer, { position, now: Date.now() }));
            if (more) stale.add(runId);
            else stale.delete(runId);
          } else failedRead();
          run = find(runId);
          if (!run || run.status === 'stopped') continue;
        }
        const top = tops.get(coin);
        const ctx = useMarket.getState().ctx[coin];
        const view: PilotView = {
          now: Date.now(),
          mark: ctx?.markPx ?? null,
          bid: chartFeed().socketUp() ? (top?.bid ?? null) : null,
          ask: chartFeed().socketUp() ? (top?.ask ?? null) : null,
          position,
          orders: held.get(coin)!.orders,
          bars: run.bot === 'trend' ? closedBars(run.params as TrendParams, Date.now()) : null,
          equity: account.account.accountValue,
        };
        const step = pilotTick(run, view);
        put(step.run);
        const after = find(runId);
        if (after?.status === 'stopped') await cancelCloids(view.orders!.filter((o) => openingCloids(after, [o]).length > 0));
        if (step.ask && tools) {
          const order = await tools.orderByCloid(step.ask);
          const now = find(runId);
          if (now) put(restingRead(now, step.ask, order ? { status: order.status, originalSize: order.originalSize, size: order.size } : order, Date.now()));
        }
        for (const s of step.sends) {
          /* Stopped meanwhile: nothing that opens goes; a way out still does. */
          if (find(runId)?.status === 'stopped' && s.kind === 'place' && s.opens) continue;
          await send(runId, s);
        }
      }
      if (get().stopping) return;
      /* Ended runs' money, to the end: fills and funding until the market holds nothing, then settled (`endedMoney`). */
      for (const { runId } of tools ? unsettled : []) {
        if (get().stopping) return;
        const run = find(runId);
        if (!run || run.status !== 'stopped' || run.settledAt) continue;
        const coin = run.coin;
        const position = account.account.positions.find((p) => p.coin === coin)?.size ?? 0;
        const flat = Math.abs(position) < 10 ** -run.szDecimals / 2;
        /* Just gone flat — closed by a second press, by its stop, by hand: its last fills are read at once, then often for a moment. */
        if (!flat) flatAt.delete(runId);
        else if (!flatAt.has(runId)) {
          flatAt.set(runId, Date.now());
          moneyAt.set(runId, 0);
        }
        if (Date.now() - (moneyAt.get(runId) ?? 0) < (!flat ? MONEY_ENDED_MS : runSettling(run, Date.now()) || flatFresh(runId) ? MONEY_SETTLE_MS : MONEY_CALM_MS)) continue;
        /* On from the last row seen, not from its start: a run that holds for weeks on a busy account would never reach its close. */
        const from = moneyFrom(run);
        const [fills, funding] = await Promise.all([tools!.fillsSince(from.fills), tools!.fundingSince(from.funding)]);
        if (!fills || !funding) {
          failedRead();
          continue;
        }
        const answer = moneyAnswer(fills, funding);
        /* A cut answer: the rest at the next step. */
        moneyAt.set(runId, moneyMore(answer) ? 0 : Date.now());
        const ended = find(runId);
        if (!ended) continue;
        put(moneyRead(ended, answer, { position, now: Date.now() }));
      }
      if (get().stopping) return;
      /* Runs ended with nothing held: their stops off — left, they would sell what the person opens there by hand. */
      await clearLeft(lite, new Map(account.account.positions.map((p) => [p.coin, p.size])));
      sweepOnce = false;
    } finally {
      ticking = false;
    }
  };

  const drive = async (owner: string) => {
    executor?.release();
    executor = null;
    const host = hostOf(window);
    const claimed = await claimExecutor(owner, { locks: (navigator as { locks?: unknown }).locks as never, desktop: desktopPilotOf(window), host });
    if (followed !== owner) return claimed?.release();
    executor = claimed;
    set({ driving: claimed !== null, host, runs: remembered(owner) });
    if (!claimed) setTimeout(() => followed === owner && !get().driving && void drive(owner), 10_000);
  };

  channel?.addEventListener('message', (event: MessageEvent) => {
    const said = event.data as { owner?: unknown; kind?: unknown; runId?: unknown } | null;
    if (!said || said.owner !== get().owner || !get().driving) return;
    if (said.kind === 'stopAll') for (const r of get().runs) halt(r.runId, 'STOP_ALL');
    if (said.kind === 'stop' && typeof said.runId === 'string') halt(said.runId, 'HAND');
  });
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (event) => {
      if (event.key === STORE && get().owner && !get().driving) set({ runs: remembered(get().owner!) });
    });
  }

  return {
    owner: null,
    runs: [],
    driving: false,
    host: 'tab',
    stopping: false,
    lastStop: null,
    holds: null,
    replacing: false,
    lastKey: null,

    follow(owner) {
      const next = owner?.toLowerCase() ?? null;
      if (followed === next) return;
      followed = next;
      executor?.release();
      executor = null;
      engine = null;
      held.clear();
      sweepOnce = true;
      set({ owner: next, runs: next ? remembered(next) : [], driving: false, holds: null, host: typeof window === 'undefined' ? 'tab' : hostOf(window) });
      if (!next || !PILOT) return;
      void drive(next);
      timer ??= setInterval(() => void tick(), TICK_MS);
    },

    async start(launch) {
      const owner = get().owner;
      const agent = useTrading.getState().agent;
      const no = (code: string, words: string): PilotStartAnswer => ({ ok: false, code, words });
      if (!PILOT || !HL.trading) return no('SWITCH', 'The autopilot is off in this build.');
      if (!owner || !agent) return no('KEY', 'Turn trading on first: the RXN key signs the bot’s orders.');
      if (!get().driving || !executor) return no('EXECUTOR', 'Another tab or window drives your bots: start it there, or close that one.');
      if (hostProblem(launch.bot, get().host, [launch.coin])) return no('HOST', 'This bot or market needs the RXN desktop app.');
      if (launch.mandate.account.toLowerCase() !== owner || launch.mandate.agent.toLowerCase() !== agent.address.toLowerCase()) return no('KEY', 'The mandate names another account or key: sign it again.');
      const market = marketOf(launch.coin);
      if (!market) return no('MARKET', 'This market is not read yet.');
      holdTop(launch.coin);
      /* The market on the engine's list now: its facts read, never guessed. */
      const facts = factsOf(launch.coin);
      const off = facts ? marketRefusal(facts) : 'UNREAD';
      if (off) return no(off, `${launch.coin} is off the bots’ list now (${off}).`);
      const signed = await signedMandateProblem(launch.mandate);
      if (signed) return no(signed.code, signed.words);
      let [orders, account] = await Promise.all([readOpenOrders(owner, '', undefined, 'trade').catch(() => null), readDexAccount(owner, '', useTrading.getState().profile?.mode ?? null, undefined, 'trade').catch(() => null)]);
      if (!orders || !account) return no('READ', 'Hyperliquid did not answer: try again in a moment.');
      /* A bot's stops left on a market that holds nothing are no person's: off first, then the market read again. */
      if (await clearLeft(orders.map(liteOf), new Map(account.account.positions.map((p) => [p.coin, p.size])))) {
        orders = await readOpenOrders(owner, '', undefined, 'trade').catch(() => null);
        if (!orders) return no('READ', 'Hyperliquid did not answer: try again in a moment.');
      }
      const personOnMarket = account.account.positions.some((p) => p.coin === launch.coin && p.size !== 0) || orders.some((o) => o.coin === launch.coin);
      const runs = get().runs.filter((r) => r.status !== 'stopped').map((r) => ({ mandate: r.mandate }));
      const problem: MandateProblem | null = launchProblem(launch.mandate, { risk: launch.risk, runs, revoked, accountValueUsd: account.account.accountValue, now: Date.now(), personOnMarket, on: { network: NETWORK, agent: agent.address, chainId: launch.mandate.chainId } });
      if (problem) return no(problem.code, problem.words);
      held.set(launch.coin, { coins: 0, orders: [] });
      const run = newRun({ bot: launch.bot, coin: launch.coin, asset: market.asset, szDecimals: market.szDecimals, host: get().host, params: launch.params, mandate: launch.mandate, leverage: launch.leverage, now: Date.now() });
      set({ runs: [...get().runs.filter((r) => r.runId !== run.runId), run] });
      remember();
      /* Isolated, at the run's leverage: its position can lose no more than its margin. */
      const leverage = await entryLane(async () => {
        try {
          const intent = await engineFor(agent).run({ kind: 'leverage', asset: market.asset, coin: launch.coin, isCross: false, leverage: launch.leverage }, {});
          return intent.state === 'confirmed';
        } catch (error) {
          const now = find(run.runId);
          if (error instanceof PilotRefused && now) put(refusedRun(now, error.refusal, Date.now()));
          return false;
        }
      });
      if (!leverage) {
        halt(run.runId, 'REFUSED');
        return no('LEVERAGE', 'Hyperliquid did not set the leverage: the bot did not start.');
      }
      leverages.set(launch.coin, launch.leverage);
      const now = find(run.runId);
      if (!now || now.status === 'stopped') return no('STOPPED', 'Stopped before it began.');
      /* A DCA's one stop at its stop line on all it may ever hold, placed before its first buy. */
      const first = startSends(lined(now, Date.now(), 'leverage', { leverage: launch.leverage, margin: 'isolated' }));
      put(first.run);
      for (const s of first.sends) await send(run.runId, s);
      return { ok: true, runId: run.runId };
    },

    async stop(runId) {
      const run = find(runId);
      const owner = get().owner;
      if (!run || !owner) return;
      if (get().driving) halt(runId, 'HAND');
      else channel?.postMessage({ owner, kind: 'stop', runId });
      await cancelUntilGone(owner, (orders) => orders.filter((o) => openingCloids(run, [o]).length > 0));
      /* Nothing held on its market: its stops off too. */
      if (get().driving) await sweepLeft(owner);
    },

    async stopAll(close, alsoClose = []) {
      const owner = get().owner;
      if (!owner || get().stopping) return { ok: false, cancelled: 0, kept: 0, closed: 0, asked: 0, unclosed: [], grids: 0, rounds: 0, left: 0, detail: 'busy' };
      /* The steps wait from here; nothing of a run is sent after this line. */
      set({ stopping: true });
      try {
        const liveCoins = get().runs.filter((r) => r.status !== 'stopped').map((r) => r.coin);
        for (const r of get().runs) halt(r.runId, 'STOP_ALL');
        channel?.postMessage({ owner, kind: 'stopAll' });
        /* RXN's own TWAPs and trailing stops of the account: every tab of this browser that drives them stops them. */
        askOwnAlgosStop(owner);
        const gridCoins = new Set<string>();
        const stopCoins = new Set<string>();
        let kept = 0;
        /* The copies' closes left on the book, by the list read last: said when nothing is closed. */
        let books = 0;
        /*
         * Hyperliquid's own list, whatever this page remembers — the live grid's lines too: its tab sees them cancelled and
         * stops. A copy's close left on the book stays: it only reduces, and it is that copy's way out.
         */
        const onBook = (cloid: string | null) => copyHooks?.ownsBook(cloid) ?? false;
        const out = await cancelUntilGone(
          owner,
          (orders) => stopAllPlan(orders, [PILOT_TAG, GRID_TAG, COPY_TAG], onBook).cancel,
          (orders) => {
            const plan = stopAllPlan(orders, [PILOT_TAG, GRID_TAG, COPY_TAG], onBook);
            kept = plan.keep.length;
            books = plan.book.length;
            for (const o of orders) {
              if (taggedWith(o.cloid, [GRID_TAG])) gridCoins.add(o.coin);
              if (taggedWith(o.cloid, [PILOT_TAG])) botCoins.add(o.coin);
            }
            /* A copy's stops name no market to close whole: a copy closes its own coins, below — the person may hold the same market by hand. */
            for (const o of plan.keep) if (taggedWith(o.cloid, [PILOT_TAG])) stopCoins.add(o.coin);
          },
        );
        let closed = 0;
        let asked = 0;
        const unclosed: Unclosed[] = [];
        if (close) {
          /* The bots' markets from the exchange: those with a bot's stop resting, a grid's lines, a run live here — and the grids stopped just before. */
          const account = await readDexAccount(owner, '', useTrading.getState().profile?.mode ?? null, undefined, 'trade').catch(() => null);
          const coins = new Set([...liveCoins, ...gridCoins, ...stopCoins, ...alsoClose]);
          if (!account) {
            /* The account not read: no close went — every market of a bot may still hold its position, and the page says so. */
            asked = coins.size;
            for (const coin of coins) unclosed.push({ coin, why: 'UNREAD' });
          } else {
            seen(account.account.positions);
            const positions = account.account.positions.map((p) => ({ coin: p.coin, size: p.size, mark: useMarket.getState().ctx[p.coin]?.markPx ?? null, szDecimals: marketOf(p.coin)?.szDecimals ?? 0 }));
            const wanted = closeAsked(positions, coins);
            asked = wanted.length;
            const outs = closeOrders(positions, coins);
            for (const coin of wanted) {
              const o = outs.find((x) => x.coin === coin);
              const order = o ? intentOrder(coin, { isBuy: o.isBuy, price: o.price, size: o.size, reduceOnly: true, kind: { limit: { tif: 'Ioc' } } }) : null;
              /* No order could be drawn up — its mark or its market not read: still open, and said so. */
              if (!o || !order) {
                unclosed.push({ coin, why: 'UNREAD' });
                continue;
              }
              const builder = builderFor(true, marketOf(coin)?.growth === true);
              const said = await wayOutSaid({ kind: 'place', orders: [order], grouping: 'na', builder });
              /* Closed only when Hyperliquid filled all of it: an action it took may carry the order's own refusal. */
              let why = closeOutcome({ asked: Number(o.size), lot: 10 ** -(marketOf(coin)?.szDecimals ?? 0), said });
              /* Refused at the market for its oracle: the same close again, reduce-only on its own side of the book —
                 within 1 % of the mark, under the close-on-book id, replacing the one left there before: one on a position,
                 the larger of the two, never more than it; one move at a time on the market (`bookStop`). No limit left —
                 why, in the market's own words: the band, the book not read, the old one not taken off. */
              if (why === 'ORACLE') {
                why = await bookStop(
                  { refused: order, held: account.account.positions.find((p) => p.coin === coin)?.size ?? 0, mark: Number(useMarket.getState().ctx[coin]?.markPx) || null, lot: 10 ** -(marketOf(coin)?.szDecimals ?? 0), builder },
                  {
                    /* A close's own reads: from the reserve kept for the way out, never the page's budget. */
                    top: (c) => tradeInfo({ type: 'l2Book', coin: c }).then(parseBook, () => null).then((book) => (book ? { bid: book.bids[0]?.price ?? null, ask: book.asks[0]?.price ?? null } : null)),
                    orders: (c) => readOpenOrders(owner, dexOfCoin(c), undefined, 'trade').then((list) => list.filter((x) => x.coin === c).map(liteOf)),
                    send: (spec, id) => wayOutSaid(spec, id),
                  },
                );
              }
              if (why) unclosed.push({ coin, why });
              else closed += 1;
            }
          }
          /* The copies: each closes what it holds by its own count — never the person's own coins on the same market. */
          const copies = await copyHooks?.closeAll();
          if (copies) {
            asked += copies.asked;
            closed += copies.closed;
            unclosed.push(...copies.unclosed);
          }
        }
        /* A bot's stop on a market that now holds nothing — a DCA's stop line before its first buy, the stops of a position just closed — off. */
        if (closed > 0) await pause(STOP_PAUSE_MS);
        /* Something closed: the next step reads the account at once — an ended run's close is counted without waiting a minute. */
        if (closed > 0) readAt = 0;
        const swept = await sweepLeft(owner);
        /* What it says it kept is what Hyperliquid's list still holds now: a stop the exchange took off with the position just closed is not kept. */
        /* «Stop all» alone leaves a copy's close on the book as it is: the person is told it still rests there. */
        const booksLeft = close ? 0 : swept.orders ? stopAllPlan(swept.orders, [PILOT_TAG, GRID_TAG, COPY_TAG], onBook).book.length : books;
        const answer: StopAllAnswer = { ok: out.read && out.left === 0, cancelled: out.cancelled + swept.off, kept: stopAllKept(kept, swept.orders, swept.off, [PILOT_TAG, GRID_TAG, COPY_TAG]), closed, asked, unclosed, grids: gridCoins.size, rounds: out.rounds, left: out.left, detail: out.read ? null : 'read', ...(booksLeft > 0 ? { books: booksLeft } : {}) };
        set({ lastStop: answer });
        return answer;
      } finally {
        set({ stopping: false });
      }
    },

    async replaceKey(provider) {
      const owner = get().owner;
      if (!owner || get().replacing) return { ok: false, reason: 'busy' };
      set({ replacing: true });
      try {
        /* A new RXN key approved under the same name: Hyperliquid drops the old one on every device, and its bots end there. */
        const outcome = await approveKey({ provider, owner, days: useTrading.getState().days });
        const answer: KeyAnswer = outcome.ok ? { ok: true, reason: null } : { ok: false, reason: outcome.reason };
        if (outcome.ok) {
          for (const r of get().runs) halt(r.runId, 'KEY');
          /* This page takes the new key as another tab would: from the vault, at the key's own signal. */
          window.dispatchEvent(new StorageEvent('storage', { key: KEY_CHANGED_STORE }));
        }
        set({ lastKey: answer });
        return answer;
      } finally {
        set({ replacing: false });
      }
    },

    copySend(spec, id, opens, leverage) {
      return (opens ? entryLane : exitLane)(async (): Promise<CopySent> => {
        const agent = useTrading.getState().agent;
        const owner = get().owner;
        /* «Stop all» holds every opening; a way out — a copy's close of its own coins, its stops off — still goes. */
        if (!agent || !owner || !get().driving || (opens && get().stopping)) return null;
        if (opens && DAY_LIMIT && spec.kind === 'place') {
          const valueUsd = spec.orders.filter((o) => !o.reduceOnly).reduce((sum, o) => sum + Number(o.price) * Number(o.size), 0);
          const limited = await dayOf(owner).problems({ opens: true, valueUsd, leverage });
          if (limited.length > 0) return { refused: { layer: 'RUN', code: limited[0]!, words: problemWords(limited[0]!) } };
        }
        try {
          const intent = await engineFor(agent).run(spec, { midOf: (c) => useMarket.getState().ctx[c]?.midPx ?? marketOf(c)?.mid ?? null, builderApproved: useTrading.getState().profile?.builderApproved ?? null }, undefined, spec.kind === 'place' ? id : undefined);
          filledOwn(owner, spec, intent);
          if (isRateLimited(intent.detail)) failedRead();
          return { state: intent.state, legs: legsOf(intent.legs), detail: intent.state === 'rejected' || intent.state === 'expired' ? (intent.detail ?? intent.state) : null };
        } catch (error) {
          return error instanceof PilotRefused ? { refused: error.refusal } : null;
        }
      });
    },

    dismiss(runId) {
      if (!get().driving) return;
      set({ runs: get().runs.filter((r) => !(r.runId === runId && r.status === 'stopped')) });
      remember();
    },
  };
});

export type { PilotEnd };
