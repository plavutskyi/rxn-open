/**
 * The terminal's keys: a key for each of the position's tools and the chase, on the market on screen. The
 * scalper's desk keeps the core's own keys besides (`ScalpKeys`: Shift with a letter); these are plain letters, so the
 * two never meet. With `RXN_SPEED` two more: a buy at the best bid and a sell at the best ask (`bestOrderOf`).
 *
 * - **Off until turned on**, on this device: a person who never asked for keys never trades by one by mistake.
 * - **No key sends an order without one-click.** With the keys on and one-click off, a key says what it would do and
 *   that one-click is what lets it; «?» works always, and lists every key.
 * - **The person's own keys**: each action takes a letter, a digit, an arrow or F1–F12 (`isHotkeyCode`) — never Space or
 *   Tab, which press the focused button and move the focus — one action per key; «?» stays «?». Read by the key's place (`KeyboardEvent.code`), so a Ukrainian
 *   layout presses the same keys as an English one. Never with Ctrl, Alt or Cmd, never in a field.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { wirePrice } from '../../engine/market.ts';
import { SPEED } from '../network.ts';
import { marginOf, requestOf, tradeLeverage, type TicketForm } from './form.ts';
import type { MarginMode, OrderRequest, Side } from './tools/types.ts';

/** The keys an action may take: letters, digits, the number pad's digits, arrows, F1–F12. */
const HOTKEY_CODE = /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow(Up|Down|Left|Right)|F([1-9]|1[0-2]))$/;

export function isHotkeyCode(value: unknown): value is string {
  return typeof value === 'string' && HOTKEY_CODE.test(value);
}

/**
 * Every action the keys know, in the terminal's order — a key kept on two actions goes to the first. The two at the best
 * price stand last: a key the person gave another action before them stays that action's.
 */
export const ALL_HOTKEY_ACTIONS = ['chaseBuy', 'chaseSell', 'stopChase', 'flatten', 'flip', 'breakeven', 'reduceHalf', 'cancelMarket', 'bidBuy', 'askSell'] as const;
export type HotkeyAction = (typeof ALL_HOTKEY_ACTIONS)[number];
/**
 * A person's keys: each action's key. `null` — the person took it away; kept so, an action that came after their keys
 * were set (`ADDED_LATER`) does not take its default back.
 */
export type Hotkeys = Readonly<Partial<Record<HotkeyAction, string | null>>>;

/** The actions that came after the keys first shipped: a set kept before them does not name them. */
const ADDED_LATER: readonly HotkeyAction[] = ['bidBuy', 'askSell'];

/** The actions a build offers: the two at the best price only with `RXN_SPEED`. */
export function hotkeyActionsFor(speed: boolean): readonly HotkeyAction[] {
  return speed ? ALL_HOTKEY_ACTIONS : ALL_HOTKEY_ACTIONS.filter((action) => !ADDED_LATER.includes(action));
}

/** This build's actions, in the terminal's order: what «?» lists and a key may ask for. */
export const HOTKEY_ACTIONS: readonly HotkeyAction[] = hotkeyActionsFor(SPEED);

/* Each action's name is the page's words: `trade` `hotkeys.action.<action>`. */
const DEFAULT_KEYS: Readonly<Record<HotkeyAction, string>> = {
  chaseBuy: 'KeyB',
  chaseSell: 'KeyS',
  stopChase: 'KeyC',
  flatten: 'KeyF',
  flip: 'KeyR',
  breakeven: 'KeyE',
  reduceHalf: 'KeyH',
  cancelMarket: 'KeyX',
  /* At the best price: side by side at the left, where the hand on Shift is. */
  bidBuy: 'KeyQ',
  askSell: 'KeyW',
};

/** Each of a build's actions with its own key. */
export function hotkeysDefaultFor(actions: readonly HotkeyAction[] = HOTKEY_ACTIONS): Hotkeys {
  return Object.fromEntries(actions.map((action) => [action, DEFAULT_KEYS[action]]));
}

export const HOTKEYS_DEFAULT: Hotkeys = hotkeysDefaultFor();

/** What may open or add to a position. Still under one-click — a key sends nothing without it. */
export function hotkeyOpens(action: HotkeyAction): boolean {
  return action === 'chaseBuy' || action === 'chaseSell' || action === 'flip' || action === 'bidBuy' || action === 'askSell';
}

/** «?»: the list of keys, always. */
export function isHelp(press: Readonly<{ key: string }>): boolean {
  return press.key === '?';
}

/**
 * A person's keys read back from the browser: known actions, allowed keys, one action per key. An action that came after
 * the set was kept (`ADDED_LATER`) and that it does not name has no key (`null`): a person whose keys already trade never
 * gets a new order key by itself — they give it one under «?», or take the defaults. A taken or disallowed key of such an
 * action is `null` too, so a key freed later never becomes an order key by itself. What the set says of an action this
 * build does not offer (`RXN_SPEED` off) is kept as it was, for a build that offers it.
 */
export function sanitizeHotkeys(raw: unknown, actions: readonly HotkeyAction[] = HOTKEY_ACTIONS): Hotkeys {
  const value = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!value) return hotkeysDefaultFor(actions);
  const out: Partial<Record<HotkeyAction, string | null>> = {};
  const taken = new Set<string>();
  for (const action of actions) {
    const code = value[action];
    if (!isHotkeyCode(code) || taken.has(code)) {
      if (ADDED_LATER.includes(action)) out[action] = null;
      continue;
    }
    taken.add(code);
    out[action] = code;
  }
  for (const action of ADDED_LATER) {
    const kept = value[action];
    if (!actions.includes(action) && (kept === null || isHotkeyCode(kept))) out[action] = kept;
  }
  return out;
}

/**
 * Give an action a key: the key leaves the action that had it; null takes the action's key away. An action of
 * `ADDED_LATER` left without a key is kept as `null`, so the next read does not give it its default again.
 */
export function bindHotkey(keys: Hotkeys, action: HotkeyAction, code: string | null): Hotkeys {
  const out: Partial<Record<HotkeyAction, string | null>> = {};
  const off = (name: HotkeyAction) => {
    if (ADDED_LATER.includes(name)) out[name] = null;
  };
  for (const [name, value] of Object.entries(keys) as [HotkeyAction, string | null][]) {
    if (name === action) continue;
    if (value !== null && value === code) off(name);
    else out[name] = value;
  }
  if (code !== null && isHotkeyCode(code)) out[action] = code;
  else off(action);
  return out;
}

/** The action a press asks for, or null: never with Ctrl, Alt or Cmd, never a key held down, never Shift (the core's). */
export function hotkeyOf(keys: Hotkeys, press: Readonly<{ code: string; ctrl: boolean; alt: boolean; meta: boolean; shift: boolean; repeat: boolean }>, actions: readonly HotkeyAction[] = HOTKEY_ACTIONS): HotkeyAction | null {
  if (press.ctrl || press.alt || press.meta || press.shift || press.repeat) return null;
  for (const action of actions) if (keys[action] === press.code) return action;
  return null;
}

/** A key as it is printed: «B», «5», «←», «F2». */
export function keyLabel(code: string | null | undefined): string {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  const arrows: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
  return arrows[code] ?? code;
}

/* ------------------------------------------------------- at the best price -- */

/** How old the book's top may be, on the page's clock, and still be priced from: the smart order's Passive's own rule. */
export const BEST_TOP_STALE_MS = 30_000;

/** The book's top as the page heard it, and when (the page's clock). */
export type TopHeard = Readonly<{ bid: number | null; ask: number | null; at: number }>;

/** Why a key at the best price sends nothing: the ticket's size is a risk, there is no top, it is old, or no amount. */
export type BestRefusal = 'RISK' | 'NO_PRICE' | 'STALE' | 'NO_AMOUNT';

/**
 * A key at the best price (gap 4 of the desk's table): a buy at the best bid, a sell at the best ask — a
 * post-only limit, the ticket's amount in USDC or coins, at the ticket's leverage (a held position's own) and margin,
 * reduce-only as the ticket says; no TP or SL, as a chase from a key carries none (the position's Guard stands). The
 * price is the engine's Passive, set where the order is checked (`rest` to `tools.placeOrder`, `engine/smart-order.ts`
 * `passivePrice`): the best price of its side, never at or through the middle — the one the request names here is only
 * where it starts. As a manual post-only it pays RXN no fee. Nothing is sent from a top older than
 * `BEST_TOP_STALE_MS`, from a socket that is down, or from a crossed book.
 */
export function bestOrderOf(
  input: Readonly<{
    side: Side;
    coin: string;
    form: TicketForm;
    market: Readonly<{ coin: string; maxLeverage: number; szDecimals: number; isolatedOnly: boolean }>;
    held: Readonly<{ leverage: number; margin: MarginMode }> | null;
    top: TopHeard | null;
    live: boolean;
    now: number;
  }>,
): Readonly<{ ok: true; request: OrderRequest; rest: Readonly<{ bid: number; ask: number }> }> | Readonly<{ ok: false; why: BestRefusal }> {
  const { side, form, market, held, top } = input;
  /* A size by risk is the loss at a stop this order does not carry: the key never reads it as margin. */
  if (form.unit === 'risk') return { ok: false, why: 'RISK' };
  if (!top || top.bid === null || top.ask === null || !(top.bid > 0) || !(top.ask > top.bid)) return { ok: false, why: 'NO_PRICE' };
  if (!input.live || !(input.now - top.at <= BEST_TOP_STALE_MS)) return { ok: false, why: 'STALE' };
  const own = side === 'long' ? top.bid : top.ask;
  const keyed: TicketForm = { ...form, kind: 'limit', tif: 'Alo', tpsl: false, price: wirePrice(own, market.szDecimals) };
  const request = requestOf(keyed, input.coin, side, tradeLeverage(form, market, held), marginOf(form, market, held));
  if (!request) return { ok: false, why: 'NO_AMOUNT' };
  return { ok: true, request, rest: { bid: top.bid, ask: top.ask } };
}
