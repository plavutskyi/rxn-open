'use client';

import { useEffect } from 'react';
import type { PerpOrder, PerpPosition } from '../../engine/info.ts';
import { useMarket } from '@/lib/market/store';
import { settingsNow } from '@/lib/bar/use-settings';
import { crossing, FUNDING, fillNote, firedStatus, fundingCost, fundingNote, guardNote, liquidationNote, RISK, riskWay, type Side } from '@/lib/pwa/notes';
import { notify, useAlerts } from '@/lib/pwa/notify';
import { readAccount, readFills, readOpenOrders } from '@/lib/trading/account';
import { isGuardCloid } from '@/lib/trading/tools/guard';
import { useTrading } from '@/lib/trading/store';
import { info } from '@/lib/trading/venue';
import { fillSound } from '@/lib/sound';

/**
 * How often the account is read for its notifications while the page is hidden — the page's own reads stop then. Public
 * reads only (the account and its open orders, per dex); browsers slow a hidden tab's clock to about a minute anyway.
 */
const HIDDEN_EVERY_MS = 30_000;

type Guard = Readonly<{ coin: string; side: Side; trigger: number | null }>;

/** The Guards among the open orders, by order id: a Guard that sells guards a long. */
function guardsIn(orders: readonly PerpOrder[]): Map<number, Guard> {
  const out = new Map<number, Guard>();
  for (const order of orders) if (isGuardCloid(order.cloid)) out.set(order.oid, { coin: order.coin, side: order.side === 'sell' ? 'long' : 'short', trigger: order.triggerPrice });
  return out;
}

/** A position's mark: the live mid where the page reads it, else the one Hyperliquid valued the position at. */
function markOf(position: PerpPosition): number | null {
  const mid = useMarket.getState().mids[position.coin];
  if (mid !== undefined && mid > 0) return mid;
  return position.value !== null && position.value > 0 && position.size !== 0 ? position.value / Math.abs(position.size) : null;
}

/**
 * The connected account's notifications on a build that trades — read only, never an action: the Guard
 * fired, a position near its liquidation, funding running against it. Each is said once per event on this device
 * (`lib/pwa/notify.ts`), and only while the person has notifications on. While the page is in sight it follows the
 * page's own reads; hidden — when the page reads nothing — it reads the account itself, slowly. The account goes to the
 * alerts too, for the server's watch once push is set up.
 */
export default function Notify() {
  const owner = useTrading((st) => st.owner);
  useEffect(() => useAlerts.getState().setAddress(owner), [owner]);

  useEffect(() => {
    let guards: Map<number, Guard> | null = null;
    const risk = new Map<string, boolean>();
    const funding = new Map<string, boolean>();

    /** A Guard gone from the open orders: Hyperliquid says whether it fired, or was moved, taken off or cancelled with the position. */
    const gone = async (owner: string, oid: number, guard: Guard) => {
      try {
        if (!firedStatus(await info({ type: 'orderStatus', user: owner, oid }))) return;
        if (useTrading.getState().owner === owner) void notify(guardNote({ coin: guard.coin, side: guard.side, price: guard.trigger, oid }));
      } catch {
        // Not read: no word is better than a wrong one.
      }
    };

    const positions = (list: readonly PerpPosition[]) => {
      const held = new Set<string>();
      for (const position of list) {
        if (position.size === 0) continue;
        const side: Side = position.size > 0 ? 'long' : 'short';
        const key = `${position.coin}:${side}`;
        held.add(key);
        const mark = markOf(position);
        const near = crossing(risk.get(key) ?? true, riskWay({ side, entry: position.entry, liquidation: position.liquidation, mark }), RISK.warn, RISK.rearm);
        risk.set(key, near.armed);
        if (near.fire && mark !== null && position.liquidation !== null) void notify(liquidationNote({ coin: position.coin, side, mark, liquidation: position.liquidation }));
        const rate = useMarket.getState().ctx[position.coin]?.funding ?? null;
        const paying = crossing(funding.get(key) ?? true, rate === null ? null : fundingCost(side, rate), FUNDING.high, FUNDING.rearm);
        funding.set(key, paying.armed);
        if (paying.fire && rate !== null) void notify(fundingNote({ coin: position.coin, side, rate }));
      }
      // A position closed and opened again starts armed.
      for (const key of [...risk.keys()]) if (!held.has(key)) risk.delete(key);
      for (const key of [...funding.keys()]) if (!held.has(key)) funding.delete(key);
    };

    const orders = (owner: string, list: readonly PerpOrder[]) => {
      const now = guardsIn(list);
      if (guards) for (const [oid, guard] of guards) if (!now.has(oid)) void gone(owner, oid, guard);
      guards = now;
    };

    // The account's fills: the first read only marks where they stand; each newer one sounds where the person
    // turned «Sound on fills» on, and is said as a notification while the page is out of sight («Fill notifications»).
    let seenFill: number | null = null;
    const fills = (list: readonly Readonly<{ coin: string; time: number; price: number; size: number; side: 'buy' | 'sell' }>[]) => {
      const newest = list.reduce((most, f) => Math.max(most, f.time), 0);
      if (seenFill === null) return void (seenFill = newest);
      const fresh = list.filter((f) => f.time > seenFill!);
      seenFill = Math.max(seenFill, newest);
      if (fresh.length === 0) return;
      const settings = settingsNow();
      if (settings.fillSound) fillSound(fresh[fresh.length - 1]!.side);
      if (settings.fillNotify && document.visibilityState !== 'visible') for (const f of fresh.slice(-3)) void notify(fillNote(f));
    };

    const off = useTrading.subscribe((state, before) => {
      if (state.owner !== before.owner) {
        guards = null;
        risk.clear();
        funding.clear();
        seenFill = null;
      }
      if (state.fills && state.fills !== before.fills) fills(state.fills);
      const owner = state.owner;
      if (!owner) return;
      if (state.orders && state.orders !== before.orders) orders(owner, state.orders);
      if (state.account && state.account !== before.account) positions(state.account.positions);
    });

    let reading = false;
    const hidden = async () => {
      const { owner, dexes } = useTrading.getState();
      if (!owner || reading || document.visibilityState === 'visible' || !useAlerts.getState().on) return;
      reading = true;
      try {
        const reads = await Promise.all(['', ...dexes].map(async (dex) => Promise.all([readAccount(owner, dex), readOpenOrders(owner, dex)]).catch(() => null)));
        // Every dex or none: a dex not read would look like its Guards gone.
        if (useTrading.getState().owner !== owner || reads.some((read) => read === null)) return;
        const whole = reads as readonly (readonly [Awaited<ReturnType<typeof readAccount>>, readonly PerpOrder[]])[];
        orders(owner, whole.flatMap(([, list]) => list));
        positions(whole.flatMap(([account]) => account.positions));
        // Fills only where the person asked to hear of them: one more public read.
        if (settingsNow().fillNotify) {
          const list = await readFills(owner).catch(() => null);
          if (list && useTrading.getState().owner === owner) fills(list);
        }
      } finally {
        reading = false;
      }
    };
    const timer = setInterval(() => void hidden(), HIDDEN_EVERY_MS);
    return () => {
      off();
      clearInterval(timer);
    };
  }, []);

  return null;
}
