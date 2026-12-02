/**
 * Where this device writes down the live grids it drives (`grid-store.ts`), and one question asked of it without
 * the grid's code: is a grid kept here on this market? A phone's ticket asks it before it brings that code —
 * the grid that runs stays in sight with its Stop, and nobody else's ticket carries the grid's code for nothing.
 *
 * Pure but for the storage handed in. Relative imports only: `node --test` imports this module directly.
 */

/** The key the grids are kept under: `{ [account]: { [coin]: grid } }`. */
export const GRID_STORE = 'rxn.grids.v1';

type Read = Pick<Storage, 'getItem'>;

/** Whether this device keeps a grid on `coin` for any account (a running, paused or stopping one: ended ones are taken off). */
export function gridKeptOn(coin: string, storage: Read | null = typeof window === 'undefined' ? null : window.localStorage): boolean {
  if (!storage) return false;
  try {
    const all = JSON.parse(storage.getItem(GRID_STORE) ?? '{}') as unknown;
    if (!all || typeof all !== 'object') return false;
    return Object.values(all as Record<string, unknown>).some((mine) => Boolean(mine && typeof mine === 'object' && coin in (mine as Record<string, unknown>)));
  } catch {
    return false;
  }
}
