/**
 * The mode this tab is in: kept for the tab alone (`sessionStorage`), so a reload of the tab keeps the mode it was in —
 * Demo or Live — and a new visit has none. Practice turns on only by the person's own act — the header's Live / Demo
 * switch, a link that asks for it (`?practice`) or the gear's «Start in practice», which opens a tab that has no
 * mode of its own yet: a Live chosen in the tab outlasts its reload. The paper account itself — balance, positions, orders,
 * journal — stays in the browser (`rxn.practice.v1`) across visits, whatever the mode.
 */
export const PRACTICE_TAB_KEY = 'rxn.practice.tab';

/** The tab's own mode: `on` (Demo), `off` (Live), or null — a new visit, or a tab that keeps nothing. */
export type TabMode = 'on' | 'off' | null;

export function practiceTab(): TabMode {
  try {
    const kept = sessionStorage.getItem(PRACTICE_TAB_KEY);
    return kept === 'on' || kept === 'off' ? kept : null;
  } catch {
    return null;
  }
}

export function practiceInTab(): boolean {
  return practiceTab() === 'on';
}

export function keepPracticeInTab(on: boolean): void {
  try {
    sessionStorage.setItem(PRACTICE_TAB_KEY, on ? 'on' : 'off');
  } catch {
    /* A tab that keeps nothing: practice lasts until the page goes. */
  }
}
