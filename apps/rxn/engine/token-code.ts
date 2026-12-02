/**
 * What a token's own contract says about it, read from its deployed code: whether it has a function that
 * makes more of it, and whether its code can be replaced. Facts, never verdicts — a mint function may belong to a
 * launchpad's curve as well as to a team — and what was not read is said as not read, never as «no».
 *
 * - **A function is found by its selector in the dispatcher**: Solidity's and Vyper's compilers compare the call's first
 *   four bytes against each public function's selector, pushed with `PUSH4`. The code is walked opcode by opcode, so the
 *   bytes of another push never pass for one. The functions are known only when the dispatcher is readable — ERC-20's
 *   own `transfer` is found in it; otherwise (a hand-written or unusual dispatcher) nothing is said of minting.
 * - **Minting found is a fact; minting not found is not a proof**: `mint` is `found` with the functions' names, `none`
 *   when a readable dispatcher has none of `MINT_SELECTORS` (a mint under another name is not seen — said so on the
 *   page), or null when the code that holds the functions was not read.
 * - **Proxies**: code without `DELEGATECALL` runs only itself and cannot be replaced. With it, the code is a proxy, and
 *   its functions are another contract's: an EIP-1167 minimal proxy names it in its own code (not replaceable); an
 *   EIP-1967 proxy keeps it in its implementation slot, a beacon proxy in its beacon's `implementation()` (both
 *   replaceable); an EIP-2535 diamond spreads them over facets (not read here; replaceable when it has `diamondCut`).
 *   A proxy whose implementation was not read — a slot not answered, a pattern not known — has `mint` and
 *   `upgradeable` null.
 * - **No code is not a token**: an address without code answers nothing.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** The selectors of the functions that make more of a token, as their signatures hash. */
export const MINT_SELECTORS: Readonly<Record<string, string>> = {
  "40c10f19": "mint(address,uint256)",
  a0712d68: "mint(uint256)",
  "449a52f8": "mintTo(address,uint256)",
  "94d008ef": "mint(address,uint256,bytes)",
  da1919b3: "mintFor(address,uint256)",
  f0dda65c: "mintTokens(address,uint256)",
  cc872b66: "issue(uint256)",
  "867904b4": "issue(address,uint256)",
  b921e163: "increaseSupply(uint256)",
  "18bf5077": "crosschainMint(address,uint256)",
};

/** ERC-20's `transfer(address,uint256)`: found in a dispatcher that this module can read. */
const TRANSFER = "a9059cbb";
/** EIP-2535's loupe and cut: `facets()`, `facetAddresses()`, `diamondCut(...)`. */
const DIAMOND_LOUPE = ["7a0ed627", "52ef6b2c"];
const DIAMOND_CUT = "1f931c1c";
/** A beacon's `implementation()`. */
export const IMPLEMENTATION_CALL = "0x5c60da1b";

/** EIP-1967's slot of a proxy's implementation: keccak256("eip1967.proxy.implementation") − 1. */
export const EIP1967_IMPLEMENTATION_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
/** EIP-1967's slot of a beacon proxy's beacon: keccak256("eip1967.proxy.beacon") − 1. */
export const EIP1967_BEACON_SLOT = "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50";

/** EIP-1167's minimal proxy, around the implementation's 20 bytes. */
const MINIMAL_PROXY = /^363d3d373d3d3d363d73([0-9a-f]{40})5af43d82803e903d91602b57fd5bf3$/;

const HEX = /^0x([0-9a-fA-F]*)$/;

/** The code's bytes as lower-case hex without `0x`; null for anything that is not hex of whole bytes. */
function bytesOf(code: unknown): string | null {
  if (typeof code !== "string") return null;
  const m = HEX.exec(code.trim());
  if (!m || m[1]!.length % 2 !== 0) return null;
  return m[1]!.toLowerCase();
}

/** Every four-byte value the code pushes with `PUSH4`, and whether it runs `DELEGATECALL` — walked opcode by opcode. */
export function walkCode(code: string): Readonly<{ selectors: ReadonlySet<string>; delegates: boolean }> {
  const hex = bytesOf(code) ?? "";
  const selectors = new Set<string>();
  let delegates = false;
  for (let i = 0; i < hex.length; ) {
    const op = Number.parseInt(hex.slice(i, i + 2), 16);
    i += 2;
    if (op === 0xf4) delegates = true;
    /* PUSH1 (0x60) … PUSH32 (0x7f) carry 1 … 32 bytes after them. */
    if (op >= 0x60 && op <= 0x7f) {
      const size = op - 0x5f;
      if (op === 0x63 && i + 8 <= hex.length) selectors.add(hex.slice(i, i + 8));
      i += size * 2;
    }
  }
  return { selectors, delegates };
}

/** Every four-byte value the code pushes with `PUSH4`. */
export const pushedSelectors = (code: string): ReadonlySet<string> => walkCode(code).selectors;

/** The implementation an EIP-1167 minimal proxy delegates to, or null when the code is not one. */
export function minimalProxyTarget(code: string): string | null {
  const hex = bytesOf(code);
  const m = hex ? MINIMAL_PROXY.exec(hex) : null;
  return m ? `0x${m[1]}` : null;
}

/** The address in a word (a slot, a call's answer), or null for an empty word or anything that is not one. */
export function slotAddress(word: unknown): string | null {
  const hex = bytesOf(word);
  if (hex === null || hex.length !== 64 || !/^0{24}/.test(hex)) return null;
  const address = hex.slice(24);
  return /^0{40}$/.test(address) ? null : `0x${address}`;
}

/** Whether a word was read at all: 32 bytes of hex. */
const wordRead = (word: unknown) => bytesOf(word)?.length === 64;

export type ProxyKind = "eip1167" | "eip1967" | "beacon" | "diamond" | "unknown";

export type CodeFacts = Readonly<{
  /** Whether there is code at the address at all; null — not read. */
  hasCode: boolean | null;
  /** `found` — a mint function among `MINT_SELECTORS`; `none` — readable code without one; null — not read. */
  mint: "found" | "none" | null;
  /** The mint functions found, by signature. */
  mintNames: readonly string[];
  /** Whether the code can be replaced; null — not read. */
  upgradeable: boolean | null;
  /** What kind of proxy the code is; null — none. */
  proxy: ProxyKind | null;
  /** The implementation behind a proxy, when it is known. */
  implementation: string | null;
}>;

/** What the code needs read next: the EIP-1967 slots, a beacon's implementation, an implementation's code — or nothing. */
export type CodeNeed = Readonly<{ kind: "slots" } | { kind: "beacon"; beacon: string } | { kind: "implementation"; address: string } | { kind: "none" }>;

export type CodeInput = Readonly<{
  /** The token's own code; anything but hex — not read. */
  code: unknown;
  /** The EIP-1967 implementation and beacon slots' words; undefined — not asked; anything but a word — not read. */
  slots?: Readonly<{ implementation: unknown; beacon: unknown }>;
  /** A beacon's `implementation()` answer; undefined — not asked. */
  beaconAnswer?: unknown;
  /** The implementation's code; undefined — not asked; anything but hex — not read. */
  implementationCode?: unknown;
}>;

/** Which functions mint in a code: found, none in a readable dispatcher, or not known. */
function mintIn(hex: string | null): Readonly<{ mint: CodeFacts["mint"]; mintNames: string[] }> {
  if (hex === null || hex.length === 0) return { mint: null, mintNames: [] };
  const { selectors } = walkCode(`0x${hex}`);
  const mintNames = Object.entries(MINT_SELECTORS).filter(([s]) => selectors.has(s)).map(([, name]) => name);
  if (mintNames.length > 0) return { mint: "found", mintNames };
  return { mint: selectors.has(TRANSFER) ? "none" : null, mintNames: [] };
}

/** The facts as far as they are read, and what to read next for the rest (`need`). */
export function readCode(input: CodeInput): Readonly<{ facts: CodeFacts; need: CodeNeed }> {
  const none: CodeNeed = { kind: "none" };
  const own = bytesOf(input.code);
  if (own === null) return { facts: { hasCode: null, mint: null, mintNames: [], upgradeable: null, proxy: null, implementation: null }, need: none };
  if (own.length === 0) return { facts: { hasCode: false, mint: null, mintNames: [], upgradeable: null, proxy: null, implementation: null }, need: none };
  const minimal = minimalProxyTarget(`0x${own}`);
  const walked = walkCode(`0x${own}`);
  const behind = (proxy: ProxyKind, implementation: string, upgradeable: boolean): Readonly<{ facts: CodeFacts; need: CodeNeed }> => {
    if (input.implementationCode === undefined) return { facts: { hasCode: true, mint: null, mintNames: [], upgradeable, proxy, implementation }, need: { kind: "implementation", address: implementation } };
    const code = bytesOf(input.implementationCode);
    return { facts: { hasCode: true, ...mintIn(code), upgradeable, proxy, implementation }, need: none };
  };
  if (minimal) return behind("eip1167", minimal, false);
  /* Without DELEGATECALL the code runs only itself: its functions are its own, and nothing can replace it. */
  if (!walked.delegates) return { facts: { hasCode: true, ...mintIn(own), upgradeable: false, proxy: null, implementation: null }, need: none };
  if (DIAMOND_LOUPE.some((s) => walked.selectors.has(s))) {
    return { facts: { hasCode: true, mint: null, mintNames: [], upgradeable: walked.selectors.has(DIAMOND_CUT) ? true : null, proxy: "diamond", implementation: null }, need: none };
  }
  if (input.slots === undefined) return { facts: { hasCode: true, mint: null, mintNames: [], upgradeable: null, proxy: "unknown", implementation: null }, need: { kind: "slots" } };
  const { implementation, beacon } = input.slots;
  const implementationAt = slotAddress(implementation);
  if (implementationAt) return behind("eip1967", implementationAt, true);
  const beaconAt = slotAddress(beacon);
  if (beaconAt) {
    if (input.beaconAnswer === undefined) return { facts: { hasCode: true, mint: null, mintNames: [], upgradeable: true, proxy: "beacon", implementation: null }, need: { kind: "beacon", beacon: beaconAt } };
    const target = slotAddress(input.beaconAnswer);
    if (!target) return { facts: { hasCode: true, mint: null, mintNames: [], upgradeable: true, proxy: "beacon", implementation: null }, need: none };
    return behind("beacon", target, true);
  }
  /* DELEGATECALL with no standard slot set — or the slots not read: whose functions run is not known. */
  const read = wordRead(implementation) && wordRead(beacon);
  const ownMint = mintIn(own);
  return { facts: { hasCode: true, mint: read && ownMint.mint === "found" ? "found" : null, mintNames: read && ownMint.mint === "found" ? ownMint.mintNames : [], upgradeable: null, proxy: "unknown", implementation: null }, need: none };
}

/** The facts of a token's code from what was read: `readCode` without what to read next. */
export const codeFacts = (input: CodeInput): CodeFacts => readCode(input).facts;
