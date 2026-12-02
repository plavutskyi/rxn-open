/**
 * How much of the bar's row its wallet button may take: the bar holds the mark,
 * the terminal's Live / Demo switch, the wallet's button, the globe and the gear on one row of a 320 px phone in every
 * language. Where the row is too narrow, the wallet's button steps down, one step at a time, and the first step at which
 * everything fits is kept:
 *
 * - `''` — its whole words (the wallet's own, or the connected address);
 * - `short` — the short word («Connect», `chrome.connect`);
 * - `icon` — the wallet's glyph alone, the whole words kept for a screen reader (the address: its dot on the glyph);
 * - `tight` — the glyph, and the row's gaps and gutters a little narrower: the last step, for the narrowest screens.
 *
 * The mark and the gear never give way. The steps are CSS on `.rb-in[data-room]` (`./html.ts`), measured in the browser by
 * `components/bar/room.ts`. Pure: tested by `tests/bar-room.test.mjs`.
 */
export const ROOMS = ['', 'short', 'icon', 'tight'] as const;

export type Room = (typeof ROOMS)[number];

/** The first step at which the bar fits: `fits` lays the bar out at a step and says whether its contents stay inside. */
export function roomFor(fits: (room: Room) => boolean): Room {
  for (const room of ROOMS) if (fits(room)) return room;
  return ROOMS[ROOMS.length - 1]!;
}

/**
 * The bar by sections: before the wallet's button gives way, the row's sections fold into More, one tier at a
 * time (`groups.ts` `FOLD_ORDER`) — the first fold at which everything fits with the wallet's whole words is kept; where
 * even the last fold does not fit, the wallet's button steps down as before (`roomFor`). `folds` is how many tiers the
 * row has; `fits` lays the bar out at a fold and a step and says whether its contents stay inside. Pure.
 */
export function foldFor(folds: number, fits: (fold: number, room: Room) => boolean): Readonly<{ fold: number; room: Room }> {
  for (let fold = 0; fold <= folds; fold++) if (fits(fold, '')) return { fold, room: '' };
  return { fold: folds, room: roomFor((room) => fits(folds, room)) };
}
