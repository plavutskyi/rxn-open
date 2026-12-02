import type { ComponentType } from 'react';

/**
 * The contract of a desk window. Every window of the professional desk — a book, a tape, clusters, a chart, the
 * quotes, the screener, the alerts, the ticket, positions, orders — is one React component that takes these props and
 * nothing else from the desk:
 *
 * - `instrument` — the market it shows: a coin by the asset's own name («BTC», «TSLA»), its kind (a perp or the coin's
 *   spot pair) and, for a HIP-3 perp, its dex; the venue's own name of it («@142», «xyz:TSLA») is `wire.ts`'s, one rule
 *   for every window type;
 * - `link` — the colour of the link group it is in, or `null`: windows of one colour hold one coin, and a window with no
 *   colour stands alone;
 * - `settings` — the window's own JSON, kept with the layout; `onSettings` replaces it (the desk keeps and syncs it);
 * - `size` — the window's inner size in pixels, as the layout gives it now.
 *
 * A window asks for another market through `onInstrument`: the desk moves the whole link group with it — each window of
 * the group to the same coin, in its own kind while its kind is locked (`DeskWindow.lockKind`, on by default), else in
 * the kind picked. A type is registered by one line in `registry.ts`. Pure types and constants: read by the model and
 * its tests too.
 */

/** The kinds of window the desk knows, in the order the «+» menu lists them. */
export const WINDOW_TYPES = ['dom', 'chart', 'tape', 'clusters', 'quotes', 'screener', 'alerts', 'ticket', 'positions', 'orders'] as const;
export type WindowType = (typeof WINDOW_TYPES)[number];

export const isWindowType = (value: unknown): value is WindowType => typeof value === 'string' && (WINDOW_TYPES as readonly string[]).includes(value);

/** Windows that show the whole account and hold no market of their own: no colour, no market on their tab. */
export const ACCOUNT_WINDOWS: readonly WindowType[] = ['positions', 'orders'];

export type InstrumentKind = 'perp' | 'spot';

/**
 * A market as a window holds it: `coin` is the asset's own name («BTC», «HYPE», «TSLA»), `kind` says whether the window
 * shows its perp or its spot pair, `dex` names a HIP-3 dex for a perp listed there («xyz» for `xyz:TSLA`).
 */
export type Instrument = Readonly<{ coin: string; kind: InstrumentKind; dex?: string }>;

/**
 * The link groups: six colours, none of them a colour the desk gives a meaning inside its windows (`colors.ts`: a buy,
 * a sale, the person's position, their orders, a large order) — a colour on a tab never reads as a side or a level.
 */
export const LINK_COLORS = ['orange', 'violet', 'pink', 'blue', 'steel', 'sand'] as const;
export type LinkColor = (typeof LINK_COLORS)[number];

export const isLinkColor = (value: unknown): value is LinkColor => typeof value === 'string' && (LINK_COLORS as readonly string[]).includes(value);

/** A window's settings: plain JSON the window writes and reads back. */
export type WindowSettings = Readonly<Record<string, unknown>>;

export type WindowSize = Readonly<{ w: number; h: number }>;

/** What the desk hands every window. */
export type WindowProps = Readonly<{
  instrument: Instrument;
  link: LinkColor | null;
  settings: WindowSettings;
  onSettings: (next: WindowSettings) => void;
  /** Another market for this window, and for every window of its link group. */
  onInstrument: (next: Instrument) => void;
  size: WindowSize;
  /** The window's own id on the desk: stable while it lives, for anything it keeps per window. */
  id: string;
}>;

/** A window type as the registry holds it: one line each. `title` is a key of the desk's words (`windows.<id>`). */
export type WindowDef = Readonly<{
  id: WindowType;
  title: `windows.${WindowType}`;
  icon: ComponentType<{ className?: string }>;
  /** Its size when it first floats or opens on its own, in pixels. */
  defaultSize: WindowSize;
  component: ComponentType<WindowProps>;
  /** One per page: the window shows the whole account (positions, orders) or trades the page's one market (the ticket). */
  single?: boolean;
}>;
