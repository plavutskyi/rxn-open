import { ACCOUNT_WINDOWS, isLinkColor, isWindowType, LINK_COLORS, type Instrument, type InstrumentKind, type LinkColor, type WindowSettings, type WindowType } from './contract.ts';

const ACCOUNT_TYPES: readonly WindowType[] = ACCOUNT_WINDOWS;

/**
 * The professional desk as data: its windows, their link groups, its pages (the tabs over the desk, each a
 * layout of its own), the windows out on another monitor, and every change to them as one pure step (`apply`). The page
 * that owns the desk keeps this, saves it in the browser and hands it to the windows out on another monitor; the layout
 * library only draws it. No browser and no React here: tested by `model.test.mjs`.
 *
 * A layout is a tree: a split lays its children in a row or a column, each with its share of the room; a leaf is a stack
 * of windows shown as tabs, one in front. Pages may also hold floating stacks. Every window stands in exactly one place —
 * a page, a float, or a window out on another monitor — and a window that stands nowhere is gone (`normalize`).
 */

export type DeskWindow = Readonly<{
  id: string;
  type: WindowType;
  instrument: Instrument;
  link: LinkColor | null;
  settings: WindowSettings;
  /**
   * The window keeps its kind when its group moves: a spot book stays a spot book on the group's new coin. On by default;
   * off, the window takes the market as it was picked — a perp picked anywhere in the group turns it to the perp.
   */
  lockKind: boolean;
}>;

export type Tabs = Readonly<{ kind: 'tabs'; windows: readonly string[]; active: string }>;
export type Split = Readonly<{ kind: 'split'; dir: 'row' | 'column'; children: readonly LayoutNode[]; sizes: readonly number[] }>;
export type LayoutNode = Tabs | Split;

/** A floating stack's place over its page, in pixels from the page's top left. */
export type Box = Readonly<{ x: number; y: number; w: number; h: number }>;
export type Float = Readonly<{ tabs: Tabs; box: Box }>;

export type Page = Readonly<{
  id: string;
  name: string;
  root: LayoutNode | null;
  floats: readonly Float[];
  /** Counts the times the page was laid out anew (a ready layout, a reset): the view lays it out whole again. */
  build: number;
}>;

/** Where a window out on another monitor comes back to: beside a window that stays, or at the page's right edge. */
export type Side = 'left' | 'right' | 'above' | 'below' | 'within';
export type Anchor = Readonly<{ page: string; near: string | null; side: Side }>;

/** A browser window's place on the screens, to open it there again. */
export type ScreenRect = Readonly<{ left: number; top: number; width: number; height: number }>;

export type Popout = Readonly<{ id: string; root: LayoutNode; anchor: Anchor; rect: ScreenRect | null }>;

/** A link group's market: the coin every window of the colour holds; each window keeps its own kind (perp or spot). */
export type LinkMarket = Readonly<{ coin: string; dex?: string }>;

export type Workspace = Readonly<{
  v: 1;
  windows: Readonly<Record<string, DeskWindow>>;
  links: Readonly<Partial<Record<LinkColor, LinkMarket>>>;
  pages: readonly Page[];
  active: string;
  popouts: Readonly<Record<string, Popout>>;
  /** Windows stay where they are: no drag, no new split. */
  locked: boolean;
  /** The next number an id takes. */
  seq: number;
}>;

/** A page as a ready or saved layout carries it: its tree and its windows, with ids of its own. */
export type PageSnapshot = Readonly<{ name: string; root: LayoutNode | null; floats: readonly Float[]; windows: readonly DeskWindow[] }>;

// ---------- Limits on what a browser hands back ----------

export const LIMITS = { windows: 64, pages: 12, popouts: 8, depth: 8, name: 40, settings: 4_096, saved: 24 } as const;

const COIN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,23}$/;
const DEX = /^[a-z0-9]{1,16}$/;
const ID = /^[a-z][a-z0-9]{0,15}$/;

export const isCoin = (value: unknown): value is string => typeof value === 'string' && COIN.test(value);
export const isDex = (value: unknown): value is string => typeof value === 'string' && DEX.test(value);

/** A market as a window may hold it, or null for anything else. */
export function instrumentOf(value: unknown): Instrument | null {
  if (!value || typeof value !== 'object') return null;
  const { coin, kind, dex } = value as Record<string, unknown>;
  if (!isCoin(coin) || (kind !== 'perp' && kind !== 'spot')) return null;
  return kind === 'perp' && isDex(dex) ? { coin, kind, dex } : { coin, kind };
}

export const sameInstrument = (a: Instrument, b: Instrument): boolean => a.coin === b.coin && a.kind === b.kind && (a.dex ?? '') === (b.dex ?? '');

/** The name a market goes by on the desk: «BTC», «xyz:TSLA». */
export const marketKey = (i: Readonly<{ coin: string; dex?: string }>): string => (i.dex ? `${i.dex}:${i.coin}` : i.coin);

function settingsOf(value: unknown): WindowSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  try {
    const text = JSON.stringify(value);
    if (text.length > LIMITS.settings) return {};
    return JSON.parse(text) as WindowSettings;
  } catch {
    return {};
  }
}

const cleanName = (value: unknown, fallback: string): string => {
  if (typeof value !== 'string') return fallback;
  const name = value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, LIMITS.name);
  return name || fallback;
};

// ---------- The tree ----------

/** Every window a tree holds, in the order it reads. */
export function windowsIn(node: LayoutNode | null): string[] {
  if (!node) return [];
  if (node.kind === 'tabs') return [...node.windows];
  return node.children.flatMap(windowsIn);
}

/** Every window a page holds: its tree, then its floats. */
export const windowsOfPage = (page: Page): string[] => [...windowsIn(page.root), ...page.floats.flatMap((f) => f.tabs.windows)];

const tabs = (windows: readonly string[], active?: string): Tabs => ({ kind: 'tabs', windows, active: active && windows.includes(active) ? active : (windows[0] ?? '') });

const shares = (sizes: readonly number[], n: number): number[] => {
  const raw = Array.from({ length: n }, (_, i) => {
    const v = sizes[i];
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
  });
  const total = raw.reduce((a, b) => a + b, 0);
  if (total <= 0) return raw.map(() => 1 / n);
  // A share too thin to see is given a little room.
  const floor = 0.02;
  const lifted = raw.map((v) => Math.max(v / total, floor));
  const sum = lifted.reduce((a, b) => a + b, 0);
  return lifted.map((v) => v / sum);
};

/**
 * A tree cleaned: windows not in `keep` (or seen already) out, empty stacks and splits gone, a split of one child
 * replaced by it, a split inside a split of the same direction merged into it, shares summing to one.
 */
export function cleanTree(node: LayoutNode | null, keep: (id: string) => boolean, seen: Set<string> = new Set(), depth = 0): LayoutNode | null {
  if (!node || depth > LIMITS.depth) return null;
  if (node.kind === 'tabs') {
    const windows = node.windows.filter((id) => {
      if (seen.has(id) || !keep(id)) return false;
      seen.add(id);
      return true;
    });
    return windows.length ? tabs(windows, node.active) : null;
  }
  const kids: LayoutNode[] = [];
  const sizes: number[] = [];
  const given = shares(node.sizes, node.children.length);
  node.children.forEach((child, i) => {
    const clean = cleanTree(child, keep, seen, depth + 1);
    if (!clean) return;
    if (clean.kind === 'split' && clean.dir === node.dir) {
      clean.children.forEach((grand, j) => {
        kids.push(grand);
        sizes.push(given[i]! * clean.sizes[j]!);
      });
    } else {
      kids.push(clean);
      sizes.push(given[i]!);
    }
  });
  if (!kids.length) return null;
  if (kids.length === 1) return kids[0]!;
  return { kind: 'split', dir: node.dir, children: kids, sizes: shares(sizes, kids.length) };
}

/** The tree without one window. */
export const withoutWindow = (node: LayoutNode | null, id: string): LayoutNode | null => cleanTree(node, (w) => w !== id);

/** The path of child indexes to the stack that holds a window, or null. */
function pathTo(node: LayoutNode | null, id: string, at: number[] = []): number[] | null {
  if (!node) return null;
  if (node.kind === 'tabs') return node.windows.includes(id) ? at : null;
  for (let i = 0; i < node.children.length; i += 1) {
    const found = pathTo(node.children[i]!, id, [...at, i]);
    if (found) return found;
  }
  return null;
}

const nodeAt = (node: LayoutNode, path: readonly number[]): LayoutNode => path.reduce<LayoutNode>((n, i) => (n.kind === 'split' ? n.children[i]! : n), node);

/** The stack a window stands in, or null. */
export function tabsOf(node: LayoutNode | null, id: string): Tabs | null {
  const path = pathTo(node, id);
  if (!node || !path) return null;
  const found = nodeAt(node, path);
  return found.kind === 'tabs' ? found : null;
}

/**
 * Where a stack leaving the tree comes back to: beside the nearest window of its neighbour in the split that holds it —
 * right of the one before it, left of the one after it; with no neighbour, the page's right edge.
 */
export function anchorOf(root: LayoutNode | null, stack: readonly string[], page: string): Anchor {
  const first = stack[0];
  const path = first ? pathTo(root, first) : null;
  if (!root || !path) return { page, near: null, side: 'right' };
  const gone = new Set(stack);
  for (let depth = path.length; depth > 0; depth -= 1) {
    const parent = nodeAt(root, path.slice(0, depth - 1));
    if (parent.kind !== 'split') continue;
    const index = path[depth - 1]!;
    const before = parent.children.slice(0, index).reverse().map((n) => windowsIn(n).find((w) => !gone.has(w))).find(Boolean);
    if (before) return { page, near: before, side: parent.dir === 'row' ? 'right' : 'below' };
    const after = parent.children.slice(index + 1).map((n) => windowsIn(n).find((w) => !gone.has(w))).find(Boolean);
    if (after) return { page, near: after, side: parent.dir === 'row' ? 'left' : 'above' };
  }
  // Its own stack keeps windows that stay: back into it.
  const mates = tabsOf(root, first!)?.windows.filter((w) => !gone.has(w)) ?? [];
  if (mates.length) return { page, near: mates[0]!, side: 'within' };
  return { page, near: null, side: 'right' };
}

/**
 * Where a window of the tree goes in a view that already shows `shown`: into its stack beside a mate shown there, else
 * beside the nearest shown window of its neighbours, up the tree; null when nothing near it is shown (the first window).
 */
export function placeFor(root: LayoutNode | null, id: string, shown: ReadonlySet<string>): { near: string; side: Side } | null {
  const path = pathTo(root, id);
  if (!root || !path) return null;
  const mate = tabsOf(root, id)?.windows.find((w) => w !== id && shown.has(w));
  if (mate) return { near: mate, side: 'within' };
  for (let depth = path.length; depth > 0; depth -= 1) {
    const parent = nodeAt(root, path.slice(0, depth - 1));
    if (parent.kind !== 'split') continue;
    const index = path[depth - 1]!;
    const before = parent.children.slice(0, index).reverse().map((n) => windowsIn(n).find((w) => shown.has(w))).find(Boolean);
    if (before) return { near: before, side: parent.dir === 'row' ? 'right' : 'below' };
    const after = parent.children.slice(index + 1).map((n) => windowsIn(n).find((w) => shown.has(w))).find(Boolean);
    if (after) return { near: after, side: parent.dir === 'row' ? 'left' : 'above' };
  }
  return null;
}

/**
 * A node put back beside an anchor window — or at the requested outer edge of the tree when `near` is null. `own`: beside
 * the anchor's own stack alone, that stack split in two.
 */
export function insertAt(root: LayoutNode | null, node: LayoutNode, near: string | null, side: Side, own = false): LayoutNode {
  if (!root) return node;
  const path = near ? pathTo(root, near) : null;
  if (!path) {
    if (side === 'above') return cleanTree({ kind: 'split', dir: 'column', children: [node, root], sizes: [0.38, 0.62] }, () => true)!;
    if (side === 'below') return cleanTree({ kind: 'split', dir: 'column', children: [root, node], sizes: [0.62, 0.38] }, () => true)!;
    if (side === 'left') return cleanTree({ kind: 'split', dir: 'row', children: [node, root], sizes: [0.3, 0.7] }, () => true)!;
    return cleanTree({ kind: 'split', dir: 'row', children: [root, node], sizes: [0.72, 0.28] }, () => true)!;
  }
  if (side === 'within') {
    const extra = windowsIn(node);
    const put = (n: LayoutNode, at: readonly number[]): LayoutNode => {
      if (!at.length && n.kind === 'tabs') return tabs([...n.windows, ...extra], extra[0]);
      if (n.kind !== 'split') return n;
      return { ...n, children: n.children.map((c, i) => (i === at[0] ? put(c, at.slice(1)) : c)) };
    };
    return cleanTree(put(root, path), () => true)!;
  }
  const dir = side === 'left' || side === 'right' ? 'row' : 'column';
  const after = side === 'right' || side === 'below';
  // The node goes beside the anchor at the nearest split of its direction above the anchor — beside the whole column
  // the anchor stands in, not inside it; with no such split, the anchor's own stack is split in two.
  let level = -1;
  for (let depth = own ? 0 : path.length; depth > 0; depth -= 1) {
    const parent = nodeAt(root, path.slice(0, depth - 1));
    if (parent.kind === 'split' && parent.dir === dir) {
      level = depth;
      break;
    }
  }
  const target = level > 0 ? path.slice(0, level) : path;
  const replace = (n: LayoutNode, at: readonly number[]): LayoutNode => {
    if (!at.length) return { kind: 'split', dir, children: after ? [n, node] : [node, n], sizes: after ? [0.6, 0.4] : [0.4, 0.6] };
    if (n.kind !== 'split') return n;
    const i = at[0]!;
    // The node takes a part of its neighbour's share, beside it.
    if (at.length === 1 && n.dir === dir) {
      const children = [...n.children];
      const sizes = [...n.sizes];
      const share = sizes[i]!;
      children.splice(after ? i + 1 : i, 0, node);
      sizes.splice(i, 1, share * 0.6);
      sizes.splice(after ? i + 1 : i, 0, share * 0.4);
      return { ...n, children, sizes };
    }
    return { ...n, children: n.children.map((c, j) => (j === i ? replace(c, at.slice(1)) : c)) };
  };
  return cleanTree(replace(root, target), () => true)!;
}

// ---------- The whole desk ----------

/** Every window placed anywhere: pages, floats, windows out. */
export function placedWindows(ws: Pick<Workspace, 'pages' | 'popouts'>): string[] {
  return [...ws.pages.flatMap(windowsOfPage), ...Object.values(ws.popouts).flatMap((p) => windowsIn(p.root))];
}

/**
 * The desk made whole: every window placed once and every placed window known, stacks and splits clean, at least one page and an active one, the link groups' markets those of their windows.
 */
export function normalize(ws: Workspace): Workspace {
  const seen = new Set<string>();
  const keep = (id: string) => Boolean(ws.windows[id]);
  const pages = ws.pages.slice(0, LIMITS.pages).map((page) => {
    const root = cleanTree(page.root, keep, seen);
    const floats = page.floats.map((f) => ({ ...f, tabs: cleanTree(f.tabs, keep, seen) })).filter((f): f is Float => f.tabs?.kind === 'tabs');
    return { ...page, root, floats };
  });
  if (!pages.length) pages.push({ id: 'p0', name: 'Desk', root: null, floats: [], build: 0 });
  const popouts: Record<string, Popout> = {};
  for (const pop of Object.values(ws.popouts).slice(0, LIMITS.popouts)) {
    const root = cleanTree(pop.root, keep, seen);
    if (root) popouts[pop.id] = { ...pop, root };
  }
  const windows: Record<string, DeskWindow> = {};
  for (const id of seen) windows[id] = ws.windows[id]!;
  // A colour's market is its windows' own: the first window of the colour says it when the group has none.
  const links: Partial<Record<LinkColor, LinkMarket>> = {};
  for (const color of LINK_COLORS) {
    const members = Object.values(windows).filter((w) => w.link === color);
    if (!members.length) continue;
    const kept = ws.links[color];
    const market = kept ?? { coin: members[0]!.instrument.coin, ...(members[0]!.instrument.dex ? { dex: members[0]!.instrument.dex } : {}) };
    links[color] = market;
    for (const w of members) windows[w.id] = { ...w, instrument: follow(w.instrument, market) };
  }
  const active = pages.some((p) => p.id === ws.active) ? ws.active : pages[0]!.id;
  return { ...ws, windows, links, pages, popouts, active };
}

/** A window's market moved to a group's coin, its kind kept: a spot window has no dex. */
function follow(own: Instrument, market: LinkMarket): Instrument {
  if (own.kind === 'spot') return { coin: market.coin, kind: 'spot' };
  return market.dex ? { coin: market.coin, kind: 'perp', dex: market.dex } : { coin: market.coin, kind: 'perp' };
}

const nextId = (ws: Workspace, prefix: 'w' | 'p' | 'o'): [string, Workspace] => [`${prefix}${ws.seq}`, { ...ws, seq: ws.seq + 1 }];

const marketOf = (i: Instrument): LinkMarket => (i.kind === 'perp' && i.dex ? { coin: i.coin, dex: i.dex } : { coin: i.coin });

/**
 * Another market for a window — and for every window of its link group: a window whose kind is locked takes the coin in
 * its own kind (a spot book stays spot), one unlocked takes the market as picked.
 */
export function setInstrument(ws: Workspace, id: string, next: Instrument): Workspace {
  const w = ws.windows[id];
  if (!w) return ws;
  if (!w.link) return { ...ws, windows: { ...ws.windows, [id]: { ...w, instrument: next } } };
  const market = marketOf(next);
  const windows: Record<string, DeskWindow> = { ...ws.windows };
  for (const other of Object.values(ws.windows)) if (other.link === w.link) windows[other.id] = { ...other, instrument: other.lockKind ? follow(other.instrument, market) : next };
  windows[id] = { ...w, instrument: next };
  return { ...ws, windows, links: { ...ws.links, [w.link]: market } };
}

/** A window's kind locked (it keeps its own perp or spot when its group moves) or not. */
export function setLockKind(ws: Workspace, id: string, lock: boolean): Workspace {
  const w = ws.windows[id];
  if (!w || w.lockKind === lock) return ws;
  return { ...ws, windows: { ...ws.windows, [id]: { ...w, lockKind: lock } } };
}

/** The window types a typed ticker opens, for the coin's perp and for its spot. */
export const TICKER_SET: readonly WindowType[] = ['dom', 'chart'];

export type Ticker = Readonly<{
  /** The coin by its perp's name: «BTC», or «TSLA» on «xyz»; a token with no perp by its spot name. */
  instrument: Instrument;
  /** The venue lists the coin's perp (true unless said otherwise). */
  perp?: boolean;
  /** The coin has a spot pair the desk can open (a HIP-3 perp never has). */
  spot: boolean;
  /** The window the ticker was typed in front of, or none. */
  from: string | null;
  /** The page the missing windows open on. */
  page: string;
  /** The window types to stand for each kind; `TICKER_SET` by default. */
  set?: readonly WindowType[];
}>;

/**
 * A ticker typed on the desk: the group of the window in front (a free colour when it has none) goes to the coin — each
 * window to the coin in its own kind (an unlocked window to the other kind when the coin has none of its own) — and every
 * window of the set the group still misses on the page (and in the windows out on other monitors) opens: the perp's book
 * and chart where the venue lists the perp and, where the coin has a spot pair, the spot's — beside the window of the
 * same type, the spot book right of the perp's, the spot chart under the perp's. Returns the desk and the ids opened.
 */
export function openTicker(ws: Workspace, ticker: Ticker): [Workspace, string[]] {
  const { from, page: pageId } = ticker;
  const page = ws.pages.find((p) => p.id === pageId);
  if (!page) return [ws, []];
  const perp: Instrument = ticker.instrument.dex ? { coin: ticker.instrument.coin, kind: 'perp', dex: ticker.instrument.dex } : { coin: ticker.instrument.coin, kind: 'perp' };
  const spotOk = ticker.spot && !perp.dex;
  const perpOk = ticker.perp !== false;
  const spot: Instrument = { coin: perp.coin, kind: 'spot' };
  let next = ws;
  const origin = from ? next.windows[from] : undefined;
  let link: LinkColor | null = origin && !ACCOUNT_TYPES.includes(origin.type) ? origin.link : null;
  if (!link) {
    const used = new Set(Object.values(next.windows).map((w) => w.link));
    link = LINK_COLORS.find((c) => !used.has(c)) ?? LINK_COLORS[0];
    if (origin && !ACCOUNT_TYPES.includes(origin.type)) next = setLink(next, origin.id, link);
  }
  const market = marketOf(perp);
  const windows: Record<string, DeskWindow> = { ...next.windows };
  for (const w of Object.values(next.windows)) {
    if (w.link !== link) continue;
    const own = w.lockKind ? w.instrument.kind : w.instrument.kind === 'spot' && !spotOk ? 'perp' : w.instrument.kind === 'perp' && !perpOk ? 'spot' : w.instrument.kind;
    windows[w.id] = { ...w, instrument: own === 'spot' ? spot : perp };
  }
  next = { ...next, windows, links: { ...next.links, [link]: market } };
  const shown = new Set([...windowsOfPage(next.pages.find((p) => p.id === pageId)!), ...Object.values(next.popouts).flatMap((p) => windowsIn(p.root))]);
  const group = () => Object.values(next.windows).filter((w) => w.link === link && shown.has(w.id));
  const opened: string[] = [];
  const kinds = [...(perpOk ? (['perp'] as const) : []), ...(spotOk ? (['spot'] as const) : [])];
  for (const kind of kinds) {
    for (const type of ticker.set ?? TICKER_SET) {
      if (group().some((w) => w.type === type && w.instrument.kind === kind)) continue;
      const onPage = windowsOfPage(next.pages.find((p) => p.id === pageId)!);
      const mate = group().find((w) => w.type === type && onPage.includes(w.id));
      const near = mate ?? group().find((w) => onPage.includes(w.id) && w.type !== 'quotes' && w.type !== 'screener' && w.type !== 'alerts') ?? null;
      const side: Side = mate ? (type === 'chart' ? 'below' : 'right') : 'right';
      const [after, id] = addWindow(next, type, kind === 'spot' ? spot : perp, link, { page: pageId, near: near?.id ?? null, side });
      if (!id) break;
      next = after;
      shown.add(id);
      opened.push(id);
    }
  }
  return [next, opened];
}

/**
 * A window into a link group, or out of one (`null`). Joining a group that holds a market, the window takes it (its own
 * kind kept); joining an empty colour, the colour takes the window's market.
 */
export function setLink(ws: Workspace, id: string, link: LinkColor | null): Workspace {
  const w = ws.windows[id];
  if (!w || w.link === link) return ws;
  if (!link) return { ...ws, windows: { ...ws.windows, [id]: { ...w, link: null } } };
  const held = Object.values(ws.windows).some((o) => o.id !== id && o.link === link) ? ws.links[link] : undefined;
  if (held) return { ...ws, windows: { ...ws.windows, [id]: { ...w, link, instrument: follow(w.instrument, held) } } };
  const market: LinkMarket = w.instrument.kind === 'perp' && w.instrument.dex ? { coin: w.instrument.coin, dex: w.instrument.dex } : { coin: w.instrument.coin };
  return { ...ws, windows: { ...ws.windows, [id]: { ...w, link } }, links: { ...ws.links, [link]: market } };
}

/** Where a new window goes: into a stack beside a window, or at the page's right edge. */
/** `own` — the anchor's own stack is split in two (a pane's «⊞»), never the whole column or row it stands in. */
export type Place = Readonly<{ page: string; near: string | null; side: Side; own?: boolean }> | Readonly<{ pop: string; near: string | null; side: Side; own?: boolean }>;

/**
 * A book and a chart of one market, together in a colour no window holds yet (the quotes' double click), at the right
 * edge of the page: the chart, the book beside it. Returns the desk and the ids opened.
 */
export function openPair(ws: Workspace, instrument: Instrument, pageId: string): [Workspace, string[]] {
  if (!ws.pages.some((p) => p.id === pageId)) return [ws, []];
  const used = new Set(Object.values(ws.windows).map((w) => w.link));
  const link = LINK_COLORS.find((c) => !used.has(c)) ?? null;
  const [a, chart] = addWindow(ws, 'chart', instrument, link, { page: pageId, near: null, side: 'right' });
  if (!chart) return [ws, []];
  const [b, dom] = addWindow(a, 'dom', instrument, link, { page: pageId, near: chart, side: 'right' });
  return dom ? [b, [chart, dom]] : [a, [chart]];
}

/** A new window of a type, on a market, placed. Returns the desk and the new window's id. */
export function addWindow(ws: Workspace, type: WindowType, instrument: Instrument, link: LinkColor | null, place: Place, settings: WindowSettings = {}, lockKind = true): [Workspace, string] {
  if (Object.keys(ws.windows).length >= LIMITS.windows) return [ws, ''];
  const [id, next] = nextId(ws, 'w');
  const market = link ? next.links[link] : undefined;
  const window: DeskWindow = { id, type, instrument: market ? follow(instrument, market) : instrument, link, settings, lockKind };
  const stack = tabs([id]);
  const windows = { ...next.windows, [id]: window };
  const links = link && !market ? { ...next.links, [link]: { coin: instrument.coin, ...(instrument.dex ? { dex: instrument.dex } : {}) } } : next.links;
  if ('pop' in place) {
    const pop = next.popouts[place.pop];
    if (!pop) return [ws, ''];
    return [{ ...next, windows, links, popouts: { ...next.popouts, [pop.id]: { ...pop, root: insertAt(pop.root, stack, place.near, place.side, place.own === true) } } }, id];
  }
  const pages = next.pages.map((p) => (p.id === place.page ? { ...p, root: insertAt(p.root, stack, place.near, place.side, place.own === true) } : p));
  return [{ ...next, windows, links, pages }, id];
}

/** A window closed, wherever it stands; a window out on another monitor left empty is gone with it. */
export function closeWindow(ws: Workspace, id: string): Workspace {
  if (!ws.windows[id]) return ws;
  const { [id]: _gone, ...windows } = ws.windows;
  return normalize({ ...ws, windows });
}

/** Windows leave a page for a browser window of their own: their place there is remembered for their way back. */
export function popOut(ws: Workspace, pageId: string, stack: readonly string[], active: string | null, rect: ScreenRect | null = null): [Workspace, string] {
  const page = ws.pages.find((p) => p.id === pageId);
  const windows = stack.filter((id) => page && windowsOfPage(page).includes(id));
  if (!page || !windows.length || Object.keys(ws.popouts).length >= LIMITS.popouts) return [ws, ''];
  const [id, next] = nextId(ws, 'o');
  const fromFloat = page.floats.some((f) => f.tabs.windows.some((w) => windows.includes(w)));
  const anchor = fromFloat ? { page: page.id, near: null, side: 'right' as const } : anchorOf(page.root, windows, page.id);
  const gone = new Set(windows);
  const root = cleanTree(page.root, (w) => !gone.has(w));
  const floats = page.floats.map((f) => ({ ...f, tabs: cleanTree(f.tabs, (w) => !gone.has(w)) })).filter((f): f is Float => f.tabs?.kind === 'tabs');
  const pop: Popout = { id, root: tabs(windows, active ?? undefined), anchor, rect };
  return [{ ...next, pages: next.pages.map((p) => (p.id === page.id ? { ...p, root, floats } : p)), popouts: { ...next.popouts, [id]: pop } }, id];
}

/** A browser window closed: its windows come back where they stood, or to the active page when theirs is gone. */
export function popIn(ws: Workspace, popId: string): Workspace {
  const pop = ws.popouts[popId];
  if (!pop) return ws;
  const { [popId]: _gone, ...popouts } = ws.popouts;
  const target = ws.pages.find((p) => p.id === pop.anchor.page) ?? ws.pages.find((p) => p.id === ws.active) ?? ws.pages[0];
  if (!target) return normalize({ ...ws, popouts });
  const near = pop.anchor.near && windowsIn(target.root).includes(pop.anchor.near) ? pop.anchor.near : null;
  const root = insertAt(target.root, pop.root, near, near ? pop.anchor.side : 'right');
  return normalize({ ...ws, popouts, pages: ws.pages.map((p) => (p.id === target.id ? { ...p, root } : p)) });
}

/** A page laid out from a snapshot (a ready layout, a saved one): new ids for its windows, each window's links kept. */
export function openSnapshot(ws: Workspace, snap: PageSnapshot, replace: string | null = null): Workspace {
  let next = ws;
  const ids = new Map<string, string>();
  const windows: Record<string, DeskWindow> = { ...ws.windows };
  for (const w of snap.windows.slice(0, LIMITS.windows)) {
    const [id, after] = nextId(next, 'w');
    next = after;
    ids.set(w.id, id);
    windows[id] = { ...w, id };
  }
  const rename = (node: LayoutNode | null): LayoutNode | null => {
    if (!node) return null;
    if (node.kind === 'tabs') return tabs(node.windows.map((w) => ids.get(w) ?? ''), ids.get(node.active));
    return { ...node, children: node.children.map((c) => rename(c)!).filter(Boolean) };
  };
  const old = replace ? ws.pages.find((p) => p.id === replace) : undefined;
  const [pageId, after] = old ? [old.id, next] : nextId(next, 'p');
  next = after;
  const page: Page = {
    id: pageId,
    name: cleanName(snap.name, 'Desk'),
    root: rename(snap.root),
    floats: snap.floats.map((f) => ({ box: f.box, tabs: rename(f.tabs) as Tabs })).filter((f) => f.tabs),
    build: (old?.build ?? 0) + 1,
  };
  if (!old && next.pages.length >= LIMITS.pages) return ws;
  // The windows of a page laid out anew are gone with its old layout; links keep the markets they held.
  const pages = old ? next.pages.map((p) => (p.id === old.id ? page : p)) : [...next.pages, page];
  const dropped = old ? new Set(windowsOfPage(old)) : new Set<string>();
  for (const id of dropped) delete windows[id];
  // A colour held by windows that stay keeps its market — the new windows take it; a colour free takes the snapshot's.
  const links: Partial<Record<LinkColor, LinkMarket>> = { ...next.links };
  const held = (color: LinkColor) => Object.values(ws.windows).some((o) => o.link === color && !dropped.has(o.id));
  const set = new Set<LinkColor>();
  for (const w of snap.windows) {
    if (!w.link || set.has(w.link) || held(w.link)) continue;
    set.add(w.link);
    links[w.link] = { coin: w.instrument.coin, ...(w.instrument.kind === 'perp' && w.instrument.dex ? { dex: w.instrument.dex } : {}) };
  }
  return normalize({ ...next, windows, links, pages, active: page.id });
}

/** A page as a snapshot: its tree, its floats and the windows they hold — what «Save layout» keeps. */
export function snapshotOf(ws: Workspace, pageId: string, name?: string): PageSnapshot | null {
  const page = ws.pages.find((p) => p.id === pageId);
  if (!page) return null;
  const windows = windowsOfPage(page).map((id) => ws.windows[id]).filter((w): w is DeskWindow => Boolean(w));
  return { name: cleanName(name, page.name), root: page.root, floats: page.floats, windows };
}

/** One change to the desk, from the page that owns it or from a window out on another monitor. */
export type Action =
  | Readonly<{ t: 'instrument'; id: string; instrument: Instrument }>
  | Readonly<{ t: 'link'; id: string; link: LinkColor | null }>
  | Readonly<{ t: 'lockKind'; id: string; lock: boolean }>
  | Readonly<{ t: 'ticker'; instrument: Instrument; perp?: boolean; spot: boolean; from: string | null; page: string }>
  | Readonly<{ t: 'pair'; instrument: Instrument; page: string }>
  | Readonly<{ t: 'settings'; id: string; settings: WindowSettings }>
  | Readonly<{ t: 'clearDomSetting'; keys: readonly string[] }>
  | Readonly<{ t: 'close'; id: string }>
  | Readonly<{ t: 'add'; type: WindowType; instrument: Instrument; link: LinkColor | null; place: Place; settings?: WindowSettings }>
  | Readonly<{ t: 'layout'; page: string; root: LayoutNode | null; floats: readonly Float[] }>
  | Readonly<{ t: 'popLayout'; pop: string; root: LayoutNode | null }>
  | Readonly<{ t: 'popout'; page: string; windows: readonly string[]; active: string | null; rect: ScreenRect | null }>
  | Readonly<{ t: 'popin'; pop: string }>
  | Readonly<{ t: 'popRect'; pop: string; rect: ScreenRect }>
  | Readonly<{ t: 'page'; id: string }>
  | Readonly<{ t: 'rename'; id: string; name: string }>
  | Readonly<{ t: 'closePage'; id: string }>
  | Readonly<{ t: 'open'; snap: PageSnapshot; replace: string | null }>
  | Readonly<{ t: 'movePage'; id: string; to: number }>
  | Readonly<{ t: 'lock'; locked: boolean }>;

/** One change applied: the desk after it, made whole. A change that names what no longer stands (a closed window, a page gone) changes nothing. */
export function apply(ws: Workspace, action: Action): Workspace {
  switch (action.t) {
    case 'instrument': {
      const instrument = instrumentOf(action.instrument);
      return instrument ? setInstrument(ws, action.id, instrument) : ws;
    }
    case 'link':
      return action.link === null || isLinkColor(action.link) ? setLink(ws, action.id, action.link) : ws;
    case 'lockKind':
      return setLockKind(ws, action.id, action.lock === true);
    case 'ticker': {
      const instrument = instrumentOf(action.instrument);
      if (!instrument) return ws;
      const from = typeof action.from === 'string' && ws.windows[action.from] ? action.from : null;
      return normalize(openTicker(ws, { instrument: { ...instrument, kind: 'perp' }, perp: action.perp !== false, spot: action.spot === true, from, page: String(action.page) })[0]);
    }
    case 'pair': {
      const instrument = instrumentOf(action.instrument);
      return instrument ? normalize(openPair(ws, instrument, String(action.page))[0]) : ws;
    }
    case 'settings': {
      const w = ws.windows[action.id];
      return w ? { ...ws, windows: { ...ws.windows, [w.id]: { ...w, settings: settingsOf(action.settings) } } } : ws;
    }
    case 'clearDomSetting': {
      const drop = new Set(action.keys.filter((k) => typeof k === 'string'));
      if (drop.size === 0) return ws;
      let changed = false;
      const windows: Record<string, DeskWindow> = { ...ws.windows };
      for (const w of Object.values(ws.windows)) {
        if (w.type !== 'dom') continue;
        const own = w.settings as Record<string, unknown>;
        if (!Object.keys(own).some((k) => drop.has(k))) continue;
        const nextOwn: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(own)) if (!drop.has(k)) nextOwn[k] = v;
        windows[w.id] = { ...w, settings: nextOwn };
        changed = true;
      }
      return changed ? { ...ws, windows } : ws;
    }
    case 'close':
      return ws.windows[action.id] ? normalize(closeWindow(ws, action.id)) : ws;
    case 'add': {
      const instrument = instrumentOf(action.instrument);
      if (!instrument || !isWindowType(action.type)) return ws;
      return normalize(addWindow(ws, action.type, instrument, isLinkColor(action.link) ? action.link : null, action.place, settingsOf(action.settings))[0]);
    }
    case 'layout': {
      if (!ws.pages.some((p) => p.id === action.page)) return ws;
      const root = parseNode(action.root);
      const floats = parseFloats(action.floats);
      // A layout the view reports holds the windows it had: one it never heard of stays out, one it dropped is closed.
      return normalize({ ...ws, pages: ws.pages.map((p) => (p.id === action.page ? { ...p, root, floats } : p)) });
    }
    case 'popLayout': {
      const pop = ws.popouts[action.pop];
      if (!pop) return ws;
      const root = parseNode(action.root);
      if (!root) return normalize({ ...ws, popouts: Object.fromEntries(Object.entries(ws.popouts).filter(([k]) => k !== pop.id)) });
      return normalize({ ...ws, popouts: { ...ws.popouts, [pop.id]: { ...pop, root } } });
    }
    case 'popout':
      return normalize(popOut(ws, action.page, action.windows, action.active, rectOf(action.rect))[0]);
    case 'popin':
      return ws.popouts[action.pop] ? normalize(popIn(ws, action.pop)) : ws;
    case 'popRect': {
      const pop = ws.popouts[action.pop];
      const rect = rectOf(action.rect);
      return pop && rect ? { ...ws, popouts: { ...ws.popouts, [pop.id]: { ...pop, rect } } } : ws;
    }
    case 'page':
      return ws.pages.some((p) => p.id === action.id) ? { ...ws, active: action.id } : ws;
    case 'rename':
      return { ...ws, pages: ws.pages.map((p) => (p.id === action.id ? { ...p, name: cleanName(action.name, p.name) } : p)) };
    case 'closePage': {
      if (ws.pages.length <= 1) return ws;
      const index = ws.pages.findIndex((p) => p.id === action.id);
      if (index < 0) return ws;
      const pages = ws.pages.filter((p) => p.id !== action.id);
      const active = ws.active === action.id ? pages[Math.max(0, index - 1)]!.id : ws.active;
      // Windows out on another monitor from a closed page come back to the page in front.
      const popouts = Object.fromEntries(Object.entries(ws.popouts).map(([k, p]) => [k, p.anchor.page === action.id ? { ...p, anchor: { page: active, near: null, side: 'right' as const } } : p]));
      return normalize({ ...ws, pages, active, popouts });
    }
    case 'open': {
      const snap = snapshotFrom(action.snap);
      return snap ? normalize(openSnapshot(ws, snap, action.replace)) : ws;
    }
    case 'movePage': {
      const from = ws.pages.findIndex((p) => p.id === action.id);
      if (from < 0) return ws;
      const pages = [...ws.pages];
      const [page] = pages.splice(from, 1);
      pages.splice(Math.max(0, Math.min(pages.length, Math.round(action.to))), 0, page!);
      return { ...ws, pages };
    }
    case 'lock':
      return { ...ws, locked: action.locked === true };
  }
}

// ---------- Reading back what a browser kept ----------

function rectOf(value: unknown): ScreenRect | null {
  if (!value || typeof value !== 'object') return null;
  const { left, top, width, height } = value as Record<string, unknown>;
  const ok = (n: unknown, low: number, high: number): n is number => typeof n === 'number' && Number.isFinite(n) && n >= low && n <= high;
  if (!ok(left, -20_000, 20_000) || !ok(top, -20_000, 20_000) || !ok(width, 200, 20_000) || !ok(height, 150, 20_000)) return null;
  return { left: Math.round(left), top: Math.round(top), width: Math.round(width), height: Math.round(height) };
}

function boxOf(value: unknown): Box | null {
  if (!value || typeof value !== 'object') return null;
  const { x, y, w, h } = value as Record<string, unknown>;
  const ok = (n: unknown, low: number): n is number => typeof n === 'number' && Number.isFinite(n) && n >= low && n <= 20_000;
  return ok(x, -2_000) && ok(y, -2_000) && ok(w, 80) && ok(h, 60) ? { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) } : null;
}

/** A tree as a browser handed it back, or null: only stacks of ids and splits of them, never deeper than the limit. */
export function parseNode(value: unknown, depth = 0): LayoutNode | null {
  if (!value || typeof value !== 'object' || depth > LIMITS.depth) return null;
  const node = value as Record<string, unknown>;
  if (node.kind === 'tabs') {
    if (!Array.isArray(node.windows)) return null;
    const windows = node.windows.filter((id): id is string => typeof id === 'string' && ID.test(id)).slice(0, LIMITS.windows);
    return windows.length ? tabs(windows, typeof node.active === 'string' ? node.active : undefined) : null;
  }
  if (node.kind === 'split' && (node.dir === 'row' || node.dir === 'column') && Array.isArray(node.children)) {
    const sizes = Array.isArray(node.sizes) ? node.sizes : [];
    const kids: LayoutNode[] = [];
    const kept: number[] = [];
    node.children.slice(0, LIMITS.windows).forEach((c, i) => {
      const child = parseNode(c, depth + 1);
      if (!child) return;
      kids.push(child);
      kept.push(typeof sizes[i] === 'number' ? (sizes[i] as number) : 0);
    });
    return cleanTree({ kind: 'split', dir: node.dir, children: kids, sizes: kept }, () => true);
  }
  return null;
}

function parseFloats(value: unknown): Float[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, LIMITS.windows)
    .map((f) => {
      const box = boxOf((f as Record<string, unknown> | null)?.box);
      const node = parseNode((f as Record<string, unknown> | null)?.tabs);
      return box && node?.kind === 'tabs' ? { box, tabs: node } : null;
    })
    .filter((f): f is Float => f !== null);
}

function windowOf(value: unknown): DeskWindow | null {
  if (!value || typeof value !== 'object') return null;
  const w = value as Record<string, unknown>;
  const instrument = instrumentOf(w.instrument);
  if (typeof w.id !== 'string' || !ID.test(w.id) || !isWindowType(w.type) || !instrument) return null;
  return { id: w.id, type: w.type, instrument, link: isLinkColor(w.link) ? w.link : null, settings: settingsOf(w.settings), lockKind: w.lockKind !== false };
}

/** A snapshot as a browser handed it back (a saved layout), or null. */
export function snapshotFrom(value: unknown): PageSnapshot | null {
  if (!value || typeof value !== 'object') return null;
  const s = value as Record<string, unknown>;
  if (!Array.isArray(s.windows)) return null;
  const windows = s.windows.map(windowOf).filter((w): w is DeskWindow => w !== null).slice(0, LIMITS.windows);
  return { name: cleanName(s.name, 'Desk'), root: parseNode(s.root), floats: parseFloats(s.floats), windows };
}

/**
 * A desk as a browser handed it back, or null when it is not one: every field checked, every limit kept, windows of a
 * type this build no longer has left out — then made whole.
 */
export function parseWorkspace(value: unknown): Workspace | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (raw.v !== 1 || !raw.windows || typeof raw.windows !== 'object' || !Array.isArray(raw.pages)) return null;
  const windows: Record<string, DeskWindow> = {};
  for (const item of Object.values(raw.windows as Record<string, unknown>).slice(0, LIMITS.windows)) {
    const w = windowOf(item);
    if (w) windows[w.id] = w;
  }
  const links: Partial<Record<LinkColor, LinkMarket>> = {};
  if (raw.links && typeof raw.links === 'object') {
    for (const [color, market] of Object.entries(raw.links as Record<string, unknown>)) {
      const m = market as Record<string, unknown> | null;
      if (isLinkColor(color) && m && isCoin(m.coin)) links[color] = isDex(m.dex) ? { coin: m.coin, dex: m.dex } : { coin: m.coin };
    }
  }
  const pages: Page[] = [];
  for (const item of raw.pages.slice(0, LIMITS.pages)) {
    const p = item as Record<string, unknown> | null;
    if (!p || typeof p.id !== 'string' || !ID.test(p.id) || pages.some((q) => q.id === p.id)) continue;
    pages.push({ id: p.id, name: cleanName(p.name, 'Desk'), root: parseNode(p.root), floats: parseFloats(p.floats), build: typeof p.build === 'number' && Number.isFinite(p.build) ? Math.max(0, Math.floor(p.build)) : 0 });
  }
  const popouts: Record<string, Popout> = {};
  if (raw.popouts && typeof raw.popouts === 'object') {
    for (const item of Object.values(raw.popouts as Record<string, unknown>).slice(0, LIMITS.popouts)) {
      const p = item as Record<string, unknown> | null;
      const a = (p?.anchor ?? null) as Record<string, unknown> | null;
      const root = parseNode(p?.root);
      if (!p || typeof p.id !== 'string' || !ID.test(p.id) || !root || !a || typeof a.page !== 'string') continue;
      const side: Side = a.side === 'left' || a.side === 'above' || a.side === 'below' || a.side === 'within' ? a.side : 'right';
      popouts[p.id] = { id: p.id, root, anchor: { page: a.page, near: typeof a.near === 'string' && ID.test(a.near) ? a.near : null, side }, rect: rectOf(p.rect) };
    }
  }
  // Ids never repeat: the counter stands past every id read.
  const numbers = [...Object.keys(windows), ...pages.map((p) => p.id), ...Object.keys(popouts)].map((id) => Number(id.slice(1))).filter(Number.isFinite);
  const seq = Math.max(typeof raw.seq === 'number' && Number.isFinite(raw.seq) ? Math.floor(raw.seq) : 0, ...numbers.map((n) => n + 1), 1);
  const ws: Workspace = { v: 1, windows, links, pages, active: typeof raw.active === 'string' ? raw.active : '', popouts, locked: raw.locked === true, seq };
  return normalize(ws);
}

/** The desk as it is kept: plain JSON. */
export const serialize = (ws: Workspace): string => JSON.stringify(ws);

/** An empty desk: one page, no windows. */
export const emptyWorkspace = (): Workspace => ({ v: 1, windows: {}, links: {}, pages: [{ id: 'p0', name: 'Desk', root: null, floats: [], build: 0 }], active: 'p0', popouts: {}, locked: false, seq: 1 });

/** The windows of a link group, in no order. */
export const windowsOfLink = (ws: Workspace, link: LinkColor): DeskWindow[] => Object.values(ws.windows).filter((w) => w.link === link);

/** A kind of market the desk can open a type on: the account's windows show the whole account, a market's any kind. */
export const KINDS: readonly InstrumentKind[] = ['perp', 'spot'];
