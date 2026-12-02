/**
 * Mobile touch-drag bridge for `@ryntra/core`'s TradingLayer:
 *
 * `@ryntra/core`'s `TradingController.press()` ignores `pointerType === 'touch'`, forcing mobile users to step orders
 * one tick at a time via menu buttons. This capture-phase bridge lets a finger grab and smoothly drag any movable order,
 * TP/SL, draft line, or new-order leg vertically across the candles while preserving clean taps (`< 8px`) to open the
 * line's Move/Cancel menu.
 *
 * - Mouse and pen pointers pass through completely untouched.
 * - Non-movable tags (position PnL) and candle pan/pinch gestures pass through completely untouched.
 * - Triggers subtle haptic feedback (`navigator.vibrate`) on Android when drag engages and commits.
 * - A line a finger moved is never sent as it is let go: `movedByFinger` tells the terminal, which then asks
 *   the person to review the move first — one-click or not. A thumb's slip of a few pixels must not move a real stop.
 */

export const TOUCH_DRAG_PX = 8;

/** How long after a finger let a line go its move still counts as the finger's: the chart's own «sent» comes within a frame. */
export const FINGER_MS = 800;

/** A finger holds a line it is dragging, and when the last one was let go. */
let fingerHolds = false;
let fingerLetGoAt = Number.NEGATIVE_INFINITY;

/** Pure decision helper for tests: whether a move let go at `letGoAt` (or still held) is a finger's at `now`. */
export function isFingerMove(holds: boolean, letGoAt: number, now: number, within = FINGER_MS): boolean {
  return holds || (now >= letGoAt && now - letGoAt < within);
}

/** Whether the line that has just moved was moved by a finger: such a move is reviewed before it is sent. */
export function movedByFinger(now: number = Date.now()): boolean {
  return isFingerMove(fingerHolds, fingerLetGoAt, now);
}

type ActiveTouchDrag = {
  tag: HTMLElement;
  row: HTMLElement | null;
  pointerId: number;
  startY: number;
  started: boolean;
};

/** Pure decision helper for tests: whether a pointerdown target should be bridged for touch dragging. */
export function isMovableTouchTarget(pointerType: string, isPrimary: boolean, button: number): boolean {
  return pointerType === 'touch' && isPrimary && button === 0;
}

/** Pure decision helper for tests: whether vertical delta crossed the mobile drag threshold. */
export function crossedTouchDrag(startY: number, currentY: number, threshold = TOUCH_DRAG_PX): boolean {
  return Math.abs(currentY - startY) >= threshold;
}

function haptic(ms: number): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    /* Haptics unavailable or blocked by user-gesture policy. */
  }
}

export function attachTouchDrag(root: HTMLElement): () => void {
  const synthetic = new WeakSet<Event>();
  let active: ActiveTouchDrag | null = null;

  const clearActive = (vibrateDrop: boolean) => {
    if (!active) return;
    if (active.started) {
      fingerHolds = false;
      fingerLetGoAt = Date.now();
    }
    active.row?.removeAttribute('data-touch-drag');
    if (vibrateDrop && active.started) haptic(6);
    active = null;
  };

  const onDown = (event: PointerEvent) => {
    if (synthetic.has(event)) return;
    if (!isMovableTouchTarget(event.pointerType, event.isPrimary, event.button)) return;
    const target = event.target instanceof Element ? event.target : null;
    const tag = target?.closest<HTMLElement>('.ryntra-trade__tag[data-movable]') ?? null;
    if (!tag) return;

    clearActive(false);
    const row = tag.closest<HTMLElement>('.ryntra-trade__row');
    active = { tag, row, pointerId: event.pointerId, startY: event.clientY, started: false };

    // Prevent WebView long-press callout / text selection while grabbing a movable order line.
    event.preventDefault();
    event.stopPropagation();

    const proxied = new PointerEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: event.pointerId,
      pointerType: 'pen',
      button: 0,
      buttons: 1,
      clientX: event.clientX,
      clientY: event.clientY,
      screenX: event.screenX,
      screenY: event.screenY,
      isPrimary: true,
    });
    synthetic.add(proxied);
    tag.dispatchEvent(proxied);
  };

  const onMove = (event: PointerEvent) => {
    if (!active || event.pointerId !== active.pointerId) return;
    if (!active.started) {
      if (!crossedTouchDrag(active.startY, event.clientY)) {
        // Hold off TradingLayer's smaller 4px threshold so finger jitter during a tap never causes an accidental 1-tick drag.
        event.stopPropagation();
        return;
      }
      active.started = true;
      fingerHolds = true;
      active.row?.setAttribute('data-touch-drag', '1');
      haptic(10);
    }
  };

  const onUp = (event: PointerEvent) => {
    if (!active || event.pointerId !== active.pointerId) return;
    clearActive(true);
  };

  const onCancel = (event: PointerEvent) => {
    if (!active || event.pointerId !== active.pointerId) return;
    clearActive(false);
  };

  root.addEventListener('pointerdown', onDown, { capture: true });
  root.addEventListener('pointermove', onMove, { capture: true });
  root.addEventListener('pointerup', onUp, { capture: true });
  root.addEventListener('pointercancel', onCancel, { capture: true });
  root.addEventListener('lostpointercapture', onCancel, { capture: true });

  return () => {
    clearActive(false);
    root.removeEventListener('pointerdown', onDown, { capture: true });
    root.removeEventListener('pointermove', onMove, { capture: true });
    root.removeEventListener('pointerup', onUp, { capture: true });
    root.removeEventListener('pointercancel', onCancel, { capture: true });
    root.removeEventListener('lostpointercapture', onCancel, { capture: true });
  };
}
