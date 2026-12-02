/**
 * The grid on history: the grid's own arithmetic (`grid.ts` — its lines, size, cap, slots and turns) played by
 * the engine's test on history (`engine/backtest.ts`), with the stop line of mandate v2: one reduce-only stop on the
 * exchange at a step under the range (a long grid) or over it (a short one), covering all it holds — at the stop line the
 * grid closes everything and ends. Past the other end it only stops: its orders go, what it holds stays with that stop.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { SimBot, SimContext } from '../../../engine/backtest.ts';
import { applyFill, gridInventory, gridStart, gridSync, slotOf, type GridPlan, type GridSlot } from './grid.ts';

export function gridSimBot(plan: GridPlan): SimBot & { state(): Readonly<{ slots: readonly GridSlot[]; pairs: number; realised: number }> } {
  let slots: readonly GridSlot[] = gridStart(plan);
  let pairs = 0;
  let realised = 0;
  let n = 0;
  let over = false;
  const stopLine = plan.side === 'long' ? plan.stopBelow : plan.stopAbove;

  const sync = (ctx: SimContext) => {
    if (over) return;
    const resting = ctx.orders.filter((o) => o.kind === 'limit').map((o) => ({ key: o.id, side: o.side, price: o.price, size: o.size }));
    /* Post-only on its line: a buy only under the price, a sell only over it. */
    const { place, cancel } = gridSync(plan, slots, ctx.price, ctx.price, resting);
    for (const key of cancel) ctx.cancel(key);
    for (const o of place) ctx.place({ id: `grid:${(n += 1)}`, side: o.side, kind: 'limit', price: o.price, size: o.size, reduceOnly: o.reduceOnly });
    const held = Math.abs(gridInventory(plan, slots));
    if (held > 0) ctx.place({ id: 'grid:stop', side: plan.side === 'long' ? 'sell' : 'buy', kind: 'stop', price: stopLine, size: held, reduceOnly: true });
    else ctx.cancel('grid:stop');
  };

  return {
    state: () => ({ slots, pairs, realised }),
    onBar(ctx) {
      if (over) return;
      const past = plan.side === 'long' ? ctx.price >= plan.stopAbove : ctx.price <= plan.stopBelow;
      if (past) {
        over = true;
        return ctx.end('PAST_RANGE');
      }
      sync(ctx);
    },
    onFill(fill, ctx) {
      if (fill.id === 'grid:stop' || fill.reason === 'gap') {
        over = true;
        return ctx.end('STOP_LINE');
      }
      const slot = slotOf(plan, fill.side, fill.price);
      const turned = slot === null ? null : applyFill(plan, slots, slot, fill.side, fill.price, fill.size);
      if (!turned) return;
      slots = turned.slots;
      realised += turned.realised;
      if (turned.pair) pairs += 1;
      sync(ctx);
    },
  };
}
