'use client';

import { useEffect } from 'react';
import { useLadder } from '@/lib/predictions/ladder-run';

/**
 * Keeps a Demo run of the ladder bot moving while the Trade page is open, whichever section or board is in sight: the
 * run is read from this browser as the page opens, and its loop starts if a run is on (`ladder-run.ts`). Draws nothing.
 * Loaded only behind the bot's flag (`ladder-keep-door.tsx`).
 */
export function LadderKeep() {
  useEffect(() => useLadder.getState().load(), []);
  return null;
}
