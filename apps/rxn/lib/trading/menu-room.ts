/**
 * Where a list that drops from a button can stand: the button's window, cut by every box around it that clips
 * or scrolls what it holds — a list that ran past either would be cut off or would scroll its box. The ticket lives in a
 * window of the desk, in a sheet of the phone, or in a window popped out to another monitor: the button's own document
 * is the one measured.
 */

export type Room = Readonly<{ top: number; bottom: number }>;

/** What a list needs to know to open: down when it fits below, up when it fits above, else to the larger side, cut to it. */
export type Fit = Readonly<{ up: boolean; cap: number | null }>;

const CLIPS = new Set(['auto', 'scroll', 'hidden', 'clip']);

export function roomOf(anchor: HTMLElement): Room {
  const view = anchor.ownerDocument.defaultView;
  let top = 0;
  let bottom = view?.innerHeight ?? Number.POSITIVE_INFINITY;
  for (let box = anchor.parentElement; box && view; box = box.parentElement) {
    if (!CLIPS.has(view.getComputedStyle(box).overflowY)) continue;
    const r = box.getBoundingClientRect();
    top = Math.max(top, r.top);
    bottom = Math.min(bottom, r.bottom);
  }
  return { top, bottom };
}

/**
 * `height` — the list's full height; `anchor` — the button row's top and bottom; `gap` — between the row and the list;
 * `least` — the shortest a cut list may be. Pure.
 */
export function fitOf(height: number, anchor: Readonly<{ top: number; bottom: number }>, room: Room, gap = 6, least = 132): Fit {
  const below = room.bottom - anchor.bottom - gap;
  const above = anchor.top - room.top - gap;
  if (height <= below) return { up: false, cap: null };
  if (height <= above) return { up: true, cap: null };
  const up = above > below;
  return { up, cap: Math.max(least, Math.floor(up ? above : below)) };
}
