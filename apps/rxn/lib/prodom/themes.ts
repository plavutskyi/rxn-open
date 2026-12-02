/**
 * Pro scalper visual themes & custom color overrides for the DOM canvas and full terminal chrome (RXN Pro Desk v3).
 *
 * Seven genuinely distinct, battle-tested palettes — Obsidian, Amber, Cobalt, Graphite, Emerald, Arctic, Daylight —
 * styling BOTH the high-FPS canvas AND the surrounding terminal chrome (headers, footers, tabs, panels, workspace).
 * Legacy stored theme identifiers migrate transparently via `resolveThemeId`.
 *
 * Pure: zero browser or React dependencies (`node --test` imports directly).
 */

export const DOM_THEMES = ['obsidian', 'amber', 'cobalt', 'graphite', 'emerald', 'arctic', 'daylight'] as const;
export type DomThemeId = (typeof DOM_THEMES)[number];

const LEGACY_THEMES: Readonly<Record<string, DomThemeId>> = {
  rxn: 'obsidian',
  vataga: 'cobalt',
  cscalp: 'graphite',
  tiger: 'amber',
  day: 'daylight',
};

export const isDomTheme = (value: unknown): value is DomThemeId =>
  typeof value === 'string' && (DOM_THEMES as readonly string[]).includes(value);

/** Resolves a valid theme ID or transparently migrates a legacy stored ID; defaults to `obsidian`. */
export function resolveThemeId(value: unknown): DomThemeId {
  if (isDomTheme(value)) return value;
  if (typeof value === 'string' && value in LEGACY_THEMES) return LEGACY_THEMES[value]!;
  return 'obsidian';
}

export type CustomDomColors = Readonly<{
  bg?: string;
  ask?: string;
  bid?: string;
  wall1?: string;
  wall2?: string;
  position?: string;
  signalLevel?: string;
}>;

const CUSTOM_SLOTS = ['bg', 'ask', 'bid', 'wall1', 'wall2', 'position', 'signalLevel'] as const;
const HEX = /^#[0-9a-f]{6}$/i;
export const isHexColor = (value: unknown): value is string => typeof value === 'string' && HEX.test(value);

export function customColorsOf(raw: unknown): CustomDomColors {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const src = raw as Record<string, unknown>;
  const out: Partial<Record<(typeof CUSTOM_SLOTS)[number], string>> = {};
  for (const k of CUSTOM_SLOTS) {
    if (isHexColor(src[k])) out[k] = src[k].toLowerCase();
  }
  return out;
}

export type DomPalette = Readonly<{
  id: DomThemeId;
  light: boolean;
  /** Canvas background ink. */
  bg: string;
  /** Full UI chrome tokens applied to DOM headers, footers, panels, tabs and workspace shell. */
  deskBg: string;
  chromeBg: string;
  chromeHead: string;
  chromeFoot: string;
  chromeSurface: string;
  chromeBorder: string;
  accent: string;
  accentInk: string;
  textPrimary: string;
  textDim: string;
  textFaint: string;
  /** Ask & Bid row ground fill. */
  groundAsk: string;
  groundBid: string;
  /** Slightly contrasted price-column ground fill. */
  priceAsk: string;
  priceBid: string;
  /** Spread band ground. */
  groundSpread: string;
  /** Best ask / best bid highlighted row. */
  bestAsk: string;
  bestBid: string;
  /** Core semantic accents (bars, tape, clusters, delta, pull/stack). */
  buy: string;
  sell: string;
  /** Depth bar fill alpha-tinted from buy/sell. */
  barAskAlpha: number;
  barBidAlpha: number;
  /** Density wall tier 1 (large) and tier 2 (mega wall). */
  wall1: string;
  wall2: string;
  /** Text ink inside mega-wall cell. */
  wall2Ink: string;
  /** Position highlight & own orders chip. */
  position: string;
  orders: string;
  ordersInk: string;
  /** Canvas figure text colors. */
  figure: string;
  priceAskText: string;
  priceBidText: string;
  priceRound: string;
  priceSpread: string;
  textMuted: string;
  /** Tape bubble fill & luminous rim. */
  dotBuy: string;
  dotSell: string;
  rimBuy: string;
  rimSell: string;
  /** Gridlines & structural borders. */
  gridMajor: string;
  gridMinor: string;
  divider: string;
  hoverRow: string;
  hoverLadder: string;
  /** Position profit/loss price corridor. */
  zoneAhead: string;
  zoneBehind: string;
  /** Signal level line (chart-synced or user-placed). */
  signalLevel: string;
}>;

const PALETTES: Readonly<Record<DomThemeId, DomPalette>> = {
  /** Deep Midnight Black — RXN signature crisp dark with electric emerald, coral and orange accents. */
  obsidian: {
    id: 'obsidian',
    light: false,
    bg: '#070811',
    deskBg: '#05050b',
    chromeBg: '#0b0a14',
    chromeHead: '#0e0c1a',
    chromeFoot: '#0c0b16',
    chromeSurface: '#141226',
    chromeBorder: 'rgba(238, 241, 255, 0.11)',
    accent: '#ff681c',
    accentInk: '#140802',
    textPrimary: '#eef1ff',
    textDim: 'rgba(238, 241, 255, 0.68)',
    textFaint: 'rgba(238, 241, 255, 0.42)',
    groundAsk: '#210b13',
    groundBid: '#072018',
    priceAsk: '#2b0e18',
    priceBid: '#09291f',
    groundSpread: '#111020',
    bestAsk: '#cf342c',
    bestBid: '#0d9f67',
    buy: '#14f195',
    sell: '#ff4b3a',
    barAskAlpha: 0.42,
    barBidAlpha: 0.34,
    wall1: '#ffb23f',
    wall2: '#4fd1ff',
    wall2Ink: '#06070d',
    position: '#ffb23f',
    orders: '#eef1ff',
    ordersInk: '#070811',
    figure: 'rgba(244, 246, 255, 0.96)',
    priceAskText: '#f5beb8',
    priceBidText: '#a8f0d2',
    priceRound: '#ffffff',
    priceSpread: 'rgba(238, 241, 255, 0.44)',
    textMuted: 'rgba(238, 241, 255, 0.56)',
    dotBuy: '#0ea86b',
    dotSell: '#e2463a',
    rimBuy: '#52f7b4',
    rimSell: '#ff9082',
    gridMajor: 'rgba(238, 241, 255, 0.13)',
    gridMinor: 'rgba(238, 241, 255, 0.045)',
    divider: 'rgba(238, 241, 255, 0.12)',
    hoverRow: 'rgba(238, 241, 255, 0.055)',
    hoverLadder: 'rgba(238, 241, 255, 0.14)',
    zoneAhead: '#2fe39a',
    zoneBehind: '#ff5d4e',
    signalLevel: '#c084fc',
  },

  /** Warm Amber / Orange Terminal — unmistakable dark espresso-bronze surfaces, glowing orange-amber chrome & gold accents. */
  amber: {
    id: 'amber',
    light: false,
    bg: '#160f08',
    deskBg: '#0f0905',
    chromeBg: '#1f140b',
    chromeHead: '#27190d',
    chromeFoot: '#1c120a',
    chromeSurface: '#332010',
    chromeBorder: 'rgba(255, 166, 77, 0.24)',
    accent: '#ff8c24',
    accentInk: '#170a02',
    textPrimary: '#fff3e4',
    textDim: 'rgba(255, 224, 188, 0.74)',
    textFaint: 'rgba(255, 200, 145, 0.46)',
    groundAsk: '#36160e',
    groundBid: '#142917',
    priceAsk: '#441c12',
    priceBid: '#19351d',
    groundSpread: '#291b0f',
    bestAsk: '#e04826',
    bestBid: '#20a054',
    buy: '#34e07a',
    sell: '#ff6338',
    barAskAlpha: 0.44,
    barBidAlpha: 0.36,
    wall1: '#ffb703',
    wall2: '#ff7b00',
    wall2Ink: '#140b03',
    position: '#ffd166',
    orders: '#fff1d6',
    ordersInk: '#160f08',
    figure: '#fff6eb',
    priceAskText: '#ffc6b3',
    priceBidText: '#baf2cd',
    priceRound: '#ffffff',
    priceSpread: 'rgba(255, 224, 188, 0.48)',
    textMuted: 'rgba(255, 212, 168, 0.62)',
    dotBuy: '#1ba358',
    dotSell: '#e5532c',
    rimBuy: '#6ee7a0',
    rimSell: '#ff9d7a',
    gridMajor: 'rgba(255, 178, 92, 0.18)',
    gridMinor: 'rgba(255, 178, 92, 0.065)',
    divider: 'rgba(255, 178, 92, 0.2)',
    hoverRow: 'rgba(255, 166, 77, 0.09)',
    hoverLadder: 'rgba(255, 166, 77, 0.18)',
    zoneAhead: '#4ade80',
    zoneBehind: '#ff6b4a',
    signalLevel: '#ff9f1c',
  },

  /** Deep Cobalt / Institutional Blue Terminal — rich midnight navy, steel-blue frames, crisp electric blue accents. */
  cobalt: {
    id: 'cobalt',
    light: false,
    bg: '#081326',
    deskBg: '#050c19',
    chromeBg: '#0d1d38',
    chromeHead: '#122647',
    chromeFoot: '#0c1b33',
    chromeSurface: '#18325c',
    chromeBorder: 'rgba(96, 165, 250, 0.24)',
    accent: '#38bdf8',
    accentInk: '#041322',
    textPrimary: '#ebf4ff',
    textDim: 'rgba(191, 219, 254, 0.74)',
    textFaint: 'rgba(147, 197, 253, 0.46)',
    groundAsk: '#2b1325',
    groundBid: '#08292b',
    priceAsk: '#361830',
    priceBid: '#0b3538',
    groundSpread: '#102342',
    bestAsk: '#e03e5a',
    bestBid: '#0ea58a',
    buy: '#22e6b8',
    sell: '#fb5672',
    barAskAlpha: 0.44,
    barBidAlpha: 0.36,
    wall1: '#facc15',
    wall2: '#60a5fa',
    wall2Ink: '#061124',
    position: '#fbbf24',
    orders: '#e0f2fe',
    ordersInk: '#081326',
    figure: '#f0f7ff',
    priceAskText: '#fbc2cd',
    priceBidText: '#a5f3e4',
    priceRound: '#ffffff',
    priceSpread: 'rgba(191, 219, 254, 0.46)',
    textMuted: 'rgba(147, 197, 253, 0.62)',
    dotBuy: '#0d9488',
    dotSell: '#e11d48',
    rimBuy: '#5eead4',
    rimSell: '#fda4af',
    gridMajor: 'rgba(96, 165, 250, 0.18)',
    gridMinor: 'rgba(96, 165, 250, 0.06)',
    divider: 'rgba(96, 165, 250, 0.2)',
    hoverRow: 'rgba(56, 189, 248, 0.08)',
    hoverLadder: 'rgba(56, 189, 248, 0.18)',
    zoneAhead: '#2dd4bf',
    zoneBehind: '#fb7185',
    signalLevel: '#38bdf8',
  },

  /** Neutral Graphite / Slate Grey — zero eye-strain matte titanium grey, crisp high-contrast ladder for marathon sessions. */
  graphite: {
    id: 'graphite',
    light: false,
    bg: '#1c1f24',
    deskBg: '#14161a',
    chromeBg: '#252930',
    chromeHead: '#2c313a',
    chromeFoot: '#23272e',
    chromeSurface: '#343a46',
    chromeBorder: 'rgba(226, 232, 240, 0.16)',
    accent: '#f59e0b',
    accentInk: '#16120a',
    textPrimary: '#f1f5f9',
    textDim: 'rgba(226, 232, 240, 0.72)',
    textFaint: 'rgba(148, 163, 184, 0.56)',
    groundAsk: '#3a2227',
    groundBid: '#1c362c',
    priceAsk: '#47282e',
    priceBid: '#224236',
    groundSpread: '#2a2e37',
    bestAsk: '#d94352',
    bestBid: '#189e64',
    buy: '#34d88c',
    sell: '#f45d6c',
    barAskAlpha: 0.46,
    barBidAlpha: 0.4,
    wall1: '#fde047',
    wall2: '#c084fc',
    wall2Ink: '#181a1f',
    position: '#fbbf24',
    orders: '#ffffff',
    ordersInk: '#181a1f',
    figure: '#f8fafc',
    priceAskText: '#fecdd3',
    priceBidText: '#bbf7d0',
    priceRound: '#ffffff',
    priceSpread: 'rgba(226, 232, 240, 0.5)',
    textMuted: 'rgba(203, 213, 225, 0.64)',
    dotBuy: '#16a360',
    dotSell: '#dc3d4d',
    rimBuy: '#4ade80',
    rimSell: '#fda4af',
    gridMajor: 'rgba(226, 232, 240, 0.16)',
    gridMinor: 'rgba(226, 232, 240, 0.06)',
    divider: 'rgba(226, 232, 240, 0.18)',
    hoverRow: 'rgba(248, 250, 252, 0.07)',
    hoverLadder: 'rgba(248, 250, 252, 0.16)',
    zoneAhead: '#4ade80',
    zoneBehind: '#fb7185',
    signalLevel: '#facc15',
  },

  /** Deep Emerald / Pine Terminal — rich dark teal-green surfaces, luminous mint highlights and gold walls. */
  emerald: {
    id: 'emerald',
    light: false,
    bg: '#061613',
    deskBg: '#040e0c',
    chromeBg: '#0a221d',
    chromeHead: '#0e2c26',
    chromeFoot: '#091f1a',
    chromeSurface: '#143c34',
    chromeBorder: 'rgba(52, 211, 153, 0.22)',
    accent: '#10f0a0',
    accentInk: '#03150e',
    textPrimary: '#e9fdf5',
    textDim: 'rgba(167, 243, 208, 0.72)',
    textFaint: 'rgba(110, 231, 183, 0.46)',
    groundAsk: '#281219',
    groundBid: '#093024',
    priceAsk: '#341620',
    priceBid: '#0d3e2f',
    groundSpread: '#0e2620',
    bestAsk: '#e03e52',
    bestBid: '#0eab75',
    buy: '#1bf2a8',
    sell: '#ff5268',
    barAskAlpha: 0.42,
    barBidAlpha: 0.38,
    wall1: '#fbbf24',
    wall2: '#38bdf8',
    wall2Ink: '#04120f',
    position: '#f59e0b',
    orders: '#d1fae5',
    ordersInk: '#061613',
    figure: '#ecfdf5',
    priceAskText: '#fecdd3',
    priceBidText: '#a7f3d0',
    priceRound: '#ffffff',
    priceSpread: 'rgba(167, 243, 208, 0.46)',
    textMuted: 'rgba(110, 231, 183, 0.6)',
    dotBuy: '#059669',
    dotSell: '#e11d48',
    rimBuy: '#34d399',
    rimSell: '#fb7185',
    gridMajor: 'rgba(52, 211, 153, 0.16)',
    gridMinor: 'rgba(52, 211, 153, 0.055)',
    divider: 'rgba(52, 211, 153, 0.18)',
    hoverRow: 'rgba(52, 211, 153, 0.08)',
    hoverLadder: 'rgba(52, 211, 153, 0.17)',
    zoneAhead: '#34d399',
    zoneBehind: '#fb7185',
    signalLevel: '#fbbf24',
  },

  /** Arctic Cool Light — ultra-clean slate-blue daylight desk with razor-sharp contrast. */
  arctic: {
    id: 'arctic',
    light: true,
    bg: '#eef3fa',
    deskBg: '#dce5f2',
    chromeBg: '#e4ecf7',
    chromeHead: '#dae5f4',
    chromeFoot: '#e2ebf7',
    chromeSurface: '#ffffff',
    chromeBorder: 'rgba(15, 23, 42, 0.15)',
    accent: '#2563eb',
    accentInk: '#ffffff',
    textPrimary: '#0f172a',
    textDim: '#334155',
    textFaint: '#64748b',
    groundAsk: '#fce7eb',
    groundBid: '#def7ec',
    priceAsk: '#f8d3db',
    priceBid: '#c7f0df',
    groundSpread: '#e3ebf6',
    bestAsk: '#dc2626',
    bestBid: '#059669',
    buy: '#059669',
    sell: '#dc2626',
    barAskAlpha: 0.26,
    barBidAlpha: 0.24,
    wall1: '#d97706',
    wall2: '#2563eb',
    wall2Ink: '#ffffff',
    position: '#d97706',
    orders: '#0f172a',
    ordersInk: '#ffffff',
    figure: '#0f172a',
    priceAskText: '#991b1b',
    priceBidText: '#065f46',
    priceRound: '#020617',
    priceSpread: 'rgba(15, 23, 42, 0.5)',
    textMuted: 'rgba(51, 65, 85, 0.72)',
    dotBuy: '#059669',
    dotSell: '#dc2626',
    rimBuy: '#047857',
    rimSell: '#b91c1c',
    gridMajor: 'rgba(15, 23, 42, 0.15)',
    gridMinor: 'rgba(15, 23, 42, 0.065)',
    divider: 'rgba(15, 23, 42, 0.15)',
    hoverRow: 'rgba(37, 99, 235, 0.06)',
    hoverLadder: 'rgba(37, 99, 235, 0.13)',
    zoneAhead: '#059669',
    zoneBehind: '#dc2626',
    signalLevel: '#2563eb',
  },

  /** Warm Daylight Paper — crisp warm ivory/white daylight theme with bold burnt-orange accent. */
  daylight: {
    id: 'daylight',
    light: true,
    bg: '#f9f7f3',
    deskBg: '#eae5dc',
    chromeBg: '#f1ede6',
    chromeHead: '#e8e2d8',
    chromeFoot: '#efeae2',
    chromeSurface: '#ffffff',
    chromeBorder: 'rgba(28, 25, 23, 0.14)',
    accent: '#ea580c',
    accentInk: '#ffffff',
    textPrimary: '#1c1917',
    textDim: '#44403c',
    textFaint: '#78716c',
    groundAsk: '#fdece9',
    groundBid: '#e6f6ec',
    priceAsk: '#fad9d3',
    priceBid: '#d0eedc',
    groundSpread: '#eeeae2',
    bestAsk: '#dc2626',
    bestBid: '#059669',
    buy: '#059669',
    sell: '#dc2626',
    barAskAlpha: 0.25,
    barBidAlpha: 0.23,
    wall1: '#d97706',
    wall2: '#7c3aed',
    wall2Ink: '#ffffff',
    position: '#d97706',
    orders: '#1c1917',
    ordersInk: '#ffffff',
    figure: '#1c1917',
    priceAskText: '#991b1b',
    priceBidText: '#065f46',
    priceRound: '#0c0a09',
    priceSpread: 'rgba(28, 25, 23, 0.48)',
    textMuted: 'rgba(68, 64, 60, 0.72)',
    dotBuy: '#059669',
    dotSell: '#dc2626',
    rimBuy: '#047857',
    rimSell: '#b91c1c',
    gridMajor: 'rgba(28, 25, 23, 0.14)',
    gridMinor: 'rgba(28, 25, 23, 0.06)',
    divider: 'rgba(28, 25, 23, 0.14)',
    hoverRow: 'rgba(234, 88, 12, 0.06)',
    hoverLadder: 'rgba(234, 88, 12, 0.12)',
    zoneAhead: '#059669',
    zoneBehind: '#dc2626',
    signalLevel: '#7c3aed',
  },
};

/** `a` moved toward `b` by `t` (0..1), both `#rrggbb`. */
function mixHex(a: string, b: string, t: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const out = [0, 1, 2].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t));
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** Resolves a theme palette (with legacy ID migration + optional per-color hex overrides applied cleanly). */
export function resolvePalette(theme: DomThemeId | string = 'obsidian', custom?: CustomDomColors): DomPalette {
  const id = resolveThemeId(theme);
  const base = PALETTES[id];
  if (!custom) return base;
  /* A background of the person's own is the ladder's too: the asks' and bids' grounds are it, tinted by their sides. */
  const sell = isHexColor(custom.ask) ? custom.ask : base.sell;
  const buy = isHexColor(custom.bid) ? custom.bid : base.buy;
  const grounds = isHexColor(custom.bg) && isHexColor(sell) && isHexColor(buy) ? { groundAsk: mixHex(custom.bg, sell, 0.12), groundBid: mixHex(custom.bg, buy, 0.12), groundSpread: mixHex(custom.bg, '#8c8cff', 0.06) } : {};
  return {
    ...base,
    ...(isHexColor(custom.bg) ? { bg: custom.bg, ...grounds } : {}),
    ...(isHexColor(custom.ask) ? { sell: custom.ask, bestAsk: custom.ask, dotSell: custom.ask } : {}),
    ...(isHexColor(custom.bid) ? { buy: custom.bid, bestBid: custom.bid, dotBuy: custom.bid } : {}),
    ...(isHexColor(custom.wall1) ? { wall1: custom.wall1 } : {}),
    ...(isHexColor(custom.wall2) ? { wall2: custom.wall2 } : {}),
    ...(isHexColor(custom.position) ? { position: custom.position } : {}),
    ...(isHexColor(custom.signalLevel) ? { signalLevel: custom.signalLevel } : {}),
  };
}

/** CSS custom properties for applying a DomPalette to a DOM window or the entire Desk workspace shell. */
export function paletteCssVars(p: DomPalette): Readonly<Record<string, string>> {
  return {
    '--dom-bg': p.bg,
    '--dom-desk': p.deskBg,
    '--dom-head': p.chromeHead,
    '--dom-foot': p.chromeFoot,
    '--dom-chrome': p.chromeBg,
    '--dom-panel': p.chromeBg,
    '--dom-surface': p.chromeSurface,
    '--dom-drawer-bg': p.chromeSurface,
    '--dom-drawer-veil': p.light ? 'rgba(15, 23, 42, 0.16)' : 'rgba(4, 5, 10, 0.24)',
    '--dom-pill-bg': p.light ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.05)',
    '--dom-pill-border': p.chromeBorder,
    '--dom-border': p.chromeBorder,
    '--dom-accent': p.accent,
    '--dom-accent-soft': `color-mix(in srgb, ${p.accent} 18%, transparent)`,
    '--dom-accent-ink': p.accentInk,
    '--dom-text': p.textPrimary,
    '--dom-dim': p.textDim,
    '--dom-text-dim': p.textDim,
    '--dom-text-faint': p.textFaint,
    '--dom-buy': p.buy,
    '--dom-sell': p.sell,
    '--dom-wall1': p.wall1,
    '--dom-wall2': p.wall2,
    '--dom-pos': p.position,
    '--dom-level': p.signalLevel,
  };
}
