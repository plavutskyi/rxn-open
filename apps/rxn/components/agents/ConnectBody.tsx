'use client';

import { AgentConnectDoor } from '../trading/door';

/** The flow itself, through the one door to trading code: a build that does not trade carries none of it. */
export function ConnectBody({ pkg }: { pkg: string | null }) {
  return AgentConnectDoor ? <AgentConnectDoor pkg={pkg} /> : null;
}
