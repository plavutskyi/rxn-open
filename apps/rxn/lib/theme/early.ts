import { DEFAULT_THEME, THEME_ATTR, THEME_IDS, THEME_KEY } from './ids.ts';

/**
 * The terminal's theme, put on `<html>` by the page's first script (`components/EarlyScript.tsx`) as the HTML is read:
 * the first frame is already in the chosen colours, never the default's for a moment before the page's code puts them on.
 * The page's code reads the same key afterwards (`themes.ts`) and changes nothing that is already right. Plain script, no
 * module; a name it does not know — or storage it may not read — leaves the default.
 *
 * Relative imports only: `node --test` imports this module directly.
 */
export function themeScript(): string {
  const s = JSON.stringify;
  const others = THEME_IDS.filter((id) => id !== DEFAULT_THEME);
  return `(function(){try{var t=localStorage.getItem(${s(THEME_KEY)});if(${s(others)}.indexOf(t)>=0)document.documentElement.setAttribute(${s(THEME_ATTR)},t)}catch(e){}})();`;
}
