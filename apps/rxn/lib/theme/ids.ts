/**
 * The terminal's themes by name, and where a device keeps the one it chose: pure, so the page's first script
 * (`./early.ts`) and the store (`./themes.ts`) read the same list.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const THEME_IDS = ['obsidian', 'pure-black', 'teal', 'gold', 'ochre', 'bronze'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export const DEFAULT_THEME: ThemeId = 'obsidian';
export const THEME_KEY = 'rxn.settings.theme.v1';

/** The mark on `<html>` the styles read (`app/globals.css`); the default theme is no mark at all. */
export const THEME_ATTR = 'data-theme';

export function isTheme(value: unknown): value is ThemeId {
  return typeof value === 'string' && (THEME_IDS as readonly string[]).includes(value);
}

export function parseTheme(raw: string | null | undefined): ThemeId {
  return isTheme(raw) ? raw : DEFAULT_THEME;
}
