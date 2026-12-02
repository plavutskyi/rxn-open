/**
 * The agent's mandate: what a person allows their own agent — RXN's MCP server, or any agent that speaks its
 * format, with a key it made on the person's own computer — signed in the person's wallet on rxn.gg/agents/connect.
 *
 * - **One format with the server.** It is «RXN Mandate» version 1, the one RXN's MCP server takes
 *   (`apps/rxn-mcp/src/trading/mandate.ts`): the same typed data, field for field, so a mandate signed on the page loads
 *   in the server unchanged. The package's test of `connect` holds the two to it (`apps/rxn-mcp/tests/connect.test.mjs`):
 *   the same typed data, and a signature made here that the server's own reading recovers to the account.
 * - **Narrower than the server reads.** The page signs only what the engine lets an automaton trade: markets by name from
 *   `allow.ts` — Hyperliquid's own perps, a HIP-3 dex only once it is named in `BOT_DEXES`, never «*» —
 *   from 1 to 10 of them; a loss from $10 to $100 000; leverage from 1× to 50× (each market's own maximum on Hyperliquid
 *   holds too); from 1 to 30 days, and never past the end of the key's approval.
 * - **No key, no money.** The mandate names the key's public address, never the key; signing it moves nothing and costs
 *   nothing. What it may hold is 20 × its loss (`MANDATE.notionalPerLoss`, the server's `NOTIONAL_PER_LOSS`).
 * - **Back to the agent as a code.** The signed mandate goes back to the agent's computer as the file the server reads
 *   (`RXN_MANDATE`), or as that file in one line of URL-safe base64 (`agentMandateCode`) that `rxn-mcp connect
 *   --mandate-code` takes, checks and saves. Nothing of it is a secret: it is the person's limits and their signature.
 *
 * Pure — no fetch, no key, no viem (`agent-mandate-sign.ts` recovers the signer). Relative imports only: `node --test`
 * imports this module directly.
 */

import { marketNameAllowed } from "./allow.ts";
import { MANDATE } from "./mandate.ts";

export type AgentNetwork = "mainnet" | "testnet";

export type AgentMandate = Readonly<{
  /** The person's Hyperliquid account — the wallet that signs. */
  account: string;
  /** The agent key's public address: the key itself never leaves the agent's computer. */
  agent: string;
  network: AgentNetwork;
  /** The most the agent may lose, in dollars. */
  maxLossUsd: number;
  /** The highest leverage of any order it opens. */
  maxLeverage: number;
  /** The markets it may trade, as Hyperliquid names them. */
  markets: readonly string[];
  /** Until when, ms. */
  validUntil: number;
  /** When the person signed it, ms — losses count from here. */
  issuedAt: number;
  /** The chain the wallet signs on (EIP-712 domain). */
  chainId: number;
}>;

export type SignedAgentMandate = AgentMandate & Readonly<{ signature: string }>;

/** What the page lets a person sign. */
export const AGENT_MANDATE = {
  minLossUsd: 10,
  maxLossUsd: 100_000,
  /** The server's own ceiling (`MAX_MANDATE_LEVERAGE`); a market's maximum on Hyperliquid holds below it. */
  maxLeverage: 50,
  maxMarkets: 10,
  minDays: 1,
  maxDays: 30,
  /** What it may hold: 20 × the loss. */
  notionalPerLoss: MANDATE.notionalPerLoss,
} as const;

/**
 * What the page offers to pick — every choice within `AGENT_MANDATE`, the one source the page and rxn.gg/docs read (the
 * docs' «up to 20×» is the highest leverage here): a loss, the highest leverage, the days; the markets — Hyperliquid's own
 * deepest perps, every one on the engine's list.
 */
export const AGENT_CHOICES = {
  lossUsd: [25, 50, 100, 250, 1_000],
  leverage: [1, 2, 3, 5, 10, 20],
  days: [1, 7, 14, 30],
  markets: ["BTC", "ETH", "SOL", "HYPE", "XRP", "DOGE", "SUI", "BNB"],
  /** What the page starts with: the package's own example (`rxn-mcp connect`). */
  start: { lossUsd: 50, leverage: 3, days: 7, markets: ["BTC", "ETH"] },
} as const;

/** The highest leverage the page offers. */
export const AGENT_PAGE_MAX_LEVERAGE: number = Math.max(...AGENT_CHOICES.leverage);

const DAY = 86_400_000;
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const SIGNATURE = /^0x[0-9a-fA-F]{130}$/;
const cents = (usd: number) => Math.round(usd * 100) / 100;
const twoDecimals = (usd: number) => Number.isFinite(usd) && Math.abs(usd * 100 - Math.round(usd * 100)) < 1e-6;

/** The address an agent printed, as the page reads it from a link, a paste or a QR: 0x and 40 hex characters, or null. */
export function agentAddressOf(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.trim();
  return ADDRESS.test(text) ? text.toLowerCase() : null;
}

export type AgentMandateInput = Readonly<{
  account: string;
  agent: string;
  network: AgentNetwork;
  chainId: number;
  maxLossUsd: number;
  maxLeverage: number;
  markets: readonly string[];
  days: number;
  now: number;
  /** When the key's approval on Hyperliquid ends, when it says: the mandate never outlives it. */
  keyValidUntil?: number | null;
}>;

/** The mandate a person is about to sign: the days from now, cut at the end of the key's approval. */
export function draftAgentMandate(input: AgentMandateInput): AgentMandate {
  const end = input.now + input.days * DAY;
  const key = typeof input.keyValidUntil === "number" && Number.isSafeInteger(input.keyValidUntil) ? input.keyValidUntil : null;
  return {
    account: input.account.toLowerCase(),
    agent: input.agent.toLowerCase(),
    network: input.network,
    maxLossUsd: cents(input.maxLossUsd),
    maxLeverage: input.maxLeverage,
    markets: [...new Set(input.markets)],
    validUntil: key !== null ? Math.min(end, key) : end,
    issuedAt: input.now,
    chainId: input.chainId,
  };
}

/** Why the page will not ask a wallet to sign this mandate — a code and its words — or null. */
export type AgentMandateProblem = Readonly<{ code: "ADDRESS" | "SAME" | "NETWORK" | "CHAIN" | "LOSS" | "LEVERAGE" | "MARKETS" | "TIME" | "KEY_ENDED"; words: string }>;
const no = (code: AgentMandateProblem["code"], words: string): AgentMandateProblem => ({ code, words });

/** The page's rules of a mandate, on top of the server's: the narrower of the two. */
export function agentMandateProblem(m: AgentMandate): AgentMandateProblem | null {
  if (!ADDRESS.test(m.account) || !ADDRESS.test(m.agent)) return no("ADDRESS", "account and agent must be addresses: 0x and 40 hex characters.");
  if (m.account.toLowerCase() === m.agent.toLowerCase()) return no("SAME", "The agent’s key must not be the account itself.");
  if (m.network !== "mainnet" && m.network !== "testnet") return no("NETWORK", "network must be mainnet or testnet.");
  if (!Number.isSafeInteger(m.chainId) || m.chainId <= 0) return no("CHAIN", "chainId must be the chain the wallet signs on.");
  if (!twoDecimals(m.maxLossUsd) || m.maxLossUsd < AGENT_MANDATE.minLossUsd || m.maxLossUsd > AGENT_MANDATE.maxLossUsd)
    return no("LOSS", `The most it may lose is from $${AGENT_MANDATE.minLossUsd} to $${AGENT_MANDATE.maxLossUsd}, at most two decimals.`);
  if (!Number.isInteger(m.maxLeverage) || m.maxLeverage < 1 || m.maxLeverage > AGENT_MANDATE.maxLeverage) return no("LEVERAGE", `Leverage is a whole number from 1× to ${AGENT_MANDATE.maxLeverage}×.`);
  if (!Array.isArray(m.markets) || m.markets.length === 0 || m.markets.length > AGENT_MANDATE.maxMarkets) return no("MARKETS", `From 1 to ${AGENT_MANDATE.maxMarkets} markets.`);
  if (new Set(m.markets).size !== m.markets.length) return no("MARKETS", "A market is named twice.");
  if (m.markets.some((coin) => !marketNameAllowed(coin))) return no("MARKETS", "A market is not on the engine’s list: never «*», never a dex the engine does not name.");
  if (!Number.isSafeInteger(m.issuedAt) || !Number.isSafeInteger(m.validUntil)) return no("TIME", "Times are whole ms.");
  if (m.validUntil <= m.issuedAt) return no("KEY_ENDED", "It would end before it starts: the key’s approval has ended or ends now.");
  if (m.validUntil - m.issuedAt > AGENT_MANDATE.maxDays * DAY) return no("TIME", `A mandate lasts ${AGENT_MANDATE.maxDays} days at most.`);
  return null;
}

/** The most the agent may hold under a mandate, in dollars of notional. */
export const agentNotionalCap = (m: Pick<AgentMandate, "maxLossUsd">): number => m.maxLossUsd * AGENT_MANDATE.notionalPerLoss;

const moneyText = (usd: number): string => (Number.isInteger(usd) ? String(usd) : usd.toFixed(2));

/** The EIP-712 typed data a wallet signs — «RXN Mandate» version 1, as RXN's MCP server recovers it. */
export function agentMandateTypedData(m: AgentMandate) {
  return {
    domain: { name: "RXN Mandate", version: "1", chainId: m.chainId },
    types: {
      Mandate: [
        { name: "account", type: "address" },
        { name: "agent", type: "address" },
        { name: "network", type: "string" },
        { name: "maxLossUsd", type: "string" },
        { name: "maxLeverage", type: "uint8" },
        { name: "markets", type: "string" },
        { name: "validUntil", type: "uint64" },
        { name: "issuedAt", type: "uint64" },
      ],
    },
    primaryType: "Mandate" as const,
    message: {
      account: m.account.toLowerCase(),
      agent: m.agent.toLowerCase(),
      network: m.network === "mainnet" ? "Mainnet" : "Testnet",
      maxLossUsd: moneyText(m.maxLossUsd),
      maxLeverage: m.maxLeverage,
      markets: m.markets.join(","),
      validUntil: BigInt(m.validUntil),
      issuedAt: BigInt(m.issuedAt),
    },
  };
}

/** The typed data as `eth_signTypedData_v4` takes it: JSON, with its domain's type, the big numbers as decimal strings. */
export function agentMandateTypedDataJson(m: AgentMandate): string {
  const t = agentMandateTypedData(m);
  return JSON.stringify(
    {
      types: { EIP712Domain: [{ name: "name", type: "string" }, { name: "version", type: "string" }, { name: "chainId", type: "uint256" }], ...t.types },
      domain: t.domain,
      primaryType: t.primaryType,
      message: { ...t.message, validUntil: String(t.message.validUntil), issuedAt: String(t.message.issuedAt) },
    },
    null,
    2,
  );
}

/** The signed mandate as the server reads it from a file (`RXN_MANDATE`): the loss as a decimal string. */
export function agentMandateFile(m: SignedAgentMandate) {
  return {
    account: m.account.toLowerCase(),
    agent: m.agent.toLowerCase(),
    network: m.network,
    maxLossUsd: moneyText(m.maxLossUsd),
    maxLeverage: m.maxLeverage,
    markets: [...m.markets],
    validUntil: m.validUntil,
    issuedAt: m.issuedAt,
    chainId: m.chainId,
    signature: m.signature,
  };
}

const CODE_PREFIX = "rxnm1.";

const base64url = (text: string): string => btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** The signed mandate in one line to paste where the agent runs: `rxnm1.` and its file in URL-safe base64. */
export function agentMandateCode(m: SignedAgentMandate): string {
  if (!SIGNATURE.test(m.signature)) throw new Error("Not a signature.");
  return `${CODE_PREFIX}${base64url(JSON.stringify(agentMandateFile(m)))}`;
}

/** The file a code carries, as JSON — not yet checked: the server's own reading checks it (`parseMandate`). Null when it is no code. */
export function agentMandateOfCode(code: unknown): unknown {
  if (typeof code !== "string") return null;
  const text = code.trim();
  if (!text.startsWith(CODE_PREFIX) || text.length > 4_000) return null;
  const body = text.slice(CODE_PREFIX.length);
  if (!/^[A-Za-z0-9_-]+$/.test(body)) return null;
  try {
    const padded = body.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (body.length % 4)) % 4);
    return JSON.parse(atob(padded)) as unknown;
  } catch {
    return null;
  }
}
