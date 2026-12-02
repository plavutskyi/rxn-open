import type { Instrument, LinkColor, WindowType } from './contract.ts';
import { emptyWorkspace, LIMITS, normalize, openSnapshot, snapshotOf, windowsIn, type DeskWindow, type LayoutNode, type PageSnapshot, type Workspace } from './model.ts';

/**
 * The desk's ready layouts: each a page with its windows linked by colour, on markets every Hyperliquid account
 * can read. A colour holds one coin on every page, so the layouts keep to one key: orange BTC, blue ETH, sand SOL,
 * violet HYPE. A ready layout opens as a new page, or in place of the page in front («Reset page»). Pure.
 *
 * - `pro` — one coin on one screen: the quotes over the alerts on the left, three charts of the coin (5 minutes, an hour,
 *   a day: `5m`, `1h`, `1D` — the core chart's keys), the perp's book and the spot's book side by side on the right, positions and orders under the charts;
 * - `scalp` — one chart and one book with its trade panel (the position, its PnL and CLOSE are in the panel), nothing
 *   else: a clean screen. The rest comes by «Window» when the person wants it. The book is wide enough for its tape and two cluster columns beside the ladder and the panel at 1440 px;
 * - `perp-spot` — a coin's perp and its spot, a book and a chart each, the quotes on the left, all one colour;
 * - `four` — four books side by side, four colours, over positions and orders;
 * - `flow` — a book with its tape and clusters, over positions and orders.
 * - `two-dom-chart` — one shared Chart across the top over two DOMs side by side + Positions/Orders strip;
 * - `doms-charts` — three coins side by side, each DOM paired directly with its own linked Chart underneath + Positions/Orders;
 * - `perp-spot-watch` — one Chart + tradeable Perp DOM + Watch-only Spot DOM (`watchOnly: true`) side by side, all one colour;
 * - `six` — six compact DOMs side by side across the screen + Positions/Orders strip.
 */

export const PRESETS = ['scalp', 'two-dom-chart', 'doms-charts', 'perp-spot-watch', 'pro', 'perp-spot', 'four', 'six', 'flow'] as const;
export type PresetId = (typeof PRESETS)[number];

export const isPreset = (value: unknown): value is PresetId => typeof value === 'string' && (PRESETS as readonly string[]).includes(value);

const perp = (coin: string): Instrument => ({ coin, kind: 'perp' });
const spot = (coin: string): Instrument => ({ coin, kind: 'spot' });

const DAY_PLAN_LINKS: readonly LinkColor[] = ['orange', 'blue', 'sand', 'violet', 'steel'];

/** Parses a coin string (`BTC` or HIP-3 `xyz:TSLA`) into a perp Instrument for Desk windows. */
export function perpInstrumentOf(raw: string): Instrument {
  const clean = raw.trim();
  const colon = clean.indexOf(':');
  if (colon > 0 && colon < clean.length - 1) {
    const dex = clean.slice(0, colon).toLowerCase();
    const coin = clean.slice(colon + 1);
    if (/^[a-z0-9]{1,16}$/.test(dex) && /^[A-Za-z0-9][A-Za-z0-9._-]{0,23}$/.test(coin)) {
      return { coin, kind: 'perp', dex };
    }
  }
  return { coin: clean || 'BTC', kind: 'perp' };
}

/**
 * Builds a dedicated Scalp Desk layout pre-loaded with the trader's pinned Day Plan (`★` 1–5 coins),
 * assigning each coin its own linked color group so charts and DOMs stay locked together.
 */
export function dayPlanSnapshot(coins: readonly string[], name: string): PageSnapshot {
  const unique: Instrument[] = [];
  const seen = new Set<string>();
  for (const raw of coins) {
    const inst = perpInstrumentOf(raw);
    const key = inst.dex ? `${inst.dex}:${inst.coin}`.toUpperCase() : inst.coin.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(inst);
    if (unique.length >= 5) break;
  }
  if (unique.length === 0) return presetSnapshot('scalp', name);

  const made = (() => {
    if (unique.length === 1) {
      const c0 = unique[0]!;
      return draft((w) => row([0.56, 0.44], tabs(w('chart', c0, 'orange', { frame: '1m' })), tabs(w('dom', c0, 'orange'))));
    }
    if (unique.length === 2) {
      const [c0, c1] = unique as [Instrument, Instrument];
      return draft((w) =>
        column(
          [0.36, 0.48, 0.16],
          tabs(w('chart', c0, 'orange', { frame: '1m' })),
          row([0.5, 0.5], tabs(w('dom', c0, 'orange')), tabs(w('dom', c1, 'blue'))),
          tabs(w('positions', c0, null), w('orders', c0, null)),
        ),
      );
    }
    if (unique.length === 3) {
      const [c0, c1, c2] = unique as [Instrument, Instrument, Instrument];
      return draft((w) =>
        column(
          [0.82, 0.18],
          row(
            [0.334, 0.333, 0.333],
            column([0.64, 0.36], tabs(w('dom', c0, 'orange')), tabs(w('chart', c0, 'orange', { frame: '1m' }))),
            column([0.64, 0.36], tabs(w('dom', c1, 'blue')), tabs(w('chart', c1, 'blue', { frame: '1m' }))),
            column([0.64, 0.36], tabs(w('dom', c2, 'sand')), tabs(w('chart', c2, 'sand', { frame: '1m' }))),
          ),
          tabs(w('positions', c0, null), w('orders', c0, null)),
        ),
      );
    }
    const share = 1 / unique.length;
    return draft((w) =>
      column(
        [0.8, 0.2],
        row(
          unique.map(() => share),
          ...unique.map((inst, idx) => tabs(w('dom', inst, DAY_PLAN_LINKS[idx % DAY_PLAN_LINKS.length]!))),
        ),
        tabs(w('positions', unique[0]!, null), w('orders', unique[0]!, null)),
      ),
    );
  })();
  return { name, root: made.root, floats: [], windows: made.windows };
}

type Draft = Readonly<{ windows: DeskWindow[]; root: LayoutNode }>;

/** A small builder: windows get ids `a`, `b`, … in the order they are named; `tabs` and `split` lay them out. */
function draft(build: (w: (type: WindowType, instrument: Instrument, link: LinkColor | null, settings?: Record<string, unknown>) => string) => LayoutNode): Draft {
  const windows: DeskWindow[] = [];
  const root = build((type, instrument, link, settings = {}) => {
    const id = `d${windows.length}`;
    windows.push({ id, type, instrument, link, settings, lockKind: true });
    return id;
  });
  return { windows, root };
}

const tabs = (...windows: string[]): LayoutNode => ({ kind: 'tabs', windows, active: windows[0]! });
const row = (sizes: number[], ...children: LayoutNode[]): LayoutNode => ({ kind: 'split', dir: 'row', children, sizes });
const column = (sizes: number[], ...children: LayoutNode[]): LayoutNode => ({ kind: 'split', dir: 'column', children, sizes });

/** A ready layout as a page snapshot, its name in the page's words (`name`). */
export function presetSnapshot(id: PresetId, name: string): PageSnapshot {
  const made = (() => {
    switch (id) {
      case 'pro':
        return draft((w) =>
          row(
            [0.17, 0.39, 0.44],
            column([0.62, 0.38], tabs(w('quotes', perp('BTC'), 'orange')), tabs(w('alerts', perp('BTC'), 'orange'), w('screener', perp('BTC'), 'orange'))),
            column(
              [0.74, 0.26],
              row([0.4, 0.3, 0.3], tabs(w('chart', perp('BTC'), 'orange', { frame: '5m' })), column([0.5, 0.5], tabs(w('chart', perp('BTC'), 'orange', { frame: '1h' })), tabs(w('chart', perp('BTC'), 'orange', { frame: '1D' })))),
              tabs(w('positions', perp('BTC'), null), w('orders', perp('BTC'), null)),
            ),
            row([0.5, 0.5], tabs(w('dom', perp('BTC'), 'orange')), tabs(w('dom', spot('BTC'), 'orange'))),
          ),
        );
      case 'scalp':
        return draft((w) => row([0.56, 0.44], tabs(w('chart', perp('BTC'), 'orange', { frame: '1m' })), tabs(w('dom', perp('BTC'), 'orange'))));
      case 'two-dom-chart':
        return draft((w) =>
          column(
            [0.36, 0.48, 0.16],
            tabs(w('chart', perp('BTC'), 'orange', { frame: '1m' })),
            row([0.5, 0.5], tabs(w('dom', perp('BTC'), 'orange')), tabs(w('dom', perp('ETH'), 'blue'))),
            tabs(w('positions', perp('BTC'), null), w('orders', perp('BTC'), null)),
          ),
        );
      case 'doms-charts':
        return draft((w) =>
          column(
            [0.82, 0.18],
            row(
              [0.334, 0.333, 0.333],
              column([0.64, 0.36], tabs(w('dom', perp('BTC'), 'orange')), tabs(w('chart', perp('BTC'), 'orange', { frame: '1m' }))),
              column([0.64, 0.36], tabs(w('dom', perp('ETH'), 'blue')), tabs(w('chart', perp('ETH'), 'blue', { frame: '1m' }))),
              column([0.64, 0.36], tabs(w('dom', perp('SOL'), 'sand')), tabs(w('chart', perp('SOL'), 'sand', { frame: '1m' }))),
            ),
            tabs(w('positions', perp('BTC'), null), w('orders', perp('BTC'), null)),
          ),
        );
      case 'perp-spot-watch':
        return draft((w) =>
          column(
            [0.78, 0.22],
            row(
              [0.44, 0.28, 0.28],
              tabs(w('chart', perp('BTC'), 'orange', { frame: '1m' })),
              tabs(w('dom', perp('BTC'), 'orange')),
              tabs(w('dom', spot('BTC'), 'orange', { watchOnly: true })),
            ),
            tabs(w('positions', perp('BTC'), null), w('orders', perp('BTC'), null)),
          ),
        );
      case 'six':
        return draft((w) =>
          column(
            [0.8, 0.2],
            row(
              [1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6],
              tabs(w('dom', perp('BTC'), 'orange')),
              tabs(w('dom', perp('ETH'), 'blue')),
              tabs(w('dom', perp('SOL'), 'sand')),
              tabs(w('dom', perp('HYPE'), 'violet')),
              tabs(w('dom', perp('XRP'), 'steel')),
              tabs(w('dom', perp('SUI'), 'pink')),
            ),
            tabs(w('positions', perp('BTC'), null), w('orders', perp('BTC'), null)),
          ),
        );
      case 'perp-spot':
        return draft((w) =>
          column(
            [0.76, 0.24],
            row(
              [0.14, 0.42, 0.22, 0.22],
              tabs(w('quotes', perp('HYPE'), 'violet')),
              column([0.5, 0.5], tabs(w('chart', perp('HYPE'), 'violet', { frame: '1m' })), tabs(w('chart', spot('HYPE'), 'violet', { frame: '1m' }))),
              tabs(w('dom', perp('HYPE'), 'violet')),
              tabs(w('dom', spot('HYPE'), 'violet')),
            ),
            tabs(w('positions', perp('HYPE'), null), w('orders', perp('HYPE'), null)),
          ),
        );
      case 'four':
        return draft((w) =>
          column(
            [0.76, 0.24],
            row([0.25, 0.25, 0.25, 0.25], tabs(w('dom', perp('BTC'), 'orange')), tabs(w('dom', perp('ETH'), 'blue')), tabs(w('dom', perp('SOL'), 'sand')), tabs(w('dom', perp('HYPE'), 'violet'))),
            tabs(w('positions', perp('BTC'), null), w('orders', perp('BTC'), null)),
          ),
        );
      case 'flow':
        return draft((w) =>
          column(
            [0.76, 0.24],
            row([0.46, 0.2, 0.34], tabs(w('clusters', perp('BTC'), 'orange')), tabs(w('tape', perp('BTC'), 'orange')), tabs(w('dom', perp('BTC'), 'orange'))),
            row([0.72, 0.28], tabs(w('positions', perp('BTC'), null), w('orders', perp('BTC'), null)), tabs(w('ticket', perp('BTC'), 'orange'))),
          ),
        );
    }
  })();
  return { name, root: made.root, floats: [], windows: made.windows };
}

/** The desk a first visit opens: one page, a chart and a book. Every other layout waits under «Window» and «Layouts». */
export function defaultWorkspace(names: Readonly<Record<PresetId, string>>): Workspace {
  const ws = openSnapshot(emptyWorkspace(), presetSnapshot('scalp', names.scalp), 'p0');
  return normalize({ ...ws, active: ws.pages[0]!.id });
}

/**
 * Whether a desk already is a clean one: one page with one chart and one book on it, nothing floating, nothing out on
 * another monitor — whatever their coin, colour, settings and seam. Such a desk stays as the person left it.
 */
export function isCleanDesk(ws: Workspace): boolean {
  if (ws.pages.length !== 1 || Object.keys(ws.popouts).length) return false;
  const page = ws.pages[0]!;
  if (page.floats.length) return false;
  const types = windowsIn(page.root)
    .map((id) => ws.windows[id]?.type)
    .sort();
  return types.length === 2 && types[0] === 'chart' && types[1] === 'dom';
}

/**
 * The saved layouts with every page of a desk put first, each under its own name — so a desk that gives way to the clean
 * first desk loses nothing: each of its pages opens again from «Layouts». Null when the saved layouts have no room for
 * them all, or a page cannot be kept whole: then the desk stays as it is.
 */
export function withPagesSaved<T extends Readonly<{ id: string; snap: PageSnapshot }>>(ws: Workspace, saved: readonly T[], now: number): Readonly<{ id: string; snap: PageSnapshot }>[] | null {
  const pages = ws.pages.map((page) => snapshotOf(ws, page.id)).filter((snap): snap is PageSnapshot => snap !== null);
  if (pages.length !== ws.pages.length || saved.length + pages.length > LIMITS.saved) return null;
  return [...pages.map((snap, i) => ({ id: (now + i).toString(36), snap })), ...saved];
}
