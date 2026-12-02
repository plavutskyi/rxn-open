import { carryFree, carryRect, docked, type Rect } from './geometry.ts';
import type { Layout } from './layout.ts';

/**
 * User-saved custom layouts (`+ Save current` in LayoutMenu): up to 6 named snapshots persisted on this device,
 * storing the active view, every open window's rectangle, and the workspace area so it scales cleanly across screens.
 */

export const CUSTOM_LAYOUTS_KEY = 'rxn.windows.custom.v1';
export const MAX_CUSTOM_LAYOUTS = 6;
const MAX_NAME = 28;
const ID_RE = /^[a-z0-9][a-z0-9:._-]{0,63}$/i;

export type SavedWindow = Readonly<{ id: string; rect: Rect; full: boolean }>;

export type CustomLayout = Readonly<{
  id: string;
  name: string;
  view: string;
  area: Rect;
  windows: readonly SavedWindow[];
  savedAt: number;
}>;

const isRect = (v: unknown): v is Rect => {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return ['x', 'y', 'width', 'height'].every((k) => typeof r[k] === 'number' && Number.isFinite(r[k])) && (r.width as number) > 0 && (r.height as number) > 0;
};

export function sanitizeName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
}

export function parseCustomLayouts(raw: string | null | undefined): CustomLayout[] {
  if (!raw || raw.length > 32_000) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    const out: CustomLayout[] = [];
    for (const item of list.slice(0, MAX_CUSTOM_LAYOUTS)) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      if (typeof o.id !== 'string' || !o.id || typeof o.name !== 'string' || typeof o.view !== 'string' || !isRect(o.area) || !Array.isArray(o.windows)) continue;
      const name = sanitizeName(o.name);
      if (!name) continue;
      const windows: SavedWindow[] = [];
      for (const w of o.windows.slice(0, 16)) {
        if (!w || typeof w !== 'object') continue;
        const wo = w as Record<string, unknown>;
        if (typeof wo.id !== 'string' || !ID_RE.test(wo.id) || !isRect(wo.rect)) continue;
        windows.push({ id: wo.id, rect: { x: wo.rect.x, y: wo.rect.y, width: wo.rect.width, height: wo.rect.height }, full: wo.full === true });
      }
      if (windows.length === 0) continue;
      out.push({
        id: o.id.slice(0, 32),
        name,
        view: o.view,
        area: { x: o.area.x, y: o.area.y, width: o.area.width, height: o.area.height },
        windows,
        savedAt: typeof o.savedAt === 'number' && Number.isFinite(o.savedAt) ? o.savedAt : 0,
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function captureCustomLayout(name: string, view: string, layout: Layout, now = Date.now()): CustomLayout | null {
  const clean = sanitizeName(name);
  if (!clean || layout.windows.length === 0) return null;
  return {
    id: `c_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: clean,
    view,
    area: { ...layout.area },
    windows: layout.windows.map((w) => ({ id: w.id, rect: { ...w.rect }, full: layout.full === w.id })),
    savedAt: now,
  };
}

/** Carries a saved custom layout cleanly onto the current screen's workspace area. */
export function carryCustomLayout(saved: CustomLayout, targetArea: Rect): Readonly<{ order: string[]; rects: Map<string, Rect> }> {
  const order = saved.windows.map((w) => w.id);
  const rects = new Map<string, Rect>();
  const allRects = saved.windows.map((w) => w.rect);
  for (const w of saved.windows) {
    const others = allRects.filter((r) => r !== w.rect);
    const stuckThere = docked(w.rect, others, saved.area);
    rects.set(w.id, stuckThere ? carryRect(w.rect, saved.area, targetArea) : carryFree(w.rect, saved.area, targetArea));
  }
  return { order, rects };
}

export function readCustomLayouts(): CustomLayout[] {
  try {
    return parseCustomLayouts(globalThis.localStorage?.getItem(CUSTOM_LAYOUTS_KEY));
  } catch {
    return [];
  }
}

export function writeCustomLayouts(list: readonly CustomLayout[]): void {
  try {
    globalThis.localStorage?.setItem(CUSTOM_LAYOUTS_KEY, JSON.stringify(list.slice(0, MAX_CUSTOM_LAYOUTS)));
  } catch {
    /* private mode */
  }
}
