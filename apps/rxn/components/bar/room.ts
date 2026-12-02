'use client';

import { useLayoutEffect, type RefObject } from 'react';
import { foldFor, roomFor, type Room } from '@/lib/bar/room';

/**
 * The bar's room, measured where it is drawn (`lib/bar/room.ts`): the wallet's button takes the first step at which the
 * row's end stays inside the bar's inner edge, and a desk's links stay clear of it. Measured again when the screen's width
 * changes (the bar's own box), when what the end holds changes — the wallet's button comes, connects, the switch's words —
 * and when a font arrives; the row is laid out before it is painted, so no step is seen that does not fit.
 */
export function useBarRoom(box: RefObject<HTMLDivElement | null>): void {
  useLayoutEffect(() => {
    const bar = box.current;
    const end = bar?.querySelector<HTMLElement>('.rb-end');
    if (!bar || !end) return;
    const links = bar.querySelector<HTMLElement>('.rb-links');
    const set = (room: Room) => {
      if (room) bar.dataset.room = room;
      else delete bar.dataset.room;
    };
    const fits = (room: Room) => {
      set(room);
      const inner = bar.getBoundingClientRect().right - parseFloat(getComputedStyle(bar).paddingRight);
      // A desk's last link (More) ends before the end begins: the links shrink rather than push, so their own edge is read.
      const last = links?.lastElementChild?.getBoundingClientRect();
      return end.getBoundingClientRect().right <= inner + 0.5 && (!last || last.width === 0 || last.right <= end.getBoundingClientRect().left + 0.5);
    };
    // The bar by sections: its tiers fold into More first, measured here; the style's widths stand only until then.
    const folds = Math.max(0, ...[...bar.querySelectorAll<HTMLElement>('.rb-groups > [class*="rb-f"]')].flatMap((el) => [...el.classList].flatMap((name) => (/^rb-f(\d)$/.exec(name) ? [Number(name.slice(4))] : []))));
    const fold = (n: number | null) => (n === null ? delete bar.dataset.fold : (bar.dataset.fold = String(n)));
    const fit = () => {
      if (!links?.classList.contains('rb-groups') || folds === 0) return set(roomFor(fits));
      // A phone's row has no links: no fold is measured there, and the wallet's steps are as they were.
      if (getComputedStyle(links).display === 'none') {
        fold(null);
        return set(roomFor(fits));
      }
      const best = foldFor(folds, (n, room) => {
        fold(n);
        return fits(room);
      });
      fold(best.fold);
      set(best.room);
    };
    fit();
    // The bar's border box changes only with the screen: a step changes its gutters, not that box, so no loop.
    const resize = new ResizeObserver(fit);
    resize.observe(bar, { box: 'border-box' });
    // What the end holds: a mutation is answered before the frame is painted.
    const change = new MutationObserver(fit);
    change.observe(end, { childList: true, subtree: true, characterData: true });
    const fonts = typeof document.fonts?.addEventListener === 'function' ? document.fonts : null;
    fonts?.addEventListener('loadingdone', fit);
    return () => {
      resize.disconnect();
      change.disconnect();
      fonts?.removeEventListener('loadingdone', fit);
      set('');
      delete bar.dataset.fold;
    };
  }, [box]);
}
