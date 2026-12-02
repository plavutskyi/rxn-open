/**
 * Range Keeper's grid in the Demo league: a neutral grid — RXN's grid as it is (`lib/trading/algo/grid.ts` for
 * its lines, size and slots, `grid-sim.ts` for its play on history), twice around the price. A long side from under the
 * price up to it buys a line down and sells one line up; a short side from the price up sells a line up and buys back one
 * line down. At the price it holds nothing; under it a little long, over it a little short — it earns on the market's
 * swings, not on its direction.
 *
 * The rules are the engine's (`engine/agent-pro.ts`, `engine/regime.ts`): it arms only while the market goes sideways, each
 * side `widthRanges` daily ranges wide; each order is sized so one side's worst case — every opening order filled, then
 * its stop line a step past the far end, with both fees and the mandate's gap — is `PRO.gridRiskTrades` trades' risk of
 * the budget at most; under Hyperliquid's $10 an order, it does not arm. In a trend it opens nothing more: what a side
 * holds keeps its closing orders and its stop line, and a side that holds nothing ends. Once both sides have ended —
 * the price left them, or a stop line closed one — it arms again around the price of that hour, if the market is still
 * sideways.
 *
 * Each side is the grid's own bot on history, its orders kept apart by a tag: this module only says when a side starts
 * and when it may open. Pure. Relative imports only: `node --test` imports this module directly.
 */

import { DEFAULT_COSTS, FRAME_MS, type SimBot, type SimContext, type SimFill } from '../../engine/backtest.ts';
import { gridArms, gridFits, gridOrderUsd, gridSideRisk, neutralGridRange, PRO } from '../../engine/agent-pro.ts';
import type { DemoAgent, DemoGrid, DemoMarket } from '../../engine/demo-league.ts';
import { regimeReader } from '../../engine/regime.ts';
import { gridInventory, gridLines, gridPlan, type GridPlan } from '../trading/algo/grid.ts';
import { gridSimBot } from '../trading/algo/grid-sim.ts';

/** A grid's maker fills post-only; its stop line takes liquidity: the rates its worst case is counted with. */
const MAKER = DEFAULT_COSTS.hyperliquidMaker + DEFAULT_COSTS.rxnMaker;
const TAKER = DEFAULT_COSTS.hyperliquidTaker + DEFAULT_COSTS.rxnTaker;

/** Each order is raised to the market's lot: sized to 95 % of the risk, it stays within it after. */
const LOT_ROOM = 0.95;

type Side = { tag: string; plan: GridPlan; bot: ReturnType<typeof gridSimBot>; over: boolean };

/** What the grid did, for its page and its tests: the times it armed, the sides that ended at a stop line, the hours it waited out a trend. */
export type GridLog = { armed: number; stops: number; paused: number; small: number };

/** The coins a side holds now, by its own slots. */
const heldOf = (side: Side) => Math.abs(gridInventory(side.plan, side.bot.state().slots));

/** One side's plan around the price: lines from `lower` to `upper`, each order sized to the risk it may take; null when it cannot arm. */
function sidePlan(kind: 'long' | 'short', lower: number, upper: number, price: number, rule: DemoGrid, budgetUsd: number, szDecimals: number): GridPlan | null {
  const lines = gridLines(lower, upper, rule.grid.slots + 1, 'arithmetic', szDecimals);
  if (!lines) return null;
  const perOrderUsd = gridOrderUsd({ side: kind, lines, riskUsd: budgetUsd * rule.riskShare * PRO.gridRiskTrades * LOT_ROOM, entryRate: MAKER, exitRate: TAKER });
  if (perOrderUsd === null) return null;
  const { plan } = gridPlan({ side: kind, lower, upper, lines: rule.grid.slots + 1, spacing: 'arithmetic', perOrderUsd, cap: null, szDecimals }, price);
  if (!plan) return null;
  const worst = gridSideRisk({ side: kind, lines: plan.lines, sizeUsd: plan.size * plan.lines[0]!, entryRate: MAKER, exitRate: TAKER });
  return gridFits(worst, budgetUsd, rule.riskShare) ? plan : null;
}

/** A side's view of the run: its own orders only, under its tag; new opening orders held back while `paused`. */
function viewOf(ctx: SimContext, side: Side, paused: () => boolean): SimContext {
  const pre = `${side.tag}|`;
  const mine = () => ctx.orders.filter((o) => o.id.startsWith(pre));
  return {
    get t() {
      return ctx.t;
    },
    get price() {
      return ctx.price;
    },
    get history() {
      return ctx.history;
    },
    get position() {
      return ctx.position;
    },
    get entry() {
      return ctx.entry;
    },
    get orders() {
      return mine().map((o) => ({ ...o, id: o.id.slice(pre.length) }));
    },
    place(order) {
      if (side.over || (!order.reduceOnly && paused())) return;
      ctx.place({ ...order, id: pre + order.id });
    },
    cancel(id) {
      ctx.cancel(pre + id);
    },
    market(sideOf, size, reason) {
      ctx.market(sideOf, size, reason);
    },
    end(reason) {
      // A side that ends leaves nothing behind: its orders go, and what it still holds past its range is closed. At its
      // stop line the stop already closed it all.
      side.over = true;
      for (const o of mine()) ctx.cancel(o.id);
      const left = reason === 'STOP_LINE' ? 0 : heldOf(side);
      if (left > 0 && ctx.position !== 0) ctx.market(side.plan.side === 'long' ? 'sell' : 'buy', Math.min(left, Math.abs(ctx.position)), 'STOP_LINE');
    },
  };
}

/**
 * The neutral grid on history for one market of `agent`. `log` — filled as it runs.
 */
export function neutralGridSimBot(agent: DemoAgent & { bot: DemoGrid }, market: DemoMarket, log: GridLog = { armed: 0, stops: 0, paused: 0, small: 0 }): SimBot & { log(): GridLog } {
  const rule = agent.bot;
  const reader = regimeReader(FRAME_MS[rule.frame], rule.regime);
  let sides: Side[] = [];
  let paused = true;
  let n = 0;
  const live = () => sides.filter((s) => !s.over);

  const arm = (ctx: SimContext, rangeShare: number) => {
    const at = neutralGridRange(ctx.price, rangeShare, rule.grid, market.szDecimals);
    if (!at) return;
    const long = sidePlan('long', at.lower, at.center, at.center, rule, agent.budgetUsd, market.szDecimals);
    const short = sidePlan('short', at.center, at.upper, at.center, rule, agent.budgetUsd, market.szDecimals);
    if (!long || !short) {
      log.small += 1;
      return;
    }
    n += 1;
    sides = [long, short].map((plan) => ({ tag: `${plan.side === 'long' ? 'L' : 'S'}${n}`, plan, bot: gridSimBot(plan), over: false }));
    log.armed += 1;
  };

  return {
    log: () => ({ ...log }),
    onBar(ctx) {
      const { regime, rangeShare } = reader.read(ctx.history);
      paused = !gridArms(regime);
      if (paused) {
        log.paused += 1;
        for (const side of live()) {
          if (heldOf(side) <= 0) viewOf(ctx, side, () => paused).end('PAUSE');
          // What it holds keeps its way out; nothing new opens.
          else for (const o of ctx.orders) if (o.id.startsWith(`${side.tag}|`) && !o.reduceOnly) ctx.cancel(o.id);
        }
      }
      if (!paused && live().length === 0 && rangeShare !== null && ctx.position === 0) arm(ctx, rangeShare);
      for (const side of live()) side.bot.onBar(viewOf(ctx, side, () => paused));
    },
    onFill(fill: SimFill, ctx) {
      const side = sides.find((s) => fill.id.startsWith(`${s.tag}|`));
      if (!side) return;
      const own = { ...fill, id: fill.id.slice(side.tag.length + 1) };
      if (own.id === 'grid:stop' || fill.reason === 'gap') log.stops += 1;
      side.bot.onFill(own, viewOf(ctx, side, () => paused));
    },
  };
}

/** The league's maker for a grid (`engine/demo-league.ts` `DemoMakers`): Range Keeper's neutral grid. */
export const demoMakers = { grid: (agent: DemoAgent & { bot: DemoGrid }, market: DemoMarket) => neutralGridSimBot(agent, market) } as const;
