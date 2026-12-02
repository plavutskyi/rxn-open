'use client';

import { create } from 'zustand';
import { domHeldDown, domHeldOf, domHeldUp, type DomHeldKeys, type DomHeldKind } from '../../engine/dom.ts';

/**
 * The desk's keys (`RXN_DOM`): what a key does while the pointer is over a ladder — on that ladder's market. Two kinds:
 * - **held with a click** — V, a stop order; C, a take-profit or a stop-loss on the position (`DOM_HOLDS`);
 * - **pressed** — at the market, at the best price, close, cancel all, back to the price, a working volume, the step.
 *
 * Each is the person's to change, in the desk's «Keys» and in the terminal's own list (`?`). The defaults are CScalp's
 * where a browser leaves them free: T and Y at the market, A and S at the best price, V and C held, 1 to 5 the volumes;
 * the reverse has no key until the person gives it one. Never offered: what a browser or the system takes for itself —
 * any key with Ctrl, Alt or Cmd, F1–F12 (help, find, reload, the address bar, full screen, the tools), Space, Enter and
 * Tab (they press and move the focused button), Esc, Backspace, the arrows (they move along the ladder), «/» and «'»
 * (a quick find in Firefox) — and nothing with Shift, which is the column school's «at the market».
 *
 * Read by the key's place (`KeyboardEvent.code`), so a Ukrainian layout presses the same keys as an English one.
 * Pure but for the store at the end. Relative imports only.
 */

export const DOM_KEY_ACTIONS = ['buyMarket', 'sellMarket', 'buyBest', 'sellBest', 'close', 'cancelAll', 'centre', 'reverse', 'stepUp', 'stepDown', 'volume1', 'volume2', 'volume3', 'volume4', 'volume5', 'holdStop', 'holdExit'] as const;
export type DomKeyAction = (typeof DOM_KEY_ACTIONS)[number];
/** Each action's key, or null — none. */
export type DomKeys = Readonly<Record<DomKeyAction, string | null>>;

/** The two held with a click. */
export const DOM_HOLDS: readonly DomKeyAction[] = ['holdStop', 'holdExit'];
/** The kind a held key's action holds. */
export const heldKindOf = (action: DomKeyAction | null): DomHeldKind | null => (action === 'holdStop' ? 'stop' : action === 'holdExit' ? 'exit' : null);
/**
 * The keys that send an order: they need clicks to trade on this device, as a click does. A close is a way out — its key
 * works as the foot's Close does, clicks on or off — and asks first where the person asked for that.
 */
export const DOM_SENDS: readonly DomKeyAction[] = ['buyMarket', 'sellMarket', 'buyBest', 'sellBest', 'reverse'];

export const DOM_KEYS_DEFAULT: DomKeys = {
  buyMarket: 'KeyT',
  sellMarket: 'KeyY',
  buyBest: 'KeyA',
  sellBest: 'KeyS',
  close: 'KeyF',
  cancelAll: 'KeyX',
  centre: 'KeyZ',
  reverse: null,
  stepUp: 'Equal',
  stepDown: 'Minus',
  volume1: 'Digit1',
  volume2: 'Digit2',
  volume3: 'Digit3',
  volume4: 'Digit4',
  volume5: 'Digit5',
  holdStop: 'KeyV',
  holdExit: 'KeyC',
};

/** The keys a desk action may take: letters, digits, the number pad's digits, + and −, and a few marks no browser takes. */
const DESK_CODE = /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|NumpadAdd|NumpadSubtract|Equal|Minus|BracketLeft|BracketRight|Semicolon|Comma|Period|Backquote)$/;

export function isDeskCode(value: unknown): value is string {
  return typeof value === 'string' && DESK_CODE.test(value);
}

/** A press as the desk reads it. */
export type DeskPress = Readonly<{ code: string; ctrl: boolean; alt: boolean; meta: boolean; shift: boolean }>;

/** Whether a press may be given to an action: an allowed key, alone. */
export function bindable(press: DeskPress): boolean {
  return !press.ctrl && !press.alt && !press.meta && !press.shift && isDeskCode(press.code);
}

/** Kept keys read back: known actions, allowed keys, one action per key — the first in the list keeps a key named twice. */
export function domKeysOf(raw: unknown): DomKeys {
  const kept = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!kept) return DOM_KEYS_DEFAULT;
  const out = {} as Record<DomKeyAction, string | null>;
  const taken = new Set<string>();
  for (const action of DOM_KEY_ACTIONS) {
    const value = action in kept ? kept[action] : DOM_KEYS_DEFAULT[action];
    if (isDeskCode(value) && !taken.has(value)) {
      out[action] = value;
      taken.add(value);
    } else out[action] = null;
  }
  return out;
}

/** An action given a key — the key leaves the action that had it; null takes the action's key away. */
export function bindDomKey(keys: DomKeys, action: DomKeyAction, code: string | null): DomKeys {
  const out = { ...keys } as Record<DomKeyAction, string | null>;
  if (code !== null && !isDeskCode(code)) return keys;
  for (const name of DOM_KEY_ACTIONS) if (code !== null && out[name] === code) out[name] = null;
  out[action] = code;
  return out;
}

/** The action a press asks for: never with Ctrl, Alt, Cmd or Shift. */
export function domKeyOf(keys: DomKeys, press: DeskPress): DomKeyAction | null {
  if (press.ctrl || press.alt || press.meta || press.shift) return null;
  for (const action of DOM_KEY_ACTIONS) if (keys[action] === press.code) return action;
  return null;
}

/** A key as it is printed: «T», «5», «Num 5», «+», «−». */
export function deskKeyLabel(code: string | null | undefined): string {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const marks: Record<string, string> = { NumpadAdd: 'Num +', NumpadSubtract: 'Num −', Equal: '+', Minus: '−', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Comma: ',', Period: '.', Backquote: '`' };
  if (marks[code]) return marks[code]!;
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  return code;
}

/* ------------------------------------------------------------------- the device's keys -- */

export const DOM_KEYS_STORE = 'rxn.desk.dom.keys.v1';

export const useDomKeys = create<{ keys: DomKeys; loaded: boolean; load: () => void; bind: (action: DomKeyAction, code: string | null) => void; reset: () => void }>((set, get) => {
  const keep = (keys: DomKeys) => {
    set({ keys });
    try {
      localStorage.setItem(DOM_KEYS_STORE, JSON.stringify(keys));
    } catch {
      /* Kept for this page only. */
    }
  };
  return {
    keys: DOM_KEYS_DEFAULT,
    loaded: false,
    load: () => {
      if (get().loaded) return;
      let raw: unknown = null;
      try {
        raw = JSON.parse(localStorage.getItem(DOM_KEYS_STORE) ?? 'null');
      } catch {
        raw = null;
      }
      set({ keys: domKeysOf(raw), loaded: true });
    },
    bind: (action, code) => keep(bindDomKey(get().keys, action, code)),
    reset: () => keep(DOM_KEYS_DEFAULT),
  };
});

/**
 * What is held with the next click now: the stop key, the exit key, or nothing — wherever the pointer was when it went
 * down. Both may be held: the last one still down counts, and letting one go leaves the other (`domHeldDown`).
 */
export const useDomHeld = create<{ held: 'stop' | 'exit' | null; keys: DomHeldKeys; down: (kind: DomHeldKind) => void; up: (kind: DomHeldKind) => void; clear: () => void }>((set, get) => ({
  held: null,
  keys: [],
  down: (kind) => {
    const keys = domHeldDown(get().keys, kind);
    if (keys !== get().keys) set({ keys, held: domHeldOf(keys) });
  },
  up: (kind) => {
    const keys = domHeldUp(get().keys, kind);
    if (keys !== get().keys) set({ keys, held: domHeldOf(keys) });
  },
  clear: () => set({ keys: [], held: null }),
}));
