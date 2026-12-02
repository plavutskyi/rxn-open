/**
 * A list's columns fitted to its window (the desk's quotes): the ones turned on, less the least needed (`giveUp`, in
 * that order) until the rest fit `room` pixels with `edge` beside them — so the list never scrolls sideways, the way a
 * narrow book hides what matters least instead of squeezing it all. Nothing is given up while the room is not known
 * yet (zero). The columns' order stays. Pure.
 */
export function fitColumns<C extends string>(wanted: readonly C[], widthOf: (c: C) => number, room: number, giveUp: readonly C[], edge = 0): C[] {
  const cols = [...wanted];
  if (!(room > 0)) return cols;
  let total = cols.reduce((sum, c) => sum + widthOf(c), edge);
  for (const c of giveUp) {
    if (total <= room) break;
    const at = cols.indexOf(c);
    if (at < 0) continue;
    cols.splice(at, 1);
    total -= widthOf(c);
  }
  return cols;
}
