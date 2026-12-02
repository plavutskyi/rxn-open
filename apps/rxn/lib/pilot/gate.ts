/**
 * The autopilot's gate for one signature: what the engine's signer (`engine/pilot-sign.ts`) is told of a run at
 * the moment it signs — built here, pure, from what the page read of Hyperliquid, so the page and its tests build the very
 * same thing.
 *
 * - **The order being signed is counted once.** A DCA writes its new buy into its state before the buy goes; the gate
 *   leaves out a resting entry whose cloid is in the action itself, or the signer would count it twice — as resting and as
 *   the order — and a DCA would stop itself on its own second buy.
 * - **A stopped run opens nothing.** Its mandate reads as revoked here the moment the person stops it, whatever a step
 *   still running thinks.
 * - **A position that changed opens nothing** until the fills behind it are read: the loss limit is counted on them.
 * - **The leverage is Hyperliquid's**, read on the market (isolated); unread — nothing opens.
 * - **What the market holds and its stops** go with every gate, so a stop of a held position only ever tightens.
 * - **The run's own stops by Hyperliquid's id**: those carrying its cloid, or — Hyperliquid not keeping a stop leg's
 *   cloid — none, at a price the run set (`runStopsOf`). Only those it may move or cancel by id.
 * - **Where this executor runs** (a tab or the desktop app) and **each market's mark and lot** go with every gate: the
 *   signer holds an opening order to the bot's hosts and a HIP-3 market's (`hostProblem`), and a close of Earnings Guard
 *   to its band of the mark.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { MarketFacts } from '../../engine/allow.ts';
import type { DcaParams } from '../../engine/bots/dca.ts';
import { revokedKey, type MandateNetwork } from '../../engine/mandate.ts';
import { pilotUsage, PILOT_TAG, type OpenOrderLite, type PilotHost } from '../../engine/pilot.ts';
import type { HeldMarket, PilotGate, PilotGateMarket } from '../../engine/pilot-sign.ts';
import { runStopsOf, type PilotRun } from './runner.ts';

export type GateRead = Readonly<{
  now: number;
  /** Where this executor runs: a tab, or the desktop app's desk window. */
  host: PilotHost;
  /** A shadow's read: its orders go on paper. The live executor's read never says it; a paper gate never signs. */
  paper?: true;
  network: MandateNetwork;
  /** The RXN key that signs here; null — none: nothing signs. */
  agent: string | null;
  /** The switch is on, this page holds the runs, trading is open, no «Panic». */
  open: boolean;
  builder: string | null;
  /** Each bot market's index and facts now; whether it is in growth mode on its HIP-3 dex, and its lot. */
  markets: readonly Readonly<{ asset: number; coin: string; facts: MarketFacts | null; growth?: boolean; szDecimals?: number }>[];
  mark: (coin: string) => number | null;
  /** The fee of an exit at the stop, as a fraction. */
  exitRate: number;
  /** What each market holds now, signed, and its open orders — as last read. */
  held: ReadonlyMap<string, Readonly<{ coins: number; orders: readonly OpenOrderLite[] }>>;
  /** Hyperliquid's isolated leverage of a run's market; null — not read, or not isolated. */
  leverage: (coin: string) => number | null;
  /** Runs whose position changed and whose fills are not read since. */
  stale: ReadonlySet<string>;
  /** Runs stopped on this device, and revocations kept: as `account:runId`. */
  revoked: ReadonlySet<string>;
  /** The run's tags whose orders a bot may cancel. */
  tags: readonly string[];
}>;

/** The held market as the signer reads it: the coins, and the reduce-only triggers resting there. */
export function heldOf(read: GateRead['held']): ReadonlyMap<string, HeldMarket> {
  const out = new Map<string, HeldMarket>();
  for (const [coin, m] of read) {
    out.set(coin, { coins: m.coins, stops: m.orders.filter((o) => o.reduceOnly && o.trigger).map((o) => ({ oid: o.oid, cloid: o.cloid, triggerPx: o.triggerPx ?? null, size: o.size, isBuy: o.side === 'buy', tpsl: o.tpsl ?? null })) });
  }
  return out;
}

/**
 * The gate for an action of a run — or of no run («Stop all», a stop): `action` names the cloids the action carries, so
 * an entry being signed is not also counted as resting. Null when nothing may sign here.
 */
export function runGate(run: PilotRun | null, read: GateRead, actionCloids: ReadonlySet<string> = new Set()): PilotGate | null {
  if (!read.agent) return null;
  const held = heldOf(read.held);
  const base = { now: read.now, host: read.host, ...(read.paper ? { paper: true as const } : {}), tags: read.tags.length ? read.tags : [PILOT_TAG], ownOids: new Set<number>(), builder: read.builder, held };
  const markets: readonly PilotGateMarket[] = read.markets.map((m) => ({ ...m, mark: read.mark(m.coin) }));
  if (!run) return { ...base, markets, run: null };
  /* Its stops by Hyperliquid's id: a stop leg whose cloid Hyperliquid did not keep is found by its price and moved or taken off by its id. */
  const ownOids = new Set([...runStopsOf(run, read.held.get(run.coin)?.orders ?? []).map((o) => o.oid), ...(typeof run.stopOid === 'number' ? [run.stopOid] : [])]);
  const market = markets.find((m) => m.coin === run.coin);
  const coins = read.held.get(run.coin)?.coins ?? 0;
  const stop = run.bot === 'dca' ? (run.params as DcaParams).stopLine : (run.trend?.position?.stop ?? null);
  const rest = run.dca?.resting;
  /* The resting buy that this very action places is the order itself, not something already resting. */
  const resting = rest && !actionCloids.has(rest.key.toLowerCase()) ? [{ price: rest.price, size: rest.size, stop }] : [];
  const usage = pilotUsage(run.mandate, { fills: run.fills, funding: run.funding, open: { coins, mark: read.mark(run.coin), stop, resting, exitRate: read.exitRate }, opens: run.opens, now: read.now });
  const revoked = new Set(read.revoked);
  if (run.status === 'stopped') revoked.add(revokedKey(run.mandate.account, run.runId));
  const opens = read.open && run.status === 'running' && !read.stale.has(run.runId) && !revoked.has(revokedKey(run.mandate.account, run.runId));
  return {
    ...base,
    ownOids,
    markets: market ? [market] : [],
    run: { mandate: run.mandate, usage, revoked, venue: { network: read.network, agent: read.agent, chainId: run.mandate.chainId }, leverage: read.leverage(run.coin), exitRate: read.exitRate, opens },
  };
}

/** The cloids an action carries — its orders', its cancels', a change's target and its order's — lower case. */
export function actionCloids(action: unknown): ReadonlySet<string> {
  const a = action as { orders?: readonly { c?: unknown }[]; cancels?: readonly { cloid?: unknown }[]; oid?: unknown; order?: { c?: unknown } } | null;
  const out = new Set<string>();
  for (const o of a?.orders ?? []) if (typeof o?.c === 'string') out.add(o.c.toLowerCase());
  for (const c of a?.cancels ?? []) if (typeof c?.cloid === 'string') out.add(c.cloid.toLowerCase());
  if (typeof a?.oid === 'string') out.add(a.oid.toLowerCase());
  if (typeof a?.order?.c === 'string') out.add(a.order.c.toLowerCase());
  return out;
}

/** Hyperliquid's ids an action names — its cancels' by id, a change's target by id. */
export function actionOids(action: unknown): ReadonlySet<number> {
  const a = action as { cancels?: readonly { o?: unknown }[]; oid?: unknown } | null;
  const out = new Set<number>();
  for (const c of a?.cancels ?? []) if (typeof c?.o === 'number') out.add(c.o);
  if (typeof a?.oid === 'number') out.add(a.oid);
  return out;
}
