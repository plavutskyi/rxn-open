/**
 * Where the person's money stands, and the two wallet actions that bring it to a market.
 *
 * A standard Hyperliquid account keeps a balance per perp dex and one in spot, so a market can read «$0 free» while the
 * money lies a step away. This module says which step: pure, no fetch, no clock, no store. Every market goes through it —
 * Hyperliquid's own perps and each HIP-3 dex alike, by the dex's own margin token, never by a list of markets.
 *
 * - **One balance** (`userSetAbstraction`), the way that leads where it can be: the whole account to
 *   unified, one balance per token (Hyperliquid's docs, «Account abstraction modes»: recommended for most people). A change
 *   of the account's mode, so asked only on the person's press, and never of an address that collects builder fees:
 *   Hyperliquid pays those only in standard mode. Unified is limited to 50 000 actions a day, which a high-volume bot can
 *   reach.
 * - **A move** (`sendAsset`), the way where one balance cannot be: any amount of a dex's margin token between the account's
 *   own balances. `""` is Hyperliquid's own perps, `"spot"` is spot, anything else is a HIP-3 dex. Hyperliquid takes only the
 *   margin token to or from a perp dex: USDC never reaches a dex that margins in USDH. The destination is always the account
 *   itself: this module has no way to say another address.
 *
 * Both are signed by the person's wallet alone. The trading key refuses them (`signing.ts`, `AGENT_ACTION_FIELDS`), and so
 * does a bot's (`allow.ts`, `NEVER`). Hyperliquid does let an agent sign `agentSendAsset` and `agentSetAbstraction`: RXN's
 * keys never sign either, so a move is always a person's signature.
 *
 * Their typed data is not on `USER_SIGNED` (`signing.ts` is the original's, byte for byte, `parity/`): the fields stand
 * here, as the SDK writes them, and `lib/trading/transfer.ts` asks the wallet.
 *
 * Types only from `signing.ts`: the page reaches this module, and nothing of signing comes with it. Relative imports
 * only: `node --test` imports this module directly.
 */

import type { Hex } from "viem";

import type { HyperliquidChain, UserSignedAction } from "./signing.ts";
import { centsDown, centsText } from "./withdraw.ts";

/** Hyperliquid's own perps, as `sendAsset` names them. */
export const MAIN_DEX = "";
/** Spot, as `sendAsset` names it. */
export const SPOT = "spot";
/** USDC's place among Hyperliquid's spot tokens: the margin of its own perps. */
export const USDC_TOKEN_INDEX = 0;

/** Hyperliquid's limit on a unified account's actions a day (its docs); standard mode has none. */
export const UNIFIED_ACTIONS_A_DAY = 50_000;

export const SEND_ASSET_TYPE = "HyperliquidTransaction:SendAsset";
export const SEND_ASSET_FIELDS = [
  { name: "hyperliquidChain", type: "string" },
  { name: "destination", type: "string" },
  { name: "sourceDex", type: "string" },
  { name: "destinationDex", type: "string" },
  { name: "token", type: "string" },
  { name: "amount", type: "string" },
  { name: "fromSubAccount", type: "string" },
  { name: "nonce", type: "uint64" },
] as const;

export const SET_ABSTRACTION_TYPE = "HyperliquidTransaction:UserSetAbstraction";
export const SET_ABSTRACTION_FIELDS = [
  { name: "hyperliquidChain", type: "string" },
  { name: "user", type: "address" },
  { name: "abstraction", type: "string" },
  { name: "nonce", type: "uint64" },
] as const;

/** One balance of the market's margin token: a perp dex's (`""` or its name) or spot's. */
export type MoneyPlace = Readonly<{
  place: string;
  /** What can leave it now: a dex's `withdrawable`, spot's `total − hold`. */
  free: number;
  /** All of it, what positions and orders hold included. */
  value: number;
  /** It backs an open position: moving it brings that position's liquidation closer. */
  held: boolean;
}>;

export type MoneyStep =
  /** Nothing to say: the money is here, or what it rests on is not read yet. */
  | Readonly<{ step: "none" }>
  /** The money lies elsewhere: `sources` are the balances it can come from, the fullest first. */
  | Readonly<{ step: "move"; here: MoneyPlace; sources: readonly MoneyPlace[] }>
  /** All of it stands as margin elsewhere: nothing to move, and nothing to deposit either. `holding` — where it stands. */
  | Readonly<{ step: "held"; here: MoneyPlace; holding: readonly MoneyPlace[] }>
  /** None of the token anywhere the account was read. */
  | Readonly<{ step: "empty" }>;

/** The most a place can send, in whole cents, rounded down: never more than Hyperliquid has it holding free. */
export const moveCapCents = (place: MoneyPlace): number => centsDown(place.free);

/**
 * What a market's ticket offers, for any market:
 * - a unified account has nothing to move: empty when it holds none of the token, otherwise silent;
 * - a standard account is spoken to when the market's own balance is empty or the order typed asks more than it has
 *   (`short`), and is told where the money is, or that there is none — the latter only once spot was read too
 *   (`spotRead`), since a balance not looked at is not an empty one. Money held as margin elsewhere is money: it is said
 *   as held, never as none. A dex with a position and all its margin in use stays silent until an order asks for more.
 */
export function moneyStep(input: Readonly<{ to: string; mode: "standard" | "unified" | null; token: number | null; places: readonly MoneyPlace[]; short: boolean; spotRead: boolean }>): MoneyStep {
  if (input.mode === null || input.token === null) return { step: "none" };
  const here = input.places.find((p) => p.place === input.to) ?? { place: input.to, free: 0, value: 0, held: false };
  const idle = centsDown(here.value) === 0;
  if (input.mode === "unified") return idle ? { step: "empty" } : { step: "none" };
  if (!idle && !input.short) return { step: "none" };
  const sources = input.places.filter((p) => p.place !== input.to && moveCapCents(p) > 0).sort((a, b) => b.free - a.free);
  if (sources.length > 0) return { step: "move", here, sources };
  if (!idle) return { step: "none" };
  const holding = input.places.filter((p) => p.place !== input.to && centsDown(p.value) > 0).sort((a, b) => b.value - a.value);
  if (holding.length > 0) return { step: "held", here, holding };
  return input.spotRead ? { step: "empty" } : { step: "none" };
}

/** Why the amount cannot go, or null when it can: `amount` — none typed; `balance` — more than the place has free. */
export function moveProblem(cents: number | null, from: MoneyPlace): "amount" | "balance" | null {
  if (cents === null) return "amount";
  return cents > moveCapCents(from) ? "balance" : null;
}

/** Whether the ticket may offer one balance: a standard account Hyperliquid knows, never one that collects builder fees. */
export function offersOneBalance(input: Readonly<{ owner: string; mode: "standard" | "unified" | null; exists: boolean; builders: readonly (string | null | undefined)[] }>): boolean {
  if (input.mode !== "standard" || !input.exists) return false;
  const owner = input.owner.toLowerCase();
  return !input.builders.some((builder) => builder?.toLowerCase() === owner);
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
/** `sendAsset`'s token: its name, a colon, its id from `spotMeta`. */
const TOKEN_WIRE = /^[A-Za-z0-9._-]{1,24}:0x[0-9a-fA-F]{32}$/;
const DEX = /^(?:|spot|[a-z0-9]{1,16})$/;

const chainHex = (id: number): Hex => {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("A wallet action is signed on a network.");
  return `0x${id.toString(16)}` as Hex;
};

/** A token as `sendAsset` writes it, from `spotMeta`'s name and id. */
export const tokenWire = (name: string, tokenId: string): string => `${name}:${tokenId}`;

export type SendAssetAction = UserSignedAction & Readonly<{ type: "sendAsset"; destination: string; sourceDex: string; destinationDex: string; token: string; amount: string; fromSubAccount: ""; nonce: number }>;

/** The account's money from one of its balances to another, as `/exchange` takes it. To the account itself, always. */
export function sendAssetAction(input: Readonly<{ owner: string; from: string; to: string; token: string; cents: number; signatureChainId: number; nonce: number; chain?: HyperliquidChain }>): SendAssetAction {
  if (!ADDRESS.test(input.owner)) throw new Error("A move stays on the account's own address.");
  if (!DEX.test(input.from) || !DEX.test(input.to) || input.from === input.to) throw new Error("A move goes between two of the account's balances.");
  if (!TOKEN_WIRE.test(input.token)) throw new Error("A move names its token as spotMeta does.");
  if (!Number.isSafeInteger(input.cents) || input.cents <= 0) throw new Error("A move is of some money.");
  return {
    type: "sendAsset",
    signatureChainId: chainHex(input.signatureChainId),
    hyperliquidChain: input.chain ?? "Mainnet",
    destination: input.owner.toLowerCase(),
    sourceDex: input.from,
    destinationDex: input.to,
    token: input.token,
    amount: centsText(input.cents),
    fromSubAccount: "",
    nonce: input.nonce,
  };
}

export type SetAbstractionAction = UserSignedAction & Readonly<{ type: "userSetAbstraction"; user: string; abstraction: "unifiedAccount"; nonce: number }>;

/** One balance, as `/exchange` takes it. Refused for an address that collects builder fees, whatever asks. */
export function oneBalanceAction(input: Readonly<{ owner: string; builders: readonly (string | null | undefined)[]; signatureChainId: number; nonce: number; chain?: HyperliquidChain }>): SetAbstractionAction {
  if (!ADDRESS.test(input.owner)) throw new Error("A mode is the account's own.");
  if (!offersOneBalance({ owner: input.owner, mode: "standard", exists: true, builders: input.builders })) throw new Error("A builder's address stays on standard: Hyperliquid pays builder fees only there.");
  return {
    type: "userSetAbstraction",
    signatureChainId: chainHex(input.signatureChainId),
    hyperliquidChain: input.chain ?? "Mainnet",
    user: input.owner.toLowerCase(),
    abstraction: "unifiedAccount",
    nonce: input.nonce,
  };
}
