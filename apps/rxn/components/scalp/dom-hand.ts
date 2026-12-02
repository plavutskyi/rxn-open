'use client';

import { create } from 'zustand';
import type { DomBook, DomBudget, DomMouse, DomOrder, DomPlace, DomPosition, DomReversePlan, DomRun, DomUnit, DomVerdict, DomVolume } from '../../engine/dom.ts';
import { DOM_VOLUME_ACTIVE, DOM_VOLUME_COUNT, DOM_VOLUMES_USD, domCapOf, domCoinVolumes, domDensityOf, domMouseOf, domVolumesOf } from '../../engine/dom.ts';

/**
 * The trading ladder's hand (`RXN_DOM`): what the desk's ladders (`Dom.tsx`, `DomDesk.tsx`) ask of whoever trades — the
 * live trading code behind the door (`components/trading/ScalpDom.tsx`) or Practice's paper account (`paper-hand.ts`) —
 * and what they tell it of the person's account. The ladder reaches no trading code: it draws the book, decides a press
 * by the engine's rules (`engine/dom.ts`) and hands the plan here; the hand checks it, asks for a confirmation unless
 * one-click is on, sends it, and answers.
 *
 * Without a hand (a build that does not trade, outside Practice) the ladder reads only and says why.
 *
 * The desk's own choices live here too, on this device: the school of the mouse, whether a click may trade at all, the
 * ceiling of one click, the five working volumes and the density thresholds of each market.
 */

/** A take-profit or a stop on the position, at its trigger; `oid` — the order to move when it is dragged. */
export type DomExit = Readonly<{ kind: 'tp' | 'sl'; price: number; oid?: number }>;

/** What the person holds on one market, as the ladder draws it. */
export type DomHolding = Readonly<{
  /** Resting limits and stop entries: what a drag moves (limits) and a cancel takes. */
  orders: readonly DomOrder[];
  exits: readonly DomExit[];
  position: DomPosition | null;
  /** The closing fee's rate on this market, a fraction: what «closing here» counts. */
  exitRate: number;
  /** Orders being cancelled or moved now: drawn as going. */
  pending: readonly number[];
  /** Whether the Guard stands for this market (it places itself on a position); null — not offered here. */
  guard?: boolean | null;
}>;

/**
 * How an order of the ladder's went: Hyperliquid's (or the paper account's) answer, and how long from the send to it;
 * `verdict` — what it became, said honestly (`domVerdict`: a silence is «may have gone», never «not sent»), with what
 * filled of a part; `run` — a close's or a reverse's end, once the account was read again after it.
 */
export type DomAnswer = Readonly<{ ok: boolean; ms: number | null; said: string | null; verdict?: DomVerdict; filled?: number | null; run?: DomRun }>;

export type DomHand = Readonly<{
  /** The live account or Practice's paper one. */
  kind: 'live' | 'paper';
  /** Why the ladder cannot place now, in words (trading off, no wallet, Panic running); null — it can. */
  blocked: string | null;
  /** Trading is not on for this account in this browser (no wallet, or its key not approved): the ticket turns it on. */
  off?: boolean;
  /** One-click: an order goes without a confirmation. */
  armed: boolean;
  /**
   * The order the press would place, as the ticket says it before its button: its fee, how far its liquidation stands
   * and what is at risk; null while it cannot be said.
   */
  preview: (coin: string, plan: DomPlace) => string | null;
  /**
   * Places the plan: reviewed unless one-click; null — not sent (the confirmation closed, or held before it went).
   * `recheck` asks the ladder's book again as a confirmation is pressed — the words of why it may not go now, or null.
   */
  place: (coin: string, plan: DomPlace, book: DomBook, recheck?: () => string | null) => Promise<DomAnswer | null>;
  /** Moves resting limits, or the position's take-profit or stop, to a price: reviewed unless one-click, as a drag on the chart is. */
  move: (coin: string, oids: readonly number[], price: number) => Promise<DomAnswer | null>;
  /** Cancels orders at once: a way out is never reviewed. */
  cancel: (coin: string, oids: readonly number[]) => Promise<DomAnswer | null>;
  /** A take-profit or a stop-loss on the whole position at a price, in place of the one of that kind. */
  exit?: (coin: string, kind: 'tp' | 'sl', price: number) => Promise<DomAnswer | null>;
  /**
   * Closes the whole position at the market: a way out, asked first only where the person turned on «Confirm before a
   * close». Done once the account read after it is flat (`domRunClose`).
   */
  close?: (coin: string) => Promise<DomAnswer | null>;
  /**
   * Turns the position round as the plan says (`domReverse`): closed, read flat, then opened as large the other way —
   * reviewed with its numbers unless one-click; done once the account read after it holds the new position. `recheck`
   * asks the ladder's book and the position again as the confirmation is pressed: the words of why it may not go now.
   */
  flip?: (coin: string, plan: DomReversePlan, recheck?: () => string | null) => Promise<DomAnswer | null>;
  /** Cancels every order of the market but the position's own exits and the Guard. */
  cancelAll?: (coin: string) => Promise<DomAnswer | null>;
  /** The Guard of a market on or off, as the ticket's switch does. */
  setGuard?: (coin: string, on: boolean) => void;
}>;

const NONE: DomHolding = { orders: [], exits: [], position: null, exitRate: 0, pending: [] };

export const useDomHand = create<{
  hand: DomHand | null;
  holdings: Readonly<Record<string, DomHolding>>;
  /** The address's requests as last read, less what was sent since; null — not read (Practice has none). */
  budget: DomBudget | null;
  /** The markets on the desk now: the hand says what it holds of each, the Guard's switch at least. */
  desk: readonly string[];
  setHand: (hand: DomHand | null) => void;
  setHoldings: (holdings: Readonly<Record<string, DomHolding>>) => void;
  setBudget: (budget: DomBudget | null) => void;
  setDesk: (desk: readonly string[]) => void;
}>((set, get) => ({
  hand: null,
  holdings: {},
  budget: null,
  desk: [],
  setHand: (hand) => set({ hand }),
  setHoldings: (holdings) => set({ holdings }),
  setBudget: (budget) => set({ budget }),
  setDesk: (desk) => {
    if (desk.join() !== get().desk.join()) set({ desk });
  },
}));

/** What the person holds on a market; nothing while no hand says. */
export function useHolding(coin: string): DomHolding {
  return useDomHand((st) => st.holdings[coin] ?? NONE);
}

/**
 * Lends a hand to the ladder while the component that made it stands; the ladder's holdings go with it. A hand set by
 * another (the paper one after the live one) is never taken back by the one before.
 */
export function lendHand(hand: DomHand): () => void {
  const owner = handOwner();
  owner.lend(hand);
  return owner.release;
}

/**
 * One maker of hands: each new hand it lends (one-click turned on, trading turned off) takes the place of its last one
 * and keeps what the ladder holds — the position never leaves the foot for a change of a switch. Only its release, with
 * its own hand still standing, takes the holdings and the requests away.
 */
export function handOwner(): Readonly<{ lend: (hand: DomHand) => void; release: () => void }> {
  const mine = new Set<DomHand>();
  return {
    lend: (hand) => {
      mine.add(hand);
      useDomHand.getState().setHand(hand);
    },
    release: () => {
      const now = useDomHand.getState();
      const own = now.hand !== null && mine.has(now.hand);
      mine.clear();
      if (!own) return;
      now.setHand(null);
      now.setHoldings({});
      now.setBudget(null);
    },
  };
}

/* ------------------------------------------------------------------- the pointer let go -- */

/** Whether a button of the pointer is down now, as the page last heard it. */
let pointerDown = false;
let pointerWatched = false;
const pointerWaits = new Set<() => void>();
/**
 * Starts hearing the pointer's buttons: at once, as the desk's code loads, and again (it is once) as the live hand
 * stands — so the first confirmation of a visit already knows the press that asked for it is still down.
 */
export function watchPointer(): void {
  if (pointerWatched || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  pointerWatched = true;
  const up = () => {
    pointerDown = false;
    for (const run of [...pointerWaits]) run();
    pointerWaits.clear();
  };
  window.addEventListener('pointerdown', () => void (pointerDown = true), true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', up, true);
  window.addEventListener('blur', up);
}

watchPointer();

/** How long a menu the browser opens for the right button is kept off the confirmation after the button comes up, ms. */
const MENU_AFTER_MS = 600;

/**
 * Resolves once the press that asked for a confirmation is let go — and the browser's own menu for a right button, which
 * some systems open as it comes up, has been kept off: the confirmation never opens under the pointer still down, nor
 * under that menu.
 */
export function pointerSettled(): Promise<void> {
  watchPointer();
  if (typeof window === 'undefined') return Promise.resolve();
  /* The window of this press: the menu is let through again on the same one, once — the last wait set is the one kept. */
  const own = window;
  const noMenu = (event: Event) => event.preventDefault();
  own.addEventListener('contextmenu', noMenu, true);
  const done = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  let timer: ReturnType<typeof setTimeout> | null = null;
  const unblock = (after: number) => {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => own.removeEventListener('contextmenu', noMenu, true), after);
  };
  if (!pointerDown) {
    unblock(MENU_AFTER_MS);
    return done();
  }
  /* A pointer whose release the page never hears (it left the window) keeps nothing blocked for long. */
  unblock(10_000);
  return new Promise<void>((resolve) => {
    pointerWaits.add(() => {
      unblock(MENU_AFTER_MS);
      void done().then(resolve);
    });
  });
}

/* ------------------------------------------------------------------- the device's choices -- */

const read = (key: string): unknown => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
};
const write = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Kept for this page only. */
  }
};

/** Where this device keeps the desk's choices. */
export const DOM_PREFS_STORE = 'rxn.desk.dom.prefs.v1';

export type DomPrefs = Readonly<{
  /** The school of the mouse; null — never chosen: the desk asks on the first visit. */
  mouse: DomMouse | null;
  /** A click on a ladder may trade on this device: off until the person turns it on. */
  click: boolean;
  /** The ceiling of one click, in dollars. */
  cap: number;
  /** Density thresholds in dollars, by market; a market without its own starts from its book. */
  densities: Readonly<Record<string, readonly [number, number]>>;
  /** The tape beside the ladders leaves out orders worth less than this, in dollars. */
  tapeMin: number;
}>;

/** The tape's filters, in dollars: every order, or those worth at least this. */
export const DOM_TAPE_FILTERS: readonly number[] = [0, 1_000, 10_000, 100_000];

/** The choices a device starts with: no school yet, clicks that do not trade, the default ceiling. */
export function domPrefsOf(raw: unknown): DomPrefs {
  const kept = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const densities: Record<string, readonly [number, number]> = {};
  if (kept.densities && typeof kept.densities === 'object') {
    for (const [coin, value] of Object.entries(kept.densities as Record<string, unknown>)) {
      const pair = domDensityOf(value);
      if (pair) densities[coin] = pair;
    }
  }
  const tapeMin = typeof kept.tapeMin === 'number' && DOM_TAPE_FILTERS.includes(kept.tapeMin) ? kept.tapeMin : 0;
  return { mouse: domMouseOf(kept.mouse), click: kept.click === true, cap: domCapOf(kept.cap), densities, tapeMin };
}

export const useDomPrefs = create<DomPrefs & { loaded: boolean; load: () => void; set: (next: Partial<DomPrefs>) => void }>((set, get) => ({
  ...domPrefsOf(null),
  loaded: false,
  load: () => {
    if (get().loaded) return;
    set({ ...domPrefsOf(read(DOM_PREFS_STORE)), loaded: true });
  },
  set: (next) => {
    const now = get();
    const kept = domPrefsOf({ mouse: now.mouse, click: now.click, cap: now.cap, densities: now.densities, tapeMin: now.tapeMin, ...next });
    set(kept);
    write(DOM_PREFS_STORE, kept);
  },
}));

/** Where this device keeps the working volumes; the ladder's first single size stood under `rxn.desk.dom.v1`. */
export const DOM_VOLUMES_STORE = 'rxn.desk.dom.volumes.v1';
const FIRST_SIZE_STORE = 'rxn.desk.dom.v1';

export type DomVolumes = Readonly<{
  unit: DomUnit;
  /** Five volumes in dollars, the same on every market. */
  usd: readonly number[];
  /** Five volumes in coins, by market: a coin's size means nothing on another. */
  coins: Readonly<Record<string, readonly number[]>>;
  /** The volume a click places: 0 to 4, keys 1 to 5. */
  active: number;
}>;

export function domVolumesStateOf(raw: unknown, firstSize: unknown = null): DomVolumes {
  const kept = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  const usd = domVolumesOf(kept?.usd);
  const coins: Record<string, readonly number[]> = {};
  if (kept?.coins && typeof kept.coins === 'object') {
    for (const [coin, value] of Object.entries(kept.coins as Record<string, unknown>)) {
      const list = domVolumesOf(value, []);
      if (list.length === DOM_VOLUME_COUNT) coins[coin] = list;
    }
  }
  const active = typeof kept?.active === 'number' && Number.isInteger(kept.active) && kept.active >= 0 && kept.active < DOM_VOLUME_COUNT ? kept.active : null;
  /* A device that kept the first single size starts on the same volume, where it is one of the five. */
  const first = kept ? -1 : usd.indexOf(Number(firstSize));
  return { unit: kept?.unit === 'coin' ? 'coin' : 'usd', usd, coins, active: active ?? (first >= 0 ? first : DOM_VOLUME_ACTIVE) };
}

export const useDomVolumes = create<
  DomVolumes & {
    loaded: boolean;
    load: () => void;
    pick: (index: number) => void;
    setUnit: (unit: DomUnit) => void;
    /** One volume typed anew: in dollars, or in coins of `coin`. */
    edit: (index: number, amount: number, coin: string, price: number | null, szDecimals: number | null) => void;
  }
>((set, get) => {
  const keep = () => {
    const { unit, usd, coins, active } = get();
    write(DOM_VOLUMES_STORE, { unit, usd, coins, active });
  };
  return {
    ...domVolumesStateOf(null),
    loaded: false,
    load: () => {
      if (get().loaded) return;
      let first: unknown = null;
      try {
        first = localStorage.getItem(FIRST_SIZE_STORE);
      } catch {
        first = null;
      }
      set({ ...domVolumesStateOf(read(DOM_VOLUMES_STORE), first), loaded: true });
    },
    pick: (index) => {
      if (!(Number.isInteger(index) && index >= 0 && index < DOM_VOLUME_COUNT)) return;
      set({ active: index });
      keep();
    },
    setUnit: (unit) => {
      set({ unit });
      keep();
    },
    edit: (index, amount, coin, price, szDecimals) => {
      if (!(Number.isInteger(index) && index >= 0 && index < DOM_VOLUME_COUNT) || !(Number.isFinite(amount) && amount > 0)) return;
      const now = get();
      if (now.unit === 'usd') {
        const usd = [...now.usd];
        usd[index] = amount;
        set({ usd: domVolumesOf(usd, now.usd) });
      } else {
        const base = now.coins[coin] ?? (price && szDecimals !== null ? domCoinVolumes(now.usd, price, szDecimals) : null);
        if (!base) return;
        const list = [...base];
        list[index] = amount;
        set({ coins: { ...now.coins, [coin]: domVolumesOf(list, base) } });
      }
      keep();
    },
  };
});

/** The five volumes of a market in the unit the device trades in: coins start from the dollars at the price now. */
export function volumesFor(state: DomVolumes, coin: string, price: number | null, szDecimals: number | null): readonly number[] | null {
  if (state.unit === 'usd') return state.usd;
  return state.coins[coin] ?? (price && szDecimals !== null ? domCoinVolumes(state.usd, price, szDecimals) : null);
}

/** The volume a click on a market places now. */
export function activeVolume(state: DomVolumes, coin: string, price: number | null, szDecimals: number | null): DomVolume | null {
  const list = volumesFor(state, coin, price, szDecimals);
  const amount = list?.[state.active];
  return amount && amount > 0 ? { unit: state.unit, amount } : null;
}

export { DOM_VOLUMES_USD };
