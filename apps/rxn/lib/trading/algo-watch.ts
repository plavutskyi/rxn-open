import type { RunEstimate } from '../../engine/algo-journal.ts';
import type { TwapView } from './tools/types.ts';
import type { DepthBook, QuoteMarket } from './tools/quote.ts';
import { chartFeed } from '../chart/feed.ts';
import { useMarket } from '../market/store.ts';
import { VENUE_RULES } from '../network.ts';
import { chaseRun, chaseRunId, gridRun, twapChange, twapHeard, twapRun, twapRunId, type ChaseSeen, type GridSeen } from '../portfolio/algo-notes.ts';
import { keptRun, later, noted, useAlgoRuns } from '../portfolio/algo-runs.ts';
import { chaseEstimate, planMid, scaleEstimate, scaleRun, twapEstimate, type PlanRates } from './algo-plan.ts';

/**
 * The algorithm journal's watchers: each reads an algorithm's own store as it changes and writes its run down
 * (`algo-notes.ts`, `algo-runs.ts`) — never a word back, never in the way. A store's listener runs inside the algorithm's
 * own change, so every one here is tried whole (`noted`): whatever it throws stays here, and the algorithm goes on.
 *
 * The stores are handed in by the modules that make them (`algo/store.ts`, `algo/grid-store.ts`, `store.ts`), so
 * nothing here imports them back. Practice's bots and grids have their own watcher (`lib/portfolio/algo-watch.ts`):
 * practice reaches no trading code.
 */

type Store<S> = Readonly<{ getState(): S; subscribe(listener: (state: S, before: S) => void): () => void }>;

/** What the trading store holds that a plan reads: the person's rates, whether RXN's builder is paid, the markets, the TWAPs. */
export type TradingSeen = Readonly<{
  owner: string | null;
  profile: Readonly<{ takerRate: number | null; makerRate: number | null }> | null;
  config: Readonly<{ builder: string | null }> | null;
  markets: readonly QuoteMarket[] | null;
  twaps: readonly TwapView[] | null;
}>;

/** The book this page holds for a market, read without a subscription; null — none held. */
export function heldBook(coin: string): DepthBook | null {
  return noted(() => chartFeed().peekBook?.(coin, 'full')?.book ?? null) ?? null;
}

/** A market as the plan counts it: the trading store's, its middle the live one. */
export function liveMarket(trading: TradingSeen, coin: string): QuoteMarket | null {
  const m = trading.markets?.find((x) => x.coin === coin) ?? null;
  const mid = useMarket.getState().mids[coin] ?? null;
  return m ? { ...m, mid: mid ?? m.mid } : null;
}

/** The person's rates as the ticket reads them. */
export const ratesOf = (trading: TradingSeen): PlanRates => ({ taker: trading.profile?.takerRate ?? null, maker: trading.profile?.makerRate ?? null, counted: trading.config === null || trading.config.builder !== null });

/** The middle now and the ticket's full price for a chase of `coins`, from the book this page holds. */
function chasePlan(trading: TradingSeen, c: ChaseSeen, coins: number | null): Readonly<{ mid: number | null; estimate: RunEstimate | null }> {
  const market = liveMarket(trading, c.plan.coin);
  const book = heldBook(c.plan.coin);
  const mid = market ? planMid({ market, book }) : (useMarket.getState().mids[c.plan.coin] ?? null);
  if (!market || !coins) return { mid, estimate: null };
  return { mid, estimate: chaseEstimate({ side: c.plan.side, market, book, rates: ratesOf(trading), coins, cap: c.plan.cap, take: c.plan.takeAt !== null }) };
}

/** A watcher's own beat never keeps a process alive by itself (Node, where the stores also load); a browser has no `unref`. */
const background = (timer: unknown): void => (timer as { unref?: () => void } | null)?.unref?.();

let chasesWatched = false;

/** The chases of this page, written down as they change: their start, their orders, their end — and a page that closed on one. */
export function watchChases<S extends Readonly<{ chases: readonly ChaseSeen[] }>>(chases: Store<S>, trading: Store<TradingSeen>): void {
  if (chasesWatched || typeof window === 'undefined') return;
  chasesWatched = true;
  /* The chases this page has seen: one it sees for the first time whose run still reads «running» came back after a close. */
  const seen = new Set<string>();
  /**
   * A chase gone from its store while its run reads «running»: one whose first order was refused never began — its run
   * goes; one dismissed after it was found paused stays as it was said.
   */
  const gone = (before: readonly ChaseSeen[], now: readonly ChaseSeen[]) => {
    for (const c of before) {
      if (c.away || now.some((x) => x.id === c.id)) continue;
      noted(() => {
        const run = keptRun(chaseRunId(c.id));
        if (run && run.endedAt === null && run.state === 'running' && c.opening && c.filled === 0) useAlgoRuns.getState().drop(run.id);
      });
    }
  };
  const look = (list: readonly ChaseSeen[]) => {
    const now = Date.now();
    for (const c of list) {
      noted(() => {
        if (c.away) return;
        const id = chaseRunId(c.id);
        const first = !seen.has(c.id);
        seen.add(c.id);
        const run = keptRun(id);
        const next = chaseRun({ run, chase: c, first, now, plan: (coins) => chasePlan(trading.getState(), c, coins) });
        if (next) useAlgoRuns.getState().put(next);
      });
    }
  };
  noted(() => {
    chases.subscribe((state, before) => {
      if (state.chases === before.chases) return;
      /* After the chase's own change, never inside it: its order goes first. */
      later(() => look(state.chases));
      later(() => gone(before.chases, state.chases));
    });
    /* Alive while one runs: a page that closes stops saying so. */
    background(setInterval(() => noted(() => look(chases.getState().chases.filter((c) => c.state === 'running'))), 5_000));
  });
}

let twapsWatched = false;

/** The mark the journal holds a TWAP's price bound to: the market's mark, its middle until the first mark arrives. */
const markOf = (coin: string): number | null => {
  const m = useMarket.getState();
  return m.ctx[coin]?.markPx ?? m.mids[coin] ?? null;
};

/**
 * Hyperliquid's TWAPs this browser started: what each executed, where it stands — sending, waiting for its trigger, held
 * at its price bound at the mark now — and its end, as the account's TWAPs are read. Held turns on the price, not on the
 * TWAP's word: the live ones are heard again every few seconds too.
 */
export function watchTwaps(trading: Store<TradingSeen>): void {
  if (twapsWatched || typeof window === 'undefined') return;
  twapsWatched = true;
  const read = (state: TradingSeen, only?: (view: TwapView) => boolean) => {
    const now = Date.now();
    for (const view of state.twaps ?? []) {
      noted(() => {
        if (view.twapId === null || (only && !only(view))) return;
        const run = keptRun(twapRunId(view.coin, view.twapId));
        if (!run || run.account !== state.owner?.toLowerCase()) return;
        const next = twapChange(run, twapHeard(view, markOf(view.coin), VENUE_RULES), now);
        if (next) useAlgoRuns.getState().put(next);
      });
    }
  };
  noted(() => {
    trading.subscribe((state, before) => {
      if (state.twaps === before.twaps || !state.twaps) return;
      later(() => read(state));
    });
    /* A bound held or let go as the price moves: only a live TWAP with a bound can change so — only where the build says
       Hyperliquid's rules (`RXN_VENUE_RULES`); off, the journal is as it was. */
    if (VENUE_RULES) background(setInterval(() => noted(() => read(trading.getState(), (v) => v.live && v.stopPx !== undefined)), 5_000));
  });
}

let gridsWatched = false;

/** The live grids (behind `RXN_GRID`): their orders and their end, as their store changes. */
export function watchGrids<S extends Readonly<{ grids: readonly GridSeen[] }>>(grids: Store<S>): void {
  if (gridsWatched || typeof window === 'undefined') return;
  gridsWatched = true;
  const read = (list: readonly GridSeen[]) => {
    const now = Date.now();
    for (const g of list) {
      noted(() => {
        const run = keptRun(`grid-${g.id}`.slice(0, 120));
        const next = gridRun({ run, grid: g, now, mid: useMarket.getState().mids[g.coin] ?? null });
        if (next) useAlgoRuns.getState().put(next);
      });
    }
  };
  noted(() =>
    grids.subscribe((state, before) => {
      if (state.grids === before.grids) return;
      later(() => read(state.grids));
    }),
  );
}

/* ------------------------------------------------ a TWAP's and a scale's -- */

/** What a TWAP's or a scale's run reads at the press: the middle, the book held, the person's rates, the market. */
export type PressSeen = Readonly<{ at: number; mid: number | null; book: DepthBook | null; market: QuoteMarket | null; rates: PlanRates; owner: string | null }>;

/** At the press, before the action goes: the book this page holds (or the ticket's), the middle, the rates. */
export function pressOf(trading: TradingSeen, coin: string, book?: DepthBook | null): PressSeen {
  const market = liveMarket(trading, coin);
  const held = book ?? heldBook(coin);
  return { at: Date.now(), mid: market ? planMid({ market, book: held }) : (useMarket.getState().mids[coin] ?? null), book: held, market, rates: ratesOf(trading), owner: trading.owner };
}

/** Hyperliquid took the TWAP: its run, with the ticket's full price for the whole of it at the press. */
export function twapNoted(press: PressSeen | null, request: Readonly<{ coin: string; side: 'long' | 'short'; minutes: number; size: Readonly<{ coins: number }> | Readonly<{ usd: number }> }>, outcome: Readonly<{ ok: boolean; twapId: number | null; size?: string }>): void {
  if (!press?.owner || !outcome.ok || outcome.twapId === null) return;
  const coins = Number(outcome.size);
  if (!(coins > 0)) return;
  const estimate = press.market ? twapEstimate({ side: request.side, market: press.market, book: press.book, rates: press.rates, coins }) : null;
  useAlgoRuns.getState().put(twapRun({ owner: press.owner, coin: request.coin, side: request.side, twapId: outcome.twapId, coins, usd: 'usd' in request.size ? request.size.usd : null, minutes: request.minutes, at: press.at, mid: press.mid, estimate, now: Date.now() }));
}

/** Hyperliquid took the scale's ladder (or may have): its run, each rung its child, the ladder's full price at the press. */
export function scaleNoted(press: PressSeen | null, request: Readonly<{ coin: string; side: 'long' | 'short' }>, outcome: Readonly<{ state: string; id: string | null; ladder: Readonly<{ rungs: readonly Readonly<{ price: string; size: string }>[] }> | null }>): void {
  if (!press?.owner || !outcome.id || !outcome.ladder || outcome.state === 'refused' || outcome.state === 'rejected' || outcome.state === 'expired') return;
  const rungs = outcome.ladder.rungs.map((r) => ({ price: Number(r.price), coins: Number(r.size) })).filter((r) => r.price > 0 && r.coins > 0);
  const estimate = press.market && rungs.length ? scaleEstimate({ side: request.side, market: press.market, book: press.book, rates: press.rates, rungs }) : null;
  const run = scaleRun({ owner: press.owner, coin: request.coin, side: request.side, operation: outcome.id, rungs, at: press.at, mid: press.mid, estimate, now: Date.now() });
  if (run) useAlgoRuns.getState().put(run);
}
