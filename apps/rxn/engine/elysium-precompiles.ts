/**
 * Elysium's way to HyperCore from a contract — what it is called, where it is, and where that stands. The one
 * place these names and addresses are written: the engine, the keeper, the contract's scripts and its tests read them
 * here, so the day Kinetiq publishes its documentation of them is a change of this file alone.
 *
 * - **Write** — `EL1Write`: a contract's actions on HyperCore (orders, and later transfers of USDC classes through an
 *   agent, spot tickers, lending). Earlier called `ElysiumCoreWriter`; both names are kept here so a page or a message
 *   naming either is matched to the same thing. RXN's `ICoreWriterAdapter` is what its contract hands an order to; the
 *   adapter that turns it into `EL1Write`'s own format is written once the format is published.
 * - **Read** — `EL1Read`: HyperCore's state read from a contract — positions, marks, prices. Elysium has no price
 *   oracle until it ships. RXN's `ICoreReaderAdapter` is what its contract reads the account through.
 * - **Builder code** — Kinetiq has said an order through `EL1Write` may carry a Hyperliquid builder code, and that the
 *   documentation comes when it is ready: until a published page says so, RXN treats it as not shown (`builderCode`).
 *
 * Nothing here is an address until Kinetiq's own documentation gives one (`address: null`, `docs: null`): an address that
 * comes by any other way — a chat, a pinned message, a post — is not written here. Both precompiles ship together in a
 * network upgrade of Elysium (`upgrade`); its day is not named.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

export type PrecompileKind = "write" | "read";

export type Precompile = Readonly<{
  kind: PrecompileKind;
  /** The name Kinetiq uses now. */
  name: string;
  /** Names it was known by before: matched to the same precompile, never written as its name. */
  formerly: readonly string[];
  /** Its address on Elysium mainnet (99901) — only from Kinetiq's published documentation; null until then. */
  address: string | null;
  /** Its address on Elysium's testnet (99801), likewise. */
  testnetAddress: string | null;
  /** The page of Kinetiq's documentation that gives the address; null until there is one. */
  docs: string | null;
  /** What RXN's contract reaches it through. */
  adapter: "ICoreWriterAdapter" | "ICoreReaderAdapter";
}>;

export const ELYSIUM_PRECOMPILES: Readonly<Record<PrecompileKind, Precompile>> = Object.freeze({
  write: Object.freeze({ kind: "write", name: "EL1Write", formerly: Object.freeze(["ElysiumCoreWriter"]), address: null, testnetAddress: null, docs: null, adapter: "ICoreWriterAdapter" }),
  read: Object.freeze({ kind: "read", name: "EL1Read", formerly: Object.freeze([]), address: null, testnetAddress: null, docs: null, adapter: "ICoreReaderAdapter" }),
});

/** The network upgrade that ships both: no day is named until Kinetiq names one. */
export const ELYSIUM_UPGRADE = Object.freeze({ name: "HyperCore precompiles", date: null as string | null, both: true });

/** Whether an order through `EL1Write` carrying a builder code is shown by published documentation (not only said). */
export const builderCode = Object.freeze({ said: true, documented: false });

/** The precompile a name means — the current one or one it was known by — or null. */
export function precompileNamed(name: string): Precompile | null {
  const word = name.trim().toLowerCase();
  for (const p of Object.values(ELYSIUM_PRECOMPILES)) if (p.name.toLowerCase() === word || p.formerly.some((f) => f.toLowerCase() === word)) return p;
  return null;
}

/** Why a precompile is not yet wired, in words — or null once its address and its page are both there. */
export function precompileGap(p: Precompile): string | null {
  if (p.address && p.docs) return null;
  return `${p.name} has no published address yet: RXN wires nothing to it until Kinetiq's documentation gives one.`;
}

/** Whether RXN may wire its contract to both precompiles: every address from a published page, on the network asked. */
export function precompilesReady(network: "mainnet" | "testnet" = "mainnet"): boolean {
  return Object.values(ELYSIUM_PRECOMPILES).every((p) => p.docs !== null && (network === "mainnet" ? p.address : p.testnetAddress) !== null);
}
