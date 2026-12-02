/**
 * Where the newcomer's path draws its ring on the terminal's part (`components/path/Glow.tsx`): two parts of a
 * step side by side are one ring, not two that overlap; a ring stays whole inside the window, even around an element as
 * wide as a phone; and its tag sits on the side nearer the window's middle, so it is read whole and never leaves the
 * screen.
 *
 * Pure: tested by `lib/path/path.test.mjs`. No imports.
 */

export type Box = Readonly<{ top: number; left: number; width: number; height: number }>;

/** The ring stays this far inside the window's edges: its line is drawn whole. */
export const RING_EDGE = 4;
/** Two parts closer than this are one ring. */
export const RING_NEAR = 12;

/** A box kept inside the window's left and right edges. */
export function inside(b: Box, windowWidth: number): Box {
  const left = Math.max(RING_EDGE, b.left);
  const right = Math.min(windowWidth - RING_EDGE, b.left + b.width);
  return { top: b.top, left, width: Math.max(0, right - left), height: b.height };
}

/** Two boxes of a group that touch or nearly do — Close and Close ½ side by side — as one box around both. */
export function joined(boxes: readonly Box[]): Box[] {
  if (boxes.length < 2) return [...boxes];
  const [a, b] = boxes as readonly [Box, Box];
  const gapX = Math.max(a.left, b.left) - Math.min(a.left + a.width, b.left + b.width);
  const gapY = Math.max(a.top, b.top) - Math.min(a.top + a.height, b.top + b.height);
  if (gapX > RING_NEAR || gapY > RING_NEAR) return [a, b];
  const top = Math.min(a.top, b.top);
  const left = Math.min(a.left, b.left);
  return [{ top, left, width: Math.max(a.left + a.width, b.left + b.width) - left, height: Math.max(a.top + a.height, b.top + b.height) - top }];
}

/** The ring's tag: from its left edge on the window's left half, from its right edge on the right half. */
export const tagSide = (b: Box, windowWidth: number): 'start' | 'end' => (b.left + b.width / 2 < windowWidth / 2 ? 'start' : 'end');
