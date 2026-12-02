import dynamic from 'next/dynamic';

/**
 * The prediction screener board behind its own flag, `NEXT_PUBLIC_RXN_PREDICT_SCREENER` (`lib/network.ts`
 * `predictScreenerOn`, written out by `next.config.ts`): «on» — the Predictions page includes the Screener board
 * (`screener/PredictScreener.tsx`), embedded cleanly under the boards row; anything else drops its chunk from the build.
 */
export const SCREENER = process.env.NEXT_PUBLIC_RXN_PREDICT_SCREENER === 'on';

/* The condition is written out in place, not read from `SCREENER`, so the bundler drops the chunk when off. */
export const ScreenerDoor =
  process.env.NEXT_PUBLIC_RXN_PREDICT_SCREENER === 'on'
    ? dynamic(() => import('./screener/PredictScreener').then((m) => m.PredictScreener), { ssr: false })
    : null;
