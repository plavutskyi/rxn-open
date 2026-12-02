/**
 * What a Hyperliquid action is signed over, and who may sign which.
 *
 * Hyperliquid has two signing schemes (hyperliquid.gitbook.io →
 * for-developers/api/signing; `hyperliquid-python-sdk` `utils/signing.py`,
 * read 2026-10-09), and the line between them is the line of trust Ryntra
 * keeps:
 *
 * - **L1 actions** — an order, a cancel, the leverage of a market. The hash of
 *   the action's msgpack bytes, the nonce and a vault marker is signed as a
 *   «phantom agent» under the `Exchange` domain (chain id 1337). An approved
 *   agent key may sign these for its account: this is the trading key that
 *   lives only in the person's browser (`AGENT_ACTIONS` is the whole list it
 *   is ever given).
 * - **User-signed actions** — approving an agent, approving a builder's fee,
 *   moving money out. EIP-712 under the `HyperliquidSignTransaction` domain,
 *   accepted only when the account's own wallet signs: an agent's signature
 *   recovers the agent's address, which is not the account. So the key in the
 *   browser can trade and can never withdraw — Hyperliquid itself refuses.
 *   Ryntra asks the person's wallet for these and never holds what signs them.
 *
 * Every typed-data builder here returns only the fields its type names, in
 * the order Hyperliquid's SDK names them; the tests hold the signatures to
 * the SDK's own vectors.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { concat, keccak256, numberToHex, parseSignature, recoverTypedDataAddress, toHex, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { packb, type PackValue } from "./msgpack.ts";
import { signedSplitProblem } from "./sub-builders.ts";

export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000" as const;

/** The only network Ryntra trades on. Testnet is the SDK tests' second value, never a product's. */
export type HyperliquidChain = "Mainnet" | "Testnet";

export type HlSignature = Readonly<{ r: Hex; s: Hex; v: number }>;

const EIP712_DOMAIN_TYPE = [
  { name: "name", type: "string" },
  { name: "version", type: "string" },
  { name: "chainId", type: "uint256" },
  { name: "verifyingContract", type: "address" },
] as const;

/* --------------------------------------------------------- L1 actions -- */

/**
 * The L1 actions the browser's trading key signs — trading only, and nothing
 * else, ever — with the fields of each in the order Hyperliquid hashes them
 * (exchange endpoint, read 2026-10-10; the SDK's own builders where it has
 * them). A field ending in «?» may be left out; one ending in «!» is a flag —
 * `f` (fast cancel), `a` (always place) — carried only as true and left out
 * when false: Hyperliquid refuses it hashed as false.
 *
 * Never on this list: a transfer or withdrawal of any kind
 * (user-signed — the account's wallet alone), the account's collateral mode
 * (`agentSetAbstraction`), buying request weight (`reserveRequestWeight`),
 * the timed cancel-all (`scheduleCancel`: off by our choice, and Hyperliquid refuses it to an account under
 * $1,000,000 traded — testnet, 11.10),
 * nonce invalidation (`noop`), a sub-account, a vault, a referrer, a deploy.
 */
export const AGENT_ACTION_FIELDS = {
  order: ["orders", "grouping", "builder?"],
  cancel: ["cancels", "f!"],
  cancelByCloid: ["cancels", "f!"],
  modify: ["oid", "order", "a!"],
  batchModify: ["modifies", "a!"],
  updateLeverage: ["asset", "isCross", "leverage"],
  updateIsolatedMargin: ["asset", "isBuy", "ntli"],
  trailingStop: ["asset", "isBuy", "sz", "reduceOnly", "retracement", "activationPx"],
  twapOrder: ["twap"],
  twapCancel: ["a", "t"],
} as const satisfies Readonly<Record<string, readonly string[]>>;

export type AgentActionType = keyof typeof AGENT_ACTION_FIELDS;
export const AGENT_ACTIONS = Object.keys(AGENT_ACTION_FIELDS) as readonly AgentActionType[];

export type L1Action = Readonly<{ type: string }> & Readonly<Record<string, PackValue>>;

/** What the build lets the trading key sign beyond the plain trading actions. */
export type AgentSignOptions = Readonly<{
  /**
   * The deployment's ceiling on an order's sub-builders, in units of 0.001 % of the builder fee (`sub-builders.ts`
   * `shareCeilingOf`); none — the default — and no order with an `s` in its builder is ever signed.
   */
  subBuilderCeiling?: number | null;
}>;

/**
 * Why the trading key would not sign an order's `builder`: it is `b` (an address) and `f` (a whole fee), in that order,
 * and an `s` only as `sub-builders.ts` wrote it under the build's ceiling — never one any other code put there.
 */
function builderProblem(builder: unknown, options: AgentSignOptions): string | null {
  if (builder === null || typeof builder !== "object" || Array.isArray(builder)) return "«order» carries a builder only as its address and fee.";
  const keys = Object.keys(builder);
  const { b, f } = builder as Readonly<{ b?: unknown; f?: unknown }>;
  if (keys[0] !== "b" || keys[1] !== "f" || keys.length > 3 || (keys.length === 3 && keys[2] !== "s")) return "«order» carries a builder only as its address and fee.";
  if (typeof b !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(b)) return "«order» names its builder as an address: 0x and 40 hex digits.";
  if (typeof f !== "number" || !Number.isInteger(f) || f < 0) return "«order» carries its builder's fee as a whole number.";
  return signedSplitProblem(builder, options.subBuilderCeiling ?? null);
}

/** Why the trading key would not sign this action — or null when it is a trading action of the right shape. */
export function agentActionProblem(action: L1Action, options: AgentSignOptions = {}): string | null {
  const type = action?.type;
  if (typeof type !== "string" || !Object.hasOwn(AGENT_ACTION_FIELDS, type)) return `The trading key never signs «${String(type)}».`;
  const keys = Object.keys(action);
  if (keys[0] !== "type") return `«${type}» must start with its type.`;
  let at = 1;
  for (const spec of AGENT_ACTION_FIELDS[type as AgentActionType] as readonly string[]) {
    const flag = spec.endsWith("!");
    const optional = flag || spec.endsWith("?");
    const name = optional ? spec.slice(0, -1) : spec;
    if (keys[at] === name) {
      if (flag && action[name] !== true) return `«${type}» carries «${name}» only as true.`;
      if (type === "order" && name === "builder") {
        const problem = builderProblem(action[name], options);
        if (problem) return problem;
      }
      at += 1;
    } else if (!optional) {
      return `«${type}» has no «${name}» in its place.`;
    }
  }
  return at === keys.length ? null : `«${type}» carries «${keys[at]}», which the trading key never signs.`;
}

/** `action_hash` of the SDK: msgpack(action) ‖ nonce (8 bytes) ‖ 0x00 (no vault) | 0x01 ‖ vault ‖ [0x00 ‖ expiresAfter]. */
export function actionHash(action: L1Action, nonce: number | bigint, vaultAddress: string | null = null, expiresAfter: number | null = null): Hex {
  const parts: Hex[] = [toHex(packb(action)), numberToHex(BigInt(nonce), { size: 8 })];
  if (vaultAddress === null) parts.push("0x00");
  else parts.push("0x01", vaultAddress.toLowerCase() as Hex);
  if (expiresAfter !== null) parts.push("0x00", numberToHex(BigInt(expiresAfter), { size: 8 }));
  return keccak256(concat(parts));
}

export function l1TypedData(hash: Hex, chain: HyperliquidChain = "Mainnet") {
  return {
    domain: { chainId: 1337, name: "Exchange", verifyingContract: ZERO_ADDRESS, version: "1" },
    types: { Agent: [{ name: "source", type: "string" }, { name: "connectionId", type: "bytes32" }] },
    primaryType: "Agent" as const,
    message: { source: chain === "Mainnet" ? "a" : "b", connectionId: hash },
  };
}

function split(signature: Hex): HlSignature {
  const parsed = parseSignature(signature);
  const v = parsed.v !== undefined ? Number(parsed.v) : 27 + (parsed.yParity ?? 0);
  return { r: parsed.r, s: parsed.s, v: v < 27 ? v + 27 : v };
}

/**
 * Sign an L1 action with the browser's trading key. Refuses any action that
 * is not on `AGENT_ACTION_FIELDS`, or carries a top-level field its type does
 * not name: no code path of the page signs a transfer, a withdrawal, another
 * approval or the account's mode with this key by mistake. It is a guard
 * against our own errors, not against a script running in the page — that is
 * the CSP's job and the key's own limits'. `expiresAfter` (ms) makes
 * Hyperliquid refuse the action once that time has passed. An order's
 * sub-builders are signed only under the build's ceiling (`options`).
 */
export async function signAgentAction(privateKey: Hex, action: L1Action, nonce: number, chain: HyperliquidChain = "Mainnet", expiresAfter: number | null = null, options: AgentSignOptions = {}): Promise<HlSignature> {
  const problem = agentActionProblem(action, options);
  if (problem) throw new Error(problem);
  return signL1Action(privateKey, action, nonce, chain, expiresAfter);
}

/** The SDK's `sign_l1_action` without a vault. Exported for the SDK's own test vectors. */
export async function signL1Action(privateKey: Hex, action: L1Action, nonce: number, chain: HyperliquidChain = "Mainnet", expiresAfter: number | null = null): Promise<HlSignature> {
  const account = privateKeyToAccount(privateKey);
  const signature = await account.signTypedData(l1TypedData(actionHash(action, nonce, null, expiresAfter), chain));
  return split(signature);
}

/** Who signed an L1 action — the account itself or one of its agents. */
export async function recoverL1Signer(action: L1Action, nonce: number, signature: HlSignature, chain: HyperliquidChain = "Mainnet", expiresAfter: number | null = null): Promise<string> {
  const address = await recoverTypedDataAddress({ ...l1TypedData(actionHash(action, nonce, null, expiresAfter), chain), signature: joinSignature(signature) });
  return address.toLowerCase();
}

/* ------------------------------------------------- user-signed actions -- */

type Field = Readonly<{ name: string; type: string }>;

/** The user-signed actions Ryntra asks a person's wallet for: their EIP-712 type and its fields, as the SDK names them. */
export const USER_SIGNED = {
  approveAgent: {
    primaryType: "HyperliquidTransaction:ApproveAgent",
    fields: [
      { name: "hyperliquidChain", type: "string" },
      { name: "agentAddress", type: "address" },
      { name: "agentName", type: "string" },
      { name: "nonce", type: "uint64" },
    ],
  },
  approveBuilderFee: {
    primaryType: "HyperliquidTransaction:ApproveBuilderFee",
    fields: [
      { name: "hyperliquidChain", type: "string" },
      { name: "maxFeeRate", type: "string" },
      { name: "builder", type: "address" },
      { name: "nonce", type: "uint64" },
    ],
  },
  sendToEvmWithData: {
    primaryType: "HyperliquidTransaction:SendToEvmWithData",
    fields: [
      { name: "hyperliquidChain", type: "string" },
      { name: "token", type: "string" },
      { name: "amount", type: "string" },
      { name: "sourceDex", type: "string" },
      { name: "destinationRecipient", type: "string" },
      { name: "addressEncoding", type: "string" },
      { name: "destinationChainId", type: "uint32" },
      { name: "gasLimit", type: "uint64" },
      { name: "data", type: "bytes" },
      { name: "nonce", type: "uint64" },
    ],
  },
  /* `withdraw3` (`withdraw.ts`): USDC out to Arbitrum, asked of the account's own wallet only — never the RXN key. */
  withdraw: {
    primaryType: "HyperliquidTransaction:Withdraw",
    fields: [
      { name: "hyperliquidChain", type: "string" },
      { name: "destination", type: "string" },
      { name: "amount", type: "string" },
      { name: "time", type: "uint64" },
    ],
  },
} as const satisfies Readonly<Record<string, Readonly<{ primaryType: string; fields: readonly Field[] }>>>;

export type UserSignedKind = keyof typeof USER_SIGNED;

/** A user-signed action as `/exchange` takes it: its type, the signing chain and its fields. */
export type UserSignedAction = Readonly<{ type: string; signatureChainId: Hex; hyperliquidChain: HyperliquidChain }> & Readonly<Record<string, string | number | boolean>>;

/**
 * The typed data a person's wallet signs for a user-signed action: the domain
 * on the chain the wallet is on (Hyperliquid accepts any; a wallet refuses a
 * domain of another chain than its own), and only the fields the type names.
 */
export function userSignedTypedData(kind: UserSignedKind, action: UserSignedAction) {
  const spec = USER_SIGNED[kind];
  const message: Record<string, string | number | bigint | boolean> = {};
  for (const field of spec.fields) {
    const value = action[field.name];
    if (value === undefined) throw new Error(`«${kind}» has no «${field.name}».`);
    message[field.name] = field.type === "uint64" ? BigInt(value as number) : (value as string | number | boolean);
  }
  return {
    domain: { name: "HyperliquidSignTransaction", version: "1", chainId: Number.parseInt(action.signatureChainId, 16), verifyingContract: ZERO_ADDRESS },
    types: { [spec.primaryType]: spec.fields.map((field) => ({ ...field })) },
    primaryType: spec.primaryType,
    message,
  };
}

/**
 * The same typed data as the JSON `eth_signTypedData_v4` takes: the domain's
 * own type spelled out, 64-bit numbers as decimal strings.
 */
export function walletTypedDataJson(kind: UserSignedKind, action: UserSignedAction): string {
  const data = userSignedTypedData(kind, action);
  return JSON.stringify(
    { ...data, types: { EIP712Domain: EIP712_DOMAIN_TYPE, ...data.types } },
    (_key, value) => (typeof value === "bigint" ? value.toString() : value),
  );
}

/** A wallet's 65-byte signature as `/exchange` takes it; `v` of 0/1 becomes 27/28. */
export function walletSignature(hex: string): HlSignature {
  if (!/^0x[0-9a-fA-F]{130}$/.test(hex)) throw new Error("The wallet returned no signature.");
  return split(hex as Hex);
}

export function joinSignature(signature: HlSignature): Hex {
  const r = signature.r.slice(2).padStart(64, "0");
  const s = signature.s.slice(2).padStart(64, "0");
  return `0x${r}${s}${signature.v.toString(16).padStart(2, "0")}` as Hex;
}

/** Who signed a user-signed action. Hyperliquid accepts it only from the account itself. */
export async function recoverUserSigner(kind: UserSignedKind, action: UserSignedAction, signature: HlSignature): Promise<string> {
  const data = userSignedTypedData(kind, action);
  const address = await recoverTypedDataAddress({ ...data, signature: joinSignature(signature) } as Parameters<typeof recoverTypedDataAddress>[0]);
  return address.toLowerCase();
}

/** Sign a user-signed action with a raw key — the SDK's vectors and the boundary proofs only; the product asks the wallet. */
export async function signUserActionWithKey(privateKey: Hex, kind: UserSignedKind, action: UserSignedAction): Promise<HlSignature> {
  const account = privateKeyToAccount(privateKey);
  const signature = await account.signTypedData(userSignedTypedData(kind, action) as Parameters<typeof account.signTypedData>[0]);
  return split(signature);
}
