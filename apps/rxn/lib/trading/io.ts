/**
 * Where the trade tools run on the page: the RXN key in this browser signs (`key.ts` — main window only, one lock, one
 * counter), Hyperliquid on the build's network answers (`venue.ts`), this machine keeps the time. The tools themselves
 * know none of it (`tools/tools.ts`): a proof gives a test key, `node --test` a made-up venue, the MCP server a server.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { EngineIo } from '../../engine/intent.ts';
import { SUB_BUILDER_CEILING } from '../network.ts';
import { signTradingAction, type KeyHome, type StoredAgent } from './key.ts';
import { noteShares } from './shares-words.ts';
import { splitIo } from './sub-builders.ts';
import { postExchange, priorityOffOnPage, tradeInfo } from './venue.ts';

export function venueIo(agent: StoredAgent, home?: KeyHome): EngineIo {
  const io: EngineIo = {
    user: agent.owner,
    /* The key signs an order's sub-builders only under the build's ceiling: a build that sets none signs no list. */
    sign: (action, expiresAfter) => signTradingAction(agent, action, home, expiresAfter, { subBuilderCeiling: SUB_BUILDER_CEILING }),
    /* A throw is silence to the engine: it asks for the order by its id and never sends the action again. */
    post: (body) => postExchange(body),
    /* The trade tools' reads — an order's, a close's, the Guard's, «Panic»'s: the reserve past the reader's ceiling is theirs. */
    info: (body) => tradeInfo(body),
    now: () => Date.now(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    /* An action of any engine on this page that takes the priority off, still on its way. */
    priorityHeld: () => priorityOffOnPage(),
  };
  /* Sub-builders: only a build that names `RXN_SUB_BUILDERS` wraps the signer; any other signs as it always has.
     The condition is written out in place, as `next.config.ts` writes it (`buildEnv`), so a build without it carries no
     code of the wrapper at all. What the signer did not do as asked — ways out sent whole, entries held beside them — goes
     to the page's journal (`noteShares`), where the page reads it to say so in its language. */
  return process.env.NEXT_PUBLIC_RXN_SUB_BUILDERS === 'on' ? splitIo(io, { ceiling: SUB_BUILDER_CEILING, note: noteShares }) : io;
}
