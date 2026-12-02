import { create } from 'zustand';
import { SPEED } from '../../lib/network.ts';

/**
 * The markets pinned to the Scalp desk (flag `RXN_MULTI`): two to four the person keeps beside the desk's own
 * market, each with its own book and tape (`MultiDesk.tsx`). The rules are pure and tested (`tests/scalp-multi.test.mjs`);
 * the list is kept on this device under one key, read once and followed when another window of the same device changes
 * it (a tab, a block on another monitor, a desk window of the desktop app). Relative imports only.
 *
 * The desk's market — the one the chart, its ladder, the ticket and the keys trade — is always on the desk: pinned, it
 * stands in its place; not pinned, it stands first, with «Pin» on its head. Nothing here trades: a click on a market
 * makes it the desk's market (`useMarket.select`), and an order goes the way it goes from the chart.
 */

/** Where the device keeps the list: one of the desk's own keys (`rxn.desk.*`, the Cookie Policy's «Settings and layout»). */
export const PINNED_KEY = 'rxn.desk.pinned.v1';

/** As many markets as the desk holds pinned. */
export const MAX_PINNED = 4;

/** A market's symbol as the venue names it: letters, digits and a few joints (`xyz:TSLA`), never a path or a script. */
const SYMBOL = /^[A-Za-z0-9._:-]{1,64}$/;

export const isSymbol = (value: unknown): value is string => typeof value === 'string' && SYMBOL.test(value);

/** What the device kept: its symbols in order, each once, at most four. Anything else — nothing, broken, foreign — is none. */
export function readPinned(raw: string | null | undefined): string[] {
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  const kept: string[] = [];
  for (const item of value) if (isSymbol(item) && !kept.includes(item) && kept.length < MAX_PINNED) kept.push(item);
  return kept;
}

/** The list with a market pinned at its end; the same list when it is there already, full, or not a market. */
export function pinIn(list: readonly string[], coin: string): readonly string[] {
  if (!isSymbol(coin) || list.includes(coin) || list.length >= MAX_PINNED) return list;
  return [...list, coin];
}

/** The list without a market; the same list when it was not there. */
export function unpinIn(list: readonly string[], coin: string): readonly string[] {
  return list.includes(coin) ? list.filter((c) => c !== coin) : list;
}

export type Tile = Readonly<{
  coin: string;
  /** Kept on the device: its head has «Unpin». */
  pinned: boolean;
  /** The desk's market: the chart, its ladder, the ticket and the keys trade it; its book tells the keys its age. */
  active: boolean;
}>;

/**
 * The markets on the desk, in the order they stand: the pinned ones where the person put them — the desk's market among
 * them in its own place, so a click never moves a market — or, not pinned, the desk's market first. One market alone is
 * the desk as it was.
 */
export function tilesOf(pinned: readonly string[], desk: string): Tile[] {
  const tiles = pinned.map((coin) => ({ coin, pinned: true, active: coin === desk }));
  return pinned.includes(desk) ? tiles : [{ coin: desk, pinned: false, active: true }, ...tiles];
}

/**
 * Whether a pinned market can stand on the desk: `known` — the venue lists it; `reading` — its dex's list is still to
 * come; `gone` — the venue's list came and does not name it (delisted, or a typo kept on the device). Only a known one
 * gets a book and a tape and may become the desk's market: the page would put BTC on the chart for a market it does
 * not know.
 */
export type MarketState = 'known' | 'reading' | 'gone';

export function marketStateOf(
  coin: string,
  venue: Readonly<{ known: Readonly<Record<string, unknown>>; listed: boolean; dexes: readonly string[]; dexList: readonly Readonly<{ name: string }>[] }>,
): MarketState {
  if (venue.known[coin]) return 'known';
  const at = coin.indexOf(':');
  if (at < 0) return venue.listed ? 'gone' : 'reading';
  const dex = coin.slice(0, at);
  if (venue.dexes.includes(dex)) return 'gone';
  // A dex the venue no longer lists at all is gone; one it lists is read in its turn.
  return venue.dexList.length > 0 && !venue.dexList.some((d) => d.name === dex) ? 'gone' : 'reading';
}

/**
 * After the desk's market changes, keys that open, close or clear a market wait this long — as the desktop app's keys wait
 * after its window comes to the front (`FOCUS_SETTLE_MS` of `apps/rxn-desktop/bridge/bridge.js`): a press meant for the
 * market that was on the chart never trades the one that came.
 */
export const SETTLE_MS = 1_000;

/**
 * What a press on a market's tile does: `trade` — the market comes onto the chart; `armed` — nothing, and the block says
 * how: with one-click on, a single press on a book or a tape could be taken for a look, and the very next key would open
 * a position there at once — only the market's name (its own button) or a double click bring it then. Null — nothing: the
 * market is on the chart already, the venue does not list it, or the press is on one of its own controls.
 */
export function pressOf(tile: Readonly<{ active: boolean; known: boolean }>, press: Readonly<{ control: boolean; armed: boolean; double: boolean }>): 'trade' | 'armed' | null {
  if (tile.active || !tile.known || press.control) return null;
  if (press.double) return 'trade';
  return press.armed ? 'armed' : 'trade';
}

/** A key press as the desk's keys read it. */
export type KeyPress = Readonly<{ code: string; key: string; shift: boolean; ctrl: boolean; alt: boolean; meta: boolean; repeat: boolean; inField: boolean }>;

/**
 * What a key asks of the desk:
 * - `opens` — it may open or add to a position: the core's Shift B · S; the terminal's chase buy, chase sell and flip;
 * - `closes` — it trades the position that stands: the core's Shift C (close at the market); the terminal's flatten,
 *   half and breakeven (an order on the position);
 * - `clears` — it takes back every order of the market but the Guard, the position's stop and take-profit too: the
 *   core's Shift X (the chart's «cancel all»);
 * - `cancels` — it takes back orders and leaves the position's exits, or only stops: the terminal's cancel (its own
 *   «exits kept»), its stop chase, and Esc, which leaves one-click;
 * - `other` — the desk's own but none of these: Shift A, the size;
 * - null — not the desk's at all (a field, Ctrl, Alt or ⌘, any other key): it stays the page's.
 */
export type KeyKind = 'opens' | 'closes' | 'clears' | 'cancels' | 'other';

/** The core's keys (`SCALP_KEYS` of `@ryntra/core/chart/scalp`), by what they do: a test holds the two together. */
const CORE_KEYS: readonly Readonly<{ code: string; shift: boolean; kind: KeyKind }>[] = [
  { code: 'KeyB', shift: true, kind: 'opens' },
  { code: 'KeyS', shift: true, kind: 'opens' },
  { code: 'KeyC', shift: true, kind: 'closes' },
  { code: 'KeyX', shift: true, kind: 'clears' },
  { code: 'KeyA', shift: true, kind: 'other' },
  { code: 'ArrowUp', shift: true, kind: 'other' },
  { code: 'ArrowDown', shift: true, kind: 'other' },
  { code: 'Escape', shift: false, kind: 'cancels' },
];

/**
 * The terminal's own keys, as the person set them on this device (`rxn.hotkeys.v1`, read, never written here):
 * on or off, and each action's key. Its rules are `lib/trading/hotkeys.ts` — the trading code's, which this desk does not
 * import (`tests/door.test.mjs`); a test holds the defaults and what opens to it. With `RXN_SPEED` the two at
 * the best price too: a buy at the best bid and a sell at the best ask open.
 */
export const TERMINAL_KEYS_STORE = 'rxn.hotkeys.v1';
const TERMINAL_DEFAULTS: Readonly<Record<string, string>> = { chaseBuy: 'KeyB', chaseSell: 'KeyS', stopChase: 'KeyC', flatten: 'KeyF', flip: 'KeyR', breakeven: 'KeyE', reduceHalf: 'KeyH', cancelMarket: 'KeyX', bidBuy: 'KeyQ', askSell: 'KeyW' };
const TERMINAL_KINDS: Readonly<Record<string, KeyKind>> = { chaseBuy: 'opens', chaseSell: 'opens', flip: 'opens', flatten: 'closes', reduceHalf: 'closes', breakeven: 'closes', stopChase: 'cancels', cancelMarket: 'cancels', bidBuy: 'opens', askSell: 'opens' };
/** The terminal's actions that came after its keys first shipped: offered only with `RXN_SPEED`. */
const TERMINAL_ADDED_LATER: readonly string[] = ['bidBuy', 'askSell'];

export type TerminalKeys = Readonly<{ on: boolean; kinds: Readonly<Record<string, KeyKind>> }>;

/**
 * The person's terminal keys from what the device kept: off, unless kept on; each action's key as kept — the defaults only
 * when no keys were kept at all — as the terminal reads them (`sanitizeHotkeys`): an action the terminal added later
 * (`TERMINAL_ADDED_LATER`) that a kept set does not name has no key. `speed` — the build offers the two at the best price
 * (`RXN_SPEED`).
 */
export function terminalKeysOf(raw: string | null | undefined, speed: boolean = SPEED): TerminalKeys {
  let value: unknown = null;
  try {
    value = raw ? JSON.parse(raw) : null;
  } catch {
    value = null;
  }
  const kept = value && typeof value === 'object' ? (value as { on?: unknown; keys?: unknown }) : null;
  const on = kept?.on === true;
  const given = kept?.keys && typeof kept.keys === 'object' ? (kept.keys as Record<string, unknown>) : null;
  const kinds: Record<string, KeyKind> = {};
  for (const [action, fallback] of Object.entries(TERMINAL_DEFAULTS)) {
    const later = TERMINAL_ADDED_LATER.includes(action);
    if (later && !speed) continue;
    const code = given ? given[action] : fallback;
    // A key taken away (null) is no key; a key the terminal would not take is none either.
    if (typeof code !== 'string' || !/^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow(Up|Down|Left|Right)|F([1-9]|1[0-2]))$/.test(code)) continue;
    // One action a key, the first in the terminal's order — as the terminal keeps them (`sanitizeHotkeys`, `hotkeyOf`).
    kinds[code] ??= TERMINAL_KINDS[action]!;
  }
  return { on, kinds };
}

/** What a key press asks of the desk (`KeyKind`), or null when it is not the desk's. */
export function keyKindOf(press: KeyPress, terminal: TerminalKeys): KeyKind | null {
  if (press.inField || press.ctrl || press.alt || press.meta) return null;
  const core = CORE_KEYS.find((k) => k.code === press.code && k.shift === press.shift);
  if (core) return core.kind;
  if (press.shift || press.repeat || !terminal.on) return null;
  return terminal.kinds[press.code] ?? null;
}

/**
 * Whether a key stops before any of the desk's keys hear it, and why:
 * - `elsewhere` — pressed in a market that is not on the chart. Every key of the desk's acts on the chart's market, not
 *   the one under the eye: only what takes orders back and leaves the position's exits goes on from there — the
 *   terminal's cancel, its stop chase, Esc. A close would close the chart's position, and Shift X would take its stop and
 *   take-profit away, while the person looks at another market's;
 * - `settling` — it would open, close or clear within `SETTLE_MS` of the chart's market changing.
 * Null — it goes on.
 */
export function keyHeld(kind: KeyKind | null, where: Readonly<{ offChart: boolean; sinceSwitch: number }>): 'elsewhere' | 'settling' | null {
  if (kind === null || kind === 'cancels') return null;
  if (where.offChart) return 'elsewhere';
  return kind !== 'other' && where.sinceSwitch < SETTLE_MS ? 'settling' : null;
}

/** Where the device keeps things, as a window has it; null where it keeps nothing (a private window, a server). */
function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

type PinnedState = {
  list: readonly string[];
  loaded: boolean;
  /** Reads the device's list once, then follows other windows of the device; later calls do nothing. */
  load: () => void;
  pin: (coin: string) => void;
  unpin: (coin: string) => void;
};

let following = false;

export const usePinned = create<PinnedState>((set, get) => {
  const keep = (list: readonly string[]) => {
    if (list === get().list) return;
    set({ list });
    try {
      storage()?.setItem(PINNED_KEY, JSON.stringify(list));
    } catch {
      /* A device that keeps nothing keeps the list for this visit. */
    }
  };
  return {
    list: [],
    loaded: false,
    load: () => {
      if (get().loaded) return;
      let raw: string | null = null;
      try {
        raw = storage()?.getItem(PINNED_KEY) ?? null;
      } catch {
        /* As above. */
      }
      set({ list: readPinned(raw), loaded: true });
      if (following || typeof window === 'undefined') return;
      following = true;
      // Another window of the device pinned or unpinned: this desk shows the same list.
      window.addEventListener('storage', (event) => {
        if (event.key === PINNED_KEY || event.key === null) set({ list: readPinned(event.key === null ? null : event.newValue) });
      });
    },
    pin: (coin) => keep(pinIn(get().list, coin)),
    unpin: (coin) => keep(unpinIn(get().list, coin)),
  };
});
