/**
 * The terminal's two desks in the Trade menu: Perpetuals and the Scalp desk, by their addresses
 * (`PERPS_PATH`, `SCALP_PATH`). The desk opens on the view this device keeps (`lib/window/store.ts`), so an address that
 * asks for a desk changes what is kept before the desk reads it (`components/bar/Bar.tsx`): `?view=scalp` keeps the Scalp
 * desk; `?view=perps` keeps the trade view where the Scalp desk was kept, and any other view as it is — the research
 * view a person chose stays theirs. Relative imports only.
 */

/** Where the desk keeps its view (`lib/window/store.ts`; `groups.test.mjs` holds them equal). */
export const VIEW_KEY = 'rxn.view.v1';

/** The view to keep for a desk's address: `asked` is its `?view=`, `kept` the view this device keeps. Null — keep it. Pure. */
export function viewFor(asked: string | null, kept: string | null): 'scalp' | 'trade' | null {
  if (asked === 'scalp') return kept === 'scalp' ? null : 'scalp';
  if (asked === 'perps') return kept === 'scalp' ? 'trade' : null;
  return null;
}

/** The view this device keeps, or null where nothing is kept or nothing can be read. */
export function keptView(): string | null {
  try {
    return localStorage.getItem(VIEW_KEY);
  } catch {
    return null;
  }
}

/**
 * Whether a link of the bar asks for a view other than the one the desk shows: Perpetuals on the Scalp desk. The
 * terminal lets such a link go as a link, and the desk opens anew on its view; any other is the section in place.
 */
export function leavesScalp(link: HTMLAnchorElement): boolean {
  try {
    return viewFor(new URL(link.href, location.href).searchParams.get('view'), keptView()) !== null;
  } catch {
    return false;
  }
}
