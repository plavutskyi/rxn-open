/**
 * RXN's bots on RXN's own server: the rules every bot the server runs is held to, whatever a
 * request, a page or a fault of the server's own code asks — the key's approval, the markets, the ceilings, the words a
 * person signs to start, change or stop a bot, and the check of every action right before the server's key signs it.
 *
 * Stage 1 (behind `RXN_BOTS_SERVER`, `lib/bots-server/`): the key lives on RXN's server, sealed under one secret of the
 * deployment — no enclave yet (that is stage 2). So the ceilings are code, never settings:
 *
 * - **The key** is a Hyperliquid agent approved by the person's own wallet under the name «RXN 24/7» for a few days
 *   (`serverApproveAgentAction`): it trades and can never withdraw — Hyperliquid itself refuses a withdrawal or a send
 *   signed by an agent. A deposit into a vault (`vaultTransfer`) Hyperliquid does take from an agent (testnet, 24.11): the
 *   server's signer never signs one (`NEVER`). Its own name, so the browser's «RXN» key, the desktop's and MCP's live
 *   beside it.
 * - **Markets**: the most liquid of Hyperliquid's own perps by name (`SERVER_MARKETS`), and on mainnet the engine's own
 *   list on the facts read now (`allow.ts` `marketRefusal`). A HIP-3 market never: its sessions and closures want an
 *   executor that pauses before them, which stage 1 does not have.
 * - **A bot loses at most $100**: its loss limit is at most that, and its worst case — every line filled and the price
 *   at the stop line, or its margin when it is liquidated first (`engine/grid-liquidation.ts`) — with a reserve for a gap
 *   past the stop, stands under the limit before it starts (`serverBotRefusal`).
 * - **Leverage** 2× at most, isolated. **Its largest position** at most 20 × its loss limit (as the mandate), and
 *   **every bot of the server together** at most `SERVER_LIMITS.totalNotionalUsd` — a deployment may lower that total,
 *   never raise it (`serverTotalCap`). Two bots an account, ten on the server in the beta. A pass reads ≈ 64–110 of
 *   Hyperliquid's weight a bot (testnet, 18.11); Hyperliquid counts 1 200 a minute **by the caller's IP**, not by the
 *   account — and the server's IP is shared with the site's other rounds and requests. So a pass spends at most
 *   `SERVER_LIMITS.passWeight` of it: the bots past that wait for the next minute, the one stepped longest ago first.
 * - **The signer's own check** (`serverActionProblem`): an order, a cancel by the bot's own ids or the bot's market's
 *   leverage — nothing else; a market on the list by name, its asset as Hyperliquid lists it now; only orders whose id
 *   carries the bot's own prefix; a line post-only inside the bot's range and never larger than its size; a line that
 *   opens only on its own side, only while it may open and only within the room Hyperliquid shows now; a stop only
 *   reduce-only at the bot's stop line, and it and a close never larger than the bot can hold. Its figures come from the
 *   bot's record and from Hyperliquid read now. The record is sealed whole by the server with a sequence the store never
 *   takes back (`lib/bots-server/seal.ts` `sealBot`, `store.ts` `saveBot`): one written to the store without the
 *   deployment's secret, or put back from before, is not driven at all. What the store's token alone still can do is put
 *   back an older record together with the store's own count of it — a bot the person signed for, driven again within its
 *   signed terms, every check here against Hyperliquid now, and its loss counted from Hyperliquid's own fills of its ids
 *   since its start. It does not hold against whoever holds that secret.
 *
 * Pure: no clock, no network, no key, no viem — the page that starts a bot reaches it as it reaches the mandate.
 * Relative imports only: `node --test` imports this module directly.
 */

import { isEvmAddress } from "./address.ts";
import { NEVER, marketRefusal, type MarketFacts } from "./allow.ts";

export type ServerNetwork = "mainnet" | "testnet";

/* ------------------------------------------------------------- the key -- */

/** The name the person's wallet approves the server's key under: its own, so it replaces none of RXN's other keys. */
export const SERVER_AGENT_NAME = "RXN 24/7";
/** How long the approval lives unless the person chooses otherwise, and the most it may: a month. */
export const SERVER_AGENT_DAYS = 7;
export const SERVER_AGENT_MAX_DAYS = 30;
export const SERVER_AGENT_DAY_CHOICES = [7, 30] as const;
/**
 * In its last ten minutes the server's key starts nothing and its bots end, their orders taken off while the key still
 * signs: an action signed later could reach Hyperliquid after the key is gone.
 */
export const SERVER_AGENT_END_MARGIN_MS = 10 * 60_000;

/** A lifetime the person may choose: a whole number of days from one to thirty; anything else is the default week. */
export function serverAgentDays(value: unknown): number {
  const days = typeof value === "string" ? Number(value) : value;
  return typeof days === "number" && Number.isInteger(days) && days >= 1 && days <= SERVER_AGENT_MAX_DAYS ? days : SERVER_AGENT_DAYS;
}

/** The name an approval carries: the key's name and its end, as Hyperliquid reads it (`<name> valid_until <ms>`). */
export function serverAgentName(validUntil: number): string {
  if (!Number.isSafeInteger(validUntil) || validUntil <= 0) throw new Error("An approval ends at a time in milliseconds.");
  return `${SERVER_AGENT_NAME} valid_until ${validUntil}`;
}

/** The end an approval of the server's key names, or null for a name that is not the server's. */
export function serverAgentNameUntil(name: unknown): number | null {
  const match = typeof name === "string" ? /^RXN 24\/7 valid_until (\d{13})$/.exec(name) : null;
  const until = match ? Number(match[1]) : Number.NaN;
  return Number.isSafeInteger(until) ? until : null;
}

/** Whether a name Hyperliquid lists (`extraAgents`) is the server key's, ending or not. */
export const isServerAgentName = (name: unknown): boolean => typeof name === "string" && (name === SERVER_AGENT_NAME || serverAgentNameUntil(name) !== null);

export type ServerApproval = Readonly<{ type: "approveAgent"; hyperliquidChain: "Mainnet" | "Testnet"; signatureChainId: `0x${string}`; agentAddress: string; agentName: string; nonce: number }>;

/**
 * The approval of the server's key the person's own wallet signs — the same action as the browser key's
 * (`agent-key.ts` `approveAgentAction`: its fields in the order Hyperliquid hashes them), under the server's name. The
 * page asks the wallet for it and sends it to Hyperliquid itself; the server never sees it signed.
 *
 * Its «Turn off» is the same action naming an address nobody keeps (as the browser key's, `lib/trading/approvals.ts`):
 * Hyperliquid drops the server's key at once — the person's own way out, whatever RXN's server does.
 */
export function serverApproveAgentAction(input: Readonly<{ agent: string; signatureChainId: number; nonce: number; validUntil: number; chain?: "Mainnet" | "Testnet" }>): ServerApproval {
  if (!isEvmAddress(input.agent)) throw new Error("Not an EVM address.");
  if (!Number.isSafeInteger(input.signatureChainId) || input.signatureChainId <= 0) throw new Error("A chain id is a positive whole number.");
  return {
    type: "approveAgent",
    hyperliquidChain: input.chain ?? "Mainnet",
    signatureChainId: `0x${input.signatureChainId.toString(16)}`,
    agentAddress: input.agent.toLowerCase(),
    agentName: serverAgentName(input.validUntil),
    nonce: input.nonce,
  };
}

/* --------------------------------------------------------- the markets -- */

/** The markets a server bot trades in stage 1: Hyperliquid's own perps, the most liquid, by name. */
export const SERVER_MARKETS = ["BTC", "ETH", "SOL", "HYPE"] as const;

export const isServerMarket = (coin: unknown): boolean => typeof coin === "string" && (SERVER_MARKETS as readonly string[]).includes(coin);

/* -------------------------------------------------------- the ceilings -- */

export const SERVER_LIMITS = {
  /** The most one bot may lose in stage 1, dollars. */
  maxLossUsd: 100,
  /** Leverage at most, isolated. */
  maxLeverage: 2,
  /** A bot's largest position at most this many times its loss limit. */
  notionalPerLoss: 20,
  /** Every server bot's largest position together, dollars. */
  totalNotionalUsd: 25_000,
  botsPerAccount: 2,
  /** Bots on the whole server: ten in the beta. */
  bots: 10,
  /**
   * Hyperliquid's read weight one pass may spend, of the 1 200 a minute it allows an IP — shared with the site's other
   * rounds: well under half, so the rest keep their room.
   */
  passWeight: 600,
  /**
   * What one bot's turn reads, as counted: ≈ 64–110 on testnet, and the account's ledger of transfers (20) —
   * more in a turn that asks orders by their ids.
   */
  botWeight: 140,
  /**
   * What one market maker's turn reads: testnet 01.12 — 111 on average, 168 at most a pass (its orders are asked for by
   * their ids more often, and its fills read every pass); the pass counts each by its own kind.
   */
  mmWeight: 180,
  /**
   * Market makers on the whole server in stage 1: three turns of 180 and a page of fills every ten minutes each fit one
   * pass's 600 every minute, so each steps once a minute; a fourth would step every other minute.
   */
  mmBots: 3,
  /** One page of fills (2 000 rows: 20 and one a twenty rows) its loss count reads every ten minutes, at most five. */
  fillsPageWeight: 120,
  /** What the worst case keeps aside for a gap past the stop line: a share of the largest position. */
  gapShare: 0.01,
  /** RXN's fee an order of a server bot may carry at most, in tenths of a basis point (0.02 %, an order that takes). */
  builderTenths: 20,
} as const;

/** The server's total as the deployment sets it (`RXN_BOTS_MAX_TOTAL_USD`): lower than the code's, never higher. */
export function serverTotalCap(value: string | undefined): number {
  const asked = Number(value?.trim() ?? "");
  return Number.isFinite(asked) && asked > 0 ? Math.min(asked, SERVER_LIMITS.totalNotionalUsd) : SERVER_LIMITS.totalNotionalUsd;
}

/** The reserve a bot's worst case keeps for a gap past its stop line. */
export const gapReserveUsd = (notionalUsd: number): number => Math.max(0, notionalUsd) * SERVER_LIMITS.gapShare;

export type ServerBotAsk = Readonly<{
  coin: string;
  network: ServerNetwork;
  /** The market's facts read now; null — not read (on mainnet nothing starts on a guess). */
  facts: MarketFacts | null;
  leverage: number;
  maxLossUsd: number;
  /** What the bot loses at worst as its own arithmetic says (`grid.ts` `gridPreview().worst`), dollars. */
  worstUsd: number;
  /** Its largest position, dollars. */
  notionalUsd: number;
  /** Every other live bot of the server's largest position, dollars. */
  othersNotionalUsd: number;
  /** The server's total now (`serverTotalCap`). */
  totalCapUsd: number;
  /** Live bots of this account, and of the whole server, before this one. */
  accountBots: number;
  serverBots: number;
}>;

export const SERVER_REFUSALS = ["MARKET", "MARKET_UNREAD", "MARKET_FACTS", "LEVERAGE", "LOSS", "WORST", "NOTIONAL", "TOTAL", "ACCOUNT_BOTS", "SERVER_BOTS"] as const;
export type ServerRefusalCode = (typeof SERVER_REFUSALS)[number];
export type ServerRefusal = Readonly<{ code: ServerRefusalCode; words: string }>;

const no = (code: ServerRefusalCode, words: string): ServerRefusal => ({ code, words });

/** Why the server would not run this bot: its market, its leverage, its loss, its size, the server's room — or null. */
export function serverMarketRefusal(coin: string, network: ServerNetwork, facts: MarketFacts | null): ServerRefusal | null {
  if (!isServerMarket(coin)) return no("MARKET", `A server bot trades ${SERVER_MARKETS.join(", ")} only.`);
  /* Testnet's books are thin by nature: there the list's own thresholds (mainnet's) would refuse every market. */
  if (network === "testnet") return null;
  if (!facts || facts.coin !== coin) return no("MARKET_UNREAD", "The market was not read: nothing starts on a guess.");
  const refusal = marketRefusal(facts);
  return refusal ? no("MARKET_FACTS", `The market is off the bots' list now (${refusal}).`) : null;
}

export function serverBotRefusal(ask: ServerBotAsk): ServerRefusal | null {
  const market = serverMarketRefusal(ask.coin, ask.network, ask.facts);
  if (market) return market;
  if (!Number.isInteger(ask.leverage) || ask.leverage < 1 || ask.leverage > SERVER_LIMITS.maxLeverage) return no("LEVERAGE", `A server bot trades at 1× to ${SERVER_LIMITS.maxLeverage}×, isolated.`);
  if (!Number.isFinite(ask.maxLossUsd) || ask.maxLossUsd <= 0 || ask.maxLossUsd > SERVER_LIMITS.maxLossUsd) return no("LOSS", `A server bot’s loss limit is above $0 and at most $${SERVER_LIMITS.maxLossUsd}.`);
  if (!Number.isFinite(ask.worstUsd) || !Number.isFinite(ask.notionalUsd) || ask.notionalUsd <= 0) return no("WORST", "The bot’s worst case was not counted.");
  if (ask.worstUsd + gapReserveUsd(ask.notionalUsd) > ask.maxLossUsd + 1e-9) return no("WORST", "At its stop line, with a reserve for a gap, the bot could lose more than its loss limit: fewer lines, a smaller amount an order or a narrower range.");
  if (ask.notionalUsd > ask.maxLossUsd * SERVER_LIMITS.notionalPerLoss + 1e-9) return no("NOTIONAL", `A server bot holds at most ${SERVER_LIMITS.notionalPerLoss} × its loss limit.`);
  if (!(ask.othersNotionalUsd + ask.notionalUsd <= Math.min(ask.totalCapUsd, SERVER_LIMITS.totalNotionalUsd) + 1e-9)) return no("TOTAL", "The server’s bots hold as much as they may together now. Try again later.");
  if (ask.accountBots >= SERVER_LIMITS.botsPerAccount) return no("ACCOUNT_BOTS", `An account runs at most ${SERVER_LIMITS.botsPerAccount} bots on the server.`);
  if (ask.serverBots >= SERVER_LIMITS.bots) return no("SERVER_BOTS", "The server runs as many bots as it may now. Try again later.");
  return null;
}

/* ---------------------------------------------------- the signed words -- */

/** What a person's signed request asks of the server. */
export const SERVER_REQUEST_OPS = ["key", "start", "change", "pause", "resume", "stop", "revoke"] as const;
export type ServerRequestOp = (typeof SERVER_REQUEST_OPS)[number];
/** The ways out: they go whenever the server holds the person's key, even with the server's switch off. */
export const SERVER_WAYS_OUT: readonly ServerRequestOp[] = ["pause", "stop", "revoke"];

/** A signature is good for five minutes at most from when it was made, and for one request (its nonce). */
export const SERVER_REQUEST_TTL_MS = 5 * 60_000;
/** How far ahead of the server's clock a wallet's clock may be. */
export const SERVER_REQUEST_SKEW_MS = 60_000;

export type ServerRequest = Readonly<{
  account: string;
  network: ServerNetwork;
  /** The site the person signed on: a signature for another site's words is refused. */
  host: string;
  op: ServerRequestOp;
  /** The bot's id for an op on one bot; «» otherwise. */
  bot: string;
  /** What is asked, in words (`serverRequestTerms`): the server writes them again from the request and they must match. */
  terms: string;
  /** 32 random bytes, `0x` and 64 hex digits: taken once. */
  nonce: string;
  issuedAt: number;
  expiresAt: number;
  /** The chain the wallet signs on: the domain names it, as the mandate's does. */
  chainId: number;
}>;

/** The EIP-712 typed data a wallet signs for a request to the server's bots. */
export function serverRequestTypedData(r: ServerRequest) {
  return {
    domain: { name: "RXN Bots", version: "1", chainId: r.chainId },
    types: {
      Request: [
        { name: "account", type: "address" },
        { name: "network", type: "string" },
        { name: "host", type: "string" },
        { name: "op", type: "string" },
        { name: "bot", type: "string" },
        { name: "terms", type: "string" },
        { name: "nonce", type: "bytes32" },
        { name: "issuedAt", type: "uint64" },
        { name: "expiresAt", type: "uint64" },
      ],
    },
    primaryType: "Request" as const,
    message: {
      account: r.account.toLowerCase(),
      network: r.network,
      host: r.host,
      op: r.op,
      bot: r.bot,
      terms: r.terms,
      nonce: r.nonce.toLowerCase(),
      issuedAt: BigInt(r.issuedAt),
      expiresAt: BigInt(r.expiresAt),
    },
  };
}

/** The same typed data as a wallet's `eth_signTypedData_v4` takes it: the domain's type spelled out, the times as decimals. */
export function serverRequestTypedDataJson(r: ServerRequest): string {
  const t = serverRequestTypedData(r);
  return JSON.stringify({
    types: { EIP712Domain: [{ name: "name", type: "string" }, { name: "version", type: "string" }, { name: "chainId", type: "uint256" }], ...t.types },
    domain: t.domain,
    primaryType: t.primaryType,
    message: { ...t.message, issuedAt: String(t.message.issuedAt), expiresAt: String(t.message.expiresAt) },
  });
}

export type ServerRequestProblem = "SHAPE" | "OP" | "NETWORK" | "HOST" | "STALE" | "EARLY" | "LONG";

/** Why a request's words do not stand before its signature is read — or null. Its signature and nonce are the server's to check. */
export function serverRequestProblem(r: ServerRequest, now: number, expect: Readonly<{ network: ServerNetwork; host: string }>): ServerRequestProblem | null {
  if (!isEvmAddress(r.account) || !/^0x[0-9a-fA-F]{64}$/.test(r.nonce) || typeof r.bot !== "string" || r.bot.length > 32 || typeof r.terms !== "string" || r.terms.length > 400) return "SHAPE";
  if (!Number.isSafeInteger(r.chainId) || r.chainId <= 0 || !Number.isSafeInteger(r.issuedAt) || !Number.isSafeInteger(r.expiresAt)) return "SHAPE";
  if (!(SERVER_REQUEST_OPS as readonly string[]).includes(r.op)) return "OP";
  if (r.network !== expect.network) return "NETWORK";
  if (r.host !== expect.host) return "HOST";
  if (r.expiresAt <= now) return "STALE";
  if (r.issuedAt > now + SERVER_REQUEST_SKEW_MS) return "EARLY";
  if (r.expiresAt - r.issuedAt > SERVER_REQUEST_TTL_MS || r.expiresAt < r.issuedAt) return "LONG";
  return null;
}

/** A grid as the person asks the server for it: every number the bot is built from. */
export type ServerGridTerms = Readonly<{
  coin: string;
  side: "long" | "short";
  lower: number;
  upper: number;
  lines: number;
  spacing: "arithmetic" | "geometric";
  perOrderUsd: number;
  leverage: number;
  maxLossUsd: number;
}>;

/**
 * A DCA as the person asks the server for it: every number its run is built from (`engine/bots/dca.ts`
 * `DcaParams`, less the lot the server reads from the market itself). Long only, 1× only, as the DCA engine runs it.
 */
export type ServerDcaTerms = Readonly<{
  coin: string;
  /** Dollars each scheduled buy is worth. */
  amountUsd: number;
  everyHours: number;
  /** Scheduled buys: the horizon is buys × everyHours. */
  buys: number;
  /** Extra buys on the way down: up to five, each `dipShare` further under the first buy, each `amountUsd × dipMultiplier`. */
  dipSteps: number;
  dipShare: number;
  dipMultiplier: number;
  /** No buy above this price. */
  priceCap: number;
  /** The price it closes everything at; its stop rests there on the exchange. */
  stopLine: number;
  maxLossUsd: number;
}>;

/**
 * A market maker as the person asks the server for it: every number it runs on (`engine/bots/mm.ts` `MmParams`,
 * less the lot the server reads from the market itself), its leverage and its loss limit.
 */
export type ServerMmTerms = Readonly<{
  coin: string;
  /** Dollars each order is worth. */
  quoteUsd: number;
  /** The most its inventory may be worth, dollars, at the middle of its band. */
  maxInventoryUsd: number;
  /** Its band: a long is closed at `lower`, a short at `upper`; its stop rests there on the exchange. */
  lower: number;
  upper: number;
  /** How far from the price its orders rest, basis points; 0 — at the best bid and ask. */
  offsetBps: number;
  bias: "neutral" | "long" | "short";
  /** The move in five minutes, basis points, that pauses its orders that open. */
  pauseBps: number;
  /** It ends once it traded this much, dollars; 0 — no target. */
  volumeUsd: number;
  leverage: number;
  maxLossUsd: number;
}>;

const num = (value: number) => (Number.isFinite(value) ? String(value) : "?");

/** A period as the words say it: every hour, every 4 hours, every day, every week. */
const everyWords = (hours: number) => (hours === 168 ? "every week" : hours === 24 ? "every day" : hours === 1 ? "every hour" : `every ${num(hours)} hours`);

/** The words of a DCA's start: its market, buys, period, dips, cap, stop line and loss limit. */
export function serverDcaWords(d: ServerDcaTerms): string {
  const dips = d.dipSteps > 0 ? `, ${num(d.dipSteps)} dip buys each ${num(d.dipShare * 100)}% lower at ${num(d.dipMultiplier)}×` : "";
  return `Start a DCA on ${d.coin}: $${num(d.amountUsd)} ${everyWords(d.everyHours)}, ${num(d.buys)} buys${dips}, no buy above ${num(d.priceCap)}, stop line ${num(d.stopLine)}, 1× long, loss limit $${num(d.maxLossUsd)}.`;
}

/** The words of a market maker's start: its market, its order, its inventory, its band, where it rests, its side, its pause, its target, its leverage and its loss limit. */
export function serverMmWords(m: ServerMmTerms): string {
  const where = m.offsetBps > 0 ? `${num(m.offsetBps)} bps from the middle` : "at the best bid and ask";
  const side = m.bias === "neutral" ? "either side" : `${m.bias} side only`;
  const target = m.volumeUsd > 0 ? `until $${num(m.volumeUsd)} traded` : "no volume target";
  return `Start a market maker on ${m.coin}: $${num(m.quoteUsd)} an order, at most $${num(m.maxInventoryUsd)} held, band ${num(m.lower)}–${num(m.upper)}, ${where}, ${side}, pause on a ${num(m.pauseBps / 100)}% move in 5 minutes, ${target}, ${num(m.leverage)}× isolated, loss limit $${num(m.maxLossUsd)}.`;
}

/** Whether an account's market maker terms are whole: every number there and finite, a market and a side named. Their sense is the start's to check. */
export function mmTermsOf(raw: unknown): ServerMmTerms | null {
  const m = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (!m) return null;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const coin = typeof m.coin === "string" ? m.coin : null;
  const bias = m.bias === "neutral" || m.bias === "long" || m.bias === "short" ? m.bias : null;
  const [quoteUsd, maxInventoryUsd, lower, upper, offsetBps, pauseBps, volumeUsd, leverage, maxLossUsd] = [n(m.quoteUsd), n(m.maxInventoryUsd), n(m.lower), n(m.upper), n(m.offsetBps), n(m.pauseBps), n(m.volumeUsd), n(m.leverage), n(m.maxLossUsd)];
  if (!coin || !bias || quoteUsd === null || maxInventoryUsd === null || lower === null || upper === null || offsetBps === null || pauseBps === null || volumeUsd === null || leverage === null || maxLossUsd === null) return null;
  return { coin, quoteUsd, maxInventoryUsd, lower, upper, offsetBps, bias, pauseBps, volumeUsd, leverage, maxLossUsd };
}

/** Whether an account's DCA terms are whole: every number there and finite, a market named. Their sense is the start's to check. */
export function dcaTermsOf(raw: unknown): ServerDcaTerms | null {
  const d = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (!d) return null;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const coin = typeof d.coin === "string" ? d.coin : null;
  const [amountUsd, everyHours, buys, dipSteps, dipShare, dipMultiplier, priceCap, stopLine, maxLossUsd] = [n(d.amountUsd), n(d.everyHours), n(d.buys), n(d.dipSteps), n(d.dipShare), n(d.dipMultiplier), n(d.priceCap), n(d.stopLine), n(d.maxLossUsd)];
  if (!coin || amountUsd === null || everyHours === null || buys === null || dipSteps === null || dipShare === null || dipMultiplier === null || priceCap === null || stopLine === null || maxLossUsd === null) return null;
  return { coin, amountUsd, everyHours, buys, dipSteps, dipShare, dipMultiplier, priceCap, stopLine, maxLossUsd };
}

/**
 * The words a request says, the same on the page and on the server: what the wallet shows the person, and what the
 * server checks the signature against — written again from the request's own figures.
 */
export function serverRequestTerms(op: ServerRequestOp, input: Readonly<{ grid?: ServerGridTerms | null; dca?: ServerDcaTerms | null; mm?: ServerMmTerms | null; close?: boolean; replace?: boolean; days?: number }> = {}): string {
  switch (op) {
    case "key":
      return `${input.replace ? "Replace" : "Make"} RXN's 24/7 trading key for this account. It trades and cannot withdraw; RXN never moves money with it.`;
    case "start":
    case "change": {
      /* A DCA starts only: its terms never change in place (a new DCA is a new start). */
      if (input.dca) return op === "start" ? serverDcaWords(input.dca) : "";
      /* A market maker starts only, as a DCA does: new terms are a new start. */
      if (input.mm) return op === "start" ? serverMmWords(input.mm) : "";
      const g = input.grid;
      if (!g) return "";
      return `${op === "start" ? "Start" : "Change"} a ${g.side} grid on ${g.coin}: ${num(g.lower)}–${num(g.upper)}, ${num(g.lines)} lines ${g.spacing}, $${num(g.perOrderUsd)} an order, ${num(g.leverage)}× isolated, loss limit $${num(g.maxLossUsd)}.`;
    }
    case "pause":
      return "Pause this bot: its orders come off, its stop stays.";
    case "resume":
      return "Resume this bot.";
    case "stop":
      return input.close ? "Stop this bot and close what it holds." : "Stop this bot. What it holds stays open.";
    case "revoke":
      return "Stop every bot of this account on RXN's server and delete its key there.";
  }
}

/** Whether an account's grid terms are whole: a market, a side, a range, lines, an amount, a leverage, a loss limit. */
export function gridTermsOf(raw: unknown): ServerGridTerms | null {
  const g = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (!g) return null;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const coin = typeof g.coin === "string" ? g.coin : null;
  const side = g.side === "long" || g.side === "short" ? g.side : null;
  const spacing = g.spacing === "arithmetic" || g.spacing === "geometric" ? g.spacing : null;
  const [lower, upper, lines, perOrderUsd, leverage, maxLossUsd] = [n(g.lower), n(g.upper), n(g.lines), n(g.perOrderUsd), n(g.leverage), n(g.maxLossUsd)];
  if (!coin || !side || !spacing || lower === null || upper === null || lines === null || perOrderUsd === null || leverage === null || maxLossUsd === null) return null;
  return { coin, side, lower, upper, lines, spacing, perOrderUsd, leverage, maxLossUsd };
}

/* ---------------------------------------------------- the signer's check -- */

/** The actions the server's key signs for a bot: its orders, its cancels by its own ids, its market's leverage. */
export const SERVER_ACTIONS = ["order", "cancelByCloid", "updateLeverage"] as const;

/**
 * A bot as its signer reads it right before a signature. Its figures come from the bot's record only where that record
 * is sealed (`lib/bots-server/seal.ts` `sealBot`: the server's own HMAC over what the person signed — market, lines,
 * size, side, leverage, builder); its market's asset and its room to open come from Hyperliquid, read now
 * (`lib/bots-server/pass.ts` `stepIoOf`) — never from the store.
 */
export type ServerGate = Readonly<{
  /** The bot's market by name: one of `SERVER_MARKETS`, whatever a record says. */
  coin: string;
  /** Its asset id as Hyperliquid's market list gives it now. */
  asset: number;
  /** The bot's own prefix of every order id: `0x`, its kind's tag (a grid's, a DCA's) and the bot's key — eight bytes at least. */
  prefix: string;
  side: "long" | "short";
  lower: number;
  upper: number;
  /** Where its stop on the exchange rests. */
  stopLine: number;
  /** The size of one line, coins: no line of it is larger. */
  lineSize: number;
  /** The most its lines can hold, coins: no stop and no close of it is larger. */
  heldSize: number;
  /**
   * Coins it may still open, as Hyperliquid shows the market now: the most its lines can hold, less the position held and
   * every order resting there that could open. Null — not read: nothing opens.
   */
  openRoom: number | null;
  /** It may open now: the switch on, the bot running, the server within its total. False — only ways out. */
  opens: boolean;
  /** RXN's builder address the bot's orders may carry; null — none may. */
  builder: string | null;
  /**
   * The kind of bot: none or `grid` — a grid, whose lines open on its side and close reduce-only inside its range; `dca`
   * — a DCA, whose lines only buy post-only to open (`lower` its stop line, `upper` its price cap) and whose
   * one close at the market only sells; `mm` — a market maker, held as a grid is: its band `lower`–`upper`, its
   * `side` the side its inventory is on now (so it opens on that side only and reduces on the other), its stop at that
   * side's edge of its band, its leverage its own.
   */
  kind?: "grid" | "dca" | "mm";
  /** The one leverage it may set; none — any from 1× to the server's most (a grid sets its own within it). */
  leverage?: number;
  /**
   * A DCA's bounds in dollars (`kind: "dca"`, and only then): no buy worth more than its largest buy and one lot at the
   * buy's own price (`lineUsd`, `lot`), and all it opens within what it may still put in — its budget less what it holds
   * at its entry and its buys resting, as Hyperliquid shows the market now (`roomUsd`; null — not read: nothing opens).
   * Its coins at the stop line (`lineSize`, `heldSize`) bound its stop and its close.
   */
  dcaUsd?: Readonly<{ lineUsd: number; lot: number; roomUsd: number | null }>;
}>;

type Wire = Readonly<{ a?: unknown; b?: unknown; p?: unknown; s?: unknown; r?: unknown; t?: unknown; c?: unknown }>;

const within = (price: number, low: number, high: number) => price >= low * (1 - 1e-9) && price <= high * (1 + 1e-9);
const sameLine = (a: number, b: number) => Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b)) * 1e-9;
const atMost = (size: number, most: number) => size <= most * (1 + 1e-9) + 1e-12;
const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

/** Why one order of an action would not be signed — or null; `opening` — it opens, and its size (and its dollars) count against the room. */
function orderProblem(o: Wire, gate: ServerGate): Readonly<{ problem: string | null; opening: number; openingUsd: number }> {
  const no = (problem: string) => ({ problem, opening: 0, openingUsd: 0 });
  const none = { problem: null, opening: 0, openingUsd: 0 };
  if (o.a !== gate.asset) return no("A server bot trades its own market only.");
  if (typeof o.c !== "string" || !o.c.toLowerCase().startsWith(gate.prefix)) return no("Every order of a server bot carries its own id.");
  const price = Number(o.p);
  const size = Number(o.s);
  if (!(price > 0) || !(size > 0) || typeof o.b !== "boolean" || typeof o.r !== "boolean") return no("An order of a server bot has a price, a size and a side.");
  const t = record(o.t);
  const limit = record(t?.limit);
  const trigger = record(t?.trigger);
  const opensSide = gate.side === "long";
  const dca = gate.kind === "dca";
  if (limit) {
    if (limit.tif === "Ioc") {
      if (!o.r) return no("A server bot takes liquidity only to close.");
      if (dca && o.b === opensSide) return no("A DCA closes only by selling what it bought.");
      return atMost(size, gate.heldSize) ? none : no("A server bot closes no more than its lines can hold.");
    }
    if (limit.tif !== "Alo") return no("A server bot’s lines rest post-only.");
    if (!within(price, gate.lower, gate.upper)) return no("A server bot’s lines stand inside its range.");
    if (!atMost(size, gate.lineSize)) return no("A server bot’s line is never larger than its own size.");
    /* A DCA's lines are its buys: each opens, none reduces, and none is worth more than its largest buy and a lot. */
    if (dca && (o.r || o.b !== opensSide)) return no("A DCA only buys, post-only, to open.");
    if (dca && !(gate.dcaUsd && size * price <= gate.dcaUsd.lineUsd + gate.dcaUsd.lot * price + 1e-9)) return no("A DCA’s buy is never worth more than its own amount.");
    if (o.r) return none;
    if (o.b !== opensSide) return no("A grid opens on its own side only.");
    return gate.opens ? { problem: null, opening: size, openingUsd: size * price } : no("This bot opens nothing now.");
  }
  if (trigger) {
    if (!o.r || trigger.isMarket !== true || trigger.tpsl !== "sl") return no("A server bot’s stop is reduce-only, at the market, a stop.");
    if (o.b === opensSide) return no("A server bot’s stop closes its own side.");
    if (!atMost(size, gate.heldSize)) return no("A server bot’s stop is never larger than its lines can hold.");
    return sameLine(Number(trigger.triggerPx), gate.stopLine) ? none : no("A server bot’s stop rests at its stop line.");
  }
  return no("A server bot sends limits and its stop only.");
}

/**
 * Why the server's key would not sign this action for this bot — or null. Refused before anything is signed: whatever
 * `NEVER` names (`allow.ts`), anything but the three actions a server bot signs, a market off the list, another market,
 * another bot's ids, a line that opens outside its range, on the other side, while it may not open, larger than its size
 * or past the room Hyperliquid shows; a stop not at its stop line or larger than the bot can hold; a taker that opens or
 * a close larger than the bot can hold; another builder or a higher fee; cross margin or more leverage than the server
 * allows. A DCA (`kind: "dca"`) is held tighter still: its lines only buy to open, inside its stop line and its price cap,
 * each worth no more than its largest buy and a lot, all within the dollars it may still put in; its close only sells,
 * and its leverage is its own 1× only.
 */
export function serverActionProblem(action: Readonly<{ type?: unknown }> & Readonly<Record<string, unknown>>, gate: ServerGate): string | null {
  const type = action?.type;
  if (typeof type !== "string" || (NEVER as readonly string[]).includes(type)) return `A server bot never signs «${String(type)}».`;
  if (!(SERVER_ACTIONS as readonly string[]).includes(type)) return `A server bot never signs «${type}».`;
  if (!isServerMarket(gate.coin)) return `A server bot trades ${SERVER_MARKETS.join(", ")} only.`;
  const dcaWhole = gate.kind !== "dca" || Boolean(gate.dcaUsd && gate.dcaUsd.lineUsd > 0 && gate.dcaUsd.lot > 0);
  const whole = /^0x[0-9a-f]{16,30}$/.test(gate.prefix) && Number.isSafeInteger(gate.asset) && gate.asset >= 0 && gate.lineSize > 0 && gate.heldSize >= gate.lineSize && gate.lower > 0 && gate.upper > gate.lower && dcaWhole;
  if (!whole) return "The bot’s gate is not whole: nothing is signed.";
  if (type === "order") {
    const orders = action.orders;
    if (!Array.isArray(orders) || orders.length === 0 || orders.length > 20) return "«order» carries one to twenty orders.";
    if (action.grouping !== "na") return "A server bot’s orders stand apart (`na`).";
    const builder = record(action.builder);
    if (action.builder !== undefined) {
      if (!builder || gate.builder === null || String(builder.b).toLowerCase() !== gate.builder.toLowerCase()) return "A server bot’s orders carry RXN’s builder only.";
      if (!Number.isInteger(builder.f) || (builder.f as number) < 0 || (builder.f as number) > SERVER_LIMITS.builderTenths) return "A server bot’s fee is at most 0.02 %.";
    }
    let opening = 0;
    let openingUsd = 0;
    for (const o of orders) {
      const checked = orderProblem((record(o) ?? {}) as Wire, gate);
      if (checked.problem) return checked.problem;
      opening += checked.opening;
      openingUsd += checked.openingUsd;
    }
    if (opening > 0 && (gate.openRoom === null || !atMost(opening, Math.max(0, gate.openRoom)))) return "Hyperliquid shows no room for these lines: the bot would hold more than its lines can.";
    /* A DCA's room in dollars: what it may put in, less what it holds at its entry and its buys resting. */
    const roomUsd = gate.dcaUsd?.roomUsd ?? null;
    if (gate.kind === "dca" && openingUsd > 0 && (roomUsd === null || openingUsd > Math.max(0, roomUsd) + 1e-9)) return "Hyperliquid shows no room for this buy: the DCA would put in more than it may.";
    /* A line that opens carries RXN's builder: a server bot never trades without it. A way out (reduce-only) goes either way. */
    if (opening > 0 && (gate.builder === null || action.builder === undefined)) return "A server bot opens a line only with RXN’s builder fee on it.";
    return null;
  }
  if (type === "cancelByCloid") {
    const cancels = action.cancels;
    if (!Array.isArray(cancels) || cancels.length === 0 || cancels.length > 60) return "«cancelByCloid» carries one to sixty orders.";
    for (const c of cancels) {
      const entry = record(c);
      if (entry?.asset !== gate.asset || typeof entry.cloid !== "string" || !entry.cloid.toLowerCase().startsWith(gate.prefix)) return "A server bot cancels its own orders only.";
    }
    return null;
  }
  /* updateLeverage */
  if (action.asset !== gate.asset) return "A server bot sets its own market’s leverage only.";
  if (action.isCross !== false) return "A server bot trades isolated.";
  const leverage = action.leverage;
  if (gate.leverage !== undefined && leverage !== gate.leverage) return `This bot trades at ${gate.leverage}× only.`;
  return Number.isInteger(leverage) && (leverage as number) >= 1 && (leverage as number) <= SERVER_LIMITS.maxLeverage ? null : `A server bot trades at ${SERVER_LIMITS.maxLeverage}× at most.`;
}
