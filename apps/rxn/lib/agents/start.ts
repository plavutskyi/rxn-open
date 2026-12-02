/**
 * How a run starts: the existing agent flow, filled in with the agent's limits and the person's
 * budget — the mandate the person's wallet signs on their own machine, then RXN's MCP with the agent's number, so every
 * order it opens carries the agent's tag (`tag.ts`) and its strategy comes with it. The key stays on the person's
 * machine, in the file the package's `connect` makes (`~/.rxn/agent-key`); it cannot withdraw. A command names that file:
 * the key itself never goes into an app's config.
 *
 * Every command runs RXN's agent package from npm (`AGENTS.package`, `lib/docs.ts`). Until the operator publishes it there is
 * no command to give: the page says so instead (`run.packageSoon`) — never a path into a repository nobody
 * outside can open.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { Listing } from './listing.ts';

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export type Start = Readonly<{ mandate: string; connect: string }>;

/** How a published package is run: npm's own runner, no install step. */
const run = (pkg: string) => `npx -y ${pkg}`;

/**
 * A research-only agent needs no key, no mandate and no run: RXN's MCP read only, and the strategy handed to
 * the person's AI with the words to place no orders (`run.researchSay`).
 */
export const readOnlyConnectOf = (pkg: string): string => `claude mcp add rxn --scope user -- ${run(pkg)} --read-only`;

/** The two commands, for an account and (when the person gave it) their agent key's address. */
export function startOf(listing: Pick<Listing, 'id' | 'markets' | 'maxLeverage'>, start: Readonly<{ account: string; agentKey?: string | null; lossUsd: number; days: number }>, pkg: string): Start {
  const agent = start.agentKey && ADDRESS.test(start.agentKey) ? start.agentKey : '0xYOUR_AGENT_KEY_ADDRESS';
  const markets = listing.markets === '*' ? "'*'" : listing.markets.join(',');
  return {
    mandate: `${run(pkg)} mandate --account ${start.account} --agent ${agent} --max-loss ${start.lossUsd} --max-leverage ${listing.maxLeverage} --markets ${markets} --days ${start.days} --sign --out rxn-mandate.json`,
    connect: `claude mcp add rxn -e RXN_MCP_TRADING=1 -e RXN_AGENT_KEY_FILE=$HOME/.rxn/agent-key -e RXN_MANDATE=$PWD/rxn-mandate.json -e RXN_MCP_AGENT=${listing.id} -- ${run(pkg)}`,
  };
}
