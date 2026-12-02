'use client';

import dynamic from 'next/dynamic';
import { lazy } from 'react';
import type { PredictionsSite } from './Site';

/**
 * The one door to the Predictions tab. Its condition is written out, not imported: `next.config.ts` always
 * defines the variable («off», «read» or «trade», from `RXN_PREDICTIONS` — `lib/network.ts` `predictionsOf`), so in a
 * build that keeps the tab «soon» it is the constant `false` and the bundler drops the tab with its chunks. The ticket
 * of an outcome market is trading code: it has its own door beside the others (`components/trading/door.tsx`).
 *
 * Nothing outside `components/predictions/` imports the tab but through here (`tests/predictions.test.mjs`).
 */

/** The section on a desk and the phone's page: the events by class, each event's chance, chart, book and ticket. */
export const PredictionsDoor = process.env.NEXT_PUBLIC_RXN_PREDICTIONS === 'read' || process.env.NEXT_PUBLIC_RXN_PREDICTIONS === 'trade' ? dynamic(() => import('./Predictions'), { ssr: false }) : null;

/**
 * The section's own page, rxn.gg/predictions: drawn by the server from the first screen it read, then the
 * browser's. The same condition as the tab's: a build that keeps the tab «soon» has no such page. React's own `lazy`,
 * in the page's `Suspense`: the server draws it whole, and the browser asks for its chunk as it takes the page over —
 * no preload written without the page's nonce, which its policy would refuse. A plain component stands at the door: the
 * server's page names it, and a name the server hands over must not be lazy itself.
 */
const Site = process.env.NEXT_PUBLIC_RXN_PREDICTIONS === 'read' || process.env.NEXT_PUBLIC_RXN_PREDICTIONS === 'trade' ? lazy(() => import('./Site').then((m) => ({ default: m.PredictionsSite }))) : null;

export const PredictionsSiteDoor = Site ? (props: Parameters<typeof PredictionsSite>[0]) => <Site {...props} /> : null;
