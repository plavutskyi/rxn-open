'use client';

import dynamic from 'next/dynamic';
import type { StartProblem } from '@/lib/algos/store';
import type { TwapRequest } from '@/lib/trading/tools/types';

/**
 * RXN's own TWAP and trailing stop on the ticket, behind their flag (`RXN_OWN_ALGOS`, `lib/network.ts`): with it off each
 * door is null and none of their code is in the build — the ticket's TWAP and trailing stop are the exchange's own, as
 * they were. Only in a build that trades: the flag is never on without the trading code. Demo reaches its own part
 * through the trading door (`components/trading/door.tsx`, `PracticeTwapDoor`). The condition is written out at each door:
 * a constant the bundler cannot see through would leave each chunk in the build, never loaded but shipped.
 */

/** Under the TWAP's duration: who runs it, and with RXN its parts and limits. */
export const TwapWhereDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_OWN_ALGOS === 'on' ? dynamic(() => import('./TwapWhere').then((m) => m.TwapWhere), { ssr: false }) : null;
/** Above the trailing stop's form: who runs it. */
export const TrailWhereDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_OWN_ALGOS === 'on' ? dynamic(() => import('./LiveAlgos').then((m) => m.TrailWhere), { ssr: false }) : null;
/** The trailing stop's line and button with RXN. */
export const TrailHonestDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_OWN_ALGOS === 'on' ? dynamic(() => import('./LiveAlgos').then((m) => m.TrailHonest), { ssr: false }) : null;
export const TrailSendDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_OWN_ALGOS === 'on' ? dynamic(() => import('./LiveAlgos').then((m) => m.TrailSend), { ssr: false }) : null;
/** This tab's runs of every market, with their progress. */
export const LiveRunsDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_OWN_ALGOS === 'on' ? dynamic(() => import('./LiveAlgos').then((m) => m.LiveRuns), { ssr: false }) : null;

/** The ticket's TWAP, run by RXN in this tab: null — the flag is off and the exchange runs it. Resolves to why it did not start, or null. */
export const startOwnTwap: ((request: TwapRequest, market: Readonly<{ coin: string; szDecimals: number; maxLeverage: number }>) => Promise<StartProblem | null>) | null =
  process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_OWN_ALGOS === 'on'
  ? (request, market) => import('@/lib/algos/start').then((m) => m.startLiveTwap(request, market))
  : null;
