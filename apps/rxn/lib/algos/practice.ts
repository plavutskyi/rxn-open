/**
 * Demo's door for RXN's own TWAP, registered when Demo's ticket shows it: the paper account's port, the market's book
 * held while a run trades there, and a reset of the demo account ending what runs on it — nothing of a run goes on a
 * fresh account.
 */

import { onReset } from '../practice/engine.ts';
import { practicePort } from './practice-port.ts';
import { loadOwnAlgos, registerPort, useOwnAlgos } from './store.ts';
import { holdTop } from './tops.ts';

let registered = false;

export function registerPracticeAlgos(): void {
  if (registered || typeof window === 'undefined') return;
  registered = true;
  registerPort(practicePort, holdTop);
  onReset(() => useOwnAlgos.getState().stopAll('practice', 'RESET'));
  loadOwnAlgos();
}
