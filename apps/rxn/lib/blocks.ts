import { GAP, type Rect, type Size } from './window/geometry.ts';

/**
 * The seven blocks of the desk and the three views they stand in. Every block follows the one chosen market; there are
 * no coloured links between blocks. With the desk's trading ladders a pinned market's ladder is a window of its own too
 * (`ladderId`), the one block that stands for a market of its own. A view is where the blocks first stand; the person moves them, and each view
 * remembers its own places (`window/memory.ts`).
 */

export const BLOCKS = ['chart', 'book', 'trade', 'positions', 'markets', 'funding', 'journal'] as const;
export type BlockId = (typeof BLOCKS)[number];

export const isBlock = (value: unknown): value is BlockId => typeof value === 'string' && (BLOCKS as readonly string[]).includes(value);

// A block's name and head are the page's words (`i18n/messages/en/desk.ts`: `blocks`, `titles`).

/** The least each block shrinks to by hand. */
export const BLOCK_MIN: Readonly<Record<BlockId, Size>> = {
  chart: { width: 320, height: 220 },
  book: { width: 240, height: 260 },
  trade: { width: 280, height: 340 },
  positions: { width: 420, height: 150 },
  markets: { width: 260, height: 260 },
  funding: { width: 260, height: 220 },
  journal: { width: 300, height: 180 },
};

/** A block's size when it is added by hand and floats. */
export const BLOCK_SIZE: Readonly<Record<BlockId, Size>> = {
  chart: { width: 720, height: 460 },
  book: { width: 320, height: 520 },
  trade: { width: 340, height: 600 },
  positions: { width: 860, height: 260 },
  markets: { width: 340, height: 520 },
  funding: { width: 340, height: 360 },
  journal: { width: 560, height: 320 },
};

export const VIEWS = ['trade', 'simple', 'scalp', 'multichart', 'screener', 'research'] as const;
export type ViewId = (typeof VIEWS)[number];

export const isView = (value: unknown): value is ViewId => typeof value === 'string' && (VIEWS as readonly string[]).includes(value);

/** Additional independent chart windows (up to 4 total charts on the desk: `chart`, `chart:2`, `chart:3`, `chart:4`). */
export const EXTRA_CHART_IDS = ['chart:2', 'chart:3', 'chart:4'] as const;
export type ExtraChartId = (typeof EXTRA_CHART_IDS)[number];
export const MAX_CHARTS = 4;
export const isExtraChartId = (id: unknown): id is ExtraChartId => typeof id === 'string' && (EXTRA_CHART_IDS as readonly string[]).includes(id);
export const extraChartSlot = (id: string): 2 | 3 | 4 | null => (id === 'chart:2' ? 2 : id === 'chart:3' ? 3 : id === 'chart:4' ? 4 : null);

/** A view's first layout: its blocks bottom to top (the last one is in front), and where each stands — a block, or a pinned ladder's window. */
export type Preset = Readonly<{ order: readonly string[]; rects: ReadonlyMap<string, Rect> }>;

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

/**
 * The height a ticket with its amount and TP and SL filled in stands in without scrolling; under it — a laptop — the
 * ticket keeps the desk's whole height.
 */
export const TICKET_ROOM = 760;

/** Under this width a position takes three low rows instead of one (`trading.module.css`), and its band a little more height. */
const ONE_ROW_BAND = 940;

/**
 * The least the positions band first stands at: its head, the account's line and two positions with the way
 * to reset under them — on a 1440×900 laptop one row and a «Reset» past the screen's foot was too little.
 */
export const POSITIONS_BAND = 220;

/**
 * The positions band while it has nothing to show — no account on this device yet, Demo holding nothing: the
 * block's least, which is its head, its tabs and the one line that says so. The height it gives up goes to the chart and
 * the book, which then shows more levels.
 */
export const QUIET_BAND = BLOCK_MIN.positions.height;

/**
 * Scalp with several markets: the chart keeps at least this width — the core lays its price ladder under the
 * candles in a chart of 640 px or less inside its own padding — or two fifths of the desk; the ticket stands at its least;
 * the book block takes the rest, up to four books in a row.
 */
const MULTI_CHART = 680;
const MULTI_BOOK = 1000;

/**
 * Scalp with the ladder on its chart (the build's `RXN_LADDER`): the ladder is the view's book, and the book
 * block holds the tape (the book a tab away) — a narrower block, so the chart keeps its ladder beside the candles on a
 * 1280 laptop too.
 */
const LADDER_BOOK: readonly [number, number] = [260, 320];

/**
 * Scalp with the desk's trading ladders (the build's `RXN_DOM`): every ladder is a window of its own — dragged by its head,
 * stuck to its neighbours, stretched, taken to the whole screen, out onto another monitor, closed. The ladder of the
 * chart's market is the book block (`book`); every market the person pinned beside it is a window of the same kind
 * (`book:<coin>`, `ladderId`). They first stand in a row, each the whole height, the chart a column at their right that
 * folds away (`chart` false); the ticket waits in a drawer — not opened with the view, it stands over the chart's column
 * when it is asked for. The positions stand in each ladder's foot; their block, opened by hand, goes under the chart.
 */
/* The chart's column: wide enough on a laptop for the candles' taker flow line (buys, sells, delta) to clear the price scale. */
const DOM_CHART: readonly [number, number] = [440, 560];
const DOM_TICKET: readonly [number, number] = [300, 360];

/** A pinned market's ladder window: `book:BTC`, `book:xyz:XYZ100`. */
export const LADDER_PREFIX = 'book:';
export const ladderId = (coin: string): string => `${LADDER_PREFIX}${coin}`;
export const isLadderId = (id: unknown): id is string => typeof id === 'string' && id.startsWith(LADDER_PREFIX) && id.length > LADDER_PREFIX.length;
/** The market a ladder window stands for; null — not a pinned ladder's window. */
export const ladderCoinOf = (id: string): string | null => (isLadderId(id) ? id.slice(LADDER_PREFIX.length) : null);

/**
 * Where the ladders stand in a row: the chart's market first (`book`), then each pinned one in the person's order, all the
 * whole height and as wide as one another, across `area` — the workspace less the chart's column where the chart is open.
 */
export function ladderRow(area: Rect, pinned: readonly string[] = []): Map<string, Rect> {
  return rowOf(area, ['book', ...pinned.map(ladderId)]);
}

/** Windows side by side across `area`, in the order given, each the whole height and as wide as the next. */
export function rowOf(area: Rect, ids: readonly string[]): Map<string, Rect> {
  const rects = new Map<string, Rect>();
  if (ids.length === 0) return rects;
  const each = (area.width - GAP * (ids.length - 1)) / ids.length;
  ids.forEach((id, i) => {
    const x = Math.round(area.x + i * (each + GAP));
    const right = i === ids.length - 1 ? area.x + area.width : Math.round(area.x + i * (each + GAP) + each);
    rects.set(id, { x, y: area.y, width: right - x, height: area.height });
  });
  return rects;
}

/**
 * The desk «in a row»: the ladders given (`ids`, in the desk's order) side by side, each the whole height, and the chart's
 * column at their right where the chart is open.
 */
export function deskRow(area: Rect, ids: readonly string[], chart: boolean): Map<string, Rect> {
  const side = clamp(Math.round(area.width * 0.31), ...DOM_CHART);
  const book = chart ? area.width - side - GAP : area.width;
  const rects = rowOf({ ...area, width: book }, ids);
  if (chart) rects.set('chart', { x: area.x + book + GAP, y: area.y, width: side, height: area.height });
  return rects;
}

/** Where Scalp's blocks stand with the desk's ladders: the ladders in a row, the chart beside them (or folded away), the ticket's drawer. */
export function domPresetOf(area: Rect, chart = true, pinned: readonly string[] = []): Preset {
  const { x, y, width: w, height: h } = area;
  const side = clamp(Math.round(w * 0.31), ...DOM_CHART);
  const ticket = clamp(Math.round(w * 0.2), ...DOM_TICKET);
  const band = Math.min(POSITIONS_BAND, Math.round(h * 0.4));
  const rects = deskRow(area, ['book', ...pinned.map(ladderId)], chart);
  rects.set('trade', { x: x + w - ticket, y, width: ticket, height: h });
  rects.set('positions', { x: x + w - side, y: y + h - band, width: side, height: band });
  return { order: chart ? ['book', ...pinned.map(ladderId), 'chart'] : ['book', ...pinned.map(ladderId)], rects };
}

/**
 * What the desk's ladder windows become as the pinned markets change from `before` to `after`: which windows close and
 * which open, and — when the ladders stood in a row before (`inRow`; a ladder just closed by its frame counts where it
 * stood) — the row they stand in after, the chart's column kept. A row the person rearranged is theirs: the new ladder
 * opens floating and nothing else moves (`row` null).
 */
export function ladderChange(input: Readonly<{ area: Rect; placed: ReadonlyMap<string, Rect>; before: readonly string[]; after: readonly string[]; chart: boolean; locked: boolean }>): Readonly<{ close: string[]; open: string[]; row: Map<string, Rect> | null }> {
  const { area, placed, before, after, chart } = input;
  const close = before.filter((coin) => !after.includes(coin)).map(ladderId).filter((id) => placed.has(id));
  const open = after.filter((coin) => !placed.has(ladderId(coin))).map(ladderId);
  const gone = new Set(before.filter((coin) => !after.includes(coin)).map(ladderId));
  const was = ['book', ...before.map(ladderId)].filter((id) => placed.has(id) || gone.has(id));
  const rowed = !input.locked && was.length > 0 && inRow(placed, deskRow(area, was, chart));
  const now = ['book', ...after.map(ladderId)].filter((id) => (id === 'book' ? placed.has('book') : true));
  return { close, open, row: rowed ? deskRow(area, now, chart) : null };
}

/** A ladder's place this close to its place in the row still counts as in the row (px): a seam's pixel, a rounding. */
const ROW_SLACK = 3;

/**
 * Whether the ladders stand as the row stands them — then a ladder added or taken away re-stands the row; a row the person
 * rearranged is theirs, and a new ladder opens floating beside it. `placed` — where each ladder window stands now.
 */
export function inRow(placed: ReadonlyMap<string, Rect>, row: ReadonlyMap<string, Rect>): boolean {
  for (const [id, want] of row) {
    const at = placed.get(id);
    if (!at) continue;
    if (Math.abs(at.x - want.x) > ROW_SLACK || Math.abs(at.y - want.y) > ROW_SLACK || Math.abs(at.width - want.width) > ROW_SLACK || Math.abs(at.height - want.height) > ROW_SLACK) return false;
  }
  return true;
}

/**
 * Where a view's blocks first stand in the workspace, stuck edge to edge with a seam between them:
 * - Trade — the chart large, the book beside it, the ticket on the right, and the positions in a band across the
 *   desk's foot, tall enough for two positions (`POSITIONS_BAND`): the ticket's height, which it only half fills, goes to
 *   the chart and the book. On a screen too short for the ticket over that band, the ticket keeps the whole height and the
 *   band stands under the chart and the book. The ticket in front.
 * - Scalp — the book the whole height on the left, the chart over the positions in the middle, the ticket on the right.
 *   With several markets on the desk (`multi`, the build's `RXN_MULTI`) the book block is wider and the ticket
 *   narrower: two markets' books side by side on a laptop, with the chart still wide enough for its ladder beside the
 *   candles; three or four in a row on a wider screen. With the ladder on the chart (`ladder`, the build's `RXN_LADDER`) the book block holds the tape and is narrower: the chart keeps room for its ladder beside the candles.
 * - Research — the markets down the left, the chart the whole height in the middle, the funding over alerts and the
 *   journal on the right; the chart in front.
 *
 * `quiet` — the positions have nothing to show: on Trade and Scalp their band stands at its least
 * (`QUIET_BAND`), and the chart and the book take the rest. Research has no positions block and stands as it did.
 *
 * `dom` — the desk's trading ladders (the build's `RXN_DOM`): Scalp stands as `domPresetOf` places it, a window for the
 * ladder of the chart's market and one for each market in `pinned`.
 */
export function presetOf(view: ViewId, area: Rect, multi = false, ladder = false, quiet = false, dom = false, pinned: readonly string[] = []): Preset {
  if (view === 'scalp' && dom) return domPresetOf(area, true, pinned);
  const { x, y, width: w, height: h } = area;
  const right = clamp(Math.round(w * 0.227), 280, 360);
  const rects = new Map<string, Rect>();
  if (view === 'trade') {
    const book = clamp(Math.round(w * 0.2), 240, 320);
    const chart = w - book - right - 2 * GAP;
    const least = clamp(Math.round(h * 0.24), POSITIONS_BAND, 280);
    // With nothing in it the band needs no second row of a narrow position: its least is enough.
    const low = quiet ? QUIET_BAND : (h - least - GAP >= TICKET_ROOM ? w : chart + GAP + book) < ONE_ROW_BAND ? least + 40 : least;
    const upper = h - low - GAP;
    const ticketFits = upper >= TICKET_ROOM;
    rects.set('chart', { x, y, width: chart, height: upper });
    rects.set('book', { x: x + chart + GAP, y, width: book, height: upper });
    rects.set('positions', { x, y: y + upper + GAP, width: ticketFits ? w : chart + GAP + book, height: low });
    rects.set('trade', { x: x + chart + book + 2 * GAP, y, width: right, height: ticketFits ? upper : h });
    return { order: ['chart', 'book', 'positions', 'trade'], rects };
  }
  if (view === 'scalp') {
    const low = quiet ? QUIET_BAND : clamp(Math.round(h * 0.42), 180, 380);
    const upper = h - low - GAP;
    const ticket = multi ? clamp(Math.round(w * 0.19), 280, 360) : right;
    const book = multi ? clamp(w - ticket - 2 * GAP - Math.max(MULTI_CHART, Math.round(w * 0.4)), 280, MULTI_BOOK) : ladder ? clamp(Math.round(w * 0.19), ...LADDER_BOOK) : clamp(Math.round(w * 0.25), 280, 400);
    const middle = w - book - ticket - 2 * GAP;
    rects.set('book', { x, y, width: book, height: h });
    rects.set('chart', { x: x + book + GAP, y, width: middle, height: upper });
    rects.set('positions', { x: x + book + GAP, y: y + upper + GAP, width: middle, height: low });
    rects.set('trade', { x: x + book + middle + 2 * GAP, y, width: ticket, height: h });
    return { order: ['book', 'chart', 'positions', 'trade'], rects };
  }
  if (view === 'simple') {
    const chart = w - right - GAP;
    rects.set('chart', { x, y, width: chart, height: h });
    rects.set('trade', { x: x + chart + GAP, y, width: right, height: h });
    return { order: ['chart', 'trade'], rects };
  }
  if (view === 'multichart') {
    const gridW = w - right - GAP;
    const colW = Math.floor((gridW - GAP) / 2);
    const col2W = gridW - colW - GAP;
    const rowH = Math.floor((h - GAP) / 2);
    const row2H = h - rowH - GAP;
    rects.set('chart', { x, y, width: colW, height: rowH });
    rects.set('chart:2', { x: x + colW + GAP, y, width: col2W, height: rowH });
    rects.set('chart:3', { x, y: y + rowH + GAP, width: colW, height: row2H });
    rects.set('chart:4', { x: x + colW + GAP, y: y + rowH + GAP, width: col2W, height: row2H });
    rects.set('trade', { x: x + gridW + GAP, y, width: right, height: h });
    return { order: ['chart', 'chart:2', 'chart:3', 'chart:4', 'trade'], rects };
  }
  if (view === 'screener') {
    const markets = clamp(Math.round(w * 0.22), 260, 340);
    const middle = w - markets - right - 2 * GAP;
    const low = quiet ? QUIET_BAND : clamp(Math.round(h * 0.28), POSITIONS_BAND, 280);
    const upper = h - low - GAP;
    rects.set('markets', { x, y, width: markets, height: h });
    rects.set('chart', { x: x + markets + GAP, y, width: middle, height: upper });
    rects.set('positions', { x: x + markets + GAP, y: y + upper + GAP, width: middle, height: low });
    rects.set('trade', { x: x + markets + middle + 2 * GAP, y, width: right, height: h });
    return { order: ['markets', 'chart', 'positions', 'trade'], rects };
  }
  const markets = clamp(Math.round(w * 0.213), 260, 340);
  const chart = w - markets - right - 2 * GAP;
  const funding = clamp(Math.round(h * 0.4), 220, 340);
  rects.set('markets', { x, y, width: markets, height: h });
  rects.set('funding', { x: x + markets + chart + 2 * GAP, y, width: right, height: funding });
  rects.set('journal', { x: x + markets + chart + 2 * GAP, y: y + funding + GAP, width: right, height: h - funding - GAP });
  rects.set('chart', { x: x + markets + GAP, y, width: chart, height: h });
  return { order: ['markets', 'funding', 'journal', 'chart'], rects };
}

/** The view and the lock, remembered on the device. */
export const VIEW_KEY = 'rxn.view.v1';
export const LOCK_KEY = 'rxn.lock.v1';
