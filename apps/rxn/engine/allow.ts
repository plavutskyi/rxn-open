/**
 * What a bot may ever do, and where: the white list of action types its signer signs and the
 * white list of markets it trades — the same for every place a bot runs (Practice, the tab, the desktop, MCP, a server
 * later), and never something a mandate, a model or a page can widen.
 *
 * - **Actions.** A bot's key signs `order`, `cancel`, `cancelByCloid`, `modify`, `updateLeverage`,
 *   `updateIsolatedMargin` — and nothing else. The browser's trading key may sign a little more (`AGENT_ACTIONS` of
 *   `signing.ts`: a batch modify, a trailing stop, Hyperliquid's TWAP), but a bot does not: a TWAP pays no builder fee
 *   and a trailing stop lives on the venue beyond the bot's own stop line. Never, for anyone: a transfer, a withdrawal, a
 *   vault deposit, a sub-account, staking, an approval (`NEVER`). Which of those an agent could sign on Hyperliquid at all
 *   is checked on testnet; the list here refuses them
 *   whatever the answer. The browser's key alone may set a referral code — the deployment's own, on the person's press
 *   (`agentReferrerProblem`); a bot never.
 * - **Markets.** A bot trades a market only when the engine lets it: Hyperliquid's own perps with enough open interest,
 *   volume and book (`OWN_PERPS`), and a HIP-3 dex only by name in `BOT_DEXES` — with its deployer, its stake, its age
 *   and its oracle against the outside price checked on the facts read now (`dexRefusal`): anyone can deploy a dex with
 *   its own oracle, and a look-alike (`abc:TSLA` for `xyz:TSLA`) is how a bot is led to a thin book. «*» is never a market.
 * - **A HIP-3 market wants a live executor**: its exchange shuts at night and for the weekend, its
 *   company reports — a bot there pauses or cuts before that only while it runs. So a HIP-3 market is a bot's only where
 *   its executor lives on with the page closed — the desktop app, MCP, a server — never in a tab (`marketHostRefusal`).
 *
 * Pure, and imports nothing: Practice reaches it through the mandate, and nothing of signing comes with it
 * (`bot-sign.ts` holds the check of a signed action; `tests/door.test.mjs` follows the engine's imports). Relative imports
 * only: `node --test` imports this module directly.
 */

/** The action types a bot's signer signs: trading, and only trading. */
export const BOT_ACTIONS = ["order", "cancel", "cancelByCloid", "modify", "updateLeverage", "updateIsolatedMargin"] as const;
export type BotAction = (typeof BOT_ACTIONS)[number];

/**
 * What a copy of a leader signs («Follow»): fewer than any bot. An order (its entry with its stop, a close), a cancel
 * of its own, its market's leverage and margin added — no `modify`: a copy never trails a stop, it places and closes. A copy
 * never moves money, never approves, never touches the leader's account: what `NEVER` names stays refused, whatever a leader
 * or a page asks.
 */
export const COPY_ACTIONS = ["order", "cancel", "cancelByCloid", "updateLeverage", "updateIsolatedMargin"] as const satisfies readonly BotAction[];

/** The trading actions a run of this bot may have signed: a copy's own fewer, every other bot's all six. */
export function botActionsOf(bot: string): readonly BotAction[] {
  return bot === "copy" ? COPY_ACTIONS : BOT_ACTIONS;
}

/**
 * Never signed for a bot, whatever Hyperliquid lets an agent do: money moving (to another dex, to staking, to a vault, to
 * a sub-account, out), accounts made, approvals, the account's collateral mode, the timed cancel-all, request weight, a
 * referral code (the browser's own key sets the deployment's code on the person's press alone: `agentReferrerProblem`).
 */
export const NEVER = [
  "usdSend",
  "spotSend",
  "withdraw3",
  "usdClassTransfer",
  "sendAsset",
  "agentSendAsset",
  "vaultTransfer",
  "subAccountTransfer",
  "subAccountSpotTransfer",
  "createSubAccount",
  "createVault",
  "cDeposit",
  "cDeposit2",
  "cWithdraw",
  "tokenDelegate",
  "approveAgent",
  "approveBuilderFee",
  "agentSetAbstraction",
  "setReferrer",
  "scheduleCancel",
  "reserveRequestWeight",
  "noop",
  "twapOrder",
  "twapCancel",
  "trailingStop",
  "batchModify",
] as const;

/**
 * The one action beyond trading the browser's trading key may sign: Hyperliquid's `setReferrer`, and only with
 * the deployment's own referral code (`RXN_HL_REFERRAL_CODE`). Hyperliquid signs it as an L1 action — the phantom agent on
 * chain id 1337 — which most wallets refuse to sign off their own chain, and it takes it from an approved agent for its
 * account, as the wallets and apps that trade on it set a code. So the key sets the code, under three limits:
 *
 * - exactly `{ type, code }`, in that order — no other field;
 * - the code is the deployment's, letter for letter: any other code, or no code set for the deployment, is refused — the
 *   key can never put someone else's code on an account;
 * - only on the person's own press of the step's button (`lib/trading/hl-referral.ts` checks the press), never by itself.
 *
 * A bot, a copy and the autopilot never sign it: `NEVER` keeps `setReferrer`, whatever this lets the browser's key do.
 * Returns why the key would not sign this action, or null.
 */
export function agentReferrerProblem(action: unknown, deploymentCode: string | null): string | null {
  const body = action && typeof action === "object" && !Array.isArray(action) ? (action as Record<string, unknown>) : null;
  if (!body || body.type !== "setReferrer") return "The trading key signs no other action here than «setReferrer».";
  const keys = Object.keys(body);
  if (keys.length !== 2 || keys[0] !== "type" || keys[1] !== "code") return "«setReferrer» is its type and its code, and nothing else.";
  if (typeof deploymentCode !== "string" || !/^[A-Za-z0-9]{1,20}$/.test(deploymentCode)) return "This deployment names no referral code: the trading key sets none.";
  if (body.code !== deploymentCode) return "The trading key sets only the deployment's own referral code.";
  return null;
}

/** What the engine reads of a market before a bot may trade it — from `metaAndAssetCtxs`, the book and the dex list. */
export type MarketFacts = Readonly<{
  /** Hyperliquid's name: «BTC», or «dex:SYMBOL» on a HIP-3 dex. */
  coin: string;
  /** Open interest in dollars at the mark. */
  openInterestUsd: number;
  /** The day's volume in dollars. */
  dayVolumeUsd: number;
  /** What the book holds within 1 % of the middle, the thinner side, in dollars. */
  depthUsd: number;
  /** A HIP-3 market: its dex's deployer, what it staked, the dex's age — and, for a stock's perp, the oracle against the outside price. */
  dex?: Readonly<{ name: string; deployer: string; stakedHype: number; ageDays: number; oracleGapBps: number | null }>;
}>;

/** Hyperliquid's own perps: the least a market holds before a bot trades it. */
export const OWN_PERPS = { openInterestUsd: 5_000_000, dayVolumeUsd: 10_000_000, depthUsd: 250_000 } as const;

/** What a HIP-3 dex must hold before a bot trades on it: its deployer by address, its stake, its age, its oracle's gap. */
export type DexRule = Readonly<{ deployer: string; minStakedHype: number; minAgeDays: number; maxOracleGapBps: number }>;

/**
 * HIP-3 dexes a bot may trade, by name, with the least each must hold. A dex joins this list by a change here with its
 * reasons, never by a setting — and only for an executor that lives
 * on with the page closed (`marketHostRefusal`).
 *
 * - **`xyz`** — trade[XYZ], the first HIP-3 dex on Hyperliquid (October 2025) and the one with the most stocks and
 *   indices, the dex of RXN's calendar of reports and closures (`lib/calendar/`). Its deployer is pinned: a dex handed to
 *   another address is off the list until a change here says otherwise. Its stake at least HIP-3's own minimum on mainnet
 *   (500 000 HYPE: below it the dex is not a dex). At least 90 days old. Its oracle within 50 bps of the outside price —
 *   the median of the same symbol's oracle on other deployers' dexes (`dex-facts.ts`).
 */
export const BOT_DEXES: Readonly<Record<string, DexRule>> = {
  xyz: { deployer: "0x88806a71d74ad0a510b350545c9ae490912f0888", minStakedHype: 500_000, minAgeDays: 90, maxOracleGapBps: 50 },
};

const COIN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,23}(:[A-Za-z0-9][A-Za-z0-9._-]{0,23})?$/;

/** Every reason a market is off a bot's list, as codes: its name, its dex, its day, its book. A page gives each its own words. */
export const MARKET_REFUSALS = ["NAME", "ANY", "DEX", "DEPLOYER", "STAKE", "AGE", "ORACLE", "OPEN_INTEREST", "VOLUME", "DEPTH"] as const;
/** The reason a market is off a bot's list, as a code — or null when a bot may trade it. */
export type MarketRefusal = (typeof MARKET_REFUSALS)[number];

/** Why a market's dex is off the bots' list — its name, its deployer, its stake, its age, its oracle — or null (Hyperliquid's own perps have none). */
export function dexRefusal(facts: Pick<MarketFacts, "coin" | "dex">): MarketRefusal | null {
  if (facts.coin === "*" || facts.coin.includes("*")) return "ANY";
  if (!COIN.test(facts.coin)) return "NAME";
  const at = facts.coin.indexOf(":");
  if (at < 0) return null;
  const name = facts.coin.slice(0, at);
  const rule = Object.hasOwn(BOT_DEXES, name) ? BOT_DEXES[name] : undefined;
  if (!rule || !facts.dex || facts.dex.name !== name) return "DEX";
  if (facts.dex.deployer.toLowerCase() !== rule.deployer.toLowerCase()) return "DEPLOYER";
  if (!(facts.dex.stakedHype >= rule.minStakedHype)) return "STAKE";
  if (!(facts.dex.ageDays >= rule.minAgeDays)) return "AGE";
  if (facts.dex.oracleGapBps !== null && !(facts.dex.oracleGapBps <= rule.maxOracleGapBps)) return "ORACLE";
  return null;
}

/**
 * What a market's day alone says of the list, before its book is read: its dex, its open interest, its volume — or null,
 * and then its book decides (`marketRefusal`). A page that lists markets for a bot reads every market's day in one answer
 * and each book apart: it leaves out the markets this refuses, so a person is not offered one that says «no» at once.
 */
export function marketDayRefusal(facts: Pick<MarketFacts, "coin" | "openInterestUsd" | "dayVolumeUsd" | "dex">): MarketRefusal | null {
  const dex = dexRefusal(facts);
  if (dex) return dex;
  if (!(facts.openInterestUsd >= OWN_PERPS.openInterestUsd)) return "OPEN_INTEREST";
  if (!(facts.dayVolumeUsd >= OWN_PERPS.dayVolumeUsd)) return "VOLUME";
  return null;
}

/** Whether a bot may trade a market, by the engine's list and the market's facts now. */
export function marketRefusal(facts: MarketFacts): MarketRefusal | null {
  const day = marketDayRefusal(facts);
  if (day) return day;
  if (!(facts.depthUsd >= OWN_PERPS.depthUsd)) return "DEPTH";
  return null;
}

/**
 * What a refusal measured, for its own words: what the market holds against the least the list asks — in dollars. Null for
 * a refusal that is no number of the market's (its name, its dex).
 */
export function refusalMeasure(code: MarketRefusal, facts: Pick<MarketFacts, "openInterestUsd" | "dayVolumeUsd" | "depthUsd">): Readonly<{ have: number; need: number }> | null {
  if (code === "OPEN_INTEREST") return { have: facts.openInterestUsd, need: OWN_PERPS.openInterestUsd };
  if (code === "VOLUME") return { have: facts.dayVolumeUsd, need: OWN_PERPS.dayVolumeUsd };
  if (code === "DEPTH") return { have: facts.depthUsd, need: OWN_PERPS.depthUsd };
  return null;
}

/** Whether a market's name may stand in a mandate at all (before its facts are read): a name, never «*», no unlisted dex. */
export function marketNameAllowed(coin: string): boolean {
  if (!COIN.test(coin)) return false;
  const at = coin.indexOf(":");
  return at < 0 || Object.hasOwn(BOT_DEXES, coin.slice(0, at));
}

/** The dex of a market: «xyz» of «xyz:TSLA»; «» for Hyperliquid's own perps. */
export const dexOf = (coin: string): string => (coin.includes(":") ? coin.slice(0, coin.indexOf(":")) : "");

/** Where a bot's executor lives: a tab of the browser, the desktop app, MCP on the person's computer, a server. */
export type BotHost = "tab" | "desktop" | "mcp" | "server";

/** The executors that live on with the page closed: the only ones a HIP-3 market is a bot's on. */
export const LIVE_HOSTS: readonly BotHost[] = ["desktop", "mcp", "server"];

/** Why a bot may not trade this market from this executor — a HIP-3 market from a tab — or null. */
export function marketHostRefusal(coin: string, host: BotHost): "HOST" | null {
  return dexOf(coin) !== "" && !LIVE_HOSTS.includes(host) ? "HOST" : null;
}
