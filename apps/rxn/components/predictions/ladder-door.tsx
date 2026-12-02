import dynamic from 'next/dynamic';

/**
 * The ladder bot's board behind its own flag, `NEXT_PUBLIC_RXN_PREDICTIONS_BOTS` (`lib/network.ts`
 * `predictionsBotsOf`, written out by `next.config.ts`): «on» — the Predictions tab has one more board, Ladder bot
 * (`Ladder.tsx`), Demo only; anything else — unset, a typo — and the tab has the boards it had, with no code of the bot
 * loaded. Off wherever a deployment does not name it. Paper orders on the live book: no wallet, no key, no order.
 */
export const BOTS = process.env.NEXT_PUBLIC_RXN_PREDICTIONS_BOTS === 'on';

/* The condition is written out here, not read from `BOTS`: only so does the bundler drop the board's chunk from a build without it. */
export const LadderDoor = process.env.NEXT_PUBLIC_RXN_PREDICTIONS_BOTS === 'on' ? dynamic(() => import('./Ladder').then((m) => m.Ladder), { ssr: false }) : null;

