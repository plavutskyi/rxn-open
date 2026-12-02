/**
 * Money through Unit, both ways — what the deposit window and the way back count with.
 *
 * - **The least worth sending.** Unit takes a deposit from its minimum, but its own network fee comes out on the way in:
 *   0.13 SOL arrived as 0.1124 USOL — under Unit's minimum for the way back (the same 0.12 SOL) and under Hyperliquid's
 *   least order ($10), so it could neither go back nor be sold. `advisedDeposit` is the least that arrives able to do
 *   both — Unit's minimum and its fee back, or $10 at the token's price, whichever is more — plus Unit's fee in with room
 *   for it to move, rounded up to the asset's step. Never under Unit's own minimum.
 * - **The way back.** A Unit token on spot (USOL…) sent to Unit's withdrawal address on Hyperliquid — an address the
 *   guardians signed for the person's own address on the native chain (`lib/deposit/unit.ts` `withdrawalAddress`) — as a
 *   transfer the account's own wallet signs (`spotSend`, or `sendAsset` for a unified account); Unit then sends the
 *   native coin less its network fee. From Unit's minimum, up to all of the token that is free on spot. The first
 *   transfer to that address also costs the account 1 USDC of Hyperliquid's own (`ACTIVATION_USDC`).
 *
 * Amounts the wire carries are whole units of the token's `weiDecimals` (bigint): «0.11237339» USOL is 11 237 339 —
 * never a float rounded on its way to a signature.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { recoverTypedDataAddress, type Hex } from "viem";
import { SEND_ASSET_FIELDS, SEND_ASSET_TYPE } from "./dex-money.ts";
import { joinSignature, ZERO_ADDRESS, type HlSignature, type HyperliquidChain, type UserSignedAction } from "./signing.ts";

/** Hyperliquid's least order, in dollars: under it a spot token cannot be sold for USDC. */
export const SPOT_ORDER_MIN_USD = 10;
/** Room for Unit's fee on the way in to move between the window's read and the deposit itself: a quarter more. */
export const FEE_IN_ROOM = 1.25;

const DECIMAL = /^(\d{1,12})(?:\.(\d{1,24}))?$|^\.(\d{1,24})$/;

/**
 * A typed amount («0.12», «,5», «1.», «0.1200000000») in whole units of `decimals` places, or null — more places than the
 * token has, but for trailing zeros, is refused.
 */
export function unitsOf(text: string, decimals: number): bigint | null {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) return null;
  const clean = text.trim().replace(",", ".").replace(/\.$/, "");
  const m = DECIMAL.exec(clean);
  if (!m) return null;
  const whole = m[1] ?? "0";
  const part = (m[2] ?? m[3] ?? "").replace(/0+$/, "");
  if (part.length > decimals) return null;
  const units = BigInt(whole) * 10n ** BigInt(decimals) + BigInt(part.padEnd(decimals, "0") || "0");
  return units;
}

/** Whole units as the wire and the person read them: «0.11237339», «1.5», «0» — no trailing zeros, never an exponent. */
export function unitsText(units: bigint, decimals: number): string {
  const negative = units < 0n;
  const abs = negative ? -units : units;
  const scale = 10n ** BigInt(decimals);
  const whole = abs / scale;
  const part = decimals > 0 ? (abs % scale).toString().padStart(decimals, "0").replace(/0+$/, "") : "";
  return `${negative ? "-" : ""}${whole}${part ? `.${part}` : ""}`;
}

/** A number as its shortest decimal text, never an exponent: «8e-7» is «0.0000008» — the point moved, nothing rounded. */
function plainNumber(value: number): string {
  const text = String(value);
  const m = /^(\d+)(?:\.(\d+))?e([+-]\d+)$/i.exec(text);
  if (!m) return text;
  const digits = `${m[1]}${m[2] ?? ""}`;
  const point = m[1]!.length + Number(m[3]);
  if (point <= 0) return `0.${"0".repeat(-point)}${digits}`;
  if (point >= digits.length) return `${digits}${"0".repeat(point - digits.length)}`;
  return `${digits.slice(0, point)}.${digits.slice(point)}`;
}

/** A figure Hyperliquid or Unit wrote («0.11237339», 0.12) in whole units, cut down to `decimals` places — never up; null when not one. */
export function unitsFrom(value: unknown, decimals: number): bigint | null {
  const text = typeof value === "number" ? (Number.isFinite(value) && value >= 0 ? plainNumber(value) : "") : typeof value === "string" ? value.trim() : "";
  const m = /^(\d+)(?:\.(\d+))?$/.exec(text);
  if (!m) return null;
  return BigInt(m[1]!) * 10n ** BigInt(decimals) + BigInt((m[2] ?? "").slice(0, decimals).padEnd(decimals, "0") || "0");
}

export type DepositAdvice = Readonly<{
  /** The least to send, in the asset's own units (a number for the page: SOL, BTC). */
  min: number;
  /** What sets it: Unit's own minimum (the fee in is not known), the way back, or the $10 sale. */
  by: "unit" | "back" | "sell";
}>;

/**
 * The least to send through Unit so what arrives can go back and be sold. `feeIn` — Unit's network fee on the way in, in
 * the asset's units (null: not known — then Unit's minimum alone, and the page says the fee is not known); `feeOut` —
 * its fee back (null: none counted); `price` — the arriving token's dollars (null: the sale is not counted); `step` —
 * the figure is rounded up to it (0.01 SOL); `held` — what of the token the account already holds free: it counts toward
 * both, so a deposit that only has to bring the account over them is Unit's own minimum.
 */
export function advisedDeposit(input: Readonly<{ min: number; feeIn: number | null; feeOut: number | null; price: number | null; step: number; held?: number }>): DepositAdvice {
  const { min, step } = input;
  const ok = (v: number | null): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
  if (!ok(input.feeIn) || !(min > 0) || !(step > 0)) return { min, by: "unit" };
  const back = min + (ok(input.feeOut) ? input.feeOut : 0);
  const sell = ok(input.price) && input.price > 0 ? SPOT_ORDER_MIN_USD / input.price : 0;
  const held = ok(input.held ?? null) ? (input.held as number) : 0;
  const arrive = Math.max(0, Math.max(back, sell) - held);
  const raw = arrive + input.feeIn * FEE_IN_ROOM;
  /* Rounded up to the step on a grid of whole steps: 0.1564 → 0.16, never 0.15999999999999998. */
  const steps = Math.ceil(raw / step - 1e-9);
  const rounded = Number((steps * step).toFixed(12));
  if (rounded <= min) return { min, by: "unit" };
  return { min: rounded, by: sell > back ? "sell" : "back" };
}

/** The step an asset's advice is rounded up to: a tenth of its minimum's first place — 0.12 → 0.01, 0.0003 → 0.00001, 5 500 → 100. */
export function stepOf(min: number): number {
  if (!Number.isFinite(min) || !(min > 0)) return 0;
  return Number((10 ** (Math.floor(Math.log10(min)) - 1)).toPrecision(1));
}

/** Why an amount may not go back through Unit: under Unit's minimum, or more than is free on spot. */
export type UnitOutProblem = "minimum" | "balance";

export function unitOutProblem(units: bigint, input: Readonly<{ free: bigint; min: bigint }>): UnitOutProblem | null {
  if (units < input.min) return "minimum";
  if (units > input.free) return "balance";
  return null;
}

/** What arrives on the native chain: the amount less Unit's fee back, never below nothing. */
export const unitArrives = (units: bigint, feeOut: bigint): bigint => (units > feeOut ? units - feeOut : 0n);

/**
 * Whether what the account holds of a Unit token is dust: less than one lot of its pair against USDC — what a sale of all
 * of it leaves behind, which no sale can take — and less than Unit's minimum back, so it cannot go back either. Unit's
 * ways show it as nothing: 0.00046651 USOL, left by «Sell for USDC», read as SOL on the account with «add SOL to reach
 * 0.12» beside it. More than a lot under Unit's minimum is money that is stuck, not dust — 0.1124 USOL is worth dollars,
 * and a top-up to the minimum takes it back — so the way back still says how. `free` and `min` in whole units of the
 * token's `decimals`; `szDecimals` — the pair's lot, null when no pair is known: then nothing is called dust.
 */
export function unitDust(input: Readonly<{ free: bigint; min: bigint; decimals: number; szDecimals: number | null }>): boolean {
  const { free, min, decimals, szDecimals } = input;
  if (free <= 0n || free >= min || szDecimals === null) return false;
  if (!Number.isInteger(decimals) || !Number.isInteger(szDecimals) || szDecimals < 0 || szDecimals > decimals) return false;
  return free < 10n ** BigInt(decimals - szDecimals);
}


/**
 * Hyperliquid's one-time fee for the first transfer to an account it has not seen («Activation gas fee»): 1 quote token,
 * USDC here, taken from the sender — its spot USDC, or a standard account's perps — never from what is sent. A sender
 * without it is refused («Insufficient quote token (e.g., 1 USDC or USDT) balance for token transfer gas»). All three seen
 * on testnet. Unit's withdrawal address for a wallet is such an account until its first withdrawal.
 */
export const ACTIVATION_USDC = 1;

/** Whether the account lacks the USDC for that fee — only when the address is known to be new and the USDC was read. */
export function activationShort(input: Readonly<{ fresh: boolean | null; usdc: number | null }>): boolean {
  return input.fresh === true && input.usdc !== null && input.usdc < ACTIVATION_USDC;
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
/** A spot token as `spotSend` and `sendAsset` name it: its name, a colon, its id from `spotMeta`. */
const TOKEN_WIRE = /^[A-Za-z0-9._-]{1,24}:0x[0-9a-fA-F]{32}$/;

export type SpotSendAction = UserSignedAction & Readonly<{ type: "spotSend"; destination: string; token: string; amount: string; time: number }>;
export type SpotSendAssetAction = UserSignedAction &
  Readonly<{ type: "sendAsset"; destination: string; sourceDex: "spot"; destinationDex: "spot"; token: string; amount: string; fromSubAccount: ""; nonce: number }>;
/** The transfer of a Unit token to Unit's withdrawal address, by the account's mode. */
export type UnitSendAction = SpotSendAction | SpotSendAssetAction;

type UnitSendInput = Readonly<{ destination: string; token: string; units: bigint; decimals: number; signatureChainId: number; nonce: number; chain?: HyperliquidChain }>;

function checked(input: UnitSendInput): void {
  if (!ADDRESS.test(input.destination)) throw new Error("A spot send goes to an address.");
  if (!TOKEN_WIRE.test(input.token)) throw new Error("A spot send names its token as spotMeta does.");
  if (typeof input.units !== "bigint" || input.units <= 0n) throw new Error("A spot send is of some of the token.");
  if (!Number.isInteger(input.decimals) || input.decimals < 0 || input.decimals > 18) throw new Error("A spot send counts in the token's places.");
  if (!Number.isSafeInteger(input.signatureChainId) || input.signatureChainId <= 0) throw new Error("A spot send is signed on a network.");
  if (!Number.isSafeInteger(input.nonce) || input.nonce <= 0) throw new Error("A spot send carries its time.");
}

/**
 * The transfer as `/exchange` takes it. A standard account sends by `spotSend` (`time` its nonce); a unified or
 * portfolio-margin account keeps everything in spot and Hyperliquid answers `spotSend` there with «Action disabled when
 * unified account is active» — it sends by `sendAsset`, from its spot to the address's spot. Only ever built for Unit's
 * withdrawal address the page has checked against the guardians; this function checks the shape: an address, a token as
 * `spotMeta` names it, an amount above nothing in the token's own places.
 */
export function unitSendAction(input: UnitSendInput & Readonly<{ merged: boolean }>): UnitSendAction {
  checked(input);
  const base = { signatureChainId: `0x${input.signatureChainId.toString(16)}` as Hex, hyperliquidChain: input.chain ?? "Mainnet", destination: input.destination.toLowerCase(), token: input.token, amount: unitsText(input.units, input.decimals) } as const;
  return input.merged ? { type: "sendAsset", ...base, sourceDex: "spot", destinationDex: "spot", fromSubAccount: "", nonce: input.nonce } : { type: "spotSend", ...base, time: input.nonce };
}

/** The nonce `/exchange` is posted with: a `spotSend`'s `time`, a `sendAsset`'s `nonce`. */
export const unitSendNonce = (action: UnitSendAction): number => (action.type === "spotSend" ? action.time : action.nonce);

/**
 * The two actions' typed data — Hyperliquid's own `HyperliquidTransaction:SpotSend` and `:SendAsset`, fields in its
 * SDKs' order (`sendAsset`'s as `dex-money.ts` writes them) — under the same signing domain as every user-signed action
 * (`signing.ts` `userSignedTypedData`). Kept here, not in that file's table: `signing.ts` is the original engine's, byte
 * for byte (`parity/`), and the way back is RXN's own.
 */
export const SPOT_SEND_TYPE = Object.freeze({
  primaryType: "HyperliquidTransaction:SpotSend",
  fields: Object.freeze([
    Object.freeze({ name: "hyperliquidChain", type: "string" }),
    Object.freeze({ name: "destination", type: "string" }),
    Object.freeze({ name: "token", type: "string" }),
    Object.freeze({ name: "amount", type: "string" }),
    Object.freeze({ name: "time", type: "uint64" }),
  ]),
});
const SEND_ASSET = Object.freeze({ primaryType: SEND_ASSET_TYPE, fields: SEND_ASSET_FIELDS });

const DOMAIN_TYPE = [
  { name: "name", type: "string" },
  { name: "version", type: "string" },
  { name: "chainId", type: "uint256" },
  { name: "verifyingContract", type: "address" },
] as const;

/** The typed data the account's wallet signs: the domain on the wallet's chain, the action's own fields, 64-bit numbers as such. */
export function unitSendTypedData(action: UnitSendAction) {
  const spec = action.type === "spotSend" ? SPOT_SEND_TYPE : SEND_ASSET;
  const values = action as unknown as Readonly<Record<string, string | number>>;
  const message: Record<string, string | bigint> = {};
  for (const field of spec.fields) {
    const value = values[field.name];
    if (value === undefined) throw new Error(`«${action.type}» has no «${field.name}».`);
    message[field.name] = field.type === "uint64" ? BigInt(value) : String(value);
  }
  return {
    domain: { name: "HyperliquidSignTransaction", version: "1", chainId: Number.parseInt(action.signatureChainId, 16), verifyingContract: ZERO_ADDRESS },
    types: { [spec.primaryType]: spec.fields.map((field) => ({ ...field })) },
    primaryType: spec.primaryType,
    message,
  };
}

/** The same as the JSON `eth_signTypedData_v4` takes: the domain's own type spelled out, 64-bit numbers as decimal strings. */
export function unitSendTypedDataJson(action: UnitSendAction): string {
  const data = unitSendTypedData(action);
  return JSON.stringify({ ...data, types: { EIP712Domain: DOMAIN_TYPE, ...data.types } }, (_key, value) => (typeof value === "bigint" ? value.toString() : value));
}

/** Who signed the transfer: Hyperliquid takes it only from the account itself. */
export async function recoverUnitSendSigner(action: UnitSendAction, signature: HlSignature): Promise<string> {
  const address = await recoverTypedDataAddress({ ...unitSendTypedData(action), signature: joinSignature(signature) } as Parameters<typeof recoverTypedDataAddress>[0]);
  return address.toLowerCase();
}

/** What selling for the first transfer's USDC gives: the size to sell — or, when what stays could not go back, what the account needs. */
export type FeeSale = Readonly<{ ok: true; size: string; units: bigint }> | Readonly<{ ok: false; need: bigint }>;

/**
 * The least of a Unit token to sell on spot for the USDC of Hyperliquid's first-transfer fee, when the account holds none:
 * Hyperliquid's least order ($10, weighed at the sale's own limit price), in whole lots of the pair — offered only while
 * what stays can still go back through Unit (`min`). `free` and `min` in whole units of the token's `decimals`; `limit`
 * the sale's limit price (`lib/deposit/sell.ts` `spotSellPrice`); `szDecimals` the pair's lot. Null when no price.
 */
export function feeSale(input: Readonly<{ free: bigint; min: bigint; limit: number; szDecimals: number; decimals: number }>): FeeSale | null {
  const { limit, szDecimals, decimals } = input;
  if (!(limit > 0) || !Number.isFinite(limit) || !Number.isInteger(szDecimals) || szDecimals < 0 || szDecimals > decimals) return null;
  const lot = 10 ** -szDecimals;
  let lots = Math.ceil(SPOT_ORDER_MIN_USD / (limit * lot) - 1e-9);
  /* Weighed as Hyperliquid weighs it — the size as written times the limit — one lot more until it is $10. */
  while (Number(unitsText(BigInt(lots), szDecimals)) * limit < SPOT_ORDER_MIN_USD) lots += 1;
  const units = BigInt(lots) * 10n ** BigInt(decimals - szDecimals);
  const need = units + input.min;
  if (input.free < need) return { ok: false, need };
  return { ok: true, size: unitsText(units, decimals), units };
}
