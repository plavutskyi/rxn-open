'use client';

import { useEffect } from 'react';
import { create } from 'zustand';
import { legCloid, operationOf } from '../../../engine/intent.ts';
import { fillOf, tradeFillsOf, tradeHeld, watchStep, type Filled, type WatchPlan, type WatchView } from '../../../engine/trade-exits.ts';
import { useMarket } from '@/lib/market/store';
import type { AfterFill } from '@/lib/trading/form-switches';
import { accountFor, useTrading } from '@/lib/trading/store';
import type { ToolOutcome } from '@/lib/trading/tools/types';
import { problemWords, type TradeT } from '@/lib/trading/words';
import { useWallet } from '@/lib/wallet/store';

/**
 * What the new ticket's switches set once its order fills — on that order's own fill, never on the position it
 * joins. Each order sent with a switch that waits is a watch of its own, named by the order's client id (`cloid`) and,
 * once known, Hyperliquid's id (`oid`): the order's own fills and its own status say what it filled and whether it still
 * rests — a position that grew by another order, a bot, a key or the chart is never taken for it. What of its fill is
 * still held is read from the account's fills since (`tradeHeld`): once the trade has closed — by its own stop or take
 * while the page was shut, by hand — or the order only reduced a position the other way, the watch ends, whatever the
 * position holds when the page next looks.
 *
 * What it sets is the trade's: the targets close parts of what this order filled, beside every other exit (`ladder` with
 * the trade's coins: nothing is taken off); the trailing stop is sized to that fill; the breakeven moves this trade's own
 * stop (its bracket's leg) to the breakeven of this trade's average — no stop of the person's is touched. A partly filled
 * entry taken off takes its bracket with it on Hyperliquid: the trade's stop and take are put back for the part. A trade
 * with DCA orders is watched until it closes, and its DCA orders still resting go then — and when its entry ended with
 * nothing filled. Every step is the engine's (`engine/trade-exits.ts`), every order goes through the trade tools.
 *
 * Kept on this device for the wallet that sent it, and run by one tab at a time (a Web Lock): two tabs never place twice.
 * Every change is written over what the device keeps now, never over this tab's older copy: a watch another tab added
 * meanwhile is never lost. A step that went nowhere (the page's lock on the market's exits was taken) is tried again.
 */

const STORE = 'rxn.ticket.after.v2';
/** A watch is let go after this long, whatever it waits for. */
const KEEP_MS = 30 * 86_400_000;
/** How often the watches look at the account and the price. */
const LOOK_MS = 1_000;
/** After a refusal, the next try of that step waits this long — the price may still be on its way. */
const RETRY_MS = 30_000;
/** An order not on the open list is asked about by its id at most this often. */
const ASK_MS = 5_000;
/** An order Hyperliquid has not heard of this long after it was sent never went. */
const UNHEARD_MS = 60_000;
/** The fills of an order that ended longer ago than this are read by now: a fill still unseen, or a position off its side, is no read behind. */
const FRESH_MS = 120_000;
/** A step that went nowhere — the market's exits busy with another change — is tried again after this long. */
const SOON_MS = 5_000;
const LOCK = 'rxn.ticket.after';

export type Watch = AfterFill &
  Readonly<{
    /** The order's client id, lower case: the watch's name. */
    id: string;
    /** The wallet that sent it, lower-cased: another wallet on this device never sets it. */
    owner: string;
    at: number;
    oid: number | null;
    /** Coins it asked for, and the market's lot. */
    size: number;
    szDecimals: number;
    /** Its limit, for a fill whose average is not read yet: a buy fills at it or better. */
    limit: number | null;
    /** What its answer said it filled at once (a market order's), before the fills are read. */
    answered: Filled | null;
    /** The order ended on Hyperliquid — filled, or taken off — what it filled by its status, and when it ended. */
    ended: boolean;
    endedFilled: number | null;
    endedAt?: number | null;
    /** The stop and the single take-profit that rode with the order, when they did. */
    sl: number | null;
    tp: number | null;
    /** The client ids of the trade's own stop and take: its bracket's legs, and those put back for a part. */
    stops: readonly string[];
    takes: readonly string[];
    /** The operation ids of the trade's DCA orders. */
    dca: readonly string[];
    /** The ids of the exits set for the trade after its fill — its targets and its trailing stop: their fills are the trade's. */
    exits?: readonly string[];
    covered: boolean;
    targetsPlaced?: boolean;
    trailingPlaced?: boolean;
    /** Kept by an older page: the targets and the trailing stop both placed. */
    placed?: boolean;
    moved: boolean;
    stopSeen: boolean;
    /** No step before this moment; the last time its status was asked. */
    wait: number;
    asked: number;
  }>;

type State = {
  watches: readonly Watch[];
  add: (watch: Watch) => void;
  patch: (id: string, patch: Partial<Watch>) => void;
  drop: (id: string) => void;
  load: () => void;
};

const wellFormed = (w: unknown): w is Watch => {
  const v = w as Watch;
  return !!v && typeof v.id === 'string' && typeof v.coin === 'string' && (v.side === 'long' || v.side === 'short') && typeof v.owner === 'string' && typeof v.at === 'number' && typeof v.size === 'number' && Array.isArray(v.stops) && Array.isArray(v.takes) && Array.isArray(v.dca);
};

function kept(): readonly Watch[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? '[]') as unknown;
    const now = Date.now();
    return Array.isArray(raw) ? raw.filter(wellFormed).filter((w) => now - w.at < KEEP_MS) : [];
  } catch {
    return [];
  }
}

/** What the device keeps now, or null where it keeps nothing (then this tab's own list is the only one). */
function stored(): readonly Watch[] | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    localStorage.getItem(STORE);
  } catch {
    return null;
  }
  return kept();
}

function save(watches: readonly Watch[]) {
  try {
    if (watches.length) localStorage.setItem(STORE, JSON.stringify(watches));
    else localStorage.removeItem(STORE);
  } catch {
    /* A browser that keeps nothing still watches, for this visit. */
  }
}

export const useAfterFill = create<State>((set, get) => ({
  watches: [],
  /* Each change is made on what the device keeps now, read in the same breath it is written: a watch another tab added or
     moved on meanwhile is never written over by this tab's older copy. */
  add: (watch) => {
    const next = [...(stored() ?? get().watches).filter((w) => w.id !== watch.id), watch];
    set({ watches: next });
    save(next);
  },
  patch: (id, patch) => {
    const next = (stored() ?? get().watches).map((w) => (w.id === id ? { ...w, ...patch } : w));
    set({ watches: next });
    save(next);
  },
  drop: (id) => {
    const next = (stored() ?? get().watches).filter((w) => w.id !== id);
    set({ watches: next });
    save(next);
  },
  load: () => set({ watches: kept() }),
}));

/**
 * The watch of an order just sent: what its answer says of it (its id, what it filled at once, its bracket's legs), what
 * waits for its fill and the trade's DCA orders. Null when the order went with nothing to watch, or without an id.
 */
export function watchOf(input: Readonly<{ coin: string; side: AfterFill['side']; after: AfterFill | null; outcome: ToolOutcome; owner: string; size: number; szDecimals: number; limit: number | null; market: boolean; tp: boolean; sl: boolean; dca: ToolOutcome | null; slPrice: number | null; tpPrice: number | null }>): Watch | null {
  const { outcome } = input;
  /* Every DCA order that went, the ladder whole or stopped part way: those that stand are this trade's all the same. */
  const dca = dcaOps(input.dca);
  if (!input.after && dca.length === 0) return null;
  if (!outcome.id) return null;
  const op = operationOf(outcome.id);
  if (!op) return null;
  const leg = outcome.legs[0];
  const oid = leg && (leg.kind === 'resting' || leg.kind === 'filled') ? leg.oid : null;
  const answered: Filled | null = leg?.kind === 'filled' ? { coins: leg.size, average: leg.averagePrice } : null;
  /* An order at the market never rests: its answer is its end. */
  const ended = input.market || (answered !== null && answered.coins >= input.size - 10 ** -input.szDecimals / 2);
  const after: AfterFill = input.after ?? { coin: input.coin, side: input.side, targets: null, trailing: null, breakeven: null };
  /* The bracket's legs after the order: its take-profit first, then its stop (`ticketOrders`). */
  const takes = input.tp ? [legCloid(op, 1)] : [];
  const stops = input.sl ? [legCloid(op, input.tp ? 2 : 1)] : [];
  return {
    ...after,
    coin: input.coin,
    side: input.side,
    id: legCloid(op, 0).toLowerCase(),
    owner: input.owner.toLowerCase(),
    at: Date.now(),
    oid,
    size: input.size,
    szDecimals: input.szDecimals,
    limit: input.limit,
    answered,
    ended,
    endedFilled: ended && answered ? answered.coins : ended ? 0 : null,
    endedAt: ended ? Date.now() : null,
    stops,
    takes,
    dca,
    exits: [],
    sl: input.sl ? input.slPrice : null,
    tp: input.tp ? input.tpPrice : null,
    covered: false,
    targetsPlaced: false,
    trailingPlaced: false,
    moved: false,
    stopSeen: false,
    wait: 0,
    asked: 0,
  };
}

/** The operation ids of a DCA ladder sent rung by rung (each its own action): the first rung's id, and each rung's from its leg. */
function dcaOps(outcome: ToolOutcome | null): readonly string[] {
  if (!outcome) return [];
  const ops = new Set<string>();
  if (outcome.id && (outcome.ok || outcome.state === 'unknown' || outcome.legs.some((leg) => leg.kind === 'resting' || leg.kind === 'filled'))) ops.add(operationOf(outcome.id) ?? outcome.id);
  for (const leg of outcome.legs) if ((leg.kind === 'resting' || leg.kind === 'filled') && leg.cloid) ops.add(operationOf(leg.cloid) ?? leg.cloid);
  return [...ops];
}

/** The words a refusal of a tool is said in: the tool's own problem, else its detail. */
function whyOf(outcome: ToolOutcome | null, t: TradeT): string {
  const code = outcome?.problems[0];
  return code ? problemWords(code, t) : (outcome?.detail ?? problemWords('', t));
}

const ofAny = (cloid: string | null | undefined, ids: readonly string[]) => typeof cloid === 'string' && ids.some((id) => id.toLowerCase() === cloid.toLowerCase());
const ofOps = (cloid: string | null | undefined, ops: readonly string[]) => typeof cloid === 'string' && ops.some((op) => op.toLowerCase() === (operationOf(cloid) ?? ''));

/** Whether a step went nowhere: the page's lock on the market's exits was taken, or the key not read — nothing was sent. */
const unsent = (outcome: ToolOutcome | null): boolean => outcome === null;

/** One look at one watch: what the venue says, the engine's step, and that step done. */
async function lookAt(watch: Watch, t: TradeT, now: number): Promise<void> {
  const keep = useAfterFill.getState();
  const trading = useTrading.getState();
  /* The fills are what says whether the trade is still held: nothing is decided before they are read. */
  if (!trading.accounts || !trading.orders || !trading.fills) return;
  if (now - watch.at > KEEP_MS) return keep.drop(watch.id);
  const orders = trading.orders.filter((o) => o.coin === watch.coin);
  const listed = orders.find((o) => (watch.oid !== null && o.oid === watch.oid) || o.cloid?.toLowerCase() === watch.id) ?? null;
  if (listed && watch.oid === null) keep.patch(watch.id, { oid: listed.oid });

  /* The order rests, or ended: the open list first; off it, its own status by its id. */
  let entry: WatchView['entry'] = watch.ended ? 'ended' : listed ? 'open' : 'unknown';
  let endedFilled = watch.endedFilled;
  let endedAt = watch.endedAt ?? null;
  if (entry === 'unknown' && now - watch.asked >= ASK_MS) {
    keep.patch(watch.id, { asked: now });
    const status = await trading.tools()?.orderByCloid(watch.id);
    if (status === null && now - watch.at > UNHEARD_MS) {
      entry = 'ended';
      endedFilled = 0;
      endedAt = now;
    } else if (status && status.status === 'open') entry = 'open';
    else if (status) {
      entry = 'ended';
      endedFilled = Math.max(0, status.originalSize - (status.status === 'filled' ? 0 : status.size));
      endedAt = status.statusAt > 0 ? status.statusAt : now;
    }
    if (entry === 'ended') keep.patch(watch.id, { ended: true, endedFilled, endedAt, oid: watch.oid ?? status?.oid ?? null });
  }

  const read = fillOf(trading.fills, { oid: watch.oid, cloid: watch.id }, watch.answered);
  const coins = Math.max(read.coins, endedFilled ?? 0);
  const filled: Filled = { coins, average: read.average ?? (coins > 0 ? (watch.answered?.average ?? watch.limit) : null) };
  /* What of this order's fill the position still holds, by every fill of the account since its own. */
  const held = tradeHeld(tradeFillsOf({ coin: watch.coin, side: watch.side, oid: watch.oid, cloid: watch.id, dca: watch.dca, exits: [...watch.stops, ...watch.takes, ...(watch.exits ?? [])] }, trading.fills), watch.side, watch.szDecimals);
  const lastFill = trading.fills.reduce<number | null>((at, f) => (f.coin === watch.coin && ((watch.oid !== null && f.orderId === watch.oid) || f.cloid?.toLowerCase() === watch.id) ? Math.max(at ?? 0, f.time) : at), null);
  const endedSince = endedAt ?? lastFill ?? (watch.ended ? watch.at : null);
  const stale = endedSince !== null && now - endedSince > FRESH_MS;
  const position = accountFor(trading.accounts, watch.coin)?.positions.find((p) => p.coin === watch.coin && p.size !== 0)?.size ?? 0;
  const market = useMarket.getState();
  const mark = market.ctx[watch.coin]?.markPx ?? market.mids[watch.coin] ?? null;
  const ownStops = orders.filter((o) => o.reduceOnly && (o.type === 'stopMarket' || o.type === 'stopLimit') && (ofAny(o.cloid, watch.stops) || ofOps(o.cloid, watch.stops)));
  const ownTake = orders.some((o) => o.reduceOnly && (o.type === 'takeProfitMarket' || o.type === 'takeProfitLimit') && (ofAny(o.cloid, watch.takes) || ofOps(o.cloid, watch.takes)));
  if (ownStops.length > 0 && !watch.stopSeen) keep.patch(watch.id, { stopSeen: true });
  const now2 = useAfterFill.getState().watches.find((w) => w.id === watch.id) ?? watch;

  const plan: WatchPlan = {
    side: watch.side,
    size: watch.size,
    szDecimals: watch.szDecimals,
    targets: watch.targets,
    trailing: watch.trailing,
    breakeven: watch.breakeven,
    sl: watch.sl,
    tp: watch.tp,
    dca: watch.dca.length > 0,
    covered: now2.covered,
    targetsPlaced: now2.targetsPlaced === true || now2.placed === true,
    trailingPlaced: now2.trailingPlaced === true || now2.placed === true,
    moved: now2.moved,
    stopSeen: now2.stopSeen,
  };
  const step = watchStep(plan, { entry, filled, held, stale, position, mark, stop: ownStops.length > 0, tpLeg: ownTake });
  if (step.kind === 'wait') return;
  if (now < now2.wait && step.kind !== 'end') return;
  const name = watch.coin;
  const said = (outcome: ToolOutcome | null, good: string) => outcome && trading.tell(outcome.ok ? good : t('ticket2.after.failed', { coin: name, why: whyOf(outcome, t) }), outcome.ok === true, name);

  if (step.kind === 'end') {
    keep.drop(watch.id);
    /* Filled, and its fill not read since: nothing more is set on a position that may be another trade's — said once. */
    if (step.unread && (watch.targets !== null || watch.trailing !== null || watch.breakeven !== null) && !(now2.targetsPlaced || now2.placed)) trading.tell(t('ticket2.after.unread', { coin: name }), false, name);
    if (!step.cancelDca) return;
    const resting = orders.filter((o) => !o.reduceOnly && ofOps(o.cloid, watch.dca)).map((o) => o.oid);
    if (resting.length === 0) return;
    const outcome = await trading.cancelMarket(watch.coin, true, resting);
    said(outcome, t('ticket2.after.dcaOff', { coin: name }));
    return;
  }
  if (step.kind === 'cover') {
    /* Marked first, kept on the device: a reload or another tab never puts them back twice. What went nowhere is unmarked
       and tried again in a moment — what went is in the trade's lists, seen standing by then. */
    keep.patch(watch.id, { covered: true });
    const ids: string[] = [];
    const takes: string[] = [];
    let again = false;
    if (step.sl !== null) {
      const outcome = await trading.ladder({ coin: watch.coin, kind: 'sl', rungs: [{ price: step.sl, share: 1 }], coins: step.coins });
      if (outcome?.id) ids.push(outcome.id);
      if (unsent(outcome)) again = true;
      said(outcome, t('ticket2.after.covered', { coin: name }));
    }
    if (step.tp !== null) {
      const outcome = await trading.ladder({ coin: watch.coin, kind: 'tp', rungs: [{ price: step.tp, share: 1 }], coins: step.coins });
      if (outcome?.id) takes.push(outcome.id);
      if (unsent(outcome)) again = true;
      if (step.sl === null) said(outcome, t('ticket2.after.covered', { coin: name }));
    }
    const at = useAfterFill.getState().watches.find((w) => w.id === watch.id) ?? watch;
    useAfterFill.getState().patch(watch.id, { stops: [...at.stops, ...ids], takes: [...at.takes, ...takes], ...(again ? { covered: false, wait: Date.now() + SOON_MS } : {}) });
    return;
  }
  if (step.kind === 'place') {
    if (step.targets) {
      keep.patch(watch.id, { targetsPlaced: true });
      const outcome = await trading.ladder({ coin: watch.coin, kind: 'tp', rungs: step.targets, coins: step.coins });
      const at = useAfterFill.getState().watches.find((w) => w.id === watch.id) ?? watch;
      useAfterFill.getState().patch(watch.id, unsent(outcome) ? { targetsPlaced: false, wait: Date.now() + SOON_MS } : outcome?.id ? { exits: [...(at.exits ?? []), outcome.id] } : {});
      said(outcome, t('ticket2.after.targets', { n: String(step.targets.length), coin: name }));
      if (unsent(outcome)) return;
    }
    if (step.trailing !== null) {
      keep.patch(watch.id, { trailingPlaced: true });
      const outcome = await trading.trailing({ coin: watch.coin, percent: step.trailing, coins: step.coins });
      const at = useAfterFill.getState().watches.find((w) => w.id === watch.id) ?? watch;
      useAfterFill.getState().patch(watch.id, unsent(outcome) ? { trailingPlaced: false, wait: Date.now() + SOON_MS } : outcome?.id ? { exits: [...(at.exits ?? []), outcome.id] } : {});
      said(outcome, t('ticket2.after.trailing', { pct: `${step.trailing}%`, coin: name }));
      if (unsent(outcome)) return;
    }
    const done = useAfterFill.getState().watches.find((w) => w.id === watch.id) ?? watch;
    if (watch.breakeven !== null && (done.targetsPlaced === true || watch.targets === null) && (done.trailingPlaced === true || watch.trailing === null)) trading.tell(t('ticket2.after.breakevenWatch', { coin: name, pct: `${watch.breakeven}%` }), true, name);
    return;
  }
  /* The breakeven: every stop of this trade's own, at this trade's own average. */
  let moved = true;
  for (const stop of ownStops) {
    const outcome = await trading.breakevenOrder({ coin: watch.coin, oid: stop.oid, entry: step.entry });
    if (!outcome?.ok) moved = false;
  }
  if (moved) {
    useAfterFill.getState().patch(watch.id, { moved: true });
    trading.tell(t('ticket2.after.breakeven', { coin: name }), true, name);
  } else useAfterFill.getState().patch(watch.id, { wait: Date.now() + RETRY_MS });
}

/** Runs `look` holding the page's one lock for the watches, when no other tab holds it; at once where there are no locks. */
async function underLock(look: () => Promise<void>): Promise<void> {
  const locks = typeof navigator !== 'undefined' ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
  if (!locks?.request) return look();
  await locks.request(LOCK, { ifAvailable: true }, async (lock) => {
    if (lock) await look();
  });
}

/**
 * Started once with the trading screen, beside the plan's keeper: looks at every watch of the connected wallet once a
 * second and does what is due — one step at a time, one tab at a time, never two orders of the same watch in flight.
 */
export function useAfterFillKeeper(t: TradeT) {
  useEffect(() => {
    useAfterFill.getState().load();
    let busy = false;
    const look = async () => {
      if (busy) return;
      busy = true;
      try {
        await underLock(async () => {
          /* What another tab did since is read first: its steps are never done again here. */
          useAfterFill.getState().load();
          const owner = useWallet.getState().address?.toLowerCase() ?? null;
          if (!owner) return;
          for (const watch of useAfterFill.getState().watches) if (watch.owner === owner) await lookAt(watch, t, Date.now());
        });
      } finally {
        busy = false;
      }
    };
    const id = setInterval(() => void look(), LOOK_MS);
    return () => clearInterval(id);
  }, [t]);
}
