/**
 * Which agent opened an order: the order's `cloid` says so. Hyperliquid writes a fill's `cloid` back on the
 * account's own fills (`userFills`, `userFillsByTime`), so the weekly job can tell an agent's fills from the person's own
 * trades by hand — only the agent's earn its creator anything.
 *
 * An operation id is 16 bytes, the engine's shape (`engine/intent.ts`: the last byte is the leg, `00` for the first).
 * An agent's comes in two forms, by what the order is:
 *
 *   an order alone        72 78 6e 61 («rxna») · 00 · the agent's number, 3 bytes · 7 random bytes · leg
 *   an order alone under a skill (`engine/skill.ts`: the skill's mark — the first 4 bytes of its file's hash)
 *                         72 78 6e 61 · 01 · the agent's number, 3 bytes · the mark, 4 bytes · 3 random bytes · leg
 *   an order with its TP/SL (a bracket — the exits' shape, so the terminal and the MCP still find them as the position's
 *   exits, `lib/trading/tools/exits.ts`)
 *                         «rxnexits», 8 bytes · a6 · the agent's number, 3 bytes · 3 random bytes · leg
 *
 * The number is the one the store gave the agent when it was published (`Listing.n`) — never a hash, so two agents can
 * never share one. A person's own bracket starts «rxnexits» too, with random bytes after it: one in 256 of them has `a6`
 * there and so reads as some agent's number — which counts for nothing unless the account ran that very agent then (the
 * ledger asks for the run, `ledger.ts`).
 *
 * Pure. Relative imports only: `node --test`, `apps/rxn-mcp` and `apps/rxn-partners` import this module directly.
 */

/** «rxna» in hex. */
export const AGENT_TAG = '72786e61';
/** «rxnexits» in hex, as `lib/trading/tools/exits.ts` writes it — repeated here so this module stands alone. */
const EXIT_TAG = '72786e6578697473';
/** The byte after «rxnexits» that marks an agent's bracket. */
const EXIT_MARK = 'a6';

/** The highest agent number a cloid can carry. */
export const MAX_AGENT_N = 0xff_ffff;

const CLOID = /^0x[0-9a-f]{32}$/;

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

type Random = (bytes: Uint8Array) => Uint8Array;
const RANDOM: Random = (bytes) => globalThis.crypto.getRandomValues(bytes);

function numberOf(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > MAX_AGENT_N) throw new Error('An agent number is a whole number from 1.');
  return n.toString(16).padStart(6, '0');
}

/** A new operation id that names agent `n`: an order alone. */
export function agentOperationId(n: number, random: Random = RANDOM): `0x${string}` {
  return `0x${AGENT_TAG}00${numberOf(n)}${hex(random(new Uint8Array(7)))}00`;
}

/** A new bracket id that names agent `n`: the exits' shape, so its TP and SL still read as the position's exits. */
export function agentExitId(n: number, random: Random = RANDOM): `0x${string}` {
  return `0x${EXIT_TAG}${EXIT_MARK}${numberOf(n)}${hex(random(new Uint8Array(3)))}00`;
}

/** The agent a `cloid` names, or null: the person's own order, the Guard's, any other frontend's. */
export function agentOfCloid(cloid: unknown): number | null {
  if (typeof cloid !== 'string') return null;
  const c = cloid.toLowerCase();
  if (!CLOID.test(c)) return null;
  const at = c.startsWith(`0x${AGENT_TAG}00`) || c.startsWith(`0x${AGENT_TAG}01`) ? 12 : c.startsWith(`0x${EXIT_TAG}${EXIT_MARK}`) ? 20 : -1;
  if (at < 0) return null;
  const n = Number.parseInt(c.slice(at, at + 6), 16);
  return n >= 1 ? n : null;
}

/** «rxnguard» in hex, as `lib/trading/tools/guard.ts` writes it — repeated here so this module stands alone. */
const GUARD_TAG = '72786e6775617264';

/**
 * Whether a `cloid` is a protective exit's (the passport's stops): the Guard's, or a TP or SL — a leg of the
 * exits' shape. Of an agent's bracket, leg `00` is the order that opened, never a stop; every other leg is its TP or SL.
 * A TP and an SL share the shape, so the passport tells a stop by the loss it closed at (`ledger.ts`).
 */
export function protectiveOf(cloid: unknown): 'guard' | 'exit' | null {
  if (typeof cloid !== 'string') return null;
  const c = cloid.toLowerCase();
  if (!CLOID.test(c)) return null;
  if (c.startsWith(`0x${GUARD_TAG}`)) return 'guard';
  if (!c.startsWith(`0x${EXIT_TAG}`)) return null;
  return c.startsWith(`0x${EXIT_TAG}${EXIT_MARK}`) && c.endsWith('00') ? null : 'exit';
}

/** The first bytes every order of agent `n` carries alone, as the passport shows them: `0x72786e6100000064` (under a skill, `01` for the fifth byte). */
export const agentTagOf = (n: number): string => `0x${AGENT_TAG}00${numberOf(n)}`;
