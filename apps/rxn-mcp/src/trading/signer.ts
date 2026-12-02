/**
 * The agent's key, in the person's own environment (a local MCP server): it signs a short list of trading actions with
 * RXN's engine (`apps/rxn/engine/signing.ts` — `signAgentAction`, byte for byte the terminal's) and nothing else. The
 * key lives in this closure: it is never written, logged, returned by a tool or sent anywhere but as a signature.
 *
 * What it signs — an order (with TP/SL and the Guard), a cancel, a move of a resting order, the market's leverage. What
 * it never signs: a withdrawal, a transfer of any kind, an approval, a margin move, a TWAP, a vault, a sub-account — the
 * list below is narrower than the engine's own (`AGENT_ACTION_FIELDS`), and Hyperliquid refuses a withdrawal or a
 * transfer from an agent key in any case (they need the account's own wallet).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { AgentSignOptions, L1Action, HlSignature } from '../../../rxn/engine/signing.ts';
import type { Network } from '../hl.ts';

/** The only actions RXN's agent key signs through this server. */
export const AGENT_MCP_ACTIONS: ReadonlySet<string> = new Set(['order', 'cancel', 'cancelByCloid', 'modify', 'updateLeverage']);

export type Signer = Readonly<{
  /** The key's public address. */
  address: string;
  sign(action: L1Action, expiresAfter: number | null): Promise<Readonly<{ nonce: number; signature: HlSignature }>>;
}>;

export const KEY_PATTERN = /^0x[0-9a-fA-F]{64}$/;

/** Why this server would not sign an action — or null for one it signs. */
export function signProblem(action: unknown): string | null {
  const type = (action as { type?: unknown } | null)?.type;
  return typeof type === 'string' && AGENT_MCP_ACTIONS.has(type) ? null : `RXN's agent never signs «${String(type)}».`;
}

/**
 * A signer over the person's agent key. The engine's signing (and viem under it) loads only here: a read-only server
 * never touches it. Nonces rise with the clock and never repeat (Hyperliquid keeps the highest hundred per signer).
 * `options` — what the key signs beyond plain trading, the site's rule: an order's sub-builders only under the
 * deployment's ceiling (`RXN_SUB_BUILDER_CEILING`), written by the engine (`splitIo`); none — no `s` is ever signed.
 */
export async function createSigner(key: string, network: Network, now: () => number = Date.now, options: AgentSignOptions = {}): Promise<Signer> {
  if (!KEY_PATTERN.test(key)) throw new Error('RXN_AGENT_KEY is not a private key (0x and 64 hex characters).');
  let signing: typeof import('../../../rxn/engine/signing.ts');
  let accounts: typeof import('./crypto.ts');
  try {
    [signing, accounts] = await Promise.all([import('../../../rxn/engine/signing.ts'), import('./crypto.ts')]);
  } catch {
    throw new Error('Trading signs with RXN’s engine: install its packages once — `npm ci` in apps/rxn/engine and in apps/rxn-mcp.');
  }
  const hex = key as `0x${string}`;
  const address = accounts.privateKeyToAccount(hex).address.toLowerCase();
  const chain = network === 'mainnet' ? 'Mainnet' : 'Testnet';
  let last = 0;
  return {
    address,
    async sign(action, expiresAfter) {
      const problem = signProblem(action);
      if (problem) throw new Error(problem);
      const nonce = Math.max(now(), last + 1);
      last = nonce;
      return { nonce, signature: await signing.signAgentAction(hex, action, nonce, chain, expiresAfter, options) };
    },
  };
}
