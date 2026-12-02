import type { ReactNode } from 'react';
import { create } from 'zustand';
import { phoneSized, windowed, type Guide, type Rect, type Size, type Viewport } from './geometry.ts';
import {
  arrangeIn,
  carryIn,
  closeIn,
  emptyLayout,
  exitFullIn,
  fullIn,
  gridIn,
  leastsHold,
  openIn,
  overlapsIn,
  placed,
  popOutIn,
  raiseIn,
  type Drop,
  type Layout,
  type Recall,
} from './layout.ts';
import { layoutKey, readMemory, recall, remember, writeMemory, type Memory } from './memory.ts';
import { readOutMemory, rememberOut, writeOutMemory, type OutMemory, type Out, type Params, type Via } from './detach.ts';

/**
 * The desk's blocks — one frame for every window. A block plugs in with one line:
 *
 *   openWindow({ id: 'book', title: 'Order book', icon: <BookGlyph />, render: () => <BookBlock />, min: { width: 240, height: 260 } });
 *
 * The frame brings the head with «full screen», «another monitor», «pop out» and «close», the dragging, the sticking
 * and the stretching; the block brings only what is inside it. A view opens its blocks where the device remembers them,
 * or where the view first stands them; the lock holds every block where it stands. On a phone the same block is a
 * bottom sheet that can take the whole screen.
 */

export type WindowSpec = Readonly<{
  /** One per block: opening it again brings the open one to the front. */
  id: string;
  /** The words in the head, English: «Chart · BTC-USD». */
  title: string;
  /** A 16 px glyph drawn in the head, in the frame's orange. */
  icon?: ReactNode;
  /** What is inside the block. Called on every draw of the block, never on a drag. */
  render: () => ReactNode;
  /** The least the block shrinks to; 280 × 180 when not given. */
  min?: Partial<Size>;
  /** Its size the first time it opens floating on this device; 560 × 440 when not given. */
  size?: Size;
  /**
   * While true the person cannot close the block from its frame (a signature is in the wallet, an order on its way):
   * «Close» waits. Open the block again with `held: false` when it may close.
   */
  held?: boolean;
  /** Called after the person closes the block from its frame; not on `closeWindow`, whose caller already knows. */
  onClose?: () => void;
  /**
   * The block can go out onto another monitor: what its own page needs to show the same thing — `{ market }`. Without
   * it the frame has no «Open on another monitor».
   */
  detach?: Params;
}>;

/** Where every open block stands, as `layout()` reports it. */
export type WindowPlace = Readonly<{ id: string; rect: Rect; full: boolean; front: boolean }>;

/** A view's first layout, handed in by the desk: the blocks bottom to top and where each stands. */
export type ViewPreset = Readonly<{ order: readonly string[]; rects: ReadonlyMap<string, Rect> }>;

type State = {
  /** What is drawn: the person's layout carried onto this screen, or a drag in progress. */
  layout: Layout;
  /** The layout as the person last set it, on the screen it was set on: a resize carries from here, never from a carried one. */
  base: Layout;
  specs: Readonly<Record<string, WindowSpec>>;
  /** The orange lines while a block is dragged near an edge. */
  guides: readonly Guide[];
  /** The block being dragged, the place it snaps into if let go now, and the place it was dragged from. */
  dragging: string | null;
  drop: Drop | null;
  from: Rect | null;
  /** The edge under the pointer, for the grip of its seam alone. */
  edge: Readonly<{ axis: 'x' | 'y'; at: number }> | null;
  setEdge: (edge: Readonly<{ axis: 'x' | 'y'; at: number }> | null) => void;
  viewport: Viewport;
  /** Extra top offset (px) reserved for optional thin bars under the desk header (e.g. Favorite Pairs). */
  extraTop: number;
  setExtraTop: (px: number) => void;
  /** The blocks float and stick (a computer) or stand as the bottom sheet (a phone). */
  desk: boolean;
  /** The view whose places are drawn and remembered. */
  view: string;
  /** Every block holds where it stands: no drag, no stretch, no close. */
  locked: boolean;
  /** The blocks out on another monitor, and how: their specs stay here, the desk draws no frame for them. */
  out: Readonly<Record<string, Out>>;
  /** The page is one block on its own (`/window`): nothing it does is remembered as the desk's layout. */
  alone: boolean;
  setViewport: (viewport: Viewport) => void;
  /** Opens a block, where this view remembers it, or where the preset stands it, or floating near the middle. */
  open: (spec: WindowSpec, preset?: ViewPreset) => void;
  /** A new title, contents or hold for an open block, where it stands: never brought to the front, nothing remembered. */
  update: (spec: WindowSpec) => void;
  close: (id: string) => void;
  /** «Close» in the frame: the block closes unless it is held or the layout locked, then tells its owner. */
  dismiss: (id: string) => void;
  raise: (id: string) => void;
  full: (id: string) => void;
  exitFull: () => void;
  popOut: (id: string) => void;
  /** Every open block stuck together: where the view stands them when it has a place for each, else in one grid. */
  grid: (preset?: ViewPreset) => void;
  /** The named windows where the given places stand them, sticking edge to edge; the rest stay where they are. Not while locked. */
  arrange: (rects: ReadonlyMap<string, Rect>) => void;
  /**
   * The view's own places moved by the page itself — never by the person: where the blocks stand exactly as `from` has
   * them, they stand as `to` has them. Drawn, never remembered; a layout the person arranged, a locked desk, a block on
   * the whole screen and a screen of carried places are left as they are.
   */
  stand: (from: ViewPreset, to: ViewPreset) => void;
  /** A drag in progress: the layout it has made so far, its guides and the place it would snap into; nothing is remembered yet. */
  drag: (layout: Layout, guides: readonly Guide[], drop?: Readonly<{ id: string; drop: Drop | null; from?: Rect }>) => void;
  /** The drag is over: the place is remembered and the guides go; `landed` is the layout of a snap into a place. */
  settle: (landed?: Layout) => void;
  /** Another view: its blocks open where this device left them, or where the view first stands them. */
  showView: (view: string, specs: readonly WindowSpec[], preset: ViewPreset) => void;
  /** Applies an explicit custom saved layout directly (without reading per-view memory). */
  applyPreset: (view: string, specs: readonly WindowSpec[], preset: ViewPreset) => void;
  /** The view as it first stands: what the device remembered for it is forgotten. */
  resetView: (specs: readonly WindowSpec[], preset: ViewPreset) => void;
  setLocked: (locked: boolean) => void;
  /** Every block leaves the screen without anything remembered (the phone's page has no desk). */
  clear: () => void;
  /** An open block goes out onto another monitor: its place on the desk is remembered, its frame leaves the desk. */
  detach: (id: string, via: Via, size: Size) => void;
  /** A block out there comes back to the desk where it stood, its size out there remembered for next time. */
  attach: (id: string, size?: Size | null) => void;
};

const FALLBACK: Viewport = { width: 1440, height: 900 };
const viewportNow = (): Viewport => (typeof window === 'undefined' ? FALLBACK : { width: window.innerWidth, height: window.innerHeight });
const local = () => (typeof window === 'undefined' ? null : window.localStorage);

const memories = new Map<string, Memory | null>();
const memoryOf = (view: string) => {
  if (!memories.has(view)) memories.set(view, readMemory(local, layoutKey(view)));
  return memories.get(view) ?? null;
};
let alone = false;
function keep(view: string, layout: Layout) {
  if (alone) return;
  const next = remember(memoryOf(view), layout);
  memories.set(view, next);
  writeMemory(local, layoutKey(view), next);
}

let outMemory: OutMemory | undefined;
const outMemoryNow = () => (outMemory === undefined ? (outMemory = readOutMemory(local)) : outMemory);
function keepOut(id: string, out: boolean, size?: Size | null) {
  if (alone) return;
  outMemory = rememberOut(outMemoryNow(), id, out, size);
  writeOutMemory(local, outMemory);
}

/** The view's own places for a workspace, as the desk knows them. */
let viewPreset: ((view: string, area: Rect) => ViewPreset) | null = null;
export function presetsFrom(of: (view: string, area: Rect) => ViewPreset): void {
  viewPreset = of;
}

/**
 * The places on a screen the person's layout no longer fits, a block under its least: the view's own for this screen stand
 * in. What the person set stays remembered, and comes back on a screen it fits. Whichever block is on the whole screen stays.
 */
function fitted(layout: Layout, preset: ViewPreset | null | undefined): Layout {
  return preset && !leastsHold(layout) ? { ...arrangeIn(layout, preset.rects), full: layout.full } : layout;
}

/** The device remembers this view on a workspace of another size: what opens from it comes carried. */
function fromOtherScreen(view: string, area: Rect): boolean {
  const memory = memoryOf(view);
  return !!memory && (memory.area.width !== area.width || memory.area.height !== area.height);
}

/** One block brought back from the memory of another screen: the view's own places if it does not fit among the others. */
function broughtBack(layout: Layout, id: string, docked: boolean, view: string): Layout {
  if (!docked || !fromOtherScreen(view, layout.area)) return layout;
  const preset = viewPreset?.(view, layout.area);
  if (!preset) return layout;
  return leastsHold(layout) && !overlapsIn(layout, id) ? layout : { ...arrangeIn(layout, preset.rects), full: layout.full };
}

/** What a screen shows of the person's layout: carried onto it, the view's own places if it no longer fits there. */
function shownOn(base: Layout, viewport: Viewport, view: string, extraTop = 0): Layout {
  const carried = carryIn(base, viewport, extraTop);
  return windowed(viewport) ? fitted(carried, viewPreset?.(view, carried.area)) : carried;
}

const samePlaces = (a: Layout, b: Layout) => a.windows.length === b.windows.length && a.windows.every((w) => {
  const other = placed(b, w.id)?.rect;
  return !!other && other.x === w.rect.x && other.y === w.rect.y && other.width === w.rect.width && other.height === w.rect.height;
});

/** Where a block opens in a view: the device's memory first, then the view's own place for it, then floating. */
function placeFor(view: string, id: string, area: Rect, preset?: ViewPreset): Recall | null {
  const remembered = recall(memoryOf(view), id, area);
  if (remembered) return remembered;
  const rect = preset?.rects.get(id);
  return rect ? { rect, full: false, docked: true } : null;
}

export const useWindows = create<State>((set, get) => {
  /** Remembered only on the desk: the phone's sheets are not the desk's places, and must never overwrite them. */
  const keepDesk = (view: string, layout: Layout) => {
    if (get().desk) keep(view, layout);
  };
  /** A change the person made: drawn, and remembered on this device. */
  const commit = (layout: Layout) => {
    if (layout === get().layout) return;
    set({ layout, base: layout, guides: [] });
    keepDesk(get().view, layout);
  };
  const start = viewportNow();
  const first = emptyLayout(start);
  /** A view's blocks opened on a clean layout: the ones it had open, in their order, else the preset's. */
  const build = (view: string, specs: readonly WindowSpec[], preset: ViewPreset, ignoreMemory = false) => {
    const now = get();
    const byId = new Map(specs.map((s) => [s.id, s]));
    const ids = (ignoreMemory ? preset.order : (memoryOf(view)?.open ?? preset.order)).filter((id) => byId.has(id) && !now.out[id]);
    let layout = emptyLayout(now.viewport, now.extraTop);
    for (const id of ids) {
      const place = ignoreMemory
        ? preset.rects.get(id)
          ? { rect: preset.rects.get(id)!, full: false, docked: true }
          : null
        : placeFor(view, id, layout.area, preset);
      layout = openIn(layout, byId.get(id)!, place);
    }
    if (!ignoreMemory && fromOtherScreen(view, layout.area)) layout = fitted(layout, preset);
    const kept: Record<string, WindowSpec> = {};
    for (const id of Object.keys(now.out)) if (now.specs[id]) kept[id] = now.specs[id];
    for (const id of ids) kept[id] = byId.get(id)!;
    set({ view, layout, base: layout, specs: kept, guides: [] });
  };
  return {
    layout: first,
    base: first,
    specs: {},
    guides: [],
    dragging: null,
    drop: null,
    from: null,
    edge: null,
    setEdge: (edge) => {
      const now = get().edge;
      if (now === edge || (now && edge && now.axis === edge.axis && now.at === edge.at)) return;
      set({ edge });
    },
    viewport: start,
    extraTop: 0,
    setExtraTop: (px) => {
      const next = Math.max(0, Math.round(px));
      const now = get();
      if (now.extraTop === next) return;
      const layout = carryIn(now.layout, now.viewport, next);
      const base = carryIn(now.base, now.viewport, next);
      set({ extraTop: next, layout, base });
    },
    desk: windowed(start),
    view: 'trade',
    locked: false,
    out: {},
    alone: false,
    setViewport: (viewport) => {
      const now = get();
      if (now.viewport.width === viewport.width && now.viewport.height === viewport.height) return;
      // The places are carried, not remembered: a narrower window for a moment does not overwrite the person's layout.
      set({ viewport, desk: windowed(viewport), layout: shownOn(now.base, viewport, now.view, now.extraTop) });
    },
    open: (spec, preset) => {
      const now = get();
      const fresh = !placed(now.layout, spec.id);
      const place = fresh ? placeFor(now.view, spec.id, now.layout.area, preset) : null;
      const layout = broughtBack(openIn(now.layout, spec, place), spec.id, place?.docked === true, now.view);
      set({ specs: { ...now.specs, [spec.id]: spec } });
      commit(layout);
    },
    update: (spec) => {
      const now = get();
      if ((!placed(now.layout, spec.id) && !now.out[spec.id]) || now.specs[spec.id] === spec) return;
      set({ specs: { ...now.specs, [spec.id]: spec } });
    },
    close: (id) => {
      const now = get();
      if (now.out[id]) {
        // The desk closed a block that is out: it closes out there too. It is still remembered as out, so it goes out
        // again the next time it opens.
        const out = { ...now.out };
        delete out[id];
        const specs = { ...now.specs };
        delete specs[id];
        return set({ out, specs });
      }
      if (!placed(now.layout, id)) return;
      // Remembered while still open, so the closed block keeps its place for next time; then again without it, so the
      // view no longer opens it.
      keepDesk(now.view, now.layout);
      const specs = { ...now.specs };
      delete specs[id];
      const layout = closeIn(now.layout, id);
      set({ specs, layout, base: layout, guides: [] });
      keepDesk(now.view, layout);
    },
    // Only the order changes: the person's places stay as they set them.
    dismiss: (id) => {
      const spec = get().specs[id];
      if (!spec || spec.held || get().locked) return;
      get().close(id);
      spec.onClose?.();
    },
    raise: (id) => {
      const now = get();
      const layout = raiseIn(now.layout, id);
      if (layout !== now.layout) set({ layout, base: raiseIn(now.base, id) });
    },
    full: (id) => commit(fullIn(get().layout, id)),
    exitFull: () => commit(exitFullIn(get().layout)),
    popOut: (id) => {
      if (!get().locked) commit(popOutIn(get().layout, id));
    },
    grid: (preset) => {
      if (get().locked) return;
      const now = get().layout;
      const own = preset && now.windows.length > 0 && now.windows.every((w) => preset.rects.has(w.id));
      commit(own ? arrangeIn(now, preset.rects) : gridIn(now));
    },
    arrange: (rects) => {
      if (get().locked) return;
      commit(arrangeIn(get().layout, rects));
    },
    stand: (from, to) => {
      const now = get();
      if (!now.desk || now.locked || now.dragging !== null || now.layout.full !== null || now.layout.windows.length === 0) return;
      // The person's own layout on this very screen: one carried from another size is theirs to keep as it is.
      if (now.base.area.width !== now.layout.area.width || now.base.area.height !== now.layout.area.height) return;
      // Every open block is one the view places, and stands exactly where `from` places it.
      if (!now.layout.windows.every((w) => from.rects.has(w.id) && to.rects.has(w.id))) return;
      if (!samePlaces(now.layout, arrangeIn(now.layout, from.rects))) return;
      const layout = arrangeIn(now.layout, to.rects);
      if (!samePlaces(layout, now.layout)) set({ layout, base: layout, guides: [] });
    },
    drag: (layout, guides, drop) => {
      if (!get().locked) set({ layout, guides, dragging: drop?.id ?? null, drop: drop?.drop ?? null, from: drop?.from ?? null, edge: null });
    },
    settle: (landed) => {
      const now = get();
      const layout = landed ?? now.layout;
      // A press that moved nothing on a screen of carried places: the layout the person set stays remembered.
      const carried = now.base.area.width !== layout.area.width || now.base.area.height !== layout.area.height;
      if (carried && samePlaces(layout, shownOn(now.base, now.viewport, now.view, now.extraTop))) return set({ layout, guides: [], dragging: null, drop: null, from: null });
      set({ layout, base: layout, guides: [], dragging: null, drop: null, from: null });
      keepDesk(now.view, layout);
    },
    showView: (view, specs, preset) => {
      build(view, specs, preset);
      writeFlag(VIEW_STORE_KEY, view);
    },
    applyPreset: (view, specs, preset) => {
      if (get().locked) return;
      build(view, specs, preset, true);
      writeFlag(VIEW_STORE_KEY, view);
      keepDesk(view, get().layout);
    },
    resetView: (specs, preset) => {
      if (get().locked) return;
      const view = get().view;
      memories.set(view, null);
      build(view, specs, preset);
      keepDesk(view, get().layout);
    },
    setLocked: (locked) => {
      if (locked === get().locked) return;
      set({ locked, guides: [] });
      writeFlag(LOCK_STORE_KEY, locked ? '1' : '0');
    },
    clear: () => {
      const now = get();
      const specs: Record<string, WindowSpec> = {};
      for (const id of Object.keys(now.out)) if (now.specs[id]) specs[id] = now.specs[id];
      const layout = emptyLayout(now.viewport, now.extraTop);
      set({ layout, base: layout, specs, guides: [] });
    },
    detach: (id, via, size) => {
      const now = get();
      if (!placed(now.layout, id) || !now.specs[id]?.detach || now.out[id]) return;
      // Remembered while still on the desk, so it comes back where it stood.
      keepDesk(now.view, now.layout);
      const layout = closeIn(now.layout, id);
      set({ layout, base: layout, guides: [], out: { ...now.out, [id]: { via, size } } });
      keepOut(id, true, size);
    },
    attach: (id, size) => {
      const now = get();
      if (!now.out[id]) return;
      const out = { ...now.out };
      delete out[id];
      set({ out });
      keepOut(id, false, size ?? now.out[id].size);
      const spec = now.specs[id];
      if (!spec) return;
      const place = recall(memoryOf(get().view), id, get().layout.area);
      commit(broughtBack(openIn(get().layout, spec, place), id, place?.docked === true, get().view));
    },
  };
});

/**
 * The page tells its style whether it is the desk's: `<html data-desk>` on a computer's desk and on a block out
 * on its own (`/window`). A phone's own rules stand only without it — at 480 px and under, a block out on its own of that
 * width and a narrow block on the desk keep the desk's look.
 */
if (typeof document !== 'undefined') {
  const mark = (desk: boolean) => document.documentElement?.toggleAttribute?.('data-desk', desk);
  mark(useWindows.getState().desk);
  useWindows.subscribe((now, before) => {
    if (now.desk !== before.desk) mark(now.desk);
  });
}

const VIEW_STORE_KEY = 'rxn.view.v1';
const LOCK_STORE_KEY = 'rxn.lock.v1';

function writeFlag(key: string, value: string) {
  if (alone) return;
  try {
    local()?.setItem(key, value);
  } catch {
    // Not remembered: the next visit opens the first view, unlocked.
  }
}

function readFlag(key: string): string | null {
  try {
    return local()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** The view and the lock this device last had, read once when the desk starts. */
export function rememberedDesk(views: readonly string[]): { view: string | null; locked: boolean } {
  const view = readFlag(VIEW_STORE_KEY);
  return { view: view && views.includes(view) ? view : null, locked: readFlag(LOCK_STORE_KEY) === '1' };
}

/** Opens a block on the desk, or brings it to the front with its new title and contents if it is open. */
export function openWindow(spec: WindowSpec, preset?: ViewPreset): void {
  useWindows.getState().open(spec, preset);
}

/**
 * A new title, contents or hold for a block that is open, where it stands and at its depth: what a block's owner calls
 * as its data changes (the market in the title, a signature held), so a live block never jumps to the front by itself.
 * A block that is not open stays closed.
 */
export function updateWindow(spec: WindowSpec): void {
  useWindows.getState().update(spec);
}

export function closeWindow(id: string): void {
  useWindows.getState().close(id);
}

/**
 * Where the open blocks stand, bottom to top. `layout('grid')` first sticks them all into one grid over the
 * workspace, in the order they were opened.
 */
export function layout(arrange?: 'grid'): WindowPlace[] {
  const state = useWindows.getState();
  if (arrange === 'grid') state.grid();
  const now = useWindows.getState().layout;
  const front = now.windows.at(-1)?.id ?? null;
  return now.windows.map((w) => ({ id: w.id, rect: w.rect, full: now.full === w.id, front: w.id === front }));
}

/** Whether the person had this block out on another monitor the last time it was open. */
export function windowWasOut(id: string): boolean {
  return outMemoryNow().out.includes(id);
}

/** The block's last size out on another monitor, when it has been out on this device. */
export function outSizeOf(id: string): Size | null {
  return outMemoryNow().sizes[id] ?? null;
}

/**
 * A phone's screen: the phone's page at 480 px and under (`geometry.ts` `PHONE_TO`). Never the desk, a tablet's
 * 481–899 px, or a block on its own (`/window`), which stands as the desk's.
 */
export function usePhone(): boolean {
  return useWindows((st) => phoneSized(st.viewport, st.desk));
}

/**
 * The page is one block on its own (`/window`): it opens its one block through the same store, but nothing it does is
 * remembered as the desk's layout — the desk's own places stay as the person set them.
 */
export function standAlone(): void {
  alone = true;
  useWindows.setState({ alone: true, desk: true });
}

/** Forgets what this module read from the device, for tests that change the storage under it. */
export function forgetMemoryForTests(): void {
  memories.clear();
  outMemory = undefined;
  alone = false;
}
