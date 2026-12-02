'use client';

import dynamic from 'next/dynamic';
import type { CSSProperties } from 'react';

/** The line itself, loaded in the page only: its room is the slot's, drawn with the page. */
const Line = process.env.NEXT_PUBLIC_RXN_WIRE === 'on' ? dynamic(() => import('./WireLine').then((m) => m.WireLine), { ssr: false }) : null;

/**
 * The slot's room, written out here rather than in `wire.module.css`: the door imports nothing of the feature — no style
 * sheet, no module — so a build without the wire carries none of it (`tests/door.test.mjs` reads the built CSS). The
 * line's own sheet comes with the line's chunk. Desk: a 28 px row above the chart; phone: 44 px under the thumb.
 */
const ROOM: Readonly<Record<'desk' | 'phone', CSSProperties>> = {
  desk: { position: 'relative', flex: 'none', height: 28, borderBottom: '1px solid var(--line)' },
  phone: { position: 'relative', flex: 'none', height: 44, margin: '0 8px 6px', borderRadius: 8, background: 'var(--well)', boxShadow: 'inset 0 0 0 1px var(--line)' },
};

/**
 * The market wire's slot: its room beside the chart is drawn with the page, before the line's code has loaded
 * or its first answer has come, so the chart never moves when the line appears.
 */
function WireSlot({ coin, place }: { coin: string; place: 'desk' | 'phone' }) {
  return (
    <div style={ROOM[place]} data-place={place} data-wire-slot="">
      {Line && <Line coin={coin} place={place} />}
    </div>
  );
}

/**
 * The market wire's door: the line beside the chart and its feed — only in a build that names `RXN_WIRE=on`
 * (`lib/network.ts`). The condition is written out, so in any other build it is the constant `null` and the bundler
 * drops the line, its feed, its reads and its style sheet together.
 */
export const WireLineDoor = process.env.NEXT_PUBLIC_RXN_WIRE === 'on' ? WireSlot : null;
