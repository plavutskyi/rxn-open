/**
 * «Follow», what the autopilot's executor places for a copy (`lib/pilot/follow.ts`): an opening with its stop in
 * the same action, a close, and what the mandate counts of the copy before each signature. Apart from `follow.ts` because
 * it reaches the autopilot's own rules (`pilot.ts`, and through it the ticket's trigger limit): the page's window reaches
 * `follow.ts` alone and carries nothing of signing (`tests/door.test.mjs`).
 *
 * - **An opening** (`copyEntry`): IOC at its band's edge, with its stop (`copyStopPrice`) as a reduce-only trigger of the
 *   whole size in the same action (`normalTpsl`) — the stop rests on Hyperliquid the moment it fills.
 * - **A close** (`copyClose`): reduce-only, IOC — a way out the signer never stops.
 * - **A stop apart from an entry** (`copyStopPlace`): a reduce-only trigger of exactly the coins the copy holds without one
 *   — what cuts its stops to its own count after a part is closed (`follow.ts`, `stopsDue`). It only reduces: a way out.
 * - **What the mandate counts** (`copyUsage`): the copy's fills by cloid less every fee, its funding, and every position to
 *   its stop — a position with no stop known counts whole: an unknown is never a zero.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { CopyOrder } from "./copy.ts";
import { copyStopPrice } from "./follow.ts";
import { runUsage, type MandateV2, type RunUsage } from "./mandate.ts";
import { entryWithStop, movedStop, openRisk, runRows, type OpenView, type PilotPlace, type RunFill, type RunFunding } from "./pilot.ts";

/** An opening of the copy as the autopilot places it: IOC at its band's edge, with its stop in the same action (`normalTpsl`). */
export function copyEntry(order: CopyOrder, input: Readonly<{ stopBps: number; exitRate: number; szDecimals: number }>): PilotPlace | null {
  if (order.reduceOnly) return null;
  const price = Number(order.limitPrice);
  const stop = copyStopPrice({ isBuy: order.isBuy, price, coins: order.coins, stopBps: input.stopBps, exitRate: input.exitRate, szDecimals: input.szDecimals });
  if (stop === null) return null;
  return entryWithStop({ isBuy: order.isBuy, price, size: order.coins, tif: "Ioc", stop, szDecimals: input.szDecimals });
}

/** A close of the copy: reduce-only, IOC, at its limit — a way out the signer never stops. */
export function copyClose(order: CopyOrder): PilotPlace {
  return { grouping: "na", orders: [{ isBuy: order.isBuy, price: order.limitPrice, size: order.size, reduceOnly: true, kind: { limit: { tif: "Ioc" } } }] };
}

/** A stop of the copy placed apart from an entry: a reduce-only trigger at the market of exactly these coins; null — no coins or no price. */
export function copyStopPlace(input: Readonly<{ long: boolean; stop: number; coins: number; szDecimals: number }>): PilotPlace | null {
  if (!(input.stop > 0) || !(input.coins > 0)) return null;
  const order = movedStop({ long: input.long, stop: input.stop, size: input.coins, szDecimals: input.szDecimals });
  return Number(order.size) > 0 ? { grouping: "na", orders: [order] } : null;
}

/** The copy's usage as its mandate counts it: its fills by cloid less every fee, its funding, and every position to its stop. */
export function copyUsage(m: MandateV2, input: Readonly<{ fills: readonly RunFill[]; funding: readonly RunFunding[]; open: readonly OpenView[]; opens: readonly number[]; now: number }>): RunUsage {
  let riskUsd = 0;
  let notionalUsd = 0;
  for (const v of input.open) {
    const r = openRisk(v);
    riskUsd += r.riskUsd;
    notionalUsd += r.notionalUsd;
  }
  return runUsage(m, runRows(input.fills, input.funding), { riskUsd, notionalUsd }, input.opens, input.now);
}
