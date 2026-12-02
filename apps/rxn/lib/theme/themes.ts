import { create } from 'zustand';
import { DEFAULT_THEME, parseTheme, THEME_ATTR, THEME_KEY, type ThemeId } from './ids.ts';

/**
 * Six terminal color themes: pure CSS custom-property skins over `html[data-theme]`, zero reload,
 * kept on this device only, with Obsidian as the signature default. Every theme keeps green for up and red for down:
 * the chart's candles do not change with the theme, so a theme that swapped them would say two things at once.
 */

export { DEFAULT_THEME, isTheme, parseTheme, THEME_IDS, THEME_KEY, type ThemeId } from './ids.ts';

export type ThemeMeta = Readonly<{
  id: ThemeId;
  name: string;
  tag: string;
  /** Preview swatches: [background, surface, accent, long, short]. */
  swatches: readonly [string, string, string, string, string];
}>;

export const THEMES: readonly ThemeMeta[] = [
  { id: 'obsidian', name: 'Obsidian', tag: 'Default', swatches: ['#06050c', '#161228', '#ff681c', '#14f195', '#ff4b3a'] },
  { id: 'pure-black', name: 'Pure Black', tag: 'OLED', swatches: ['#000000', '#111114', '#ff681c', '#22c55e', '#ef4444'] },
  { id: 'teal', name: 'Deep Teal', tag: 'Mint', swatches: ['#071316', '#0f2127', '#50d2c1', '#14f195', '#f25c66'] },
  { id: 'gold', name: 'Carbon Gold', tag: 'Gold', swatches: ['#0b0e11', '#181c23', '#f0b90b', '#0ecb81', '#f6465d'] },
  { id: 'ochre', name: 'Slate Ochre', tag: 'Amber', swatches: ['#0d0e12', '#171921', '#f7a600', '#20b26c', '#ef454a'] },
  { id: 'bronze', name: 'Dark Bronze', tag: 'Warm', swatches: ['#0a0806', '#17120c', '#ffb23f', '#2dd4bf', '#f87171'] },
] as const;

export function themeOf(id: ThemeId): ThemeMeta {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]!;
}

export function applyThemeDom(theme: ThemeId, root: HTMLElement | null = typeof document === 'undefined' ? null : document.documentElement): void {
  if (!root) return;
  if (theme === DEFAULT_THEME) root.removeAttribute(THEME_ATTR);
  else root.setAttribute(THEME_ATTR, theme);
}

function readStored(): ThemeId {
  try {
    return parseTheme(globalThis.localStorage?.getItem(THEME_KEY));
  } catch {
    return DEFAULT_THEME;
  }
}

function writeStored(theme: ThemeId): void {
  try {
    if (theme === DEFAULT_THEME) globalThis.localStorage?.removeItem(THEME_KEY);
    else globalThis.localStorage?.setItem(THEME_KEY, theme);
  } catch {
    /* private mode */
  }
}

type State = {
  theme: ThemeId;
  loaded: boolean;
  load: () => void;
  set: (theme: ThemeId) => void;
};

export const useTheme = create<State>((set, get) => ({
  theme: DEFAULT_THEME,
  loaded: false,
  load: () => {
    if (get().loaded) return;
    const theme = readStored();
    set({ theme, loaded: true });
    applyThemeDom(theme);
    globalThis.addEventListener?.('storage', (event) => {
      if (event.key !== THEME_KEY) return;
      const next = parseTheme(event.newValue);
      set({ theme: next });
      applyThemeDom(next);
    });
  },
  set: (theme) => {
    const valid = parseTheme(theme);
    set({ theme: valid, loaded: true });
    writeStored(valid);
    applyThemeDom(valid);
  },
}));
