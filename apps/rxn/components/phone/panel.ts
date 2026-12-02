/**
 * The phone's lower panel — the book, the trades, the spot and the positions under the chart — and the room it
 * takes: at rest under the chart, a few whole rows of it; raised, a sheet over the chart with the chart's whole room.
 * Two sizes and no third: one move up, one move down.
 *
 * Pure: the size each tab opens in, what a tap does, and where a drag let go settles. The hook that moves the sheet is
 * `usePanel.ts`. Tested by `tests/phone-panel.test.mjs`. Relative imports only.
 */

export type PanelSize = 'rest' | 'full';

export type PanelTab = 'book' | 'trades' | 'spot' | 'positions';

/** The market's tabs — the book, the trades, the spot — share one size; the account's tab is always opened raised. */
export type PanelKind = 'market' | 'account';

export const kindOf = (tab: PanelTab): PanelKind => (tab === 'positions' ? 'account' : 'market');

export type PanelSizes = Readonly<Record<PanelKind, PanelSize>>;

/**
 * How the page opens: the market's tabs under the chart, and the positions raised — a position's card with its exits,
 * its Guard and its Close is taller than the room under the chart, and nothing of it may wait under a fold.
 */
export const PANEL_START: PanelSizes = { market: 'rest', account: 'full' };

/** The size the tab on screen stands in. */
export const sizeOf = (sizes: PanelSizes, tab: PanelTab): PanelSize => sizes[kindOf(tab)];

/** The person gave the tab on screen this size: kept for its kind. The same object when nothing changes. */
export function withSize(sizes: PanelSizes, tab: PanelTab, size: PanelSize): PanelSizes {
  const kind = kindOf(tab);
  return sizes[kind] === size ? sizes : { ...sizes, [kind]: size };
}

/**
 * Another tab picked. The positions open raised every time, however they were left — lowered to look at the chart, they
 * are raised again on the way back — where there is an account with something to show (`account`: a wallet here now or
 * before, or Demo, and not a count of nought): with none, the one line that says so fits under the chart, and the chart
 * is not covered for it. The market's tabs come back in the size the person last gave them.
 */
export function openTab(sizes: PanelSizes, tab: PanelTab, account: boolean): PanelSizes {
  return kindOf(tab) === 'account' ? withSize(sizes, tab, account ? PANEL_START.account : 'rest') : sizes;
}

/** Another market: its chart first, whatever the last one's book stood in. */
export const onMarket = (sizes: PanelSizes): PanelSizes => withSize(sizes, 'book', PANEL_START.market);

/** A tap on the grip, on the tab already open, or Back on a raised panel: the other size. */
export const flipped = (size: PanelSize): PanelSize => (size === 'full' ? 'rest' : 'full');

/**
 * A finger moves this far up or down before the panel follows it. It is a tap's own slop: under it the move is a tap
 * everywhere on the page, the pointer is never taken from the tab under it, and the tab is picked; past it the browser
 * no longer calls it a tap either — the panel and the browser never disagree about what the finger did.
 */
export const DRAG_START_PX = 16;

/**
 * Whether a move from where the finger came down begins a drag: far enough, more up-and-down than along the tabs, and
 * towards the panel's other size — up from its rest, down from raised. The other way there is nowhere to go: the move
 * raises no room and stays what it was.
 */
export function begins({ from, dx, dy }: { from: PanelSize; dx: number; dy: number }): boolean {
  if (Math.abs(dy) < DRAG_START_PX || Math.abs(dy) <= Math.abs(dx)) return false;
  return from === 'rest' ? dy < 0 : dy > 0;
}

/** Let go at least this far from where it began, the panel goes on to the other size. */
export const DRAG_GO_PX = 56;

/** Let go faster than this, px a millisecond, the panel goes the way of the move however far it came. */
export const FLING_PX_MS = 0.5;

/** How long the sheet takes between its two sizes, and how: quick off the finger, soft at the end. */
export const GLIDE_MS = 280;
export const GLIDE_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';

/**
 * Where a drag let go settles.
 *
 * `from` — the size the drag began in; `lift` — how far the raised panel stands over its rest, px; `up` — how far over
 * its rest the panel is now, 0 … `lift`; `velocity` — px a millisecond at the letting go, positive upwards.
 *
 * A fling decides by its way alone. A slow move decides by its length: past `DRAG_GO_PX` (or half the way, where the
 * whole way is short) it goes on, short of it the panel returns.
 */
export function settle({ from, lift, up, velocity }: { from: PanelSize; lift: number; up: number; velocity: number }): PanelSize {
  if (!(lift > 0)) return from;
  if (Number.isFinite(velocity) && Math.abs(velocity) >= FLING_PX_MS) return velocity > 0 ? 'full' : 'rest';
  const at = Math.min(lift, Math.max(0, up));
  const moved = from === 'rest' ? at : lift - at;
  return moved >= Math.min(DRAG_GO_PX, lift / 2) ? flipped(from) : from;
}

/** A finger's last moves, newest last, as the hook keeps them: where it was and when (ms). */
export type Sample = Readonly<{ y: number; t: number }>;

/** Only the moves of the last moment say how fast the finger left. */
export const VELOCITY_WINDOW_MS = 100;

/**
 * How fast the finger moved as it let go, px a millisecond, positive upwards: over the moves of the last
 * `VELOCITY_WINDOW_MS`. A finger that stood still before it lifted has no speed, however fast it moved earlier.
 */
export function velocityOf(samples: readonly Sample[], now: number): number {
  const recent = samples.filter((s) => now - s.t <= VELOCITY_WINDOW_MS);
  if (recent.length < 2) return 0;
  const first = recent[0];
  const last = recent[recent.length - 1];
  const time = last.t - first.t;
  return time > 0 ? (first.y - last.y) / time : 0;
}
