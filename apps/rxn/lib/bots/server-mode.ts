/**
 * How the bots' pages stand toward RXN's server, read on the server per request — the same switch the server's
 * routes read (`lib/bots-server/switch.ts`, which imports nothing) and the deployment's trading switch above it, as the
 * server itself reads it (`lib/bots-server/pass.ts` `botsOn`):
 *
 * - `on` — a build that trades, `RXN_BOTS_SERVER=on` with its secret and store, and trading open: the new grid offers
 *   «24/7 on RXN» (to the accounts of the beta — `GET /api/bots` says which) and the bots page lists the server's bots;
 * - `out` — the server holds keys but is switched off (its switch, or `RXN_PAUSED`): its bots stay listed with their
 *   ways out only — pause, stop, turn off — which the server answers whatever its switch says;
 * - `off` — nothing of it: the pages as they were, not one request to the server.
 *
 * Server only (it reads the deployment's variables). Relative imports only: `node --test` imports this module directly.
 */

import { botsServerHolds, botsServerOpen } from '../bots-server/switch.ts';
import { NETWORK, switchOf, TRADING } from '../network.ts';
import type { ServerMode } from './server.ts';

type Env = Readonly<Record<string, string | undefined>>;

export function serverModeOf(env: Env, trades: boolean = TRADING): ServerMode {
  if (!trades) return 'off';
  if (switchOf(NETWORK, env.RXN_PAUSED) === 'open' && botsServerOpen(env)) return 'on';
  return botsServerHolds(env) ? 'out' : 'off';
}
