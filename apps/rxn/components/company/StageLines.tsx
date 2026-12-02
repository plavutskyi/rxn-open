'use client';

import { useState } from 'react';
import s from './company.module.css';

/** How many lines a stage shows on a phone before «Show all». */
export const STAGE_SHOWN = 3;
/** How many lines a stage shows on a wider screen before «Show all»: a column reads at a glance there too. */
export const STAGE_SHOWN_WIDE = 6;

/**
 * A stage's lines on rxn.gg/roadmap. On a phone the three stages would be one list of thirty-odd lines, so
 * each shows its first lines under its heading and the rest one tap away; on a wider screen a column shows a few more
 * before its own «Show all» — every line is in the page all the same (`company.module.css`, `.stage ul:not([data-open])`). Beside a line, the
 * registry's word for a feature that already works for some (`marks`), the one /docs and /status say; under
 * it, one plain line of why it stands there, where another switch took its feature's place (`whys`).
 */
export function StageLines({ id, lines, marks = [], whys = [], all, less }: { id: string; lines: readonly string[]; marks?: readonly (string | null)[]; whys?: readonly (string | null)[]; all: string; less: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ul id={id} data-open={open ? '' : undefined}>
        {lines.map((line, i) => (
          <li key={line} data-rest={i >= STAGE_SHOWN ? '' : undefined} data-far={i >= STAGE_SHOWN_WIDE ? '' : undefined}>
            {line}
            {marks[i] ? <span className={s.mark}>{marks[i]}</span> : null}
            {whys[i] ? <small className={s.why}>{whys[i]}</small> : null}
          </li>
        ))}
      </ul>
      {lines.length > STAGE_SHOWN && (
        <button type="button" className={s.stageMore} data-wide={lines.length > STAGE_SHOWN_WIDE ? '' : undefined} aria-expanded={open} aria-controls={id} onClick={() => setOpen((was) => !was)}>
          {open ? less : all}
        </button>
      )}
    </>
  );
}
