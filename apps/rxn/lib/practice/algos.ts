import { endRun, interruptRun, paperEstimate, RUN_ALIVE_MS, withChild, type AlgoRun } from '../../engine/algo-journal.ts';
import { MIN_ORDER_USD, wirePrice } from '../../engine/market.ts';
import { TWAP_SLICE_SLIPPAGE, twapDue, twapSlice, twapSlices } from '../../engine/twap-slices.ts';
import { chartFeed } from '../chart/feed.ts';
import { useMarket } from '../market/store.ts';
import { lineOf, newRun } from '../portfolio/algo-notes.ts';
import { noted, useAlgoRuns } from '../portfolio/algo-runs.ts';
import { watchPractice } from '../portfolio/algo-watch.ts';
import { chasePrice, nextStep, takePrice } from '../trading/algo/chase.ts';
import { dropPaperAlgo, paperAlgoOn, putPaperAlgo, usePaperAlgos, type PaperAlgo } from './algo-store.ts';
import { usePracticeBots } from './bot-store.ts';
import { lotSize, marketLimit, type Side } from './drafts.ts';
import { algoOrder, bookComing, bookSettling, cancelAlgoOrder, ensureBook, liveBook, onReset, openOrderKeys, pageAllowsRun, syncRules } from './engine.ts';
import { gridOn, usePracticeGrid } from './grid-store.ts';
import { botOn } from './bot-store.ts';
import { HYPERLIQUID_BASE_MAKER_RATE, marketSlippageBps, practiceFees, practiceOpens, RXN_PRACTICE_ALGO_RATE, RXN_PRACTICE_RATE, type BookSide } from './rules.ts';
import { usePractice } from './store.ts';

/**
 * Practice's Chase and TWAP: the live algorithms' ways on a market's live paper book — no money, Hyperliquid's
 * live prices, the fees a live run pays — and each run written in the algorithm journal (`engine/algo-journal.ts`) with
 * its plan at the start and every order it placed.
 *
 * - **Chase** keeps a limit at the best price of its side — a buy at the best bid, a sell at the best ask — up to its
 *   worst price, by the live chase's own steps (`lib/trading/algo/chase.ts`, pure: the same function moves both); paper
 *   fills it when the price trades through it. Its limit is post-only, as live: it never takes — one the paper's last
 *   price already went past (the paper would fill it at the market) is refused, and placed again at the next price a
 *   moment on, as the live chase does on Hyperliquid's refusal (`engine/paper-maker.ts`). What rests pays Hyperliquid's
 *   maker rate and RXN's algorithm rate (1 bp); «take the rest» sends what is left at the market within the worst price,
 *   at the taker's rates.
 * - **TWAP** cuts its size into a slice every 30 seconds, as Hyperliquid's does (`engine/twap-slices.ts`): each slice at the
 *   market, walking the book, within 3 % of the price; Hyperliquid's taker rate, no RXN fee — a TWAP carries none.
 * - **The market is the run's own while it runs**: one algorithm a market, never on a grid's or a bot's, none while orders
 *   of the person rest there; the person's own entries there wait until it stops — a close, a TP or SL, the Guard go.
 * - **In this page.** Live, Hyperliquid's TWAP runs on the venue; practice's runs here. A page closed or reloaded stops
 *   either: back, the run is said as **interrupted** — never as done — and a chase's order left resting is taken off.
 * - **Practice off, then on again** (or «Go live» and back): the run waits. Its market's book is put down with its order
 *   and made again from what was kept — the time away played to it from the venue's history first — and the run goes on
 *   with it, what its order filled meanwhile counted to it; it never ends for want of a book that is on its way. A TWAP's
 *   slices go on every 30 seconds from its return: the slices of the time away are not sent at once.
 * - **A reset** ends it before the account goes, as it ends the grids and the bots: its order off, what it filled counted
 *   on the account it ran on, its run said as ended by the reset — nothing of it goes on the fresh account.
 */

const TICK_MS = 500;
const id = () => Math.random().toString(36).slice(2, 10);
const practising = () => usePractice.getState().on && !usePractice.getState().elsewhere;
const sideOf = (side: 'long' | 'short'): Side => (side === 'long' ? 'buy' : 'sell');

export type PaperStartProblem = 'MARKET' | 'REPLAY' | 'NO_BOOK' | 'SETTLING' | 'RUNNING' | 'ORDERS' | 'NO_PRICE' | 'MINIMUM' | 'REFUSED';

/* ------------------------------------------------------------- the book -- */

/** Each market's best bid and ask and its levels, from the page's one socket, held while a run is there. */
const tops = new Map<string, { bid: number | null; ask: number | null; levels: Readonly<{ bids: BookSide; asks: BookSide }> | null; release: () => void }>();

function holdTop(coin: string): void {
  if (tops.has(coin)) return;
  const entry = { bid: null as number | null, ask: null as number | null, levels: null as Readonly<{ bids: BookSide; asks: BookSide }> | null, release: () => {} };
  tops.set(coin, entry);
  entry.release = chartFeed().holdBook(coin, 'full', (view) => {
    entry.bid = view.top?.bid?.price ?? view.book.bids[0]?.price ?? null;
    entry.ask = view.top?.ask?.price ?? view.book.asks[0]?.price ?? null;
    entry.levels = { bids: view.book.bids.map((l) => [l.price, l.size] as const), asks: view.book.asks.map((l) => [l.price, l.size] as const) };
  });
}

function letTop(coin: string): void {
  tops.get(coin)?.release();
  tops.delete(coin);
}

/** The middle now: the held book's, else the market's. */
function midOf(coin: string): number | null {
  const top = tops.get(coin);
  if (top?.bid && top.ask && top.ask > top.bid) return (top.bid + top.ask) / 2;
  return useMarket.getState().ctx[coin]?.midPx ?? useMarket.getState().mids[coin] ?? null;
}

/** For a quick look before a start: the book this page already holds, read without a subscription. */
function peekLevels(coin: string): Readonly<{ bids: BookSide; asks: BookSide }> | null {
  const view = noted(() => chartFeed().peekBook?.(coin, 'full') ?? null);
  return view ? { bids: view.book.bids.map((l) => [l.price, l.size] as const), asks: view.book.asks.map((l) => [l.price, l.size] as const) } : null;
}

/* ------------------------------------------------------------ the fills -- */

/**
 * Coins its orders filled, as the practice journal has them — by each order's key, the one it was born with: a book made
 * again on a new balance (`PracticeBook.rebase`) places the order again under another paper order, never another key.
 */
function filledOf(algo: PaperAlgo): number {
  const keys = new Set(algo.keys);
  return usePractice.getState().ledger.reduce((sum, line) => (line.order && keys.has(line.order) && line.size ? sum + Number(line.size) : sum), 0);
}

/* ---------------------------------------------------------- the journal -- */

/** The run's step in the journal, tried: practice goes on whatever the journal does. */
const journal = (runId: string, step: (run: AlgoRun) => AlgoRun | null) => noted(() => useAlgoRuns.getState().change(runId, step));

/** Practice's rates on a run's orders: what rests at RXN's algorithm rate, what takes at its taker rate; a TWAP none of RXN's. */
const RATES = () => ({ taker: practiceFees().hyperliquidTaker, maker: HYPERLIQUID_BASE_MAKER_RATE, rxnTaker: RXN_PRACTICE_RATE, rxnMaker: RXN_PRACTICE_ALGO_RATE });

function startRun(algo: PaperAlgo, mid: number, slippageBps: number | null): void {
  const estimate = paperEstimate({ kind: algo.kind, side: algo.side, mid, worst: algo.cap, take: algo.takeAt !== null, slippageBps, rates: RATES() });
  noted(() =>
    useAlgoRuns.getState().put(
      newRun({
        id: algo.runId,
        kind: algo.kind,
        place: 'practice',
        account: null,
        coin: algo.coin,
        side: algo.side,
        at: algo.startedAt,
        plan: { coins: algo.total, usd: algo.total * mid, worst: algo.cap, mid, minutes: algo.minutes, takeAfterMs: algo.takeAt === null ? null : algo.takeAt - algo.startedAt, estimate },
        tag: `market:${algo.coin}`,
        page: true,
        now: Date.now(),
      }),
    ),
  );
}

/* ------------------------------------------------------------ the start -- */

function startProblem(coin: string, usd: number): PaperStartProblem | null {
  if (!practiceOpens(coin)) return 'MARKET';
  if (usePractice.getState().replay?.coin === coin) return 'REPLAY';
  const book = liveBook(coin);
  if (!book) return 'NO_BOOK';
  if (bookSettling(coin)) return 'SETTLING';
  if (gridOn(coin) || botOn(coin) || paperAlgoOn(coin)) return 'RUNNING';
  /* The person's own orders there would rest at the run's rates: they wait for the market to be theirs again. */
  if (book.state().lines.some((l) => !l.reduce_only)) return 'ORDERS';
  if (!(usd >= MIN_ORDER_USD)) return 'MINIMUM';
  return null;
}

/**
 * A chase: a limit at the best price of its side, then kept there up to `cap`; `takeAfterMs` — the rest at the market
 * after that long (null — never). `coins` — on the market's lot.
 */
export function startPaperChase(input: Readonly<{ coin: string; side: 'long' | 'short'; coins: number; cap: number; takeAfterMs: number | null; szDecimals: number }>): PaperStartProblem | null {
  const { coin, side, szDecimals } = input;
  const coins = Number(lotSize(input.coins, szDecimals));
  const mid = midOf(coin);
  if (mid === null) return 'NO_PRICE';
  const problem = startProblem(coin, coins * mid);
  if (problem) return problem;
  holdTop(coin);
  const levels = peekLevels(coin);
  const bid = tops.get(coin)?.bid ?? levels?.bids[0]?.[0] ?? null;
  const ask = tops.get(coin)?.ask ?? levels?.asks[0]?.[0] ?? null;
  const price = chasePrice(side, bid, ask, input.cap, szDecimals);
  if (price === null) return 'NO_PRICE';
  const now = Date.now();
  let algo: PaperAlgo = { kind: 'chase', runId: `chase-p-${id()}`, coin, side, total: coins, szDecimals, startedAt: now, cap: input.cap, takeAt: input.takeAfterMs === null ? null : now + input.takeAfterMs, resting: null, moves: 0, lastMoveAt: now, minutes: null, slices: 0, made: 0, keys: [], filled: 0, state: 'running', end: null };
  /* Held before its first order: the market's rates are the chase's from that order on. */
  putPaperAlgo(algo);
  const answer = algoOrder(coin, { kind: 'limit', side: sideOf(side), size: lotSize(coins, szDecimals), price: wirePrice(price, szDecimals) });
  /* Post-only, the paper's last price already past it: nothing placed — the run starts, its first order a moment on. */
  const later = !answer.ok && answer.reason === 'post_only';
  if (!later && (!answer.ok || !answer.order)) {
    putPaperAlgo({ ...algo, state: 'stopped', end: 'REFUSED' });
    dropPaperAlgo(coin);
    letTop(coin);
    syncRules(coin);
    return 'REFUSED';
  }
  const placed = answer.ok ? (answer.order ?? null) : null;
  if (placed) {
    algo = { ...algo, resting: { key: placed, price }, keys: [placed] };
    putPaperAlgo(algo);
  }
  startRun(algo, (bid !== null && ask !== null ? (bid + ask) / 2 : mid), null);
  if (placed) journal(algo.runId, (r) => withChild(r, { id: placed, at: now, price, coins, how: 'rest' }));
  run();
  return null;
}

/** A TWAP: `coins` over `minutes`, a slice every 30 seconds at the market. */
export function startPaperTwap(input: Readonly<{ coin: string; side: 'long' | 'short'; coins: number; minutes: number; szDecimals: number }>): PaperStartProblem | null {
  const { coin, side, szDecimals } = input;
  const coins = Number(lotSize(input.coins, szDecimals));
  const slices = twapSlices(input.minutes);
  const mid = midOf(coin);
  if (mid === null || slices === 0) return 'NO_PRICE';
  const problem = startProblem(coin, coins * mid);
  if (problem) return problem;
  /* Each slice is worth Hyperliquid's $10 at least, as a live TWAP's must be. */
  if ((coins / slices) * mid < MIN_ORDER_USD) return 'MINIMUM';
  /* A page's own limits weigh the TWAP whole, every slice a trade it may come to; its slices then go as its own. */
  if (!pageAllowsRun(coin, sideOf(side), coins, mid, slices)) return 'REFUSED';
  holdTop(coin);
  const now = Date.now();
  const algo: PaperAlgo = { kind: 'twap', runId: `twap-p-${id()}`, coin, side, total: coins, szDecimals, startedAt: now, cap: null, takeAt: null, resting: null, moves: 0, lastMoveAt: now, minutes: input.minutes, slices, made: 0, keys: [], filled: 0, state: 'running', end: null };
  putPaperAlgo(algo);
  syncRules(coin);
  startRun(algo, midOf(coin) ?? mid, marketSlippageBps(sideOf(side), coins, tops.get(coin)?.levels ?? peekLevels(coin)));
  run();
  /* Its first slice at once. */
  step(coin);
  return null;
}

/* ------------------------------------------------------------- the steps -- */

/** A run over: its resting order off, the market's rates back to the ticket's, its end in the journal. */
function finish(coin: string, state: 'done' | 'stopped', end: string, words: string | null = null): void {
  const a = usePaperAlgos.getState().algos[coin];
  if (!a || a.state !== 'running') return;
  asked.delete(a.runId);
  const book = liveBook(coin);
  if (a.resting && book) cancelAlgoOrder(coin, a.resting.key);
  const filled = filledOf(a);
  putPaperAlgo({ ...a, state, end, resting: null, filled, slicing: false });
  letTop(coin);
  syncRules(coin);
  journal(a.runId, (r) => {
    const ended = endRun({ ...r, own: { coins: filled, fills: null, fees: null } }, state, end, Date.now());
    return words && ended.words === null ? { ...ended, words: lineOf(words) } : ended;
  });
  /* Ended without its book — «Stop» while it was on its way: its order comes back with the book, taken off then. */
  if (!book && (a.resting !== null || bookComing(coin))) {
    left.set(a.runId, { algo: a, counted: filled });
    void ensureBook(coin).then(settleLeft, () => {});
  }
}

/** Runs that ended without their book, by run: their order taken off, what they filled counted, once it is back. */
const left = new Map<string, Readonly<{ algo: PaperAlgo; counted: number }>>();

/**
 * Each run that ended without its book, once the book is back: its order off, and what it filled in the time away —
 * played to the book before it came — counted to it, in its run as on the ticket.
 */
function settleLeft(): void {
  for (const [runId, { algo: a, counted }] of [...left]) {
    if (!liveBook(a.coin)) continue;
    left.delete(runId);
    noted(() => {
      if (a.resting) cancelAlgoOrder(a.coin, a.resting.key);
      const filled = filledOf(a);
      if (filled === counted) return;
      const now = usePaperAlgos.getState().algos[a.coin];
      if (now?.runId === runId) putPaperAlgo({ ...now, filled });
      journal(runId, (r) => ({ ...r, own: { coins: filled, fills: null, fees: null } }));
    });
  }
}

/** «Stop»: its order taken off, what filled stays. */
export function stopPaperAlgo(coin: string): void {
  finish(coin, 'stopped', 'HAND');
}

export { dropPaperAlgo };

function chaseStep(a: PaperAlgo, now: number): void {
  const coin = a.coin;
  const top = tops.get(coin);
  const open = openOrderKeys(usePractice.getState().books);
  const filled = filledOf(a);
  /* Its order no longer stands: filled through, or taken off by the account (a liquidation). Made again with its book —
     a fill elsewhere, practice off and on again — it still stands, under its own key. A reset ends the run first. */
  const resting = a.resting && open.has(a.resting.key) ? a.resting : null;
  let algo: PaperAlgo = { ...a, resting, filled };
  if (filled !== a.filled || resting !== a.resting) putPaperAlgo(algo);
  const next = nextStep({ plan: { coin, side: a.side, total: a.total, szDecimals: a.szDecimals, reduceOnly: false, cap: a.cap!, takeAt: a.takeAt }, filled, resting: resting?.price ?? null, moves: a.moves, lastMoveAt: a.lastMoveAt, now, bestBid: top?.bid ?? null, bestAsk: top?.ask ?? null });
  if (next.kind === 'wait') return;
  if (next.kind === 'done') return finish(coin, 'done', 'FILLED');
  /* What is left is under $10: no order of its own can carry it — practice takes its order off and ends. */
  if (next.kind === 'short') return finish(coin, 'done', 'SHORT');
  if (next.kind === 'stop') return finish(coin, 'stopped', 'MOVES');
  if (next.kind === 'move' && resting) {
    /* The book went past it: its order off now, the next one placed at the new price a moment on. */
    cancelAlgoOrder(coin, resting.key);
    algo = { ...algo, resting: null, lastMoveAt: now };
    putPaperAlgo(algo);
    return;
  }
  if (next.kind === 'place') {
    /* The chase's step (`step`): its first order was the one a page's own limits weighed; a day lost still stops it. */
    const answer = algoOrder(coin, { kind: 'limit', side: sideOf(a.side), size: next.size, price: next.price }, undefined, true);
    /* Post-only, and the paper's last price already past it — the book moved ahead of the trades: placed again a moment on. */
    if (!answer.ok && answer.reason === 'post_only') return putPaperAlgo({ ...algo, lastMoveAt: now });
    /* The day not read for a moment: the step waits and is tried again — only the day's loss ends the run. */
    if (!answer.ok && (answer.stopped === 'UNREAD' || answer.stopped === 'WAIT')) return putPaperAlgo({ ...algo, lastMoveAt: now });
    if (!answer.ok || !answer.order) return finish(coin, 'stopped', 'REFUSED');
    const key = answer.order;
    putPaperAlgo({ ...algo, resting: { key, price: Number(next.price) }, keys: [...algo.keys, key], moves: algo.keys.length > 0 ? algo.moves + 1 : algo.moves, lastMoveAt: now });
    journal(a.runId, (r) => withChild(r, { id: key, at: now, price: Number(next.price), coins: Number(next.size), how: 'rest' }));
    return;
  }
  if (next.kind === 'take') {
    if (resting) cancelAlgoOrder(coin, resting.key);
    const mid = midOf(coin);
    if (mid === null) return finish(coin, 'stopped', 'NO_PRICE');
    const left = Number(next.size);
    const bound = takePrice(a.side, Number(marketLimit(mid, sideOf(a.side), a.szDecimals)), a.cap!, a.szDecimals);
    const answer = algoOrder(coin, { kind: 'market', side: sideOf(a.side), size: next.size, limit: bound }, marketSlippageBps(sideOf(a.side), left, top?.levels ?? null), true);
    /* The day not read for a moment: the take waits and is tried again. */
    if (!answer.ok && (answer.stopped === 'UNREAD' || answer.stopped === 'WAIT')) return putPaperAlgo({ ...algo, resting: null, lastMoveAt: now });
    if (answer.ok && answer.order) {
      const key = answer.order;
      putPaperAlgo({ ...algo, resting: null, keys: [...algo.keys, key] });
      journal(a.runId, (r) => withChild(r, { id: key, at: now, price: Number(bound), coins: left, how: 'take' }));
    }
    const after = usePaperAlgos.getState().algos[coin]!;
    const done = filledOf(after) >= a.total - 10 ** -a.szDecimals / 2;
    return finish(coin, done ? 'done' : 'stopped', done ? 'TAKEN' : 'TAKE_PART');
  }
}

/** How long a TWAP's slice waits for the day to be read before the run ends (`UNREAD`): a live run's own bound. */
const UNREAD_WAIT_MS = 60_000;

function twapStep(a: PaperAlgo, now: number): void {
  const coin = a.coin;
  const filled = filledOf(a);
  if (filled !== a.filled) putPaperAlgo({ ...a, filled });
  if (a.made >= a.slices) return finish(coin, filled >= a.total - 10 ** -a.szDecimals / 2 ? 'done' : 'stopped', filled >= a.total - 10 ** -a.szDecimals / 2 ? 'FINISHED' : 'PART');
  if (!twapDue(a.startedAt + (a.waited ?? 0), a.made, now)) return;
  const size = twapSlice({ total: a.total, filled, slices: a.slices, made: a.made, szDecimals: a.szDecimals });
  const mid = midOf(coin);
  const last = a.made + 1 >= a.slices;
  /* Back from a wait for the day to be read: the wait is time away, its slices keep their pace from now. */
  const resumed = a.heldSince != null ? { waited: (a.waited ?? 0) + (now - a.heldSince), heldSince: null } : {};
  let algo: PaperAlgo = { ...a, filled, made: a.made + 1, ...resumed };
  /* A slice under $10 waits for the next one, which catches it up; the last one goes as it is. */
  if (size > 0 && mid !== null && (last || size * mid >= MIN_ORDER_USD)) {
    const side = sideOf(a.side);
    /* The slice's own fee — no RXN — on the market while it is on its way, and only then (`step` lets it go once filled). */
    putPaperAlgo({ ...algo, slicing: true });
    const answer = algoOrder(coin, { kind: 'market', side, size: lotSize(size, a.szDecimals), limit: marketLimit(mid, side, a.szDecimals, TWAP_SLICE_SLIPPAGE) }, marketSlippageBps(side, size, tops.get(coin)?.levels ?? null), true);
    /* A slice the day's loss stopped: the run ends, as a live TWAP's does, never skipping on. The day not read for a
       moment: the slice is held — not made — and sent once the day is read, the run paused meanwhile. */
    /* Orders standing on its side, on a run out while the day is stopped: the slice waits — never the run's end. */
    if (!answer.ok && answer.stopped === 'WAIT') return putPaperAlgo({ ...a, filled, slicing: false, heldSince: a.heldSince ?? now });
    if (!answer.ok && answer.stopped === 'UNREAD') {
      const since = a.heldSince ?? now;
      if (now - since >= UNREAD_WAIT_MS) {
        putPaperAlgo({ ...a, filled, slicing: false });
        return finish(coin, 'stopped', 'UNREAD');
      }
      return putPaperAlgo({ ...a, filled, slicing: false, heldSince: since });
    }
    if (!answer.ok && answer.stopped) {
      putPaperAlgo({ ...algo, slicing: false });
      return finish(coin, 'stopped', 'REFUSED');
    }
    if (answer.ok && answer.order) {
      const key = answer.order;
      algo = { ...algo, slicing: true, keys: [...algo.keys, key] };
      journal(a.runId, (r) => withChild(r, { id: key, at: now, price: null, coins: size, how: 'take' }));
    } else {
      algo = { ...algo, slicing: false };
      putPaperAlgo(algo);
      syncRules(coin);
    }
  }
  putPaperAlgo(algo);
}

/** Runs whose market had no book, its book asked for once: one that cannot be made ends the run. */
const asked = new Set<string>();

/** One step of the run on a market; never while its book is being brought up to now. */
function step(coin: string): void {
  const a = usePaperAlgos.getState().algos[coin];
  if (!a || a.state !== 'running' || !practising()) return;
  const book = liveBook(coin);
  if (!book) {
    /* Its book on its way — practice back on, the time away played to it first: the run waits, its order comes with it. */
    if (bookComing(coin)) return;
    /* None — put down holding nothing while practice was off: asked for once, waited for while it comes. */
    if (!asked.has(a.runId)) {
      asked.add(a.runId);
      void ensureBook(coin);
      if (bookComing(coin)) return;
    }
    return finish(coin, 'stopped', 'NO_BOOK');
  }
  asked.delete(a.runId);
  /* A TWAP's slice filled: the market's taker fee is RXN's practice rate again. */
  if (a.slicing && !book.pending) {
    putPaperAlgo({ ...a, slicing: false });
    syncRules(coin);
  }
  if (bookSettling(coin)) return;
  const now = Date.now();
  const at = usePaperAlgos.getState().algos[coin]!;
  noted(() => (at.kind === 'chase' ? chaseStep(at, now) : twapStep(at, now)));
}

/* ------------------------------------------------------------- a reset -- */

/*
 * A reset (`resetPractice`): what runs ends before the account goes — its order off, what it filled counted on the account
 * it ran on, its run said as ended by the reset. Practice's bots and grids go with the account too (their stores are
 * emptied): their runs end in the journal here, or they would read as running, their market theirs, from then on.
 */
onReset(() => {
  for (const a of Object.values(usePaperAlgos.getState().algos)) if (a.state === 'running') noted(() => finish(a.coin, 'stopped', 'RESET'));
  /* Orders and fills of the account that goes: nothing of them to take off or count on the fresh one. */
  left.clear();
  asked.clear();
  const now = Date.now();
  for (const r of noted(() => useAlgoRuns.getState().runs) ?? []) if (r.place === 'practice' && !r.page && r.endedAt === null) journal(r.id, (kept) => endRun(kept, 'stopped', 'RESET', now));
});

/* ------------------------------------------------------------ the runner -- */

let timer: ReturnType<typeof setInterval> | null = null;
let aliveAt = 0;
/** When practice went off under a running run (another tab took it, «Go live»): the runs wait from then. */
let offAt: number | null = null;

function tick(): void {
  if (!practising()) {
    offAt ??= Date.now();
    return;
  }
  if (offAt !== null) waited(Date.now() - offAt);
  offAt = null;
  recover();
  settleLeft();
  const running = Object.values(usePaperAlgos.getState().algos).filter((a) => a.state === 'running');
  for (const a of running) step(a.coin);
  /* Alive while one runs: a page that closes stops saying so. */
  const now = Date.now();
  if (now - aliveAt >= RUN_ALIVE_MS) {
    aliveAt = now;
    for (const a of running) journal(a.runId, (r) => (r.endedAt === null ? { ...r, alive: now, own: { coins: a.filled, fills: null, fees: null } } : null));
  }
  if (running.length === 0 && left.size === 0 && recovered && timer) {
    clearInterval(timer);
    timer = null;
  }
}

function run(): void {
  timer ??= setInterval(tick, TICK_MS);
}

/** Practice back after `ms` off: each TWAP's next slices go on at their pace from now — the time away is not made up at once. */
function waited(ms: number): void {
  for (const a of Object.values(usePaperAlgos.getState().algos)) if (a.state === 'running' && a.kind === 'twap') putPaperAlgo({ ...a, waited: (a.waited ?? 0) + ms });
}

let recovered = false;
let recoverFrom = 0;
/** How long a chase's book may take to come back before its run is said as interrupted without it. */
const RECOVER_WAIT_MS = 15_000;

/**
 * Once practice runs in this tab: a practice run of the page still read «running» that this page did not start was cut
 * off by a page that closed — said as interrupted, its chase's order left resting taken off once its book is back.
 */
function recover(): void {
  if (recovered) return;
  recoverFrom ||= Date.now();
  const late = Date.now() - recoverFrom > RECOVER_WAIT_MS;
  const runs = useAlgoRuns.getState().runs.filter((r) => r.place === 'practice' && r.page && r.endedAt === null && (r.state === 'running' || r.state === 'interrupted') && !Object.values(usePaperAlgos.getState().algos).some((a) => a.runId === r.id));
  for (const r of runs) {
    if (r.kind === 'chase') {
      const book = liveBook(r.coin);
      /* Its book not back yet: looked at again on the next tick — a while, then said without it. */
      if ((!book || bookSettling(r.coin)) && !late) return;
      const open = openOrderKeys(usePractice.getState().books);
      if (book) for (const c of r.children) if (open.has(c.id)) cancelAlgoOrder(r.coin, c.id);
    }
    const now = Date.now();
    journal(r.id, (kept) => endRun(interruptRun(kept, now), 'stopped', null, Math.min(now, kept.alive + RUN_ALIVE_MS)));
  }
  recovered = true;
}

/** The runner, once a page: practice's runs looked at every half second in the tab that practises. */
export function runPaperAlgos(): void {
  if (typeof window === 'undefined') return;
  run();
  /* The journal keeps practice's bots and grids too: read as their stores change. */
  watchPractice(usePracticeBots, (st) =>
    /* Earnings Guard and two legs keep their journal in their own panel. */
    Object.values(st.bots).flatMap((b) => (b.kind === 'dca' || b.kind === 'trend' ? [b] : [])).map((b) => ({ kind: b.kind, id: b.id, coin: b.coin, side: b.kind === 'dca' ? ('long' as const) : null, startedAt: b.startedAt, status: b.status, end: b.end, endedAt: b.endedAt, fills: b.fills, fees: b.fees, usd: b.mandate.maxLossUsd ?? null, worst: null, rungs: null })),
  );
  watchPractice(usePracticeGrid, (st) =>
    Object.values(st.grids).map((g) => ({ kind: 'grid' as const, id: g.id, coin: g.coin, side: g.plan.side, startedAt: g.startedAt, status: g.state, end: g.end, endedAt: g.endedAt, fills: g.fills, fees: g.fees, usd: g.maxLoss, worst: null, rungs: g.plan.lines.length, feesApart: true })),
  );
}
