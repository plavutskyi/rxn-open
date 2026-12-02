/**
 * A Hyperliquid account as the bot keeps it: a public EVM address, small letters. The bot never needs more — every read
 * it makes is public, so binding a chat to an address asks for no signature.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export type Address = `0x${string}`;

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** The address a text names, in small letters; null when it is not one. */
export function addressOf(text: unknown): Address | null {
  if (typeof text !== 'string') return null;
  const clean = text.trim();
  return ADDRESS.test(clean) ? (clean.toLowerCase() as Address) : null;
}

/** `0x1234…abcd` — enough to recognise one's own account, short enough for a line. */
export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}
