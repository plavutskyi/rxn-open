/**
 * The mandate, version 2: what a person allows one run of a bot — signed in their own wallet
 * (EIP-712, no gas) and checked by the engine before every order the bot's key signs, wherever the bot runs. Version 1
 * stays with the MCP server (`apps/rxn-mcp/src/trading/mandate.ts`) until stage D moves it here.
 *
 * - **One run, one strategy.** `runId` names the run (it goes into every cloid the run sends); `strategy` names the bot,
 *   its version and the sha256 of its parameters: other parameters, another signature.
 * - **The worst case is counted before the start** (`launchRisk`): for a grid and a DCA — every entry the run can make
 *   filled and the price at the bot's stop line, with every fee, a gap past the stop and the funding of its horizon; for a
 *   trend — one trade to its stop, a gap past it, and the funding. It must fit in `maxLossUsd`; what the run then loses
 *   (realised, fees, funding — the deepest fall from its high-water mark) and what stands at risk now must fit in it too.
 * - **A day's loss pauses** the run to the next UTC day (`dailyLossUsd`); **one trade's risk** to its stop is at most
 *   `riskPerTradeUsd`; **what it holds** is at most `maxNotionalUsd` (20 × the loss, as in version 1); **its pace** is at most
 *   `ordersPerHour` opening orders (a way out is never counted); its **leverage** is the bot's (DCA 1×, Grid 2×, Trend
 *   3×), higher only when the person said so — and never above the bot's ceiling (DCA stays 1×; a grid's is the
 *   market's own).
 * - **Markets** come from the engine's list (`allow.ts`): never «*», never a dex the engine does not name — and a HIP-3
 *   market only for a bot that keeps its sessions and reports (Earnings Guard, two legs: `BOT_RULES[bot].dexes`); Grid,
 *   DCA and Trend stay on Hyperliquid's own perps until they pause before a session closes.
 * - **Earnings Guard only makes a position smaller** (`BOT_RULES.earnings.reduceOnly`): every order of its run reduces;
 *   the position is the person's own and must be there (`launchProblem`, `NO_POSITION`) — the one bot whose market holds
 *   a position of the person's. Its worst case is its own close: fees and the band (`engine/bots/earnings-guard.ts`).
 * - **A plan held for the person** (`hold.ts`) names one market and its stop as the stop line; one entry, its risk
 *   at most the plan's (`riskPerTradeUsd`), as a trend's trade is.
 * - **Two legs name two markets** (`BOT_RULES.legs.markets`), each its own in the sum: the unit's worst case is the
 *   spread to its stop, a gap of one leg, every fee and the funding turned (`engine/bots/legs.ts`, `legsRisk`).
 * - **One key, many runs**: the runs on a key add up (`keyLoad`) — together they never stand to lose more than the account
 *   holds; one market holds one run (Hyperliquid has one position a market: a bot's stop would close the person's own).
 * - **Revoked** by the person's signature on the run's id (`revocationTypedData`), without killing the key.
 * - **A way out is never stopped**: a close, a cancel, a stop that only reduces go while the mandate is in time. That an
 *   order only reduces is the caller's word here: the live signer (stage D) reads it from the order's own `r` and the
 *   position before it asks — never from what a bot says of it.
 * - **One venue**: a mandate stands only on the network, for the key and on the chain it names (`venueProblem`).
 *
 * A gap or an outage can lose more than any of this: the exchange does not hold the loss limit — the code does. So the
 * words a person reads say «at most $50 lost — more in a gap or outage».
 *
 * Pure — no fetch, no key, no viem (`mandate-sign.ts` recovers signatures). Relative imports only: `node --test` imports
 * this module directly.
 */

import { dexOf, marketNameAllowed } from "./allow.ts";
import { canonicalJson } from "./canonical-json.ts";
import { VENUE_MAX_LEVERAGE } from "./market.ts";
import { sha256Hex } from "./sha256.ts";

export type BotId = "grid" | "dca" | "trend" | "earnings" | "legs" | "copy" | "plan";
export const BOT_IDS: readonly BotId[] = ["grid", "dca", "trend", "earnings", "legs", "copy", "plan"];
export type MandateNetwork = "mainnet" | "testnet";

export type Strategy = Readonly<{ id: BotId; version: number; paramsHash: string }>;

export type MandateV2 = Readonly<{
  version: 2;
  /** The person's Hyperliquid account and the bot's key the person approved there. */
  account: string;
  agent: string;
  network: MandateNetwork;
  chainId: number;
  /** This run: 0x and 16 hex digits — in every cloid the run sends. */
  runId: string;
  strategy: Strategy;
  /** The most the run may lose, in dollars — realised, fees, funding and the worst case of what is open. */
  maxLossUsd: number;
  /** The price the bot closes everything at; required for a grid and a DCA. */
  stopLine: number | null;
  riskPerTradeUsd: number;
  dailyLossUsd: number;
  maxNotionalUsd: number;
  maxLeverage: number;
  /** The person said yes to a leverage above the bot's own. */
  leverageConfirmed: boolean;
  markets: readonly string[];
  ordersPerHour: number;
  issuedAt: number;
  validUntil: number;
  /** When the key itself ends: a mandate never outlives its key. */
  keyValidUntil: number;
}>;

export type SignedMandate = MandateV2 & Readonly<{ signature: string }>;

export type BotRule = Readonly<{
  leverage: number;
  maxLeverage: number;
  ordersPerHour: number;
  needsStopLine: boolean;
  /** It may name a market of a dex on the engine's list (HIP-3): only a bot that keeps sessions and reports. */
  dexes: boolean;
  /** Markets a run names: null — 1 to 10; a number — exactly so many. */
  markets: number | null;
  /** Every order of its run only reduces a position: it never opens. */
  reduceOnly: boolean;
}>;

/** What each bot takes by default and at most. */
export const BOT_RULES: Readonly<Record<BotId, BotRule>> = {
  /* A grid has no ceiling of its own: the market's own maximum holds it, at most Hyperliquid's highest. */
  grid: { leverage: 2, maxLeverage: VENUE_MAX_LEVERAGE, ordersPerHour: 60, needsStopLine: true, dexes: false, markets: null, reduceOnly: false },
  dca: { leverage: 1, maxLeverage: 1, ordersPerHour: 6, needsStopLine: true, dexes: false, markets: null, reduceOnly: false },
  trend: { leverage: 3, maxLeverage: 3, ordersPerHour: 12, needsStopLine: false, dexes: false, markets: null, reduceOnly: false },
  earnings: { leverage: 1, maxLeverage: 1, ordersPerHour: 6, needsStopLine: false, dexes: true, markets: 1, reduceOnly: true },
  legs: { leverage: 2, maxLeverage: 2, ordersPerHour: 12, needsStopLine: false, dexes: true, markets: 2, reduceOnly: false },
  /* «Follow» (`follow.ts`): a leader's trades copied at the budget's share — Hyperliquid's own perps only, 1× unless
     the person says more, 3× at most; each opening with its stop at the fill, at the share of the loss limit its size is. */
  copy: { leverage: 1, maxLeverage: 3, ordersPerHour: 30, needsStopLine: false, dexes: false, markets: null, reduceOnly: false },
  /* «Hold this plan for me» (`hold.ts`): one person's plan on one of Hyperliquid's own perps — its stop the stop
     line, one entry at most the plan's risk; the lowest leverage the money backs, 3× at most. */
  plan: { leverage: 1, maxLeverage: 3, ordersPerHour: 6, needsStopLine: true, dexes: false, markets: 1, reduceOnly: false },
};

export const MANDATE = {
  /** A trade's risk by default: a tenth of the loss. */
  perTradeShare: 0.1,
  /** A day's loss by default: a quarter of it. */
  dailyShare: 0.25,
  /** What it may hold: 20 × the loss (the ceiling). */
  notionalPerLoss: 20,
  /** 7 days by default, 30 at most. */
  defaultMs: 7 * 86_400_000,
  maxMs: 30 * 86_400_000,
  /** A gap past the stop line, counted in the worst case: 2 % of what the stop closes. */
  gapBps: 200,
  /** The funding of the horizon, counted at 1.5 × the 30-day average against the position. */
  fundingSafety: 1.5,
  /** A run does not start with Hyperliquid's request budget for fewer days than this. */
  minActionDays: 7,
} as const;

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const RUN = /^0x[0-9a-f]{16}$/;
const HASH = /^0x[0-9a-f]{64}$/;
const money = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0 && Math.round(v * 100) === Math.round(v * 100 * 1e6) / 1e6;
const cents = (v: number) => Math.round(v * 100) / 100;

/** The sha256 of a bot's parameters, by canonical JSON: the same parameters, the same hash, wherever they were typed. */
export function paramsHash(params: unknown): string {
  return sha256Hex(canonicalJson(params));
}

/** A new run's id from 8 random bytes. */
export function newRunId(random: (n: number) => Uint8Array = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n))): string {
  return `0x${Array.from(random(8), (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export type MandateInput = Readonly<{
  account: string;
  agent: string;
  network: MandateNetwork;
  chainId: number;
  runId: string;
  strategy: Strategy;
  maxLossUsd: number;
  stopLine: number | null;
  markets: readonly string[];
  now: number;
  keyValidUntil: number;
  riskPerTradeUsd?: number;
  dailyLossUsd?: number;
  maxNotionalUsd?: number;
  maxLeverage?: number;
  leverageConfirmed?: boolean;
  ordersPerHour?: number;
  validUntil?: number;
}>;

/** A mandate as the defaults fill it — to show in words, check, and sign. */
export function draftMandate(input: MandateInput): MandateV2 {
  const bot = BOT_RULES[input.strategy.id];
  const loss = cents(input.maxLossUsd);
  return {
    version: 2,
    account: input.account.toLowerCase(),
    agent: input.agent.toLowerCase(),
    network: input.network,
    chainId: input.chainId,
    runId: input.runId,
    strategy: input.strategy,
    maxLossUsd: loss,
    stopLine: input.stopLine,
    riskPerTradeUsd: cents(input.riskPerTradeUsd ?? loss * MANDATE.perTradeShare),
    dailyLossUsd: cents(input.dailyLossUsd ?? loss * MANDATE.dailyShare),
    maxNotionalUsd: cents(input.maxNotionalUsd ?? loss * MANDATE.notionalPerLoss),
    maxLeverage: input.maxLeverage ?? bot.leverage,
    leverageConfirmed: input.leverageConfirmed ?? false,
    markets: [...input.markets],
    ordersPerHour: input.ordersPerHour ?? bot.ordersPerHour,
    issuedAt: input.now,
    validUntil: Math.min(input.validUntil ?? input.now + MANDATE.defaultMs, input.keyValidUntil),
    keyValidUntil: input.keyValidUntil,
  };
}

/** Why a mandate is not one the engine takes — a code and its words — or null. */
export type MandateProblem = Readonly<{ code: string; words: string }>;
const no = (code: string, words: string): MandateProblem => ({ code, words });

/** The rules of a mandate's own fields, signed or not. */
export function mandateProblem(m: MandateV2): MandateProblem | null {
  if (m.version !== 2) return no("VERSION", "This is not a version 2 mandate.");
  if (!ADDRESS.test(m.account) || !ADDRESS.test(m.agent)) return no("ADDRESS", "account and agent must be addresses.");
  if (m.account.toLowerCase() === m.agent.toLowerCase()) return no("ADDRESS", "The bot’s key must not be the account itself.");
  if (m.network !== "mainnet" && m.network !== "testnet") return no("NETWORK", "network must be mainnet or testnet.");
  if (!Number.isSafeInteger(m.chainId) || m.chainId <= 0) return no("CHAIN", "chainId must be the chain the wallet signs on.");
  if (!RUN.test(m.runId)) return no("RUN", "runId must be 0x and 16 hex digits.");
  if (!BOT_IDS.includes(m.strategy?.id) || !Number.isSafeInteger(m.strategy.version) || m.strategy.version < 1 || !HASH.test(m.strategy.paramsHash)) return no("STRATEGY", "strategy must name a bot, its version and its parameters’ sha256.");
  const bot = BOT_RULES[m.strategy.id];
  for (const [name, v] of [["maxLossUsd", m.maxLossUsd], ["riskPerTradeUsd", m.riskPerTradeUsd], ["dailyLossUsd", m.dailyLossUsd], ["maxNotionalUsd", m.maxNotionalUsd]] as const)
    if (!money(v)) return no("MONEY", `${name} must be dollars above zero, at most two decimals.`);
  if (m.riskPerTradeUsd > m.maxLossUsd) return no("PER_TRADE", "A trade’s risk cannot be above the run’s loss limit.");
  if (m.dailyLossUsd > m.maxLossUsd) return no("DAILY", "A day’s loss cannot be above the run’s loss limit.");
  if (m.maxNotionalUsd > m.maxLossUsd * MANDATE.notionalPerLoss + 1e-9) return no("NOTIONAL", `What a run holds is at most ${MANDATE.notionalPerLoss} × its loss limit.`);
  if (bot.needsStopLine && !(typeof m.stopLine === "number" && Number.isFinite(m.stopLine) && m.stopLine > 0)) return no("STOP_LINE", "A grid and a DCA need a stop line: the price they close everything at.");
  if (m.stopLine !== null && !(Number.isFinite(m.stopLine) && m.stopLine > 0)) return no("STOP_LINE", "The stop line must be a price above zero.");
  if (!Number.isInteger(m.maxLeverage) || m.maxLeverage < 1) return no("LEVERAGE", "maxLeverage must be a whole number from 1.");
  if (m.maxLeverage > bot.maxLeverage) return no("LEVERAGE", `${m.strategy.id} runs at ${bot.maxLeverage}× at most.`);
  if (m.maxLeverage > bot.leverage && !m.leverageConfirmed) return no("LEVERAGE_CONFIRM", `Above ${bot.leverage}× the person says yes to it first.`);
  if (!Array.isArray(m.markets) || m.markets.length === 0 || m.markets.length > 10) return no("MARKETS", "From 1 to 10 markets.");
  if (m.markets.some((c) => !marketNameAllowed(c))) return no("MARKETS", "A market is not on the engine’s list (never «*», never an unlisted dex).");
  if (new Set(m.markets).size !== m.markets.length) return no("MARKETS", "A market is named twice.");
  if (!bot.dexes && m.markets.some((c) => dexOf(c) !== "")) return no("MARKETS", `${m.strategy.id} trades Hyperliquid’s own perps only.`);
  if (bot.markets !== null && m.markets.length !== bot.markets) return no("MARKETS", `${m.strategy.id} names ${bot.markets} market${bot.markets === 1 ? "" : "s"}.`);
  if (!Number.isInteger(m.ordersPerHour) || m.ordersPerHour < 1 || m.ordersPerHour > 600) return no("PACE", "ordersPerHour must be from 1 to 600.");
  if (!Number.isSafeInteger(m.issuedAt) || !Number.isSafeInteger(m.validUntil) || !Number.isSafeInteger(m.keyValidUntil)) return no("TIME", "Times are whole ms.");
  if (m.validUntil <= m.issuedAt) return no("TIME", "validUntil must come after issuedAt.");
  if (m.validUntil - m.issuedAt > MANDATE.maxMs) return no("TIME", "A mandate lasts 30 days at most.");
  if (m.validUntil > m.keyValidUntil) return no("KEY", "A mandate cannot outlive its key.");
  return null;
}

/** The EIP-712 typed data a wallet signs for a version 2 mandate. */
export function mandateTypedData(m: MandateV2) {
  return {
    domain: { name: "RXN Mandate", version: "2", chainId: m.chainId },
    types: {
      Mandate: [
        { name: "account", type: "address" },
        { name: "agent", type: "address" },
        { name: "network", type: "string" },
        { name: "runId", type: "bytes8" },
        { name: "strategy", type: "string" },
        { name: "strategyVersion", type: "uint16" },
        { name: "paramsHash", type: "bytes32" },
        { name: "maxLossUsd", type: "string" },
        { name: "stopLine", type: "string" },
        { name: "riskPerTradeUsd", type: "string" },
        { name: "dailyLossUsd", type: "string" },
        { name: "maxNotionalUsd", type: "string" },
        { name: "maxLeverage", type: "uint8" },
        { name: "leverageConfirmed", type: "bool" },
        { name: "markets", type: "string" },
        { name: "ordersPerHour", type: "uint16" },
        { name: "issuedAt", type: "uint64" },
        { name: "validUntil", type: "uint64" },
        { name: "keyValidUntil", type: "uint64" },
      ],
    },
    primaryType: "Mandate" as const,
    message: {
      account: m.account.toLowerCase(),
      agent: m.agent.toLowerCase(),
      network: m.network === "mainnet" ? "Mainnet" : "Testnet",
      runId: m.runId,
      strategy: m.strategy.id,
      strategyVersion: m.strategy.version,
      paramsHash: m.strategy.paramsHash,
      maxLossUsd: moneyText(m.maxLossUsd),
      stopLine: m.stopLine === null ? "" : String(m.stopLine),
      riskPerTradeUsd: moneyText(m.riskPerTradeUsd),
      dailyLossUsd: moneyText(m.dailyLossUsd),
      maxNotionalUsd: moneyText(m.maxNotionalUsd),
      maxLeverage: m.maxLeverage,
      leverageConfirmed: m.leverageConfirmed,
      markets: m.markets.join(","),
      ordersPerHour: m.ordersPerHour,
      issuedAt: BigInt(m.issuedAt),
      validUntil: BigInt(m.validUntil),
      keyValidUntil: BigInt(m.keyValidUntil),
    },
  };
}

/** The typed data as a wallet's `eth_signTypedData_v4` takes it: the domain's type spelled out, the 64-bit times as decimals. */
export function mandateTypedDataJson(m: MandateV2): string {
  const t = mandateTypedData(m);
  return JSON.stringify({
    types: { EIP712Domain: [{ name: "name", type: "string" }, { name: "version", type: "string" }, { name: "chainId", type: "uint256" }], ...t.types },
    domain: t.domain,
    primaryType: t.primaryType,
    message: { ...t.message, issuedAt: String(t.message.issuedAt), validUntil: String(t.message.validUntil), keyValidUntil: String(t.message.keyValidUntil) },
  });
}

const moneyText = (usd: number): string => (Number.isInteger(usd) ? String(usd) : usd.toFixed(2));

/** A revocation: the person's signature that ends one run, whatever its mandate says. */
export type Revocation = Readonly<{ account: string; runId: string; revokedAt: number; chainId: number }>;

export function revocationTypedData(r: Revocation) {
  return {
    domain: { name: "RXN Mandate", version: "2", chainId: r.chainId },
    types: { Revoke: [{ name: "account", type: "address" }, { name: "runId", type: "bytes8" }, { name: "revokedAt", type: "uint64" }] },
    primaryType: "Revoke" as const,
    message: { account: r.account.toLowerCase(), runId: r.runId, revokedAt: BigInt(r.revokedAt) },
  };
}

/** The revoked runs, as `account:runId`. */
export type Revoked = ReadonlySet<string>;
export const revokedKey = (account: string, runId: string) => `${account.toLowerCase()}:${runId}`;

/** Where a mandate is used: the network, the bot's key and the chain of the signer that checks it. */
export type Venue = Readonly<{ network: MandateNetwork; agent: string; chainId: number }>;

/** Why a mandate is not one for this venue — signed on testnet and shown to mainnet, or for another key — or null. */
export function venueProblem(m: MandateV2, on: Venue | undefined): MandateProblem | null {
  if (!on) return null;
  if (m.network !== on.network) return no("NETWORK", `The mandate is for ${m.network}; this signer trades on ${on.network}.`);
  if (m.agent.toLowerCase() !== on.agent.toLowerCase()) return no("AGENT", "The mandate names another key than the one that signs.");
  if (m.chainId !== on.chainId) return no("CHAIN", "The mandate was signed for another chain.");
  return null;
}

/** Whether a mandate stands now: signed rules aside, in time and not revoked. */
export function mandateLive(m: MandateV2, now: number, revoked: Revoked): "REVOKED" | "ENDED" | "FUTURE" | null {
  if (revoked.has(revokedKey(m.account, m.runId))) return "REVOKED";
  if (now >= m.validUntil || now >= m.keyValidUntil) return "ENDED";
  if (m.issuedAt > now + 300_000) return "FUTURE";
  return null;
}

// ---------- The worst case before the start ----------

/** An entry the run may make: its price and its size in coins. */
export type Entry = Readonly<{ price: number; size: number }>;

export type LaunchRisk = Readonly<{
  /** All of it: to the stop, fees, the gap, the funding. */
  usd: number;
  toStop: number;
  fees: number;
  gap: number;
  funding: number;
  /** What it may hold at most, at the entries' prices; coins at most. */
  notional: number;
  coins: number;
}>;

export type RiskInput = Readonly<{
  side: "long" | "short";
  entries: readonly Entry[];
  stopLine: number;
  /** The fee of an entry and of the stop's exit, as fractions. */
  entryRate: number;
  exitRate: number;
  /** The funding the horizon may cost, in dollars (`fundingAllowance`). */
  fundingUsd: number;
  /** The dollars a gap is counted on; by default what the stop closes, at the stop. */
  gapBaseUsd?: number;
  gapBps?: number;
}>;

/**
 * The worst case of a run whose entries all fill and whose price then reaches its stop line: each entry's way to the
 * stop, every fee, a gap past the stop, the funding. Null when an entry stands beyond the stop (a long's at or under it).
 */
export function entriesRisk(input: RiskInput): LaunchRisk | null {
  const long = input.side === "long";
  let toStop = 0;
  let fees = 0;
  let coins = 0;
  let notional = 0;
  for (const e of input.entries) {
    if (!(e.price > 0 && e.size > 0)) continue;
    if (long ? e.price <= input.stopLine : e.price >= input.stopLine) return null;
    toStop += Math.abs(e.price - input.stopLine) * e.size;
    fees += e.price * e.size * input.entryRate;
    coins += e.size;
    notional += e.price * e.size;
  }
  fees += input.stopLine * coins * input.exitRate;
  const gap = ((input.gapBaseUsd ?? input.stopLine * coins) * (input.gapBps ?? MANDATE.gapBps)) / 10_000;
  const funding = Math.max(0, input.fundingUsd);
  return { usd: toStop + fees + gap + funding, toStop, fees, gap, funding, notional, coins };
}

/**
 * The entries a grid may hold at once, worst first: the cap of coins bought (a long grid) at its highest buy lines, or
 * sold (a short grid) at its lowest sell lines — a grid that turns its pairs never holds more than its cap, and no coin of
 * it was bought above its top buy line.
 */
export function gridEntries(input: Readonly<{ side: "long" | "short"; lines: readonly number[]; size: number; cap: number }>): readonly Entry[] {
  const opens = input.side === "long" ? input.lines.slice(0, -1).reverse() : input.lines.slice(1);
  const out: Entry[] = [];
  let left = input.cap;
  for (const price of opens) {
    if (left <= 1e-12) break;
    const size = Math.min(input.size, left);
    out.push({ price, size });
    left -= size;
  }
  return out;
}

/** The funding of a horizon against the position: the 30-day average rate an hour (above zero — longs pay), × safety. */
export function fundingAllowance(input: Readonly<{ side: "long" | "short"; ratePerHour: number; hours: number; notional: number }>): number {
  const against = input.side === "long" ? input.ratePerHour : -input.ratePerHour;
  return Math.max(0, against) * input.hours * input.notional * MANDATE.fundingSafety;
}

/** A trend run's worst case: one trade to its stop, a gap past it on all it may hold, the funding. */
export function trendRisk(input: Readonly<{ riskPerTradeUsd: number; maxNotionalUsd: number; fundingUsd: number; gapBps?: number }>): LaunchRisk {
  const gap = (input.maxNotionalUsd * (input.gapBps ?? MANDATE.gapBps)) / 10_000;
  const funding = Math.max(0, input.fundingUsd);
  return { usd: input.riskPerTradeUsd + gap + funding, toStop: input.riskPerTradeUsd, fees: 0, gap, funding, notional: input.maxNotionalUsd, coins: 0 };
}

/** A run already on a key, as the launch counts it. */
export type ActiveRun = Readonly<{ mandate: MandateV2 }>;

/** What the runs on one account and key stand to lose and hold together, and the markets they hold. */
export function keyLoad(account: string, runs: readonly ActiveRun[], now: number, revoked: Revoked): Readonly<{ lossUsd: number; notionalUsd: number; markets: ReadonlySet<string> }> {
  let lossUsd = 0;
  let notionalUsd = 0;
  const markets = new Set<string>();
  for (const { mandate } of runs) {
    if (mandate.account.toLowerCase() !== account.toLowerCase() || mandateLive(mandate, now, revoked)) continue;
    lossUsd += mandate.maxLossUsd;
    notionalUsd += mandate.maxNotionalUsd;
    for (const c of mandate.markets) markets.add(c);
  }
  return { lossUsd, notionalUsd, markets };
}

export type LaunchInput = Readonly<{
  risk: LaunchRisk | null;
  runs: readonly ActiveRun[];
  revoked: Revoked;
  /** What the account is worth now. */
  accountValueUsd: number;
  now: number;
  /** Days of Hyperliquid's request budget at the bot's pace; null — not read. */
  actionDays?: number | null;
  /** The person holds a position or an order of their own on one of the markets — for Earnings Guard, the position it guards. */
  personOnMarket?: boolean;
  /** Where it runs: a mandate for another network, key or chain is refused (live; Practice has none). */
  on?: Venue;
}>;

/** Why a run may not start under this mandate — or null when its worst case fits and nothing else holds it. */
export function launchProblem(m: MandateV2, input: LaunchInput): MandateProblem | null {
  const own = mandateProblem(m);
  if (own) return own;
  const venue = venueProblem(m, input.on);
  if (venue) return venue;
  const live = mandateLive(m, input.now, input.revoked);
  if (live) return no(live, live === "REVOKED" ? "This run was revoked." : live === "ENDED" ? "The mandate has ended." : "The mandate is dated in the future.");
  /* A run's id is its own: two runs under one id would share their cloids, their revocation and their place in the sum. */
  if (input.runs.some((r) => r.mandate !== m && r.mandate.runId === m.runId && !mandateLive(r.mandate, input.now, input.revoked))) return no("RUN_TAKEN", "Another run already goes under this run id: draw up a new one.");
  if (!input.risk) return no("STOP_SIDE", "An entry stands beyond the stop line: the stop line must be under every buy (above every sell).");
  if (input.risk.usd > m.maxLossUsd + 1e-9) return no("RISK", `The worst case is $${input.risk.usd.toFixed(2)}, above the $${m.maxLossUsd} loss limit.`);
  if (input.risk.notional > m.maxNotionalUsd + 1e-9) return no("NOTIONAL", `It may hold $${input.risk.notional.toFixed(2)}, above the $${m.maxNotionalUsd} the mandate allows.`);
  if (m.strategy.id === "trend" && m.riskPerTradeUsd + input.risk.gap > m.maxLossUsd + 1e-9) return no("RISK", "One trade and a gap past its stop are above the loss limit.");
  /* Earnings Guard is the one bot on the person's own position: it must be there, and nothing of another run beside it. */
  if (BOT_RULES[m.strategy.id].reduceOnly) {
    if (!input.personOnMarket) return no("NO_POSITION", "Earnings Guard guards a position you hold: there is none on this market.");
  } else if (input.personOnMarket) return no("PERSON", "You hold a position or an order on this market: a bot’s market is its own.");
  const load = keyLoad(m.account, input.runs.filter((r) => r.mandate !== m), input.now, input.revoked);
  const taken = m.markets.find((c) => load.markets.has(c));
  if (taken) return no("MARKET_TAKEN", `Another run holds ${taken}: one market, one run.`);
  if (load.lossUsd + m.maxLossUsd > input.accountValueUsd + 1e-9) return no("KEY_LOSS", `All runs on this key together could lose $${(load.lossUsd + m.maxLossUsd).toFixed(2)}, more than the account’s $${input.accountValueUsd.toFixed(2)}.`);
  if (typeof input.actionDays === "number" && input.actionDays < MANDATE.minActionDays) return no("ACTIONS", `Hyperliquid’s request budget lasts ${Math.floor(input.actionDays)} days at this pace; a run needs ${MANDATE.minActionDays}.`);
  return null;
}

// ---------- Every order ----------

/** One realised change of the run's dollars: a fill's PnL less its fees, or a funding payment. */
export type PnlRow = Readonly<{ time: number; pnl: number; key: string }>;

/** The deepest fall of the realised dollars from their high-water mark, from `from` on: what was lost stays lost. */
export function deepestFall(rows: readonly PnlRow[], from: number, to = Number.POSITIVE_INFINITY): number {
  const seen = new Set<string>();
  let cum = 0;
  let peak = 0;
  let deepest = 0;
  for (const row of [...rows].sort((a, b) => a.time - b.time)) {
    if (row.time < from || row.time >= to || seen.has(row.key)) continue;
    seen.add(row.key);
    cum += row.pnl;
    peak = Math.max(peak, cum);
    deepest = Math.max(deepest, peak - cum);
  }
  return deepest;
}

/** The start of the UTC day of a moment. */
export const utcDay = (t: number) => Math.floor(t / 86_400_000) * 86_400_000;

export type RunUsage = Readonly<{
  /** Lost since the mandate — and since the UTC day began. */
  lostUsd: number;
  dayLostUsd: number;
  /** At risk now: what is held to the stop line (or its stops), every resting entry to the stop line. */
  openRiskUsd: number;
  heldNotionalUsd: number;
  /** Opening orders sent in the last hour. */
  opensLastHour: number;
}>;

/** The usage of a run from its realised rows and its open risk. */
export function runUsage(m: MandateV2, rows: readonly PnlRow[], open: Readonly<{ riskUsd: number; notionalUsd: number }>, opens: readonly number[], now: number): RunUsage {
  return {
    lostUsd: deepestFall(rows, m.issuedAt),
    dayLostUsd: deepestFall(rows, Math.max(m.issuedAt, utcDay(now))),
    openRiskUsd: open.riskUsd,
    heldNotionalUsd: open.notionalUsd,
    opensLastHour: opens.filter((t) => t > now - 3_600_000 && t <= now).length,
  };
}

export type BotOrder = Readonly<{
  coin: string;
  side: "buy" | "sell";
  price: number;
  size: number;
  leverage: number;
  /** It only reduces the run's position: a way out. */
  reduces: boolean;
  /** The stop that bounds it when it opens (a trend's); null — the run's stop line bounds it. */
  stop: number | null;
  /** The fee of its exit at the stop, as a fraction. */
  exitRate: number;
}>;

/** The slippage an order's own risk reserves on each side: 10 bps. */
export const ORDER_SLIPPAGE = 0.001;

/**
 * An order's risk as the mandate counts it: its way to the bound that stops it, the fee in and the fee out, and the
 * slippage of both orders that take (10 bps each) — what a stop costs when nothing gaps. A gap past it is what the start's
 * worst case reserves.
 */
export function orderRiskUsd(price: number, bound: number, size: number, exitRate: number): number {
  return Math.abs(price - bound) * size + (price + bound) * size * (exitRate + ORDER_SLIPPAGE);
}

/** Why the mandate does not let this order go — a code and words — or null when it fits. */
export function orderProblem(m: MandateV2, order: BotOrder, usage: RunUsage, now: number, revoked: Revoked, on?: Venue): MandateProblem | null {
  const venue = venueProblem(m, on);
  if (venue) return venue;
  const live = mandateLive(m, now, revoked);
  if (live) return no(live, live === "REVOKED" ? "This run was revoked." : "The mandate is not in time.");
  if (!m.markets.includes(order.coin) || !marketNameAllowed(order.coin)) return no("MARKET", `${order.coin} is not this run’s market.`);
  if (!(order.price > 0 && order.size > 0)) return no("SIZE", "An order needs a price and a size.");
  if (order.reduces) return null;
  if (BOT_RULES[m.strategy.id]?.reduceOnly) return no("REDUCE_ONLY", "This bot only makes a position smaller: it never opens or adds.");
  if (order.leverage > m.maxLeverage) return no("LEVERAGE", `Leverage ${order.leverage}× is above the run’s ${m.maxLeverage}×.`);
  if (usage.opensLastHour >= m.ordersPerHour) return no("PACE", `${m.ordersPerHour} opening orders an hour at most.`);
  if (usage.dayLostUsd >= m.dailyLossUsd - 1e-9) return no("DAILY", `The day’s loss reached $${m.dailyLossUsd}: the run pauses to the next UTC day.`);
  const long = order.side === "buy";
  const bound = order.stop ?? m.stopLine;
  if (bound === null) return no("NO_STOP", "An order that opens needs its stop.");
  if (long ? order.price <= bound : order.price >= bound) return no("STOP_SIDE", "An entry beyond its stop.");
  if (m.stopLine !== null && (long ? order.price <= m.stopLine : order.price >= m.stopLine)) return no("STOP_LINE", "No entry beyond the stop line.");
  const risk = orderRiskUsd(order.price, bound, order.size, order.exitRate);
  if ((m.strategy.id === "trend" || m.strategy.id === "plan") && risk > m.riskPerTradeUsd + 1e-9) return no("PER_TRADE", `This trade risks $${risk.toFixed(2)}; one trade may risk $${m.riskPerTradeUsd}.`);
  const left = m.maxLossUsd - usage.lostUsd - usage.openRiskUsd;
  if (risk > left + 1e-9) return no("LOSS", `This order risks $${risk.toFixed(2)}; $${Math.max(0, left).toFixed(2)} of the $${m.maxLossUsd} loss limit is left.`);
  if (usage.heldNotionalUsd + order.price * order.size > m.maxNotionalUsd + 1e-9) return no("NOTIONAL", `It would hold more than the $${m.maxNotionalUsd} the mandate allows.`);
  return null;
}

/** The mandate in words a person reads before signing: the numbers; the page writes them in its language. */
export function mandateTerms(m: MandateV2) {
  return {
    bot: m.strategy.id,
    maxLossUsd: m.maxLossUsd,
    stopLine: m.stopLine,
    riskPerTradeUsd: m.riskPerTradeUsd,
    dailyLossUsd: m.dailyLossUsd,
    maxNotionalUsd: m.maxNotionalUsd,
    maxLeverage: m.maxLeverage,
    markets: m.markets,
    ordersPerHour: m.ordersPerHour,
    until: m.validUntil,
  };
}
