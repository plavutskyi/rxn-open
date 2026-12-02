/**
 * rxn.gg/apps: Windows and Seeker while they are built — their state read from the feature registry
 * (`lib/docs/features.ts`), as the product map and the roadmap read it. A module of its own, apart from `apps.ts`, which
 * browser code imports (`components/WayBack.tsx`): only the server-built apps page carries the registry. Pure. Relative
 * imports only.
 */

import type { Ship } from './apps.ts';
import { FEATURES, stateOf, type FeatureState } from './docs/features.ts';

/** An app that is built apart from the site and not out yet: its card, and the state the product map gives it. */
export type Building = Readonly<{ id: 'desktop' | 'android'; title: string; state: FeatureState }>;

/** The features of the product map each app stands for (`lib/docs/features.ts`). */
const FEATURE_OF: Readonly<Record<Building['id'], string>> = { desktop: 'desktop', android: 'android' };

/**
 * Windows and Seeker when the deployment names no direct download URL for them: a card each, with the state
 * the product map gives the app — live (e.g. in Solana dApp Store), being built, early access, or Demo; an app held as
 * only planned has no card, and one with an address is a download button (`shipsOf`) instead.
 */
export function buildingOf(ships: readonly Ship[], flags: Readonly<Record<string, boolean>> = {}): readonly Building[] {
  const all: readonly Omit<Building, 'state'>[] = [
    { id: 'desktop', title: 'Windows' },
    { id: 'android', title: 'Seeker · Android' },
  ];
  return all.flatMap((app) => {
    if (ships.some((ship) => ship.id === app.id)) return [];
    const feature = FEATURES.find((f) => f.id === FEATURE_OF[app.id]);
    const state = feature ? stateOf(feature, flags) : null;
    return state === 'live' || state === 'building' || state === 'early' || state === 'practice' ? [{ ...app, state }] : [];
  });
}
