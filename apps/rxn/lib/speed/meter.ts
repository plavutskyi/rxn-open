import { create } from 'zustand';

/**
 * How long a new order takes from the press that sent it to Hyperliquid's answer (gap 2 of the desk's table,
 * `RXN_SPEED`): the last and the median, on the Scalp desk (`components/scalp/Latency.tsx`). Measured around the order's
 * path, never in it.
 *
 * - **A window per order, bound to its ids.** The trading code opens one where a new order starts and names the ids that
 *   order goes under: `place()` of the trade store (the ticket, the chart and its ladder, the keys Q and W) names its own
 *   and its exits' as it opens it (`orderStarting(ids)`); a chase's start names its first order's once it is made
 *   (`claim`). The window settles when that start is over (`OrderWindow.settle`: `trade()`'s `finally`, the chase
 *   start's). A window that named no id — a chase refused before its first order was made — is silent, and a new order
 *   that names none (a flip, a scale, an outcome's trade, an algorithm's own order) opens none.
 * - **Only a press's start.** A window opens only while the person's press is being dispatched — a click, a tap or a key
 *   of their own (`window.event`). That moment lasts through the microtasks the press's listeners queue: a start after an
 *   `await` of something already settled still sees the press (`.then` and `await` alike — measured in Chromium);
 *   a start in a later task (a timer, a read, a message) sees none and is never timed. So when a window opened never says
 *   which order is its: only the ids it named do.
 * - **Every action seen where it leaves.** `lib/trading/venue.ts` `postExchange` — the one way an action goes to
 *   `/exchange` — tells the meter what leaves (its kind, its orders' ids and markets) and when its answer came
 *   (`actionLeaving`). An action belongs to every window open when it leaves; one already on its way when a window opens
 *   is not in it.
 * - **Only its own order, alone, is a sample.** At most a leverage set on that order's market, then exactly one order: one
 *   that carries an id the window named. Anything else that leaves while the window is open — a chase's move, the Guard
 *   or its keeper, a cancel, a close, a flatten, a panic, another order, another window's order — and the meter keeps
 *   silent rather than show another action's time.
 * - **One action, one sample at most.** What a sample was taken from is no other window's.
 *
 * A sample is split where the first action left: `here` (the page's checks, the account read before the order, the
 * signature) and `venue` (to Hyperliquid and back, with a leverage set before the order). Nothing is sent anywhere: the
 * figures live in this tab. The rules are pure (`LatencyMeter`, tested in `tests/speed-meter.test.mjs`). Not trading code:
 * the trading code calls in, and nothing here reaches it. Relative imports only.
 */

/** How many samples the median is taken over. */
export const LATENCY_SAMPLES = 20;
/** A window never settled (a start that never ended) is let go after this long. */
const WINDOW_MAX_MS = 60_000;

/** A press that sent a new order, and its answer, on the page's clock (`performance.now()`). */
export type Sample = Readonly<{ press: number; sent: number; answered: number }>;

/** From the press to the answer. */
export const totalOf = (s: Sample): number => s.answered - s.press;
/** From the press to the first action leaving: the page's checks, the account read before the order, the signature. */
export const hereOf = (s: Sample): number => s.sent - s.press;
/** From the first action leaving to the order's answer: to Hyperliquid and back. */
export const venueOf = (s: Sample): number => s.answered - s.sent;

/** The middle of the values; null for none. */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * An action as it left for `/exchange`: its kind (`order`, `updateLeverage`, `cancelByCloid`…), its orders' ids, and the
 * markets it is on (its orders', or the leverage set's).
 */
export type ActionSeen = Readonly<{ kind: string; cloids: readonly string[]; assets: readonly number[] }>;

/** What a signed action's body says of itself; an unreadable one is of no kind. */
export function actionOf(body: unknown): ActionSeen {
  const action = body && typeof body === 'object' ? (body as { action?: unknown }).action : null;
  const a = action && typeof action === 'object' ? (action as { type?: unknown; orders?: unknown; asset?: unknown }) : null;
  const kind = typeof a?.type === 'string' ? a.type : '';
  const orders = Array.isArray(a?.orders) ? a.orders.filter((o): o is { c?: unknown; a?: unknown } => o !== null && typeof o === 'object') : [];
  const cloids = orders.map((o) => o.c).filter((c): c is string => typeof c === 'string');
  const assets = (kind === 'updateLeverage' ? [a?.asset] : orders.map((o) => o.a)).filter((n): n is number => Number.isInteger(n));
  return { kind, cloids, assets };
}

type Leg = { kind: string; cloids: readonly string[]; assets: readonly number[]; sent: number; answered: number | null; ok: boolean; taken: boolean };
type Opened = { press: number; at: number; legs: Leg[]; ids: Set<string> };

/** A new order's window: what left while it was open, and how it ends. */
export interface OrderWindow {
  /** An id the order this start sends goes under (a chase's first, once it is made): only an order under one is its. */
  claim(cloid: string): void;
  /** The start is over — its run returned, or it was refused: a sample, or silence. */
  settle(): void;
}

/** The meter's rules: windows open and settle as the trading code says, actions leave and are answered as `postExchange` sees. */
export class LatencyMeter {
  private open = new Set<Opened>();
  private kept: readonly Sample[] = [];
  private readonly onSample: (samples: readonly Sample[]) => void;

  constructor(onSample: (samples: readonly Sample[]) => void = () => {}) {
    this.onSample = onSample;
  }

  /** A new order starts now (`at`), by the press made at `press`, under the ids named (more may be claimed later). */
  start(press: number, at: number, ids: readonly string[] = []): OrderWindow {
    const w: Opened = { press, at, legs: [], ids: new Set(ids.map((id) => id.toLowerCase())) };
    for (const old of this.open) if (at - old.at > WINDOW_MAX_MS) this.open.delete(old);
    this.open.add(w);
    let settled = false;
    return {
      claim: (cloid) => {
        if (!settled) w.ids.add(cloid.toLowerCase());
      },
      settle: () => {
        if (settled) return;
        settled = true;
        this.open.delete(w);
        const sample = sampleOf(w);
        if (!sample) return;
        this.kept = [...this.kept, sample].slice(-LATENCY_SAMPLES);
        this.onSample(this.kept);
      },
    };
  }

  /** An action leaves now (`at`): it is every open window's; the returned call says when its answer came, and whether one did. */
  leaving(action: ActionSeen, at: number): (answeredAt: number, ok: boolean) => void {
    if (this.open.size === 0) return () => {};
    const leg: Leg = { kind: action.kind, cloids: action.cloids.map((c) => c.toLowerCase()), assets: action.assets, sent: at, answered: null, ok: false, taken: false };
    for (const w of this.open) w.legs.push(leg);
    return (answeredAt, ok) => {
      leg.answered = answeredAt;
      leg.ok = ok;
    };
  }

  samples(): readonly Sample[] {
    return this.kept;
  }
}

/**
 * A window's sample: a leverage set at most, then its own order — under an id it named — answered; null for anything
 * else. What it is taken from is taken for good: one action, one sample at most.
 */
function sampleOf(w: Readonly<Opened>): Sample | null {
  if (w.ids.size === 0) return null;
  const legs = [...w.legs].sort((a, b) => a.sent - b.sent);
  const lead = legs[0]?.kind === 'updateLeverage' ? 1 : 0;
  const order = legs[lead];
  if (!order || legs.length !== lead + 1 || order.kind !== 'order') return null;
  if (!order.cloids.some((c) => w.ids.has(c)) || !order.ok || order.answered === null) return null;
  if (legs.some((leg) => leg.taken)) return null;
  if (lead) {
    const lever = legs[0]!;
    /* A leverage set that came back with no answer, after the order left, or on another market is not this order's step. */
    if (!lever.ok || lever.answered === null || lever.answered > order.sent) return null;
    if (lever.assets.length !== 1 || !order.assets.includes(lever.assets[0]!)) return null;
  }
  for (const leg of legs) leg.taken = true;
  return { press: w.press, sent: legs[0]!.sent, answered: order.answered };
}

/** The tab's samples, newest last. */
export const useLatency = create<{ samples: readonly Sample[] }>(() => ({ samples: [] }));

const PRESSES = new Set(['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'keydown', 'keyup', 'submit']);
const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);

let meter: LatencyMeter | null = null;
/** The windows a press may come from: the page's, and the desk's own where it stands in Picture-in-Picture. */
const windows: Window[] = [];

/** The person's press being dispatched now, and when it was made on the page's clock; null for any other moment. */
function pressNow(): number | null {
  if (typeof performance === 'undefined') return null;
  const main = typeof window === 'undefined' ? null : window;
  for (const w of windows) {
    const event = (w as Window & { event?: Event }).event;
    if (!event || !event.isTrusted || !PRESSES.has(event.type)) continue;
    const key = event as Partial<KeyboardEvent>;
    if (key.repeat === true || (typeof key.key === 'string' && MODIFIERS.has(key.key))) continue;
    /* An event of the page's own window is on the clock the actions are on; another window's has its own. */
    return w === main && event.timeStamp > 0 && event.timeStamp <= performance.now() ? event.timeStamp : performance.now();
  }
  return null;
}

/**
 * The trading code's word that a new order starts now, under `ids` (or under an id claimed later): a window, if the meter
 * is on and the person's own press is being dispatched — null otherwise (and then nothing is timed).
 */
export function orderStarting(ids: readonly string[] = []): OrderWindow | null {
  if (!meter) return null;
  const press = pressNow();
  return press === null ? null : meter.start(press, performance.now(), ids);
}

/** `postExchange`'s word that an action leaves now; call the result when its answer came (`ok`) or did not. */
export function actionLeaving(body: unknown): (ok: boolean) => void {
  if (!meter || typeof performance === 'undefined') return () => {};
  const answered = meter.leaving(actionOf(body), performance.now());
  return (ok) => answered(performance.now(), ok);
}

/** Turns the meter on for this tab, once; `win` — a window the person may press in besides the page's (the desk's own). */
export function startLatency(win: Window | null = typeof window === 'undefined' ? null : window): void {
  if (typeof window === 'undefined' || typeof performance === 'undefined') return;
  meter ??= new LatencyMeter((samples) => useLatency.setState({ samples }));
  for (const w of [window, win]) if (w && !windows.includes(w)) windows.push(w);
}
