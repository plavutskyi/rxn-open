import dynamic from 'next/dynamic';

/**
 * The event breakdown cards behind their own flag, `NEXT_PUBLIC_RXN_PREDICT_BRIEF` (`lib/network.ts` `predictBriefOn`,
 * written out by `next.config.ts`): «on» — every Hyperliquid event page shows its four plain-English breakdown cards
 * (`brief/EventBrief.tsx`); anything else drops its chunk from the build.
 */
export const BRIEF = process.env.NEXT_PUBLIC_RXN_PREDICT_BRIEF === 'on';

/* The condition is written out in place, not read from `BRIEF`, so the bundler drops the chunk when off. */
export const BriefDoor =
  process.env.NEXT_PUBLIC_RXN_PREDICT_BRIEF === 'on'
    ? dynamic(() => import('./brief/EventBrief').then((m) => m.EventBrief), { ssr: false })
    : null;
