/**
 * Where the agents' arena lives: inside the agent market, as «Connect an agent» does — the top of the site does
 * not grow. Its address is one no agent is published at (`listing.ts` `SITE_PAGES_UNDER_AGENTS`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { AGENTS_PATH } from '../places.ts';

/** rxn.gg/agents/arena. */
export const ARENA_PATH = `${AGENTS_PATH}/arena`;
