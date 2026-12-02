/**
 * Relay's Solana step made safe to sign, on the server before the page sees it: Relay's instructions
 * compiled into one unsigned transaction with its lookup tables as the chain has them and a fresh blockhash, plus the slot
 * that blockhash was read at (the wallet gets it as `minContextSlot`). The Solana dApp Store asks that a wallet is never
 * prompted for a transaction expected to fail, so before it goes out:
 *
 * - SOL sent is checked against the wallet's balance less the network's fee and a reserve (`solana-node.ts` `readRoom`);
 * - the very bytes the wallet would see are simulated on the node (signatures not checked: none is there yet), on a node
 *   that has seen the blockhash's slot.
 *
 * A node a slot behind, or one that does not know the blockhash yet, gets the whole step once more before the page hears
 * «stale». Only why a step was kept back reaches the page (`StepRefused`), never the bytes.
 *
 * Server only (`Buffer`). Relative imports only: `node --test` imports this module directly.
 */

import { BEHIND_SLOT, blockhashOf, NodeError, readRoom, simulationOf, type Node } from './solana-node.ts';
import { compileV0, lookupAddresses, type SolanaInstruction } from './solana-tx.ts';

/** Why a Solana step is kept from the wallet: it cannot pay, the blockhash went stale, or the node says it would fail. */
export type StepRefusal = 'balance' | 'stale' | 'other';

export class StepRefused extends Error {
  readonly problem: StepRefusal;
  constructor(problem: StepRefusal) {
    super(`solana step: ${problem}`);
    this.problem = problem;
  }
}

export type SolanaStepInput = Readonly<{
  /** The wallet that signs and pays. */
  payer: string;
  instructions: readonly SolanaInstruction[];
  lookupTables: readonly string[];
  /** SOL the step sends, in lamports, when the coin is SOL itself — checked against the wallet's room; null for a token. */
  lamports: bigint | null;
}>;

export type ReadySolanaStep = Readonly<{ transaction: string; minContextSlot: number }>;

export async function readySolanaStep(node: Node, input: SolanaStepInput): Promise<ReadySolanaStep> {
  const tables = await Promise.all(
    input.lookupTables.map(async (key) => {
      const account = await node<{ value?: { data?: unknown } | null } | null>('getAccountInfo', [key, { encoding: 'base64' }]);
      const data = Array.isArray(account?.value?.data) ? account.value.data[0] : null;
      if (typeof data !== 'string') throw new NodeError('silent', 'getAccountInfo: not a lookup table');
      return { key, addresses: lookupAddresses(new Uint8Array(Buffer.from(data, 'base64'))) };
    }),
  );
  for (let attempt = 0; ; attempt += 1) {
    const last = attempt >= 1;
    const [hashed, room] = await Promise.all([node('getLatestBlockhash', [{ commitment: 'confirmed' }]), input.lamports !== null ? readRoom(node, input.payer) : Promise.resolve(null)]);
    const recent = blockhashOf(hashed);
    if (!recent) throw new NodeError('silent', 'getLatestBlockhash: not the answer it documents');
    if (room && input.lamports !== null && input.lamports > room.max) throw new StepRefused('balance');
    const transaction = Buffer.from(compileV0({ payer: input.payer, instructions: input.instructions, lookupTables: tables, recentBlockhash: recent.blockhash })).toString('base64');
    let simulated: ReturnType<typeof simulationOf>;
    try {
      simulated = simulationOf(await node('simulateTransaction', [transaction, { encoding: 'base64', sigVerify: false, replaceRecentBlockhash: false, commitment: 'confirmed', minContextSlot: recent.slot }]));
    } catch (error) {
      if (!last && error instanceof NodeError && error.code === BEHIND_SLOT) continue;
      throw error;
    }
    if (simulated === undefined) throw new NodeError('silent', 'simulateTransaction: not the answer it documents');
    if (simulated === 'stale' && !last) continue;
    if (simulated !== null) throw new StepRefused(simulated);
    return { transaction, minContextSlot: recent.slot };
  }
}
