/**
 * The cross a window is docked by: while a window is carried over the desk, the stack under the pointer shows
 * five places — its left, right, top, bottom, and its middle (a tab beside the windows there) — and the desk's four
 * sides show one each (a window along the whole side). Aimed at, a place shows where the window will stand; let go
 * there, it stands there. Pure: the geometry and the rules; the drawing is `components/workspace/DockCross.tsx`.
 */

export type Arm = 'left' | 'right' | 'top' | 'bottom' | 'center';
export type Side = Exclude<Arm, 'center'>;
export type Box = Readonly<{ x: number; y: number; w: number; h: number }>;

/** The cross's arms as its three-by-three grid holds them: row, column. */
export const ARM_CELL: Readonly<Record<Arm, readonly [number, number]>> = { top: [1, 2], left: [2, 1], center: [2, 2], right: [2, 3], bottom: [3, 2] };
export const SIDES: readonly Side[] = ['top', 'left', 'right', 'bottom'];

/** An arm's size at its fullest and the ink between two, px. */
export const ARM_PX = 40;
export const ARM_GAP = 4;
/** An arm smaller than this is not aimed at by hand: the cross is not drawn in a window that small. */
export const ARM_LEAST = 22;

/** The arm's size for a stack's box, px: whole where the cross fits, smaller in a narrow window, 0 where it does not fit. */
export function armSize(box: Box): number {
  const room = Math.min(box.w, box.h) - 12;
  if (room >= ARM_PX * 3 + ARM_GAP * 2) return ARM_PX;
  const small = Math.floor((room - ARM_GAP * 2) / 3);
  return small >= ARM_LEAST ? small : 0;
}

/** Where a window let go on a stack's arm will stand: that half of the stack; all of it at the middle. */
export function landing(box: Box, arm: Arm): Box {
  switch (arm) {
    case 'left':
      return { x: box.x, y: box.y, w: box.w / 2, h: box.h };
    case 'right':
      return { x: box.x + box.w / 2, y: box.y, w: box.w / 2, h: box.h };
    case 'top':
      return { x: box.x, y: box.y, w: box.w, h: box.h / 2 };
    case 'bottom':
      return { x: box.x, y: box.y + box.h / 2, w: box.w, h: box.h / 2 };
    case 'center':
      return box;
  }
}

/** The share of the desk a window takes along a whole side of it where nothing says otherwise: half. */
export const DESK_SHARE = 1 / 2;

/** The desk's outer split as the layout library holds it: which way its stacks stand side by side, and how many parts. */
export type DeskRoot = Readonly<{ orientation: 'HORIZONTAL' | 'VERTICAL'; parts: number }>;

/**
 * The share of the desk a window let go on a side will take, as the layout library then lays it: along the way the
 * desk is already split, an equal part with the parts there (a stack carried whole leaves its own part behind); across
 * it, half — the desk as it stood becomes the other half.
 */
export function deskShare(root: DeskRoot | null, side: Side, leaves: boolean): number {
  if (!root) return DESK_SHARE;
  const along = side === 'left' || side === 'right' ? 'HORIZONTAL' : 'VERTICAL';
  if (root.orientation !== along) return DESK_SHARE;
  const parts = Math.max(1, root.parts - (leaves ? 1 : 0));
  return 1 / (parts + 1);
}

/** Where a window let go on a side of the desk will stand: a strip along that whole side, of the share given. */
export function deskLanding(desk: Box, side: Side, share: number = DESK_SHARE): Box {
  const w = desk.w * share;
  const h = desk.h * share;
  switch (side) {
    case 'left':
      return { x: desk.x, y: desk.y, w, h: desk.h };
    case 'right':
      return { x: desk.x + desk.w - w, y: desk.y, w, h: desk.h };
    case 'top':
      return { x: desk.x, y: desk.y, w: desk.w, h };
    case 'bottom':
      return { x: desk.x, y: desk.y + desk.h - h, w: desk.w, h };
  }
}

/**
 * What is carried: one window by its tab, or a whole stack by its header — the stack it left, and whether a carried
 * window was that stack's only one.
 */
export type Carried = Readonly<{ kind: 'panel' | 'group'; id: string; from: string; alone: boolean }>;

/** The stack under the pointer: floating over the desk, it takes a window only as a tab. */
export type Target = Readonly<{ group: string; floating: boolean }>;

/**
 * Whether letting go on an arm of a stack moves anything: a stack onto itself — nothing; a window onto its own stack —
 * only to a side, and only when it leaves a window behind; a floating stack takes a tab, never a side.
 */
export function docks(carried: Carried, target: Target, arm: Arm): boolean {
  if (target.floating && arm !== 'center') return false;
  if (carried.from !== target.group) return true;
  if (carried.kind === 'group') return false;
  return arm !== 'center' && !carried.alone;
}

/** Whether a side of the whole desk moves anything: not the desk's only stack, nor its only window. */
export function docksDesk(carried: Carried, stacks: number): boolean {
  return stacks > 1 || (carried.kind === 'panel' && !carried.alone);
}

/** A side as the layout library names a direction. */
export const sideDirection = (side: Side): 'left' | 'right' | 'above' | 'below' => (side === 'top' ? 'above' : side === 'bottom' ? 'below' : side);
