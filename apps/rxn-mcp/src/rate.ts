/**
 * A pace — at most so many takes for one key in any rolling minute — RXN's one copy, shared with the hosted server at
 * rxn.gg/mcp: `apps/rxn/lib/mcp/rate.ts`.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export * from '../../rxn/lib/mcp/rate.ts';
