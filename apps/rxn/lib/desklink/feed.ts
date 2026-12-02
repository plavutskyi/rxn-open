import { create } from 'zustand';
import type { Print } from '../../engine/screen.ts';
import type { ClusterTrade } from '../../engine/cluster.ts';
import { tradeStream } from '../trades/hub.ts';
import { useMarket } from '../market/store.ts';
import { useSpot } from '../spot/store.ts';
import { Prints, Pulse } from './pulse.ts';

/**
 * The desk screener's memory in the browser: each market's price and rolling day noted as the page's market
 * data brings them (`pulse.ts`) — the perps of every dex with each new day the lists or their stream bring, the spot
 * pairs with each read of the spot list, every price again from the socket's middles every 15 s — and the trades of
 * the markets a screener watches, from the desk's one pipeline of trades (`lib/trades/hub.ts`, the buffer the order
 * books, the tape and the clusters read too: `holdPrints`). A hidden page notes nothing on the clock.
 */

const PRICES_EVERY_MS = 15_000;
/** New days are noted at most this often, however often the stream brings them: a day's moment is the moment it came. */
const DAYS_EVERY_MS = 2_000;

let pulse = new Pulse();
let prints = new Prints();

export const pulseOf = (): Pulse => pulse;
export const printsOf = (): Prints => prints;

/** A count that moves each time the memory takes something in: what a screen recounts by. */
export const usePulse = create<{ tick: number }>(() => ({ tick: 0 }));
const bump = () => usePulse.setState((st) => ({ tick: st.tick + 1 }));

function notePerps(t: number): void {
  const { lists, ctx, mids } = useMarket.getState();
  for (const list of Object.values(lists)) {
    for (const { coin } of list) {
      const day = ctx[coin];
      pulse.note(coin, t, mids[coin] ?? day?.midPx ?? day?.markPx ?? null, day?.dayNtlVlm ?? null);
    }
  }
}

function noteSpot(t: number): void {
  const { read, mids } = useSpot.getState();
  if (!read) return;
  for (const m of read.markets) pulse.note(m.coin, t, mids[m.coin] ?? m.mid ?? m.mark, m.volume24h);
}

function notePrices(t: number): void {
  const { lists, ctx, mids } = useMarket.getState();
  for (const list of Object.values(lists)) for (const { coin } of list) pulse.note(coin, t, mids[coin] ?? ctx[coin]?.markPx ?? null, null);
  const spot = useSpot.getState();
  for (const [coin, px] of Object.entries(spot.mids)) pulse.note(coin, t, px, null);
}

let starts = 0;
let stopAll: (() => void) | null = null;

/** Starts the memory for the page's life; every caller gets its stop, the memory stops with the last one. */
export function startPulse(): () => void {
  if (typeof window === 'undefined') return () => {};
  starts += 1;
  if (starts === 1) {
    let daysAt = 0;
    let dayTimer: ReturnType<typeof setTimeout> | null = null;
    const days = () => {
      dayTimer = null;
      daysAt = Date.now();
      notePerps(daysAt);
      bump();
    };
    const offMarket = useMarket.subscribe((st, before) => {
      if (st.ctx === before.ctx && st.lists === before.lists) return;
      if (dayTimer !== null) return;
      dayTimer = setTimeout(days, Math.max(0, DAYS_EVERY_MS - (Date.now() - daysAt)));
    });
    const offSpot = useSpot.subscribe((st, before) => {
      if (st.read === before.read) return;
      noteSpot(Date.now());
      bump();
    });
    notePerps(Date.now());
    noteSpot(Date.now());
    const pricesTimer = setInterval(() => {
      if (document.hidden) return;
      notePrices(Date.now());
      bump();
    }, PRICES_EVERY_MS);
    stopAll = () => {
      offMarket();
      offSpot();
      clearInterval(pricesTimer);
      if (dayTimer !== null) clearTimeout(dayTimer);
    };
  }
  let on = true;
  return () => {
    if (!on) return;
    on = false;
    starts -= 1;
    if (starts === 0) {
      stopAll?.();
      stopAll = null;
      pulse = new Pulse();
      prints = new Prints();
    }
  };
}

const printOf = (coin: string, t: ClusterTrade): Print => ({ coin, time: t.time, price: t.price, size: t.size, side: t.side, id: t.id });

/** How many screens hold each market's trades, and its release. */
const holds = new Map<string, { count: number; release: () => void }>();

/**
 * The trades of these markets heard from now on, from the desk's one trade stream of each, while held; returns the
 * release. A market held by two screens is heard once.
 */
export function holdPrints(coins: readonly string[]): () => void {
  if (typeof window === 'undefined') return () => {};
  const mine = [...new Set(coins)];
  for (const coin of mine) {
    const held = holds.get(coin);
    if (held) {
      held.count += 1;
      continue;
    }
    prints.start(coin, Date.now());
    const stream = tradeStream(coin);
    /* From now on: what the buffer already holds is the past the screen did not watch. */
    let cursor = stream.ring.nextSeq;
    const release = stream.listen(() => {
      const fresh: Print[] = [];
      cursor = stream.ring.forEachSince(cursor, (t) => fresh.push(printOf(coin, t)));
      if (fresh.length) prints.add(coin, fresh, Date.now());
    });
    holds.set(coin, { count: 1, release });
  }
  let on = true;
  return () => {
    if (!on) return;
    on = false;
    for (const coin of mine) {
      const held = holds.get(coin);
      if (!held) continue;
      held.count -= 1;
      if (held.count > 0) continue;
      held.release();
      holds.delete(coin);
      prints.stop(coin);
    }
  };
}
