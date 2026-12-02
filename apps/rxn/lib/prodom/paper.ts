'use client';

import type { DomOrder } from '../../engine/dom.ts';
import { priceOnTick, reversePlan, type ProOrder } from '../../engine/prodom.ts';
import { PAPER_RATES, cancel as paperCancel, heldAsPosition, move as paperMove, onPrint, paperSpot, placeLimit, placeMarket, type PaperRefusal, type PaperSpot } from '../../engine/prodom-paper.ts';
import { useMarket } from '../market/store.ts';
import { marketLimit } from '../practice/drafts.ts';
import { cancelOrder, closePosition, ensureBook, fillWaiting, guardPaperExits, isPaperExit, placeOrder, placePostOnly, refusalWords, say as paperSay, setExits, turnReduceOnly } from '../practice/engine.ts';
import { usePaperAlgos } from '../practice/algo-store.ts';
import { leverageOf, usePracticeForm, type PracticeMarket } from '../practice/form.ts';
import { practiceFees } from '../practice/rules.ts';
import { usePractice } from '../practice/store.ts';
import type { PaperState } from '../practice/types.ts';
import { proFeeds } from './feed.ts';
import { lendProHand, setProHoldings, targetKey, useProHand, type ProAnswer, type ProHand, type ProHolding, type ProStop, type ProTarget } from './hand.ts';
import { deskOpenResult, deskOrderId, spotDayResult, type DayFill, type SpotDayCoin } from '../../engine/desk-risk.ts';
import { dayBounds } from '../../engine/day-limit.ts';
import { dayStart } from './day-start.ts';
import { freshBid, spotMidNow } from './spot-price.ts';
import { ownAhead } from './own-ahead.ts';
import { setDaySource } from './risk.ts';
import { movePaperLines } from './paper-move.ts';

/**
 * Demo's hand for the pro order book: nothing of it leaves the page.
 *
 * - **A perpetual** (a HIP-3 market among them) trades on Practice's paper account — the one the rest of the terminal's
 *   Demo trades — at the practice ticket's leverage and margin: a press rests a paper limit, Shift fills on paper at the
 *   market with the book's slippage, a drag moves a paper order (cancelled and placed again: the paper account has no
 *   move), the middle button rests a paper stop (or the position's stop-loss), Close and Reverse go at the market.
 * - **A spot pair** trades on the order book's own paper spot account (`engine/prodom-paper.ts`): paper dollars, coins
 *   bought with them, limits filled by the market's own prints. Spot has no stops and no shorts.
 */

/* ------------------------------------------------------------------ the perpetuals: Practice -- */

/** The paper account's ids are its lines' text; the order book speaks of numbers. */
const ids = new Map<string, number>();
const lines = new Map<number, string>();
let nextId = 1;
const oidOf = (line: string): number => {
  let oid = ids.get(line);
  if (oid === undefined) {
    oid = nextId++;
    ids.set(line, oid);
    lines.set(oid, line);
  }
  return oid;
};
const OPEN = new Set(['resting', 'partial', 'sent']);

function perpHolding(state: PaperState, exitRate: number): ProHolding {
  const orders: DomOrder[] = [];
  const stops: ProStop[] = [];
  for (const line of state.lines) {
    if (!OPEN.has(line.state)) continue;
    const size = Number(line.remaining);
    if (line.role === 'limit' && !line.trigger) orders.push({ oid: oidOf(line.id), side: line.side, price: Number(line.price), size });
    else if (line.trigger) {
      const kind = line.role === 'take_profit' ? 'tp' : line.role === 'stop_loss' ? 'sl' : 'stop';
      stops.push({ oid: oidOf(line.id), kind, side: line.side, trigger: Number(line.trigger), size, reduceOnly: kind !== 'stop' });
    }
  }
  const p = state.position;
  const size = p ? Number(p.size) : 0;
  return { orders, stops, position: p && size !== 0 ? { size, entry: Number(p.entry), liquidation: p.liquidation ? Number(p.liquidation) : null } : null, exitRate, pending: [] };
}

function practiceMarket(coin: string): PracticeMarket | null {
  const asset = useMarket.getState().known[coin];
  return asset ? { coin, szDecimals: asset.szDecimals, marketMax: asset.maxLeverage, onlyIsolated: asset.onlyIsolated } : null;
}

function terms(coin: string) {
  const market = practiceMarket(coin);
  const form = usePracticeForm.getState().form;
  const held = usePractice.getState().books[coin]?.position?.leverage ?? null;
  const margin = market?.onlyIsolated ? ('isolated' as const) : (usePractice.getState().modes[coin] ?? form.margin);
  return { market, leverage: market ? leverageOf(form, market, held) : 1, margin };
}

type Said = Readonly<{ ok: boolean; reason?: Parameters<typeof refusalWords>[0] | 'post_only' }>;
/**
 * A paper order never leaves the page: there is no trip to time. A post-only limit the paper would fill as a taker is
 * said as the book says a press that would take (`CROSSES`): live, Hyperliquid refuses it the same way.
 */
const perpDone = (answer: Said): ProAnswer => ({
  ok: answer.ok,
  ms: null,
  said: answer.ok ? null : answer.reason === 'post_only' ? 'refused:CROSSES' : answer.reason ? refusalWords(answer.reason) || 'why:UNKNOWN' : 'why:UNKNOWN',
});

async function perpPlace(target: ProTarget, plan: Parameters<ProHand['place']>[1]): Promise<ProAnswer | null> {
  const coin = target.coin;
  if (!(await ensureBook(coin))) return { ok: false, ms: null, said: 'paper:NO_BOOK' };
  const { market, leverage, margin } = terms(coin);
  if (!market) return null;
  const opts = { leverage, margin };
  /* A press rests a post-only limit, as the live desk sends `tif: 'Alo'`: it never takes, and pays the maker's rate alone. */
  if (plan.kind === 'limit') return perpDone(placePostOnly(coin, { kind: 'limit', side: plan.side, size: plan.size, price: plan.price, ...(plan.reduceOnly ? { reduceOnly: true } : {}) }, opts));
  if (plan.kind === 'market') {
    const said = placeOrder(coin, { kind: 'market', side: plan.side, size: plan.size, limit: marketLimit(plan.price, plan.side, market.szDecimals) }, opts);
    /* At the market means now: filled at the price of now, not at the market's next bar a few seconds on. */
    fillWaiting(coin);
    return perpDone(said);
  }
  if (plan.reduceOnly) {
    const stops = useProHand.getState().paperHoldings[targetKey('perp', coin)]?.stops ?? [];
    if (plan.exit === 'tp') {
      /* Take-profit dragged on the ladder: update TP while keeping existing SL intact. */
      const sl = stops.find((s) => s.kind === 'sl')?.trigger ?? null;
      return perpDone(setExits(coin, plan.trigger, sl === null ? null : String(sl)));
    }
    /* Against the position: its stop-loss, the take-profit kept. */
    const tp = stops.find((s) => s.kind === 'tp')?.trigger ?? null;
    return perpDone(setExits(coin, tp === null ? null : String(tp), plan.trigger));
  }
  return perpDone(placeOrder(coin, { kind: 'stop', side: plan.side, size: plan.size, trigger: plan.trigger }, opts));
}

async function perpMove(target: ProTarget, oids: readonly number[], price: string): Promise<ProAnswer | null> {
  const coin = target.coin;
  const { market, leverage, margin } = terms(coin);
  const state = usePractice.getState().books[coin];
  if (!market || !state) return null;
  const moving = oids.flatMap((oid) => state.lines.filter((l) => l.id === lines.get(oid)));
  /* A move, not a new order (`moved`): the desk's limits weighed it when it first went, as a live modify asks nothing.
     Not placed at the new price, it goes back where it stood — a drag never leaves the order gone (`paper-move.ts`). */
  const answer: Said | null = movePaperLines(moving, price, {
    cancel: (line): Said => cancelOrder(coin, line.id),
    place: (line, at): Said => placePostOnly(coin, { kind: 'limit', side: line.side, size: line.remaining, price: at }, { leverage, margin, moved: true }),
  });
  return perpDone(answer ?? { ok: true });
}

function perpCancel(target: ProTarget, oids: readonly number[]): ProAnswer {
  let answer: Said = { ok: true };
  for (const oid of oids) {
    const line = lines.get(oid);
    if (!line) continue;
    const gone = cancelOrder(target.coin, line);
    if (!gone.ok) answer = gone;
  }
  return perpDone(answer);
}

/** Reverse on paper as on the venue: one order at the market of twice the position the other way — out of it and into it reversed. */
function perpReverse(target: ProTarget): ProAnswer {
  const coin = target.coin;
  const state = usePractice.getState().books[coin];
  const held = state?.position ? Number(state.position.size) : 0;
  const { market, leverage, margin } = terms(coin);
  if (!state || held === 0 || !market) return { ok: false, ms: null, said: 'paper:NO_POSITION' };
  const plan = reversePlan({ size: held, entry: Number(state.position!.entry), liquidation: null }, { bid: target.bid, ask: target.ask, fresh: { state: 'live', ageMs: 0 } }, { kind: 'perp', szDecimals: market.szDecimals });
  if (plan.kind !== 'market') return { ok: false, ms: null, said: plan.kind === 'refuse' ? `refused:${plan.reason}` : 'why:UNKNOWN' };
  return perpDone(placeOrder(coin, { kind: 'market', side: plan.side, size: plan.size, limit: marketLimit(plan.price, plan.side, market.szDecimals) }, { leverage, margin }));
}

/* ------------------------------------------------------------------ spot: the order book's own -- */

const SPOT_KEY = 'rxn.practice.prodom-spot.v1';
let spot: PaperSpot = paperSpot();
let spotLoaded = false;

function loadSpot(): void {
  if (spotLoaded) return;
  spotLoaded = true;
  try {
    const raw = JSON.parse(localStorage.getItem(SPOT_KEY) ?? 'null') as PaperSpot | null;
    if (raw && typeof raw.usd === 'number' && raw.held && Array.isArray(raw.orders) && typeof raw.next === 'number') spot = raw;
  } catch {
    /* A device that keeps nothing starts a fresh paper account. */
  }
}

function saveSpot(next: PaperSpot): void {
  spot = next;
  try {
    localStorage.setItem(SPOT_KEY, JSON.stringify(next));
  } catch {
    /* Kept for this page only. */
  }
  syncSpot();
  tellDay();
}

/**
 * Demo's open result now, counted as the live account's is (`deskOpenResult`): the paper perps' at their prices, and the
 * paper spot's day from its start (`spotDayResult`) — each coin held at midnight at its price then (`dayStart`), today's
 * buys and sales at their prices, all valued now at the best bid of a book that still speaks (`freshBid`), or at the
 * pair's middle now where none does (`spotMidNow`). Null — not read: a coin's price at midnight not known yet, or a price
 * now not read.
 */
function paperOpen(): number | null {
  const perps = Object.values(usePractice.getState().books).map((state) => Number(state.account.unrealised) || 0);
  const now = Date.now();
  const since = dayBounds(now, (at) => new Date(at).getTimezoneOffset()).since;
  const today = (spot.fills ?? []).filter((f) => f.time >= since);
  const bidOf = (coin: string) => freshBid(coin, now);
  const coins: SpotDayCoin[] = [...new Set([...Object.keys(spot.held), ...today.map((f) => f.coin)])].map((coin) => {
    const mid = spotMidNow(coin, now);
    return { coin, coins: spot.held[coin]?.coins ?? 0, bid: bidOf(coin), price: mid ?? null, ...(mid === undefined ? { stale: true } : {}), start: dayStart(coin, since, () => bidOf(coin) ?? mid ?? null) };
  });
  const result = spotDayResult(coins, today.map((f) => ({ coin: f.coin, side: f.side, size: f.size, price: f.price, fee: f.fee })));
  return result.unread.length > 0 ? null : deskOpenResult(perps, result.result);
}

/** The slices Demo's running TWAPs have still to send: each a trade it may come to. */
function paperAhead(): number {
  let n = 0;
  for (const a of Object.values(usePaperAlgos.getState().algos)) if (a.kind === 'twap' && a.state === 'running') n += Math.max(0, a.slices - a.made);
  return n;
}

/**
 * Demo's day for the desk's risk limits: every fill of the paper perps' journals — a turned-away order is no
 * fill, funding is no trade — and of the paper spot account, each with what it closed less its fee.
 */
function tellDay(): void {
  if (!telling) return;
  const fills: DayFill[] = [];
  for (const [coin, state] of Object.entries(usePractice.getState().books))
    for (const t of state.trades) {
      if (t.cause === 'rejected') continue;
      /* Named as the holdings name the order it filled (`deskOrderId`): one filled in part and resting still is one trade. */
      fills.push({ time: t.t, order: t.order ? deskOrderId(targetKey('perp', coin), oidOf(t.order)) : null, result: (Number(t.realised) || 0) - (Number(t.fee) || 0), trade: t.cause !== 'funding' && t.side !== null, closes: (Number(t.realised) || 0) !== 0 });
    }
  /* A paper spot fill is a trade of the day with no result of its own: its result is in spot's day, once (`paperOpen`). */
  for (const f of spot.fills ?? []) fills.push({ time: f.time, order: f.oid === null ? null : deskOrderId(targetKey('spot', f.coin), f.oid), result: 0, trade: true });
  setDaySource('paper', { fills, open: paperOpen, ahead: () => paperAhead() + ownAhead('practice') });
}
/** Whether the hand stands: only then is Demo's day told. */
let telling = false;

function syncSpot(): void {
  const holdings: Record<string, ProHolding> = {};
  const coins = new Set<string>([...Object.keys(spot.held), ...spot.orders.map((o) => o.coin)]);
  for (const coin of coins) {
    const orders: ProOrder[] = spot.orders.filter((o) => o.coin === coin).map((o) => ({ oid: o.oid, side: o.side, price: o.price, size: o.size }));
    const held = heldAsPosition(spot, coin);
    holdings[targetKey('spot', coin)] = { orders, stops: [], position: held ? { size: held.size, entry: held.entry, liquidation: null } : null, exitRate: PAPER_RATES.taker, pending: [] };
  }
  setProHoldings('paper', 'spot', holdings);
}

/** A spot answer in the order book's words (the window says them: `paper.<reason>`). */
const spotDone = (answer: Readonly<{ ok: boolean; reason?: PaperRefusal }>): ProAnswer => ({ ok: answer.ok, ms: null, said: answer.ok ? null : answer.reason ? `paper:${answer.reason}` : 'why:UNKNOWN' });

/** The paper spot dollars free and the start, for the window's head. */
export function paperSpotCash(): Readonly<{ usd: number }> {
  return { usd: spot.usd };
}

const listening = new Map<string, () => void>();
/** A pair's prints heard while the paper account rests anything on it. */
function listen(coin: string): void {
  if (listening.has(coin)) return;
  listening.set(
    coin,
    proFeeds().onPrints(coin, (prints) => {
      let next = spot;
      let filled = 0;
      for (const p of prints) {
        const out = onPrint(next, coin, p);
        next = out.state;
        filled += out.filled.length;
      }
      if (filled > 0) saveSpot(next);
    }),
  );
}

function spotPlace(target: ProTarget, plan: Parameters<ProHand['place']>[1]): ProAnswer {
  const coin = target.coin;
  listen(coin);
  if (plan.kind === 'limit') return spotDone(((answer) => (answer.ok && saveSpot(answer.state), answer))(placeLimit(spot, { coin, side: plan.side, price: Number(plan.price), size: Number(plan.size) })));
  if (plan.kind === 'market') {
    const view = proFeeds().read(coin);
    const levels = plan.side === 'buy' ? (view?.asks ?? []) : (view?.bids ?? []);
    const answer = placeMarket(spot, { coin, side: plan.side, size: Number(plan.size), levels }, PAPER_RATES, Date.now());
    if (answer.ok) saveSpot(answer.state);
    return spotDone(answer);
  }
  return { ok: false, ms: null, said: 'paper:SPOT_STOP' };
}

/* ------------------------------------------------------------------ the hand -- */

/** Lends Demo's hand to the order books and keeps its holdings in step with both paper accounts; returns the release. */
export function startPaperHand(): () => void {
  loadSpot();
  const hand: ProHand = {
    kind: 'paper',
    /* The day's loss reached on Demo, as on the venue: the exits of a position kept — turned reduce-only, together no more
       than the position — and every other paper order that could open taken off: a perp's not reduce-only, a spot buy. */
    takeOff: (words) => {
      let n = 0;
      for (const [coin, state] of Object.entries(usePractice.getState().books)) {
        const held = state.position ? Number(state.position.size) || 0 : 0;
        const side = held > 0 ? 'sell' : held < 0 ? 'buy' : null;
        const open = state.lines.filter((l) => OPEN.has(l.state));
        let budget = Math.abs(held) - open.filter((l) => l.side === side && isPaperExit(l) && !l.trigger).reduce((sum, l) => sum + (Number(l.remaining) || 0), 0);
        const kept = new Set<string>();
        /* A stop of the side that closes, not reduce-only: placed again reduce-only, cut to the position — each its own. */
        for (const line of open.filter((l) => l.side === side && !isPaperExit(l) && l.trigger)) {
          const decimals = (String(line.remaining).split('.')[1] ?? '').length;
          const coins = Math.floor((Math.min(Number(line.remaining) || 0, Math.abs(held)) + 1e-12) * 10 ** decimals) / 10 ** decimals;
          if (!(coins > 0)) continue;
          kept.add(line.id);
          turnReduceOnly(coin, line.id, coins.toFixed(decimals));
        }
        /* The limits share the position: the reduce-only ones resting first, then the nearest to the market. */
        const exits = open.filter((l) => l.side === side && !isPaperExit(l) && !l.trigger && l.price).sort((a, b) => (side === 'sell' ? Number(a.price) - Number(b.price) : Number(b.price) - Number(a.price)));
        for (const line of exits) {
          const decimals = (String(line.remaining).split('.')[1] ?? '').length;
          const coins = Math.floor((Math.min(Number(line.remaining) || 0, budget) + 1e-12) * 10 ** decimals) / 10 ** decimals;
          if (!(coins > 0)) continue;
          kept.add(line.id);
          budget -= coins;
          turnReduceOnly(coin, line.id, coins.toFixed(decimals));
        }
        for (const line of open) {
          if (isPaperExit(line) || kept.has(line.id)) continue;
          if (cancelOrder(coin, line.id).ok) n += 1;
        }
      }
      for (const order of spot.orders.filter((o) => o.side === 'buy')) {
        const answer = paperCancel(spot, order.oid);
        if (answer.ok) {
          saveSpot(answer.state);
          n += 1;
        }
      }
      if (n > 0) paperSay(words(n), 'info');
      return Promise.resolve(n);
    },
    blocked: (target) => (target.kind === 'perp' && usePractice.getState().elsewhere ? 'elsewhere' : null),
    place: (target, plan) => (target.kind === 'spot' ? Promise.resolve(spotPlace(target, plan)) : perpPlace(target, plan)),
    move: (target, oids, price) => {
      if (target.kind === 'perp') return perpMove(target, oids, price);
      let answer: ReturnType<typeof paperMove> | null = null;
      for (const oid of oids) {
        answer = paperMove(spot, oid, Number(priceOnTick(Number(price), 'spot', target.szDecimals)));
        if (!answer.ok) break;
        saveSpot(answer.state);
      }
      return Promise.resolve(answer ? spotDone(answer) : null);
    },
    cancel: (target, oids) => {
      if (target.kind === 'perp') return Promise.resolve(perpCancel(target, oids));
      let answer: ReturnType<typeof paperCancel> | null = null;
      for (const oid of oids) {
        answer = paperCancel(spot, oid);
        if (answer.ok) saveSpot(answer.state);
      }
      return Promise.resolve(answer ? spotDone(answer) : null);
    },
    close: (target) => {
      if (target.kind === 'perp') {
        const said = closePosition(target.coin);
        fillWaiting(target.coin);
        return Promise.resolve(perpDone(said));
      }
      const held = heldAsPosition(spot, target.coin);
      if (!held) return Promise.resolve({ ok: false, ms: null, said: 'paper:NO_POSITION' });
      const free = held.size - spot.orders.filter((o) => o.coin === target.coin && o.side === 'sell').reduce((sum, o) => sum + o.size, 0);
      const answer = placeMarket(spot, { coin: target.coin, side: 'sell', size: free, levels: proFeeds().read(target.coin)?.bids ?? [] }, PAPER_RATES, Date.now());
      if (answer.ok) saveSpot(answer.state);
      return Promise.resolve(spotDone(answer));
    },
    reverse: (target) => {
      if (target.kind !== 'perp') return Promise.resolve({ ok: false, ms: null, said: 'paper:SPOT_REVERSE' });
      const said = perpReverse(target);
      fillWaiting(target.coin);
      return Promise.resolve(said);
    },
  };
  const release = lendProHand('paper', hand);
  const sync = () => {
    if (useProHand.getState().paper !== hand) return;
    const rate = practiceFees().taker;
    const holdings: Record<string, ProHolding> = {};
    for (const [coin, state] of Object.entries(usePractice.getState().books)) holdings[targetKey('perp', coin)] = perpHolding(state, rate);
    setProHoldings('paper', 'perp', holdings);
    tellDay();
  };
  telling = true;
  sync();
  syncSpot();
  for (const o of spot.orders) listen(o.coin);
  /* Every change of the paper account: the desk's exits held to their positions, then the holdings told. */
  const stop = usePractice.subscribe(() => {
    guardPaperExits();
    sync();
  });
  return () => {
    stop();
    for (const off of listening.values()) off();
    listening.clear();
    telling = false;
    setDaySource('paper', null);
    release();
  };
}
