'use client';

import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { flushSync } from 'react-dom';
import { begins, DRAG_START_PX, GLIDE_EASE, GLIDE_MS, settle, velocityOf, type PanelSize, type Sample } from './panel';

/** A drag of the panel's handle, from the finger's coming down: it follows the finger (`on`) once it moved far enough. */
type Drag = { id: number; x: number; y: number; from: PanelSize; on: boolean; start: number; grab: number; at: number; samples: Sample[] };

/** How many of the finger's last moves are kept for its speed. */
const SAMPLES_KEPT = 8;

/** How long after a drag the click the browser may make of it is still the drag's. */
const CLICK_WAIT_MS = 400;

/**
 * Moves the phone's lower panel between its two sizes. The sizes, and where a drag settles, are `panel.ts`'s.
 *
 * The panel is a sheet inside its room (`lower`). At rest the room is a few rows under the chart. Raised, the room
 * reaches up over the chart's room (`upper`) by a negative margin of that room's own height (`--panel-lift`, kept
 * here), so the chart keeps its size and its place under the sheet: the move never draws the chart again, only the
 * sheet's `transform` runs. Going up, the room is raised first and the sheet slides in from its rest; going down, the
 * sheet slides to its rest first and the room follows — either way the chart is in sight beside the moving sheet.
 * Once the sheet stands raised, what it covers is out of sight and out of reach (`data-covered`, `inert`) — never while
 * the room is at rest.
 *
 * `want` is the size the page asks for; `laid` — the room as it is laid out now — trails it while the sheet slides
 * down. A drag that settles on the other size says so through `onWant`; where the page does not take it (a sheet
 * standing in the room), the panel goes back to what the page wants. One finger moves the panel: a second one, a mouse
 * whose button came up elsewhere and a pointer the browser took away never leave it half-way.
 */
export function usePanel({ want, onWant, locked }: { want: PanelSize; onWant: (size: PanelSize) => void; locked: boolean }) {
  const upper = useRef<HTMLDivElement>(null);
  const lower = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  /** The handle the panel is pulled by: its tabs and the grip. */
  const bar = useRef<HTMLDivElement>(null);
  const [laid, setLaid] = useState<PanelSize>(want);
  const laidNow = useRef<PanelSize>(want);
  /** Where the sheet stands or is heading. */
  const aim = useRef<PanelSize>(want);
  /** Each move's number: a later move makes an earlier one's end nothing. */
  const run = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The sheet's place as the room is next raised, px under its raised place; null — the room is not being raised. */
  const enter = useRef<number | null>(null);
  const drag = useRef<Drag | null>(null);
  /** A drag just ended on the handle: the click the browser makes of it is not a tap on a tab. */
  const swallow = useRef(false);
  const swallowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Counts the drags let go: the page's answer to each is read against where the sheet went. */
  const [settled, setSettled] = useState(0);
  const asked = useRef(onWant);
  asked.current = onWant;
  const wanted = useRef(want);
  wanted.current = want;

  /** How far the raised panel stands over its rest: the height of the chart's room. */
  const lift = () => upper.current?.offsetHeight ?? 0;
  const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** The sheet `px` under its raised place: at once, or gliding there. */
  const place = (px: number, glide: boolean) => {
    const el = sheet.current;
    if (!el) return;
    el.style.transition = glide ? `transform ${GLIDE_MS}ms ${GLIDE_EASE}` : 'none';
    el.style.transform = `translate3d(0, ${Math.max(0, px)}px, 0)`;
  };
  /** The sheet stands in its room as the room is laid out: nothing of a move left on it. */
  const rest = () => {
    const el = sheet.current;
    if (!el) return;
    el.style.transition = '';
    el.style.transform = '';
  };
  /** Where a moving sheet is at this moment, px under its raised place. */
  const placeNow = () => {
    const el = sheet.current;
    if (!el) return 0;
    const transform = getComputedStyle(el).transform;
    return transform && transform !== 'none' ? new DOMMatrixReadOnly(transform).m42 : 0;
  };
  /** What a raised sheet covers — the chart and the line over it — is out of sight and out of reach, and back with the first move down. */
  const cover = (on: boolean) => {
    const el = upper.current;
    if (!el) return;
    el.toggleAttribute('data-covered', on);
    el.inert = on;
  };
  /** Runs `done` when the glide just started has ended, unless another move began meanwhile. */
  const after = (done: () => void) => {
    const mine = ++run.current;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      if (run.current === mine) done();
    }, GLIDE_MS + 40);
  };
  const stop = () => {
    run.current += 1;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  };
  /** The sheet stands raised. Only a raised room covers the chart: one already back at rest never does. */
  const raised = () => {
    rest();
    if (laidNow.current === 'full') cover(true);
  };
  /** Lets go of the drag in hand without settling it: what follows says where the sheet goes. True when there was one. */
  const drop = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.on) return false;
    lower.current?.removeAttribute('data-dragging');
    return true;
  };

  /**
   * Moves the sheet to a size from wherever it stands now — at rest, raised, half-way on a glide or where a finger let
   * it go: the room first on the way up, the sheet first on the way down.
   */
  const go = (to: PanelSize) => {
    aim.current = to;
    stop();
    if (to === 'full') {
      if (laidNow.current === 'full') {
        place(placeNow(), false);
        // The sheet is drawn where it is before it moves: without this the browser would start it where it ends.
        sheet.current?.getBoundingClientRect();
        place(0, !still());
        after(raised);
        return;
      }
      enter.current = still() ? 0 : lift();
      setLaid('full');
      return;
    }
    if (laidNow.current === 'rest') {
      rest();
      cover(false);
      return;
    }
    cover(false);
    if (still()) {
      setLaid('rest');
      return;
    }
    place(placeNow(), false);
    sheet.current?.getBoundingClientRect();
    place(lift(), true);
    after(() => setLaid('rest'));
  };

  /** The chart's room, measured: how far the raised panel reaches up. */
  useLayoutEffect(() => {
    const up = upper.current;
    const low = lower.current;
    if (!up || !low || typeof ResizeObserver !== 'function') return;
    const measure = () => low.style.setProperty('--panel-lift', `${up.offsetHeight}px`);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(up);
    return () => watch.disconnect();
  }, []);

  /**
   * While the panel follows a finger the move is the panel's alone, taken from the browser — which would read a fling
   * into a quick move's end and keep the next tap to itself for a moment: a tab tapped right after the panel was
   * flicked up would not be picked. Only a drag's moves: a move along the tabs stays the browser's, and theirs to scroll.
   */
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const own = (event: TouchEvent) => {
      if (drag.current?.on && event.cancelable) event.preventDefault();
    };
    el.addEventListener('touchmove', own, { passive: false });
    return () => el.removeEventListener('touchmove', own);
  }, []);

  /** The room just laid out anew: raised — the sheet comes in from its rest (or stays under the finger that raised it); at rest — it stands in it, the chart in sight. */
  useLayoutEffect(() => {
    laidNow.current = laid;
    if (laid === 'rest') {
      rest();
      cover(false);
      return;
    }
    const from = enter.current;
    enter.current = null;
    if (from === null) return;
    if (from <= 0) return raised();
    place(from, false);
    sheet.current?.getBoundingClientRect();
    if (drag.current?.on) return;
    place(0, true);
    after(raised);
  }, [laid]);

  /**
   * The page asks for another size — a tab that opens raised, the grip, Back — or did not take the one a drag settled
   * on: the sheet goes where the page wants, out of a finger's hold if one has it.
   */
  useEffect(() => {
    if (want === aim.current) return;
    drop();
    go(want);
  }, [want, settled]);

  /** A sheet came to stand in the room while a finger held the panel: the panel is let go, and goes to what the page wants. */
  useEffect(() => {
    if (locked && drop()) go(wanted.current);
  }, [locked]);

  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
      if (swallowTimer.current !== null) clearTimeout(swallowTimer.current);
    },
    [],
  );

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    // One finger moves the panel: a second one while it is held changes nothing.
    if (locked || !event.isPrimary || drag.current?.on || (event.pointerType === 'mouse' && event.button !== 0)) return;
    swallow.current = false;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, from: aim.current, on: false, start: 0, grab: 0, at: 0, samples: [] };
  };

  const end = (event: ReactPointerEvent<HTMLElement>, cancelled: boolean) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    if (!d.on) return;
    lower.current?.removeAttribute('data-dragging');
    // The click the browser may still make of a move is the move's; one that never comes must not take the next key's.
    swallow.current = true;
    if (swallowTimer.current !== null) clearTimeout(swallowTimer.current);
    swallowTimer.current = setTimeout(() => {
      swallowTimer.current = null;
      swallow.current = false;
    }, CLICK_WAIT_MS);
    const all = lift();
    const to = cancelled ? d.from : settle({ from: d.from, lift: all, up: all - d.at, velocity: velocityOf(d.samples, event.timeStamp) });
    go(to);
    if (to !== wanted.current) asked.current(to);
    // The page's answer is read once it has drawn: a size it did not take is given back.
    setSettled((n) => n + 1);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    // A mouse or a pen with nothing pressed any more — its button came up outside the handle: there is nothing to follow.
    // A finger is not asked: it moves only while it touches, whatever a browser writes in `buttons` for it.
    if (event.pointerType !== 'touch' && event.buttons === 0) {
      if (d.on) end(event, true);
      else drag.current = null;
      return;
    }
    if (!d.on) {
      const dy = event.clientY - d.y;
      // Along the tabs, not far yet, or the way the panel cannot go: the tabs' own scroll, or a tap.
      if (!begins({ from: d.from, dx: event.clientX - d.x, dy })) return;
      d.on = true;
      // The panel follows from where the finger crossed the threshold: all of the move past it counts.
      d.grab = d.y + Math.sign(dy) * DRAG_START_PX;
      stop();
      try {
        event.currentTarget.setPointerCapture(d.id);
      } catch {
        /* The pointer is already gone: the drag ends with its `pointerup`. */
      }
      if (laidNow.current === 'rest') {
        // The room is raised under the finger, in this very frame, and the sheet stays where the finger holds it.
        d.start = lift();
        enter.current = d.start;
        flushSync(() => setLaid('full'));
      } else {
        d.start = placeNow();
        place(d.start, false);
      }
      cover(false);
      lower.current?.setAttribute('data-dragging', '');
    }
    d.at = Math.min(lift(), Math.max(0, d.start + (event.clientY - d.grab)));
    place(d.at, false);
    d.samples.push({ y: event.clientY, t: event.timeStamp });
    if (d.samples.length > SAMPLES_KEPT) d.samples.shift();
  };

  /** The click a drag ends in is the drag's, not a tap on the tab under the finger; a key's click is always its own. */
  const onClickCapture = (event: ReactMouseEvent<HTMLElement>) => {
    if (!swallow.current) return;
    swallow.current = false;
    if (event.detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
  };

  return {
    upper,
    lower,
    sheet,
    laid,
    handle: {
      ref: bar,
      onPointerDown,
      onPointerMove,
      onPointerUp: (event: ReactPointerEvent<HTMLElement>) => end(event, false),
      onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => end(event, true),
      // The browser took the pointer away from the handle without a word (a system gesture): as a cancel. Only the
      // handle's own loss: the tab under the finger loses the pointer too — to the handle, as the drag begins.
      onLostPointerCapture: (event: ReactPointerEvent<HTMLElement>) => {
        if (event.target === event.currentTarget) end(event, true);
      },
      onClickCapture,
    },
  };
}
