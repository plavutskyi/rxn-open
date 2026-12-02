/**
 * Jupiter v6's `route` instruction, read the way Jupiter itself reads it: Anchor deserializes the arguments
 * from the front — `route_plan: Vec<RoutePlanStep>`, then `in_amount: u64`, `quoted_out_amount: u64`,
 * `slippage_bps: u16`, `platform_fee_bps: u8` — and ignores whatever follows. So the plan is walked step by step
 * from the front, each `Swap` variant by the size of its own fields, and the four numbers are read where the plan
 * ends; the data must end right after them. A variant whose fields are not of a fixed size, or one not in the table
 * (Jupiter added it later), is not read: the route is refused.
 *
 * The table: the payload size in bytes of each `Swap` variant by its index, from Jupiter's own IDL on chain (the Anchor
 * IDL account `C88XWfp26heEmDkmfSzeXP7Fd7GQJ2j9dDTUsyiZbUTa` of `JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4`, read
 * 04.11.2026, 204 variants); −1 — not fixed (an option, a vec, bytes).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

const SWAP_SIZES: readonly number[] = [0,0,0,0,0,0,0,0,1,0,0,0,1,0,0,1,1,1,1,0,0,1,0,1,1,0,0,1,1,16,0,0,0,4,0,0,0,0,0,1,0,4,3,10,5,5,0,-1,0,0,0,0,0,0,0,0,0,0,1,0,1,1,0,0,1,0,0,0,0,0,0,2,0,0,0,-1,0,0,0,0,0,8,8,0,0,1,2,9,0,1,0,0,0,0,1,1,0,0,0,0,0,0,0,-1,1,0,1,1,0,0,1,-1,0,0,0,0,1,1,9,1,-1,1,16,48,0,1,17,1,0,1,0,0,1,0,0,10,1,0,0,0,0,1,0,0,0,1,-1,0,0,0,0,1,1,1,0,2,0,9,0,8,1,5,1,0,1,1,1,2,1,0,1,1,1,0,1,0,0,1,1,0,0,1,1,-1,1,57,65,2,0,1,81,2,1,1,1,0,1,1,0,1,0,0,0,1];

/** The discriminators (sha256(«global:<name>»)[0..8]) of the two routes RXN reads: `route` and `route_v2`. */
export const JUPITER_ROUTE = 'e517cb977ae3ad2a';
export const JUPITER_ROUTE_V2 = 'bb64facc31c4af14';
/** The most steps a plan may have. */
const MAX_STEPS = 16;

export type JupiterRoute = Readonly<{ version: 1 | 2; steps: number; inAmount: bigint; quotedOut: bigint; slippageBps: number; platformFeeBps: number; positiveSlippageBps: number }>;

const u64 = (b: Uint8Array, at: number): bigint => {
  let n = 0n;
  for (let i = at + 7; i >= at; i -= 1) n = (n << 8n) | BigInt(b[i]!);
  return n;
};

const u16 = (b: Uint8Array, at: number): number => b[at]! | (b[at + 1]! << 8);

/** Walk `steps` plan steps from `at`, each its variant's tag and fields and `tail` bytes after them; where the plan ends, or null. */
function walk(bytes: Uint8Array, at: number, tail: number): Readonly<{ steps: number; end: number }> | null {
  if (at + 4 > bytes.length) return null;
  const steps = bytes[at]! | (bytes[at + 1]! << 8) | (bytes[at + 2]! << 16) | (bytes[at + 3]! << 24);
  if (steps < 1 || steps > MAX_STEPS) return null;
  let end = at + 4;
  for (let i = 0; i < steps; i += 1) {
    if (end >= bytes.length) return null;
    const size = SWAP_SIZES[bytes[end]!];
    if (size === undefined || size < 0) return null;
    end += 1 + size + tail;
    if (end > bytes.length) return null;
  }
  return { steps, end };
}

/**
 * The route's arguments, or null when the data is not a route RXN can read to its last byte:
 * - `route` — `route_plan` first (each step: the swap, percent u8, input u8, output u8), then in_amount u64,
 *   quoted_out u64, slippage_bps u16, platform_fee_bps u8;
 * - `route_v2` — in_amount u64, quoted_out u64, slippage_bps u16, platform_fee_bps u16, positive_slippage_bps u16, then
 *   `route_plan` (each step: the swap, bps u16, input u8, output u8).
 */
export function readJupiterRoute(bytes: Uint8Array): JupiterRoute | null {
  if (bytes.length < 8 + 4 + 19) return null;
  const disc = Array.from(bytes.subarray(0, 8), (x) => x.toString(16).padStart(2, '0')).join('');
  if (disc === JUPITER_ROUTE) {
    const plan = walk(bytes, 8, 3);
    if (!plan || plan.end + 19 !== bytes.length) return null;
    const at = plan.end;
    return { version: 1, steps: plan.steps, inAmount: u64(bytes, at), quotedOut: u64(bytes, at + 8), slippageBps: u16(bytes, at + 16), platformFeeBps: bytes[at + 18]!, positiveSlippageBps: 0 };
  }
  if (disc === JUPITER_ROUTE_V2) {
    const plan = walk(bytes, 8 + 22, 4);
    if (!plan || plan.end !== bytes.length) return null;
    return { version: 2, steps: plan.steps, inAmount: u64(bytes, 8), quotedOut: u64(bytes, 16), slippageBps: u16(bytes, 24), platformFeeBps: u16(bytes, 26), positiveSlippageBps: u16(bytes, 28) };
  }
  return null;
}
