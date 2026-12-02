/**
 * The grid that leads its range, on history: the grid's own arithmetic (`grid.ts`) and the engine's range
 * (`engine/grid-range.ts` `gridFollow` — the same call the live grid and practice make) played by the engine's test on
 * history (`engine/backtest.ts`), with one reduce-only stop on the exchange at the stop line covering all it holds
 * (mandate v2, as `grid-sim.ts`); the far end moves the range after the pause, the stop's side closes first; every new
 * range only from what is left of the loss; a day caps the moves.
 *
 * - **Kinder than live.** The live grid has no stop resting on Hyperliquid: its stop is the page's own step (every two
 *   seconds, while the page is open) and a reduce-only order at the market (IOC), and with the page closed nothing
 *   closes for it. Here the stop fills at its line, or at the gap past it; live it fills where the price is a step later
 *   — further past the line on a fast candle, and never with the page closed. Its losses here are the better case.
 *
 * - **On each candle's open** the grid reads the candle that closed: its close is the price, its low and high the
 *   extremes the stop reads. A candle that poked past the far end and closed inside it moves nothing — the saw.
 * - **The stop** fires inside a candle, at its trigger (the exchange's stop): the grid then takes its orders off and is
 *   stopped from that moment, as the engine would make it — the new range waits for the pause.
 * - **What it says**: every move, every stop, every wait for the pause or the day, every poke that came back — as rows
 *   (`events`), so a test can count them.
 * - **Its own count** for the loss left: closed pairs, what the stop closed, the open position at the price, every fee —
 *   not the funding (history's report counts it; the bot is not told it).
 * - **Its loss inside a range** is the engine's: what it holds closed at the
 *   market, then it ends `LOSS` — as the live grid and practice do.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { SimBot, SimContext, SimFill } from '../../../engine/backtest.ts';
import { followStart, gridFollow, type FollowAction, type FollowMove, type FollowState, type FollowTerms } from '../../../engine/grid-range.ts';
import { applyFill, closeOutside, gridInventory, gridRules, gridStart, gridSync, gridUnrealised, slotOf, type GridPlan, type GridSlot } from './grid.ts';

export type FollowSimEvent = Readonly<
  | { t: number; kind: 'move'; move: FollowMove }
  | { t: number; kind: 'stop'; price: number; coins: number }
  | { t: number; kind: 'wait'; why: 'PAUSE' | 'DAY'; until: number; after: 'far' | 'stop' }
  | { t: number; kind: 'saw'; since: number }
  | { t: number; kind: 'end'; why: string }
>;

export type FollowSimState = Readonly<{ plan: GridPlan; slots: readonly GridSlot[]; follow: FollowState; pairs: number; realised: number; outside: number; fees: number; events: readonly FollowSimEvent[] }>;

export function gridFollowSimBot(input: Readonly<{ plan: GridPlan; terms: FollowTerms }>): SimBot & { state(): FollowSimState } {
  const { terms } = input;
  let plan = input.plan;
  let slots: readonly GridSlot[] = gridStart(plan);
  let follow: FollowState = followStart();
  let pairs = 0;
  let realised = 0;
  let outside = 0;
  let fees = 0;
  let n = 0;
  let over = false;
  let lastWait: string | null = null;
  const events: FollowSimEvent[] = [];
  const rulesOf = () => gridRules({ side: plan.side, lines: plan.lines.length, spacing: terms.spacing, perOrderUsd: terms.perOrderUsd, szDecimals: plan.szDecimals, makerRate: terms.rates.maker });
  const stopLine = () => (plan.side === 'long' ? plan.stopBelow : plan.stopAbove);
  const clearing = () => follow.stopped !== null || follow.closing !== null;

  const cancelAll = (ctx: SimContext) => {
    for (const o of ctx.orders) ctx.cancel(o.id);
  };

  const sync = (ctx: SimContext) => {
    if (over || clearing()) return;
    const resting = ctx.orders.filter((o) => o.kind === 'limit').map((o) => ({ key: o.id, side: o.side, price: o.price, size: o.size }));
    /* Post-only on its line: a buy only under the price, a sell only over it. */
    const { place, cancel } = gridSync(plan, slots, ctx.price, ctx.price, resting);
    for (const key of cancel) ctx.cancel(key);
    for (const o of place) ctx.place({ id: `grid:${(n += 1)}`, side: o.side, kind: 'limit', price: o.price, size: o.size, reduceOnly: o.reduceOnly });
    const held = Math.abs(gridInventory(plan, slots));
    if (held > 0) ctx.place({ id: 'grid:stop', side: plan.side === 'long' ? 'sell' : 'buy', kind: 'stop', price: stopLine(), size: held, reduceOnly: true });
    else ctx.cancel('grid:stop');
  };

  /** What left the grid outside its own orders — its stop, its close at the market: counted against its lines, at that price. */
  const out = (fill: SimFill) => {
    const gone = closeOutside(plan, slots, fill.size, fill.price);
    slots = gone.slots;
    outside += gone.realised;
    fees += fill.fee;
  };

  const said = (t: number, action: FollowAction<GridPlan>) => {
    if (action.kind !== 'wait') return void (lastWait = null);
    const key = `${action.why}:${action.until}`;
    if (key === lastWait) return;
    lastWait = key;
    events.push({ t, kind: 'wait', why: action.why, until: action.until, after: follow.stopped !== null ? 'stop' : 'far' });
  };

  return {
    state: () => ({ plan, slots, follow, pairs, realised, outside, fees, events }),
    onBar(ctx) {
      if (over) return;
      const bar = ctx.history[ctx.history.length - 1];
      if (!bar) return sync(ctx);
      const net = realised + outside + gridUnrealised(plan, slots, bar.c) - fees;
      const resting = ctx.orders.filter((o) => o.kind === 'limit').length;
      const before = follow;
      const { action, state } = gridFollow({ terms, state: follow, plan, tick: { now: ctx.t, price: bar.c, low: bar.l, high: bar.h, net, held: Math.abs(ctx.position), resting }, rules: rulesOf() });
      follow = state;
      if (before.outside !== null && state.outside === null && action.kind !== 'move' && action.kind !== 'close') events.push({ t: ctx.t, kind: 'saw', since: before.outside });
      said(ctx.t, action);
      if (action.kind === 'end') {
        over = true;
        events.push({ t: ctx.t, kind: 'end', why: action.why });
        cancelAll(ctx);
        return ctx.end(action.why);
      }
      if (action.kind === 'close') {
        cancelAll(ctx);
        if (Math.abs(ctx.position) > 0) ctx.market(ctx.position > 0 ? 'sell' : 'buy', Math.abs(ctx.position), 'grid:close');
        return;
      }
      if (action.kind === 'move') {
        cancelAll(ctx);
        plan = action.plan;
        slots = gridStart(plan);
        events.push({ t: ctx.t, kind: 'move', move: action.move });
      }
      if (clearing()) return cancelAll(ctx);
      sync(ctx);
    },
    onFill(fill, ctx) {
      if (over) return;
      if (fill.id === 'grid:stop' || fill.reason === 'gap') {
        /* The exchange's stop: at once, as the engine's own — every order off, the new range after the pause. */
        out(fill);
        follow = { ...follow, outside: null, closing: fill.t, stopped: fill.t };
        events.push({ t: fill.t, kind: 'stop', price: fill.price, coins: fill.size });
        return cancelAll(ctx);
      }
      if (fill.reason === 'grid:close') return out(fill);
      const slot = slotOf(plan, fill.side, fill.price);
      const turned = slot === null ? null : applyFill(plan, slots, slot, fill.side, fill.price, fill.size);
      if (!turned) return;
      slots = turned.slots;
      realised += turned.realised;
      fees += fill.fee;
      if (turned.pair) pairs += 1;
      sync(ctx);
    },
  };
}
