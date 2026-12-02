import dynamic from 'next/dynamic';

/**
 * The radar's watch on the terminal: where the build has the radar (`NEXT_PUBLIC_RXN_RADAR=on`) and the
 * Predictions tab, a gap over the person's line is said while RXN is open, on whichever page of the terminal. Anything
 * else — and no code of it is loaded.
 */
export const RadarWatchDoor =
  process.env.NEXT_PUBLIC_RXN_RADAR === 'on' && (process.env.NEXT_PUBLIC_RXN_PREDICTIONS === 'read' || process.env.NEXT_PUBLIC_RXN_PREDICTIONS === 'trade') ? dynamic(() => import('./RadarWatch').then((m) => m.RadarWatch), { ssr: false }) : null;
