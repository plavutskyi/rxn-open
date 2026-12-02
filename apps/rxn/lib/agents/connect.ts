/**
 * «Connect an agent»: where it lives and whether it is open. The flow itself is trading code
 * (`components/trading/AgentConnect.tsx`, `lib/trading/agent-connect.ts`); this is what the site's own pages ask of it.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { AGENTS } from '../docs.ts';
import { agentsOf, HL, switchOf } from '../network.ts';
import { AGENTS_PATH } from '../places.ts';

/** rxn.gg/agents/connect. */
export const CONNECT_PATH = `${AGENTS_PATH}/connect`;

/**
 * Whether a person may connect an agent here now — all of it, or the page says «soon» and /agents does not offer it:
 *
 * - a build that trades, with trading open;
 * - agents let in to open trades (`RXN_AGENTS=open` — the same switch RXN's MCP server asks before it opens anything,
 *   `app/api/trading/route.ts`): an agent connected while it is off could only close;
 * - RXN's agent package published (`AGENTS.package`): the page hands back a code its `connect` takes — without
 *   the package nobody could walk the path to its end.
 */
export function connectOpen(env: Readonly<Record<string, string | undefined>> = process.env, trading: boolean = HL.trading, pkg: string | null = AGENTS.package): boolean {
  return trading && switchOf(HL.network, env.RXN_PAUSED) === 'open' && agentsOf(env.RXN_AGENTS) && pkg !== null;
}
