import dynamic from 'next/dynamic';

/**
 * The odds radar behind its own flag, `NEXT_PUBLIC_RXN_RADAR`: «on» — the Predictions tab has a third board,
 * Radar (`Radar.tsx`), and a watch can tell of a gap (`components/pwa/radar-watch-door.tsx`); anything else — unset, a
 * typo — and the tab has its two boards, with no code of the radar loaded. Off wherever a deployment does not name it,
 * until it is switched on. It only reads: no wallet, no key, no order.
 */
export const RADAR = process.env.NEXT_PUBLIC_RXN_RADAR === 'on';

export const RadarDoor = RADAR ? dynamic(() => import('./Radar').then((m) => m.Radar), { ssr: false }) : null;
