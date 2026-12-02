'use client';

import { PilotDoor } from '../trading/door';

/** The autopilot itself, through the one door to trading code: a build without `RXN_PILOT` carries none of it. */
export function PilotBody() {
  return PilotDoor ? <PilotDoor /> : null;
}
