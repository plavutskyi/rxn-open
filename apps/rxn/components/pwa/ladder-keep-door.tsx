import dynamic from 'next/dynamic';

/**
 * The ladder bot's Demo run on the terminal (`NEXT_PUBLIC_RXN_PREDICTIONS_BOTS`, `lib/network.ts` `predictionsBotsOf`):
 * where the build has the bot's board, a run that is on moves while RXN's Trade page is open, on whichever page of the
 * terminal — not only once its board is opened. Anything else — and no code of it is loaded. Paper orders on the live
 * book: no wallet, no key, no order.
 */
export const LadderKeepDoor = process.env.NEXT_PUBLIC_RXN_PREDICTIONS_BOTS === 'on' ? dynamic(() => import('./LadderKeep').then((m) => m.LadderKeep), { ssr: false }) : null;
