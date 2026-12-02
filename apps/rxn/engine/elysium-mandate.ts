/**
 * The mandate of an agent whose rules live in a contract on Elysium (Kinetiq's L2: chain 99901, its testnet
 * 99801) — the rules the contract holds, in the contract's own integers, from the engine's own numbers. The contract
 * (`contracts/elysium/contracts/RxnMandates.sol`) takes them from `MandateRules.sol`, which a script writes from here
 * (`contracts/elysium/scripts/rules.mjs`); a paired test holds the two to the same bytes and the same answers.
 *
 * - **The limits a person signs** (`ChainLimits`): what the agent may hold at once (its budget, in notional), the most it
 *   may lose, the highest leverage, the markets as HyperCore's asset ids, until when. The ranges are the agent mandate's
 *   (`agent-mandate.ts`): a loss from $10 to $100 000, leverage 1–50×, 1 to 10 markets, at most 30 days; the
 *   budget at most 20 × the loss (`MANDATE.notionalPerLoss`, the same ceiling as the MCP's).
 * - **Tighter at once, looser in 24 hours** (`loosens`): a change that raises the budget, the loss, the leverage, moves
 *   the end later or adds a market waits `ELYSIUM.loosenDelaySec` in public before it holds; any other change holds at once.
 * - **An intent** (`ChainIntent`) is one order the agent asks for: a limit, its size, its stop. What the contract checks
 *   of it alone — in time, not killed (if it opens), its market, its leverage, a stop on the losing side, at least $10, at
 *   most the budget, its own risk to its stop at most the loss — is `intentShapeProblem`, code for code the contract's
 *   `check`. In v1 an order that opens takes at once (IOC): nothing of it rests, so a cancel, a kill or the end never
 *   takes a partly filled entry off with its stop; a way out may rest. The stop's own rules — it stays while its market
 *   holds a position, it only moves closer to the price — are `elysium-guard.ts`.
 *   What it holds with the rest of the account is the keeper's to count (`elysium-order.ts`): a contract does not see
 *   fills.
 * - **A way out is never stopped** by RXN or by the stop crane: an intent that only reduces needs no stop and passes a
 *   global pause and a kill. The stop crane (`kill`) only lowers risk: nothing new opens, the stops stay, a way out
 *   still goes — the keeper takes off the entries still resting and nothing else. The end (`ENDED`) is the mandate's
 *   time running out: nothing goes through the contract then, not even a way out — the person closes on Hyperliquid,
 *   and the stops on HyperCore stand, since nothing takes them off.
 * - **The order's cloid** (`elysiumCloid`) is the agent's mark of `lib/agents/tag.ts` («rxna» · 00 · the agent's number
 *   on the shelf); the bytes after it are not random but `e1` and the intent's number in the journal, so every fill names
 *   the intent it came from — anyone can match them. The contract does not check the number: anyone may open a mandate
 *   with another agent's. So the mark alone counts for nothing — a mandate is agent N's only with the link
 *   (`mandateAgentOf`): its operator is the address agent N's listing names on Elysium.
 * - **RXN's rate** on an intent's order (`builderTenthsOn`) is a bot's (`BOT_TENTHS`): 0.5 bps in growth
 *   mode on a HIP-3 market, 1 bp post-only, 2 bps taking. Where the growth mode is not read (the contract, until
 *   the read precompile says it — `elysium-precompiles.ts`), a HIP-3 market rates as growth: never above what the market's mode allows.
 *
 * Pure — no fetch, no key, no viem: chain values are bigints, typed data are plain objects. Relative imports only:
 * `node --test` imports this module directly.
 */

import { dexOf, marketNameAllowed } from "./allow.ts";
import { AGENT_MANDATE } from "./agent-mandate.ts";
import { BOT_TENTHS, venueRateOn } from "./bot-rates.ts";
import { HIP3_ASSET_BASE, HIP3_DEX_STRIDE, SPOT_ASSET_BASE } from "./dexes.ts";
import { MANDATE, ORDER_SLIPPAGE } from "./mandate.ts";
import { HYPERLIQUID_BASE_TAKER_RATE, MIN_ORDER_USD } from "./market.ts";

const DAY_S = 86_400;

export const ELYSIUM = {
  /** Elysium and its testnet (Kinetiq, 11.11: not yet live; the testnet's number is the one Kinetiq named). */
  chains: { mainnet: 99901, testnet: 99801 },
  /** Dollars on chain are millionths: $1 = 1 000 000. */
  usdScale: 1_000_000n,
  /** Prices and sizes on chain are 1e8 — HyperCore's own scale on HyperEVM's CoreWriter. */
  wireScale: 100_000_000n,
  /** A change that loosens waits a day in public before it holds. */
  loosenDelaySec: DAY_S,
  minLossUsd: AGENT_MANDATE.minLossUsd,
  maxLossUsd: AGENT_MANDATE.maxLossUsd,
  maxLeverage: AGENT_MANDATE.maxLeverage,
  maxMarkets: AGENT_MANDATE.maxMarkets,
  /** 30 days at most, as every mandate of the engine. */
  maxSeconds: MANDATE.maxMs / 1000,
  /** The budget — what it may hold at once — is at most 20 × the loss. */
  notionalPerLoss: MANDATE.notionalPerLoss,
  /** Hyperliquid's least order: an intent that opens is at least $10. */
  minOrderUsd: MIN_ORDER_USD,
  /**
   * The HIP-3 dexes of `BOT_DEXES` by their index in HyperCore's `perpDexs` (mainnet, read 31.10: `fixtures/perp-dexs.json`):
   * a contract names a market by asset id, `100000 + index · 10000 + i`, never by name.
   */
  dexIndex: { xyz: 1 } as Readonly<Record<string, number>>,
  /** The byte after the agent's number in a cloid: «e1» — Elysium, journal 1. A new journal takes «e2». */
  cloidMark: 0xe1,
} as const;

/** Time in force as HyperEVM's CoreWriter encodes it: 1 post-only, 2 good till cancelled, 3 immediate or cancel. */
export const TIF = { alo: 1, gtc: 2, ioc: 3 } as const;
export type TifCode = (typeof TIF)[keyof typeof TIF];

/**
 * The fee and slippage an intent's own risk reserves on each side, in tenths of a bp (the mandate's `orderRiskUsd`, with
 * Hyperliquid's base taker rate as the exit rate): own perps — 4.5 bps, RXN's 2 bps taking, 10 bps of slippage; a HIP-3
 * market — its deployer's share at 1 doubles Hyperliquid's part (`venueRateOn`, the dearer reading).
 */
export const RISK_TENTHS = {
  own: Math.round((HYPERLIQUID_BASE_TAKER_RATE + BOT_TENTHS.taker / 100_000 + ORDER_SLIPPAGE) * 100_000),
  hip3: Math.round((venueRateOn(HYPERLIQUID_BASE_TAKER_RATE, { coin: "dex:COIN" }) + BOT_TENTHS.taker / 100_000 + ORDER_SLIPPAGE) * 100_000),
} as const;

/** Every answer of the contract and the engine to a mandate or an intent: one code, one meaning, on both sides. */
export const ELYSIUM_CODES = [
  "ACCOUNT",
  "LOSS",
  "BUDGET",
  "LEVERAGE",
  "MARKETS",
  "TIME",
  "KILLED",
  "ENDED",
  "PAUSED",
  "MARKET",
  "SIZE",
  "TIF",
  "STOP_ON_EXIT",
  "NO_STOP",
  "STOP_SIDE",
  "MIN_ORDER",
  "UNREAD",
  "WRITER",
  "STOP_HELD",
  "STOP_FAR",
] as const;
export type ElysiumCode = (typeof ELYSIUM_CODES)[number];

/** What a person signs for an agent, as the contract stores it. */
export type ChainLimits = Readonly<{
  /** What it may hold at once, in millionths of a dollar of notional. */
  budget: bigint;
  /** The most it may lose, in millionths of a dollar. */
  maxLoss: bigint;
  maxLeverage: number;
  /** Until when, seconds. */
  validUntil: bigint;
  /** HyperCore's asset ids. */
  assets: readonly number[];
}>;

/** Who is who in a mandate: the person's account is the one that signs it. */
export type ChainTerms = Readonly<{
  /** The agent key the person approved on Hyperliquid: the key that signs the orders. */
  agent: string;
  /** Who may post intents on Elysium: the agent's own address there. */
  operator: string;
  /** Who may record what came of them: the keeper. */
  keeper: string;
  /** The agent's number on RXN's shelf (the Arena's mark), 0 — none. */
  agentN: number;
}>;

/** One order the agent asks for, as the contract takes it: prices and sizes at 1e8. */
export type ChainIntent = Readonly<{
  asset: number;
  isBuy: boolean;
  limitPx: bigint;
  sz: bigint;
  /** The stop of an order that opens; 0 for one that only reduces. */
  stopPx: bigint;
  reduceOnly: boolean;
  tif: number;
  leverage: number;
}>;

const ZERO = "0x0000000000000000000000000000000000000000";
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const usd = (dollars: number): bigint => BigInt(Math.round(dollars * 1_000_000));

/** Dollars as the contract counts them: millionths, rounded to the nearest. */
export const microUsd = usd;
/** Millionths back to dollars. */
export const dollarsOf = (micro: bigint): number => Number(micro) / 1_000_000;

/** A price or a size at 1e8, from its decimal text (no exponent): exact, or null when it has more than 8 decimals. */
export function e8(text: string): bigint | null {
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const [whole, frac = ""] = text.split(".");
  if (frac.replace(/0+$/, "").length > 8) return null;
  return BigInt(whole) * 100_000_000n + BigInt((frac + "00000000").slice(0, 8));
}

/** A value at 1e8 as a plain decimal: no exponent, no trailing zeros. */
export function e8Text(value: bigint): string {
  const whole = value / 100_000_000n;
  const frac = (value % 100_000_000n).toString().padStart(8, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : String(whole);
}

/** Whether an asset id is a HIP-3 market's. */
export const isHip3 = (asset: number): boolean => asset >= HIP3_ASSET_BASE;

/** Whether a contract may name this asset: Hyperliquid's own perps, or a market of a dex on the engine's list. Never spot. */
export function assetAllowed(asset: number): boolean {
  if (!Number.isSafeInteger(asset) || asset < 0 || asset > 0xffff_ffff) return false;
  if (asset < SPOT_ASSET_BASE) return true;
  if (asset < HIP3_ASSET_BASE) return false;
  const dex = Math.floor((asset - HIP3_ASSET_BASE) / HIP3_DEX_STRIDE);
  return Object.values(ELYSIUM.dexIndex).includes(dex);
}

/** Whether a market's name and its asset id agree with the list: the name by `allow.ts`, the id by `assetAllowed`. */
export function marketAllowed(coin: string, asset: number): boolean {
  if (!marketNameAllowed(coin) || !assetAllowed(asset)) return false;
  const dex = dexOf(coin);
  if (dex === "") return asset < SPOT_ASSET_BASE;
  const index = Object.hasOwn(ELYSIUM.dexIndex, dex) ? ELYSIUM.dexIndex[dex] : undefined;
  return index !== undefined && Math.floor((asset - HIP3_ASSET_BASE) / HIP3_DEX_STRIDE) === index;
}

/** The limits a page offers to sign, in dollars and days, as the contract stores them. */
export function chainLimitsOf(input: Readonly<{ budgetUsd: number; maxLossUsd: number; maxLeverage: number; assets: readonly number[]; validUntilMs: number }>): ChainLimits {
  return {
    budget: usd(input.budgetUsd),
    maxLoss: usd(input.maxLossUsd),
    maxLeverage: input.maxLeverage,
    validUntil: BigInt(Math.floor(input.validUntilMs / 1000)),
    assets: [...input.assets],
  };
}

/** Why the contract would not take these terms from this account — or null. */
export function termsProblem(account: string, t: ChainTerms): ElysiumCode | null {
  for (const a of [account, t.agent, t.operator, t.keeper]) if (!ADDRESS.test(a) || a.toLowerCase() === ZERO) return "ACCOUNT";
  if (t.agent.toLowerCase() === account.toLowerCase()) return "ACCOUNT";
  if (!Number.isSafeInteger(t.agentN) || t.agentN < 0 || t.agentN > 0xff_ffff) return "ACCOUNT";
  return null;
}

/** Why the contract would not take these limits at `now` (seconds) — or null: `MandateRules.check` code for code. */
export function limitsProblem(l: ChainLimits, now: bigint): ElysiumCode | null {
  if (l.maxLoss < usd(ELYSIUM.minLossUsd) || l.maxLoss > usd(ELYSIUM.maxLossUsd)) return "LOSS";
  if (l.budget <= 0n || l.budget > l.maxLoss * BigInt(ELYSIUM.notionalPerLoss)) return "BUDGET";
  if (!Number.isInteger(l.maxLeverage) || l.maxLeverage < 1 || l.maxLeverage > ELYSIUM.maxLeverage) return "LEVERAGE";
  if (l.assets.length === 0 || l.assets.length > ELYSIUM.maxMarkets) return "MARKETS";
  if (new Set(l.assets).size !== l.assets.length || l.assets.some((a) => !assetAllowed(a))) return "MARKETS";
  if (l.validUntil <= now || l.validUntil > now + BigInt(ELYSIUM.maxSeconds)) return "TIME";
  return null;
}

/** Whether a change loosens a mandate: more budget, more loss, more leverage, a later end, a market added. */
export function loosens(from: ChainLimits, to: ChainLimits): boolean {
  return to.budget > from.budget || to.maxLoss > from.maxLoss || to.maxLeverage > from.maxLeverage || to.validUntil > from.validUntil || to.assets.some((a) => !from.assets.includes(a));
}

/** An intent's notional at its limit, in millionths of a dollar (cut down). */
export function intentNotional(i: Pick<ChainIntent, "limitPx" | "sz">): bigint {
  return (i.limitPx * i.sz) / 10_000_000_000n;
}

/**
 * An intent's own risk to its stop, in millionths of a dollar (rounded up): the way to the stop and the reserve on both
 * prices — `orderRiskUsd` of the mandate, in the contract's integers.
 */
export function intentRisk(i: Pick<ChainIntent, "asset" | "limitPx" | "sz" | "stopPx">): bigint {
  const way = i.limitPx > i.stopPx ? i.limitPx - i.stopPx : i.stopPx - i.limitPx;
  const reserve = BigInt(isHip3(i.asset) ? RISK_TENTHS.hip3 : RISK_TENTHS.own);
  const scaled = way * i.sz * 100_000n + (i.limitPx + i.stopPx) * i.sz * reserve;
  const unit = 1_000_000_000_000_000n;
  return (scaled + unit - 1n) / unit;
}

/** Where a mandate stands for an intent: killed by its person, paused for all by RXN's guardian, the time now. */
export type ChainState = Readonly<{ killed: boolean; paused: boolean; now: bigint }>;

/**
 * Why the contract refuses an intent on its own — or null: `RxnMandates.check`, code for code. The keeper counts the
 * rest (what is lost, what is held). A kill stops what opens, never a way out (the stop crane only lowers risk); the
 * end stops both.
 */
export function intentShapeProblem(l: ChainLimits, i: ChainIntent, at: ChainState): ElysiumCode | null {
  if (at.killed && !i.reduceOnly) return "KILLED";
  if (at.now >= l.validUntil) return "ENDED";
  if (!l.assets.includes(i.asset)) return "MARKET";
  if (i.limitPx <= 0n || i.sz <= 0n) return "SIZE";
  if (i.reduceOnly) {
    if (i.tif !== TIF.alo && i.tif !== TIF.gtc && i.tif !== TIF.ioc) return "TIF";
    return i.stopPx === 0n ? null : "STOP_ON_EXIT";
  }
  /* v1: an order that opens takes at once — nothing of it rests, so no cancel can take its stop with it (`elysium-guard.ts`). */
  if (i.tif !== TIF.ioc) return "TIF";
  if (at.paused) return "PAUSED";
  if (!Number.isInteger(i.leverage) || i.leverage < 1 || i.leverage > l.maxLeverage) return "LEVERAGE";
  if (i.stopPx <= 0n) return "NO_STOP";
  if (i.isBuy ? i.stopPx >= i.limitPx : i.stopPx <= i.limitPx) return "STOP_SIDE";
  const notional = intentNotional(i);
  if (notional < usd(ELYSIUM.minOrderUsd)) return "MIN_ORDER";
  if (notional > l.budget) return "BUDGET";
  if (intentRisk(i) > l.maxLoss) return "LOSS";
  return null;
}

// ---------- The order's mark ----------

/** «rxna» in hex: the agent's mark of `lib/agents/tag.ts`, repeated here so the engine stands alone (a paired test holds it). */
export const RXNA = "72786e61";

/**
 * The cloid of intent `seq`'s order: «rxna» · 00 · the agent's number (3 bytes) · «e1» · the intent's number (6 bytes) ·
 * the leg (00 the order, 01 its stop). The Arena reads the agent's number as from any agent's order; the rest names the
 * intent.
 */
export function elysiumCloid(agentN: number, seq: bigint, leg = 0): `0x${string}` {
  if (!Number.isSafeInteger(agentN) || agentN < 0 || agentN > 0xff_ffff) throw new Error("An agent's number is 0 to 16 777 215.");
  if (seq < 1n || seq >= 1n << 48n) throw new Error("An intent's number is 1 to 2^48 − 1.");
  if (!Number.isInteger(leg) || leg < 0 || leg > 0xff) throw new Error("A leg is one byte.");
  const hex = (v: bigint | number, bytes: number) => v.toString(16).padStart(bytes * 2, "0");
  return `0x${RXNA}00${hex(agentN, 3)}${hex(ELYSIUM.cloidMark, 1)}${hex(seq, 6)}${hex(leg, 1)}`;
}

/** The agent, the intent and the leg a cloid names — or null when it is not an Elysium intent's. */
export function intentOfCloid(cloid: unknown): Readonly<{ agentN: number; seq: bigint; leg: number }> | null {
  if (typeof cloid !== "string") return null;
  const c = cloid.toLowerCase();
  if (!/^0x[0-9a-f]{32}$/.test(c) || !c.startsWith(`0x${RXNA}00`) || c.slice(18, 20) !== ELYSIUM.cloidMark.toString(16)) return null;
  const seq = BigInt(`0x${c.slice(20, 32)}`);
  if (seq === 0n) return null;
  return { agentN: Number.parseInt(c.slice(12, 18), 16), seq, leg: Number.parseInt(c.slice(32, 34), 16) };
}

/**
 * The agent on RXN's shelf a mandate's fills may be counted under (the Arena, the partners' week) — or null. The contract
 * takes any `agentN` (it cannot see the shelf), so the Arena does not trust the mark without the link mandate → agent:
 * the mandate's operator — the address that posts its intents — is one agent N's listing names for Elysium
 * (`operatorsOf`, from the shelf; null — the listing names none, or there is no agent N). The same rule as a signed run
 * (`lib/agents/ledger.ts`): the account ran that very agent, not merely an order carrying its number.
 */
export function mandateAgentOf(terms: Pick<ChainTerms, "agentN" | "operator">, operatorsOf: (agentN: number) => readonly string[] | null): number | null {
  if (!Number.isSafeInteger(terms.agentN) || terms.agentN < 1 || terms.agentN > 0xff_ffff || !ADDRESS.test(terms.operator)) return null;
  const operator = terms.operator.toLowerCase();
  return (operatorsOf(terms.agentN) ?? []).some((o) => o.toLowerCase() === operator) ? terms.agentN : null;
}

// ---------- RXN's rate ----------

/**
 * RXN's rate on an intent's order, tenths of a bp: a bot's (`BOT_TENTHS`). `growth` — the HIP-3 market's growth mode as
 * read; null — not read: a HIP-3 market rates as growth, the lowest, never above what its mode allows.
 */
export function builderTenthsOn(asset: number, tif: number, growth: boolean | null): number {
  if (isHip3(asset) && growth !== false) return BOT_TENTHS.growth;
  return tif === TIF.alo ? BOT_TENTHS.passive : BOT_TENTHS.taker;
}

// ---------- What the person signs without gas ----------

type Address = `0x${string}`;
const lower = (a: string) => a.toLowerCase() as Address;

/** `Open`'s fields, in the order the contract hashes them (`OPEN_TYPEHASH`). */
const OPEN_FIELDS = [
  { name: "account", type: "address" },
  { name: "agent", type: "address" },
  { name: "operator", type: "address" },
  { name: "keeper", type: "address" },
  { name: "agentN", type: "uint24" },
  { name: "budget", type: "uint64" },
  { name: "maxLoss", type: "uint64" },
  { name: "maxLeverage", type: "uint8" },
  { name: "validUntil", type: "uint64" },
  { name: "assets", type: "uint32[]" },
  { name: "nonce", type: "uint256" },
  { name: "deadline", type: "uint64" },
] as const;

const KILL_FIELDS = [
  { name: "id", type: "uint256" },
  { name: "nonce", type: "uint256" },
  { name: "deadline", type: "uint64" },
] as const;

/** The domain of RXN's mandates on a chain: the contract's own address in it, so a signature serves one contract only. */
export const elysiumDomain = (chainId: number, contract: string) => ({ name: "RXN Elysium", version: "1", chainId, verifyingContract: lower(contract) });

/** The typed data a person's wallet signs to open a mandate that anyone may then send (`openFor`) — the person pays no gas. */
export function openTypedData(input: Readonly<{ chainId: number; contract: string; account: string; terms: ChainTerms; limits: ChainLimits; nonce: bigint; deadline: bigint }>) {
  return {
    domain: elysiumDomain(input.chainId, input.contract),
    types: { Open: OPEN_FIELDS },
    primaryType: "Open" as const,
    message: {
      account: lower(input.account),
      agent: lower(input.terms.agent),
      operator: lower(input.terms.operator),
      keeper: lower(input.terms.keeper),
      agentN: input.terms.agentN,
      budget: input.limits.budget,
      maxLoss: input.limits.maxLoss,
      maxLeverage: input.limits.maxLeverage,
      validUntil: input.limits.validUntil,
      assets: [...input.limits.assets],
      nonce: input.nonce,
      deadline: input.deadline,
    },
  };
}

/** The typed data a person's wallet signs to stop a mandate at once (`killFor`): the stop crane without gas. */
export function killTypedData(input: Readonly<{ chainId: number; contract: string; id: bigint; nonce: bigint; deadline: bigint }>) {
  return {
    domain: elysiumDomain(input.chainId, input.contract),
    types: { Kill: KILL_FIELDS },
    primaryType: "Kill" as const,
    message: { id: input.id, nonce: input.nonce, deadline: input.deadline },
  };
}
