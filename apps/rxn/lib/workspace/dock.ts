import type { Box, Float, LayoutNode, Tabs } from './model.ts';
import { cleanTree } from './model.ts';

/**
 * The desk's tree in the layout library's own words and back (dockview's `toJSON` / `fromJSON`), so what the browser keeps
 * is the desk's own plain tree, never the library's format. Pure: tested by `model.test.mjs`.
 *
 * The library's grid: a branch lays its children along its orientation — HORIZONTAL in a row, VERTICAL in a column —
 * and branches nested in it alternate. A node's `size` is its length along its parent's axis; the root's, its length
 * across its own. A leaf is a group: its panels as tabs, one in front.
 */

type Orientation = 'HORIZONTAL' | 'VERTICAL';
type GroupState = { views: string[]; activeView?: string; id: string };
type GridNode = { type: 'leaf'; data: GroupState; size: number } | { type: 'branch'; data: GridNode[]; size: number };

export type DockJson = {
  grid: { root: GridNode; width: number; height: number; orientation: Orientation };
  panels: Record<string, { id: string; contentComponent: string; tabComponent: string; title: string }>;
  activeGroup?: string;
  floatingGroups?: { data: GroupState; position: { left: number; top: number; width: number; height: number } }[];
};

/** The one content and the one tab the desk draws every window with: the window itself is found by the panel's id. */
export const PANEL = { content: 'window', tab: 'window' } as const;

const across = (o: Orientation, width: number, height: number) => (o === 'HORIZONTAL' ? height : width);

/** Pixel lengths for shares of a length, whole and summing to it. */
function lengths(shares: readonly number[], total: number): number[] {
  const out = shares.map((s) => Math.max(1, Math.floor(s * total)));
  const rest = total - out.reduce((a, b) => a + b, 0);
  if (out.length) out[out.length - 1] = Math.max(1, out[out.length - 1]! + rest);
  return out;
}

/**
 * A page's tree and floats as the library lays them out in a box of `width` × `height`. `title` names a panel (for the
 * library's own list of tabs and a screen reader).
 */
export function toDockview(root: LayoutNode | null, floats: readonly Float[], width: number, height: number, title: (id: string) => string): DockJson {
  let groups = 0;
  const panels: DockJson['panels'] = {};
  const leaf = (t: Tabs, size: number): GridNode => {
    for (const id of t.windows) panels[id] = { id, contentComponent: PANEL.content, tabComponent: PANEL.tab, title: title(id) };
    return { type: 'leaf', data: { views: [...t.windows], activeView: t.active, id: `g${(groups += 1)}` }, size };
  };
  // A node in a box of `w` × `h`, its own `size` given by its parent; directions alternate down the tree (`cleanTree`).
  const node = (n: LayoutNode, size: number, w: number, h: number): GridNode => {
    if (n.kind === 'tabs') return leaf(n, size);
    const sizes = lengths(n.sizes, n.dir === 'row' ? w : h);
    return { type: 'branch', size, data: n.children.map((c, i) => (n.dir === 'row' ? node(c, sizes[i]!, sizes[i]!, h) : node(c, sizes[i]!, w, sizes[i]!))) };
  };
  const cleaned = root ? cleanTree(root, () => true) : null;
  // A page of one stack is a row of one.
  const tree: LayoutNode | null = cleaned?.kind === 'tabs' ? { kind: 'split', dir: 'row', children: [cleaned], sizes: [1] } : cleaned;
  const orientation: Orientation = tree?.kind === 'split' && tree.dir === 'column' ? 'VERTICAL' : 'HORIZONTAL';
  const grid: DockJson['grid'] = {
    root: tree ? node(tree, across(orientation, width, height), width, height) : { type: 'branch', data: [], size: across(orientation, width, height) },
    width,
    height,
    orientation,
  };
  const floatingGroups = floats.map((f) => {
    const data = leaf(f.tabs, 0).data as GroupState;
    return { data, position: { left: f.box.x, top: f.box.y, width: f.box.w, height: f.box.h } };
  });
  return { grid, panels, ...(floatingGroups.length ? { floatingGroups } : {}) };
}

/** The library's layout read back as the desk's tree and floats; anything it cannot read is left out. */
export function fromDockview(json: unknown): { root: LayoutNode | null; floats: Float[] } {
  const j = (json ?? {}) as Partial<DockJson> & { grid?: { root?: unknown; orientation?: unknown } };
  const read = (n: unknown, o: Orientation, depth: number): LayoutNode | null => {
    if (!n || typeof n !== 'object' || depth > 12) return null;
    const g = n as { type?: unknown; data?: unknown; size?: unknown };
    if (g.type === 'leaf') {
      const d = (g.data ?? {}) as Partial<GroupState>;
      const views = Array.isArray(d.views) ? d.views.filter((v): v is string => typeof v === 'string') : [];
      return views.length ? { kind: 'tabs', windows: views, active: typeof d.activeView === 'string' ? d.activeView : views[0]! } : null;
    }
    if (g.type !== 'branch' || !Array.isArray(g.data)) return null;
    const next: Orientation = o === 'HORIZONTAL' ? 'VERTICAL' : 'HORIZONTAL';
    const kids = (g.data as unknown[]).map((c) => ({ node: read(c, next, depth + 1), size: Number((c as { size?: unknown })?.size) || 0 })).filter((k) => k.node);
    return { kind: 'split', dir: o === 'HORIZONTAL' ? 'row' : 'column', children: kids.map((k) => k.node!), sizes: kids.map((k) => k.size) };
  };
  const orientation: Orientation = j.grid?.orientation === 'VERTICAL' ? 'VERTICAL' : 'HORIZONTAL';
  const root = cleanTree(read(j.grid?.root, orientation, 0), () => true);
  const floats: Float[] = [];
  for (const f of Array.isArray(j.floatingGroups) ? j.floatingGroups : []) {
    const t = read({ type: 'leaf', data: f?.data }, orientation, 0);
    const p = f?.position as Record<string, unknown> | undefined;
    if (t?.kind !== 'tabs' || !p) continue;
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null);
    const box: Box | null = num(p.left) !== null && num(p.top) !== null && num(p.width) !== null && num(p.height) !== null ? { x: num(p.left)!, y: num(p.top)!, w: num(p.width)!, h: num(p.height)! } : null;
    if (box) floats.push({ tabs: t, box });
  }
  return { root, floats };
}
