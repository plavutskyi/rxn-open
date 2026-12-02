import { create } from 'zustand';
import { setDisplay } from './display.ts';
import { DEFAULTS, parseSettings, serializeSettings, SETTINGS_EVENT, SETTINGS_KEY, type Settings } from './settings.ts';

/**
 * The gear's settings in the page: read from this browser once, then kept in step with the gear
 * (`rxn:settings`) and with the browser's other tabs (`storage`). The terminal's code reads them here — in a render
 * through the hook, in a handler through `settingsNow()`.
 */

const readKept = (): Settings => {
  try {
    return parseSettings(localStorage.getItem(SETTINGS_KEY));
  } catch {
    return DEFAULTS;
  }
};

export const useSettings = create<Settings>(() => (typeof window === 'undefined' ? DEFAULTS : readKept()));

if (typeof window !== 'undefined') {
  // The formatters write in the person's format from the first figure on.
  const show = (st: Settings) => setDisplay({ numbers: st.numbers, compact: st.compact });
  show(useSettings.getState());
  useSettings.subscribe(show);
  const follow = () => useSettings.setState(readKept(), true);
  window.addEventListener(SETTINGS_EVENT, follow);
  window.addEventListener('storage', (event) => event.key === SETTINGS_KEY && follow());
}

/** The settings as they stand now: for a handler, outside a render. */
export const settingsNow = (): Settings => useSettings.getState();

/**
 * One setting changed from the page (the chart's eye has «My fills», the gear's own switch): kept where the gear
 * keeps it, and every listener — the gear, the other tabs — told as the gear tells them.
 */
export function changeSetting(change: Partial<Settings>): void {
  const next = { ...useSettings.getState(), ...change };
  try {
    localStorage.setItem(SETTINGS_KEY, serializeSettings(next));
  } catch {
    /* A private window keeps nothing: the change holds for this visit. */
  }
  useSettings.setState(next, true);
  try {
    window.dispatchEvent(new Event(SETTINGS_EVENT));
  } catch {
    /* No page to tell. */
  }
}
