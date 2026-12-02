'use client';

import { BridgeDoor } from '../trading/door';

/** The form itself, through the one door to trading code: a build without the page carries none of it. */
export function BridgeBody() {
  return BridgeDoor ? <BridgeDoor /> : null;
}
