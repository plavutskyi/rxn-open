/**
 * RXN's own TWAP and trailing stop on Hyperliquid, through the page's trade tools (`lib/trading/tools/tools.ts`) — the
 * same engine, preflight, ids and «never sent twice» as every order of the page, and RXN's builder on every order:
 *
 * - **A TWAP's child** is `algoOrder`: immediate-or-cancel at its limit, under the child's own id, RXN's builder at the
 *   rate of an order that takes (2 bps; 0.5 bps on a HIP-3 market in growth mode) — the same as a market order by hand.
 *   The day limit, the Guard's count of orders that open, the panic and Hyperliquid's own rules ask of it as of any order.
 * - **A trailing run's stop** is `placeOrder`: a reduce-only stop at the market sized to the position, under the stop's own
 *   id, RXN's builder at the rate of a stop by hand. It comes off by its id (`cancelByCloid`), a way out never stopped.
 * - **What a run filled** is Hyperliquid's own words on its fills by the children's ids, on every perp dex — a HIP-3
 *   market's too — summed by the engine (`runFillsSince`, `engine/run-fills.ts`): coins, average, its fee and RXN's.
 * - **Every order carries an expiry** (`needsExpiry`): Hyperliquid's clock is read for it where the engine has none, or
 *   none lately (`clock`, a background tab whose page reads nothing) — without it nothing is signed. An order whose answer
 *   is lost says its expiry, so the run knows when it can no longer land.
 * - **An order never heard of** is said so (`unheard`), never as one that filled nothing or did not go: a node behind the
 *   venue says it of an order it has not seen yet. The engine is told the same (`keepUnheard`): it never settles a lost
 *   answer as «never placed» for a run, which goes on asking by the order's id itself.
 * - **A stop taken off says what the venue answered** (`cancelStopSaid`): off; not standing (Hyperliquid's «never placed,
 *   already canceled, or filled» — an answer of the venue itself, executed in its order of actions, not a node's view);
 *   or no answer.
 * - **The run's word before signing and right before the action leaves** (`go`): a run stopped meanwhile — «Panic» in
 *   another tab — sends nothing.
 * - **RXN's switch** (`mayOpen`): the page's own word on whether an order that opens may go now (`useTrading.isOpen`).
 * - **The request budget**: the address's requests read every half minute (`rateLimit`), each order and cancel the run
 *   sends counted between the reads; what is left above the reserve kept for the Guard and Panic (`budget.ts`).
 *
 * No DOM and no store: the tools and the prices come in (`live.ts` gives the page's; `node --test` a made-up venue).
 * Relative imports only.
 */

import { dexOfCoin } from '../../engine/dexes.ts';
import { spendable, type Budget } from '../trading/algo/budget.ts';
import type { TradeTools } from '../trading/tools/tools.ts';
import type { ToolOutcome } from '../trading/tools/types.ts';
import type { AlgoPort, ChildAnswer } from './types.ts';

/** How often the address's request limit is read again. */
export const BUDGET_EVERY_MS = 30_000;
/** How long a read of the position stands for the next step. */
export const POSITION_FRESH_MS = 4_000;
/** How often Hyperliquid's clock is read again for the orders' expiry, whatever else feeds the engine (the engine trusts a reading two minutes). */
export const CLOCK_EVERY_MS = 60_000;

export type ToolsPortInput = Readonly<{
  /** The page's trade tools now; null without the trading key. */
  tools: () => TradeTools | null;
  /** The account those tools trade for. */
  owner: () => string | null;
  /** RXN's switch: whether an order that opens may go now; null — not read. Without it, always. */
  isOpen?: () => Promise<boolean | null>;
  /** A «Panic» under way on the page. */
  halted?: () => boolean;
  mid: (coin: string) => number | null;
  mark: (coin: string) => number | null;
  /** The position's leverage and margin a stop is quoted at: the stop only reduces, so they change nothing on the account. */
  terms?: (coin: string) => Readonly<{ leverage: number; margin: 'isolated' | 'cross' }> | null;
  now?: () => number;
}>;

/**
 * Immediate-or-cancel with nothing at its limit: Hyperliquid's answer «could not immediately match», or — the answer lost
 * and the order found by its id — its status `iocCancelRejected`. The child filled nothing; nothing was refused.
 */
const NOTHING_AT_LIMIT = /could not immediately match|^iocCancelRejected$/i;

/** What an algorithm order's outcome says of the child: its fill, nothing within its limit, a refusal, or no answer. */
export function childOf(outcome: ToolOutcome): ChildAnswer {
  /* Hyperliquid's clock not known: nothing was signed — the child did not go, and goes once the clock is read. */
  if (outcome.state === 'refused' && outcome.problems.includes('NO_CLOCK')) return { kind: 'unsent', detail: 'NO_CLOCK' };
  if (outcome.state === 'refused') return { kind: 'refused', problems: outcome.problems, detail: outcome.detail };
  /* Hyperliquid itself refused the action for its expiry: it came late, and nothing of it was done. */
  if (outcome.state === 'expired' && outcome.settledBy === 'answer') return { kind: 'settled', filled: 0, price: null };
  /* Not answered — or settled as «never placed» on a node's word, which a run never takes: asked about by its id. */
  if (outcome.state === 'expired' || outcome.state === 'unknown' || outcome.state === 'sent' || outcome.state === 'signed') return { kind: 'unknown', expiresAfter: outcome.expiresAfter ?? null };
  const leg = outcome.legs[0];
  if (leg?.kind === 'filled') return { kind: 'settled', filled: leg.size, price: leg.averagePrice };
  if (leg?.kind === 'error' && NOTHING_AT_LIMIT.test(leg.detail.trim())) return { kind: 'settled', filled: 0, price: null };
  if (outcome.state === 'rejected' || leg?.kind === 'error') return { kind: 'refused', problems: outcome.problems, detail: leg?.kind === 'error' ? leg.detail : outcome.detail };
  return { kind: 'settled', filled: 0, price: null };
}

/** Hyperliquid's own answer to a cancel of an order it does not have standing: never placed, cancelled before, or filled. */
const NOT_STANDING = /never placed|already cancel|or filled/i;

/**
 * What a cancel by id says, as Hyperliquid answered it: `off` — it stood and is off; `none` — the venue itself answered
 * that no such order stands (its answer to the action, in its order of actions — not a node's view that may lag); null —
 * no answer, or another refusal: nothing known.
 */
export function cancelSaid(outcome: ToolOutcome): 'off' | 'none' | null {
  if (outcome.ok) return 'off';
  if (outcome.settledBy !== 'answer' || outcome.state !== 'rejected') return null;
  const leg = outcome.legs[0];
  const said = leg?.kind === 'error' ? leg.detail : (outcome.detail ?? '');
  return NOT_STANDING.test(said) ? 'none' : null;
}

export function toolsPort(input: ToolsPortInput): AlgoPort {
  const now = input.now ?? (() => Date.now());
  let budget: Budget = { limit: null, spent: 0 };
  let budgetAt = 0;
  /* When this door last read Hyperliquid's clock itself. */
  let clockAt = -Infinity;
  const positions = new Map<string, { at: number; size: number }>();
  const spend = (n: number) => {
    budget = { ...budget, spent: budget.spent + n };
  };

  return {
    place: 'live',
    ready: () => input.tools() !== null,
    owner: input.owner,
    mayOpen: () => (input.isOpen ? input.isOpen() : Promise.resolve(true)),
    halted: () => input.halted?.() ?? false,
    mid: input.mid,
    mark: input.mark,

    async sendChild(order) {
      const t = input.tools();
      if (!t) return { kind: 'refused', problems: ['NO_KEY'], detail: null };
      const go = order.go;
      let outcome: ToolOutcome;
      try {
        /* A part of a TWAP the page's own limits weighed whole as it began (`step`): not weighed again as a new order, yet
           a day lost or not read stops it. */
        outcome = await t.algoOrder({ coin: order.coin, side: order.side, size: order.size, price: order.limit, tif: 'Ioc', reduceOnly: order.reduceOnly, step: true }, order.key as `0x${string}`, { needsExpiry: true, keepUnheard: true, ...(go ? { stopped: () => !go() } : {}) });
      } catch {
        /* The tools throw only before the engine posts (a read of the markets, the key that signs): nothing went. */
        return { kind: 'unsent', detail: null };
      }
      if (outcome.state !== 'refused') spend(1);
      positions.delete(order.coin);
      /* The day not read for a moment (midnight, the ledger, an old price): nothing went — the run waits, as for a venue it
         cannot reach, and sends again; only the day's loss ends it. */
      if (outcome.state === 'refused' && outcome.problems.length === 1 && outcome.problems[0] === 'page:UNREAD') return { kind: 'unsent', detail: outcome.detail === 'WAIT' ? 'WAIT' : 'UNREAD' };
      return childOf(outcome);
    },

    async clock() {
      const t = input.tools();
      if (!t) return false;
      if (t.engine.venueNow() !== null && now() - clockAt < CLOCK_EVERY_MS) return true;
      const read = await t.venueClock().catch(() => null);
      if (read !== null) clockAt = now();
      return t.engine.venueNow() !== null;
    },

    async venueTime() {
      const t = input.tools();
      if (!t) return null;
      const read = await t.venueClock().catch(() => null);
      if (read !== null) clockAt = now();
      return read;
    },

    async childStatus(_coin, key) {
      const t = input.tools();
      if (!t) return null;
      const order = await t.orderByCloid(key);
      if (order === undefined) return null;
      /* Never heard of — yet: its action may still land until it expires. */
      if (order === null) return { kind: 'unheard' };
      if (order.status === 'open') return { kind: 'pending' };
      /* Its coins as Hyperliquid's status says them; the average is not there — the fills say it. */
      const filled = Math.max(0, order.originalSize - order.size);
      return { kind: 'settled', filled, price: null };
    },

    async fills(_coin, keys, since) {
      const t = input.tools();
      if (!t) return null;
      return t.runFillsSince(since, keys);
    },

    async position(coin, fresh = false) {
      const known = positions.get(coin);
      if (!fresh && known && now() - known.at < POSITION_FRESH_MS) return known.size;
      const t = input.tools();
      if (!t) return null;
      const account = await t.reads.account(dexOfCoin(coin)).catch(() => null);
      if (!account) return null;
      const size = account.positions.find((p) => p.coin === coin)?.size ?? 0;
      positions.set(coin, { at: now(), size });
      return size;
    },

    async placeStop(order) {
      const t = input.tools();
      if (!t) return { ok: false, problems: ['NO_KEY'], detail: null };
      const terms = input.terms?.(order.coin) ?? { leverage: 1, margin: 'cross' as const };
      let outcome: ToolOutcome;
      try {
        outcome = await t.placeOrder(
          { coin: order.coin, side: order.side === 'long' ? 'short' : 'long', type: 'stop', trigger: order.trigger, stopMarket: true, size: { coins: order.size }, reduceOnly: true, leverage: terms.leverage, margin: terms.margin },
          { id: order.key as `0x${string}`, own: { needsExpiry: true, keepUnheard: true } },
        );
      } catch {
        /* A read before the engine posts failed (the account, the markets): nothing went. */
        return { ok: false, problems: ['UNSENT'], detail: null };
      }
      if (outcome.state !== 'refused') spend(1);
      /* Sent and not answered: asked about by its id, never taken as refused. */
      if (outcome.state === 'unknown' || outcome.state === 'sent' || outcome.state === 'signed') return { ok: false, unknown: true, problems: [], detail: null, expiresAfter: outcome.expiresAfter ?? null };
      return { ok: outcome.ok, problems: outcome.problems, detail: outcome.detail };
    },

    async cancelStop(coin, key) {
      const t = input.tools();
      if (!t) return false;
      const outcome = await t.cancelByCloid({ coin, cloid: key });
      return outcome.ok;
    },

    async cancelStopSaid(coin, key) {
      const t = input.tools();
      if (!t) return null;
      const outcome = await t.cancelByCloid({ coin, cloid: key }).catch(() => null);
      return outcome ? cancelSaid(outcome) : null;
    },

    async stopStatus(_coin, key) {
      const t = input.tools();
      if (!t) return null;
      const order = await t.orderByCloid(key);
      if (order === undefined) return null;
      if (order === null) return 'unheard';
      /* A trigger waits as «open» until it fires; «triggered» — fired and on its way to fill; «filled» — done. */
      if (order.status === 'open') return 'open';
      return order.status === 'triggered' || order.status === 'filled' ? 'fired' : 'gone';
    },

    async requestsLeft() {
      const t = input.tools();
      if (!t) return null;
      if (now() - budgetAt >= BUDGET_EVERY_MS || !budget.limit) {
        const limit = await t.rateLimit().catch(() => null);
        budgetAt = now();
        if (limit) budget = { limit, spent: 0 };
      }
      return spendable(budget);
    },
  };
}
