/**
 * The engine a bot signs through (`lib/pilot/store.ts`: runs of the autopilot, its grid and copy runs): every signature
 * held to the autopilot's gate at its moment (`gatedSign`), and — only where the build names Hyperliquid's own rules
 * (`RXN_VENUE_RULES`) — every order held to them first (`engine/venue-order.ts`): a way out on a dex closed to
 * the account goes reduce-only, an order that only opens there is refused before the gate is asked. Without them the
 * engine is the one it always was.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { IntentEngine, type EngineIo } from '../../engine/intent.ts';
import { gatedSign, type PilotGate } from '../../engine/pilot-sign.ts';
import type { L1Action } from '../../engine/signing.ts';
import { venueGate } from '../../engine/venue-order.ts';

/**
 * `gateInfo` — the reader the rules read through: the page gives one that never draws on the reserve kept for the way out
 * (`hlFetchTick`); not given, the engine's own `io.info`. The rules read nothing for what only reduces.
 */
export function botEngine(io: EngineIo, gate: (action: L1Action) => PilotGate | null, venueRules: boolean, gateInfo?: (body: unknown, signal?: AbortSignal) => Promise<unknown>): IntentEngine {
  const gated = { ...io, sign: gatedSign(io.sign, gate) };
  return venueRules ? new IntentEngine(gated, { venue: venueGate({ user: io.user, info: gateInfo ?? ((body) => io.info(body)), now: () => io.now() }) }) : new IntentEngine(gated);
}
