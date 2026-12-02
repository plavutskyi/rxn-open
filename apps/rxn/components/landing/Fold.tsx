'use client';

import h from './home.module.css';

/**
 * A long section on a phone: its heading and first lines show, the rest waits behind this button. The server marks
 * the section `data-fold` and its rest `.part` (`home.module.css`), so the fold closes with no script and the page loads
 * no shorter on a computer; the button opens it — and, opened, goes. On a computer it never shows.
 */
export function FoldButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      className={`${h.btn} ${h['btn-g']} ${h.foldBtn}`}
      aria-expanded="false"
      onClick={(event) => {
        const section = event.currentTarget.closest('section');
        if (!section) return;
        section.removeAttribute('data-fold');
        // What it opened takes the focus the button had — its first link, or the part itself where it has none (Weekend's
        // hours and moments): the button goes with the fold, and a focus left on it would fall to the page's start.
        const part = section.querySelector<HTMLElement>(`.${h.part}`);
        const first = part?.querySelector<HTMLElement>('a[href], button, [tabindex]');
        if (part && !first) part.tabIndex = -1;
        (first ?? part)?.focus({ preventScroll: true });
      }}
    >
      {label}
    </button>
  );
}
