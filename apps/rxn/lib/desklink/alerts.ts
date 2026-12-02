import { create } from 'zustand';
import { fireDensity, firePrices, fireSignal, logFired, type AlertRule, type Fired } from '../../engine/screen.ts';
import { isCoin, isSpotCoin } from '../market/hyperliquid.ts';
import { useMarket } from '../market/store.ts';
import { useSpot } from '../spot/store.ts';
import { deskBus } from './bus.ts';

/**
 * The desk's alerts: the person's rules — a price crossing a level, a wall in a book come or gone, a signal of
 * the screener — and what fired, both kept on this device only (`rxn.settings.deskAlerts.v1`, the Cookie Policy's
 * «Settings and layout»). A price rule is watched against the page's live prices, four times a second at most, and
 * fires once; a wall and a signal come over the desk's bus (`bus.ts`) and their rules stay. Each firing can sound, and —
 * once the person allows it in the browser — show the browser's own notification. Nothing leaves the browser.
 */

export const ALERTS_KEY = 'rxn.settings.deskAlerts.v1';
const CHECK_EVERY_MS = 250;
const RULES_MOST = 100;

type Kept = Readonly<{ v: 1; rules: readonly AlertRule[]; fired: readonly Fired[]; sound: boolean; notify: boolean }>;

type State = {
  rules: readonly AlertRule[];
  fired: readonly Fired[];
  /** Fired since the person last looked at the Triggered tab. */
  unseen: number;
  sound: boolean;
  /** Whether the browser's own notification shows (once the browser allows it). */
  notify: boolean;
  loaded: boolean;
  load: () => void;
  add: (rule: AlertRule) => void;
  remove: (id: string) => void;
  /** Clears what fired, the rules staying. */
  clearFired: () => void;
  seen: () => void;
  setSound: (on: boolean) => void;
  setNotify: (on: boolean) => void;
  take: (fired: readonly Fired[]) => void;
};

const coinOk = (coin: unknown): coin is string => typeof coin === 'string' && (isCoin(coin) || isSpotCoin(coin));
const num = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const word = (value: unknown, words: readonly string[]): boolean => typeof value === 'string' && words.includes(value);

/** A rule a device kept, checked field by field: anything off — dropped. */
export function ruleOf(raw: unknown): AlertRule | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !num(r.made)) return null;
  if (r.kind === 'price' && coinOk(r.coin) && word(r.market, ['perp', 'spot']) && typeof r.base === 'string' && num(r.level) && r.level > 0 && word(r.way, ['above', 'below'])) return r as AlertRule;
  if (r.kind === 'density' && (r.coin === null || coinOk(r.coin)) && num(r.minUsd) && r.minUsd >= 0 && word(r.on, ['appear', 'vanish', 'both'])) return r as AlertRule;
  if (r.kind === 'signal' && (r.coin === null || coinOk(r.coin)) && word(r.signal, ['any', 'volume', 'move', 'funding', 'listing', 'trade'])) return r as AlertRule;
  return null;
}

/** What a device kept, read back: checked rules and firings, at most what is kept. */
export function keptOf(raw: unknown): Kept {
  const empty: Kept = { v: 1, rules: [], fired: [], sound: true, notify: false };
  if (!raw || typeof raw !== 'object' || (raw as Kept).v !== 1) return empty;
  const k = raw as Record<string, unknown>;
  const rules = Array.isArray(k.rules)
    ? k.rules
        .map(ruleOf)
        .filter((r): r is AlertRule => r !== null)
        .slice(0, RULES_MOST)
    : [];
  const fired = Array.isArray(k.fired)
    ? (k.fired.filter((f) => f && typeof f === 'object' && typeof (f as Fired).id === 'string' && coinOk((f as Fired).coin) && num((f as Fired).at)) as Fired[]).slice(0, 100)
    : [];
  return { v: 1, rules, fired, sound: k.sound !== false, notify: k.notify === true };
}

function write(st: Pick<State, 'rules' | 'fired' | 'sound' | 'notify'>): void {
  try {
    localStorage.setItem(ALERTS_KEY, JSON.stringify({ v: 1, rules: st.rules, fired: st.fired, sound: st.sound, notify: st.notify } satisfies Kept));
  } catch {
    // Kept for this visit only.
  }
}

/** Two soft high notes, unlike a fill's: an alert, not a trade. */
export function alertSound(): void {
  try {
    const ctx = (alertSound as { ctx?: AudioContext }).ctx ?? new AudioContext();
    (alertSound as { ctx?: AudioContext }).ctx = ctx;
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    [988, 1319].forEach((hz, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = hz;
      const at = now + i * 0.12;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.07, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.24);
    });
  } catch {
    // No sound in this browser: the alert shows on screen all the same.
  }
}

/** Whether this browser can show its own notifications, and what it said. */
export function notifyPermission(): NotificationPermission | 'none' {
  return typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'none';
}

/** Asks the browser once, on the person's own press; true when allowed. */
export async function askNotify(): Promise<boolean> {
  if (notifyPermission() === 'none') return false;
  if (Notification.permission === 'granted') return true;
  try {
    return (await Notification.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

/** How a firing reads in the browser's notification: set by the alerts window, in the person's language. */
let sayFired: ((fired: Fired) => Readonly<{ title: string; body: string }>) | null = null;
export const setSayFired = (say: typeof sayFired) => {
  sayFired = say;
};

export const useDeskAlerts = create<State>((set, get) => ({
  rules: [],
  fired: [],
  unseen: 0,
  sound: true,
  notify: false,
  loaded: false,
  load: () => {
    if (get().loaded) return;
    let raw: unknown = null;
    try {
      raw = JSON.parse(localStorage.getItem(ALERTS_KEY) ?? 'null');
    } catch {
      raw = null;
    }
    const kept = keptOf(raw);
    set({ rules: kept.rules, fired: kept.fired, sound: kept.sound, notify: kept.notify, loaded: true });
  },
  add: (rule) => {
    const rules = [rule, ...get().rules].slice(0, RULES_MOST);
    set({ rules });
    write({ ...get(), rules });
  },
  remove: (id) => {
    const rules = get().rules.filter((r) => r.id !== id);
    set({ rules });
    write({ ...get(), rules });
  },
  clearFired: () => {
    set({ fired: [], unseen: 0 });
    write({ ...get(), fired: [] });
  },
  seen: () => set({ unseen: 0 }),
  setSound: (sound) => {
    set({ sound });
    write({ ...get(), sound });
  },
  setNotify: (notify) => {
    set({ notify });
    write({ ...get(), notify });
  },
  take: (fresh) => {
    if (!fresh.length) return;
    const st = get();
    const fired = logFired(st.fired, fresh);
    set({ fired, unseen: st.unseen + fresh.length });
    write({ ...get(), fired });
    if (st.sound) alertSound();
    if (st.notify && notifyPermission() === 'granted' && sayFired) {
      for (const f of fresh.slice(0, 3)) {
        try {
          const said = sayFired(f);
          new Notification(said.title, { body: said.body, tag: f.id, icon: '/icon.svg' });
        } catch {
          // A browser that will not show it: the alert stands in the window all the same.
        }
      }
    }
  },
}));

/** The price of each market a price rule watches, as the page holds it now. */
function pricesOf(rules: readonly AlertRule[]): Record<string, number> {
  const out: Record<string, number> = {};
  const market = useMarket.getState();
  const spot = useSpot.getState();
  for (const r of rules) {
    if (r.kind !== 'price' || out[r.coin] !== undefined) continue;
    const px = r.market === 'spot' ? (spot.mids[r.coin] ?? spot.read?.markets.find((m) => m.coin === r.coin)?.mid ?? null) : (market.mids[r.coin] ?? market.ctx[r.coin]?.markPx ?? null);
    if (px !== null && px > 0) out[r.coin] = px;
  }
  return out;
}

let starts = 0;
let stopAll: (() => void) | null = null;

/** Watches the rules for the page's life; every caller gets its stop, the watch stops with the last one. */
export function startAlerts(): () => void {
  if (typeof window === 'undefined') return () => {};
  starts += 1;
  if (starts === 1) {
    useDeskAlerts.getState().load();
    let before = pricesOf(useDeskAlerts.getState().rules);
    let timer: ReturnType<typeof setTimeout> | null = null;
    const check = () => {
      timer = null;
      const st = useDeskAlerts.getState();
      const after = pricesOf(st.rules);
      const { fired, remaining } = firePrices(st.rules, { ...after, ...before }, after, Date.now());
      before = after;
      if (!fired.length) return;
      useDeskAlerts.setState({ rules: remaining });
      st.take(fired);
    };
    const soon = () => {
      if (timer === null) timer = setTimeout(check, CHECK_EVERY_MS);
    };
    const offMarket = useMarket.subscribe((st, was) => {
      if (st.mids !== was.mids || st.ctx !== was.ctx) soon();
    });
    const offSpot = useSpot.subscribe((st, was) => {
      if (st.mids !== was.mids || st.read !== was.read) soon();
    });
    // A new price rule takes the price it was set at as its «before».
    const offRules = useDeskAlerts.subscribe((st, was) => {
      if (st.rules !== was.rules) before = { ...pricesOf(st.rules), ...before };
    });
    const offDensity = deskBus.on('density', (event) => {
      const st = useDeskAlerts.getState();
      const base = event.coin.includes(':') ? event.coin.slice(event.coin.indexOf(':') + 1) : event.coin;
      st.take(fireDensity(st.rules, event, base));
    });
    const offSignal = deskBus.on('signal', (event) => {
      const st = useDeskAlerts.getState();
      st.take(fireSignal(st.rules, event.signal));
    });
    stopAll = () => {
      offMarket();
      offSpot();
      offRules();
      offDensity();
      offSignal();
      if (timer !== null) clearTimeout(timer);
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
    }
  };
}
