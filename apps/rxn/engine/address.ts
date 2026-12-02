/**
 * An EVM address as Hyperliquid names an account, a trading key or a builder:
 * `0x` and 40 hex digits, any case. The same test the futures engine used
 * (`isEvmAddress`), kept here so the engine needs no bridge code.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export function isEvmAddress(value: unknown): value is `0x${string}` {
  return typeof value === "string" && ADDRESS.test(value);
}
