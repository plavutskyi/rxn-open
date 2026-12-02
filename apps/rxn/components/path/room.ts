import { create } from 'zustand';

/**
 * Whether the newcomer's path stands in the phone's book room, as its sheet says it: open — the book under it
 * is out of reach; folded — a line at the room's foot; null — not there. A store of its own and nothing more, so the
 * phone's page reads it without carrying the path's code: in a build without the path nobody writes it.
 */
export const usePathRoom = create<{ room: 'open' | 'folded' | null }>(() => ({ room: null }));

/**
 * Who stands in the phone's book room: the first steps while they last, then — once Demo is on — the path; never both.
 * `taken`: the book under it is out of reach (a sheet open over it); a folded path leaves the book to the person.
 */
export function phoneRoom(firstStep: boolean, practice: boolean, path: 'open' | 'folded' | null): Readonly<{ path: boolean; taken: boolean }> {
  const stands = !firstStep && practice;
  /* The first steps are a light strip over the book's foot: they keep the path away, and take no room. */
  return { path: stands, taken: stands && path === 'open' };
}
