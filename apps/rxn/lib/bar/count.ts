/**
 * The count beside «My bots» in the bar by sections: the bots this browser keeps running in Demo — each grid
 * and each bot that is not stopped, as the Bots section lists them (`components/phone/bots/Bots.tsx`). Read from what
 * the practice keeps (`lib/practice/grid-store.ts`, `bot-store.ts`), so the bar needs none of the bots' code; a live
 * bot is counted on its own page. Nothing kept, or nothing readable — none. Pure: tested by `bar.test.mjs`.
 */

/** Where the practice keeps its grids and its bots: the same keys as its stores (`bar.test.mjs` holds them equal). */
export const KEPT_GRIDS = 'rxn.practice.grid.v1';
export const KEPT_BOTS = 'rxn.practice.bots.v1';

/** The entries of a kept object whose state field is not «stopped». */
function running(raw: string | null, field: 'state' | 'status'): number {
  if (!raw) return 0;
  try {
    const kept = JSON.parse(raw) as unknown;
    if (!kept || typeof kept !== 'object' || Array.isArray(kept)) return 0;
    let n = 0;
    for (const entry of Object.values(kept as Record<string, unknown>)) {
      const state = entry && typeof entry === 'object' ? (entry as Record<string, unknown>)[field] : undefined;
      if (typeof state === 'string' && state !== 'stopped') n += 1;
    }
    return n;
  } catch {
    return 0;
  }
}

/** How many Demo bots run in this browser: `read` is the browser's storage (a key → its text, or null). */
export function keptBots(read: (key: string) => string | null): number {
  return running(read(KEPT_GRIDS), 'state') + running(read(KEPT_BOTS), 'status');
}
