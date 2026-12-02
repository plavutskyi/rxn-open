import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { ACCOUNT_MODE, accountModeOf, BOTS_PAGE, EARN, ELYSIUM_HUB, NAV_GROUPS, REWARDS_HUB, sectionOf, SPOT_PAGE, spotPageOf, DOM, domOf, JOURNAL, journalOf, JOURNAL_INSIGHT, journalInsightOf, JOURNAL_PAGE, journalPageOf, JOURNAL_STORE, journalStoreSwitchOf, NEWCOMER_PATH, pathOf, RISK, riskOf, BOTS_AWAY, botsAwayOf, FOLLOW, followOf, SENTENCE, sentenceOf, SHADOW, shadowOf, AGENT_ARENA, agentsOf, apiOf, ARENA_BOTS, arenaBotsOf, arenaOf, MCP_HOSTED, mcpHostedOf, BEST_VENUE, bestVenueOf, bridge2Of, bridgeOf, buildEnv, CREATORS, creatorsOf, VENUE_RULES, venueRulesOf, VERSUS_ON, versusOf, MARKET_WIRE, wireOf, CHART_LEVELS, chartLevelsOf, DAY_LIMIT, dayLimitOf, PLAN, planOf, SEEKER_CONNECT, seekerConnectOf, EMBED, embedOf, FEE_METER, feeMeterOf, gridFollowOf, gridOf, HL, MULTI, multiOf, NETWORK, networkConfig, networkOf, ONE_FEED, oneFeedOf, OWN_ALGOS, ownAlgosOf, NOTIFY, notifyOf, PILOT, pilotOf, PRIORITY, priorityOf, SAFETY, safetyOf, PREDICTIONS, PREDICTIONS_BOTS, predictionsBotsOf, predictionsOf, PUBLIC_API, PUSH, pushOf, simpleOf, SMART_ORDER, smartOf, SPEED, speedOf, SPOT_TRADE, spotTradeOf, STREAM, streamOf, switchOf, TICKET2, ticket2Of, TRADING, tradingOf } from "./network.ts";

test("a build is mainnet unless it says «testnet», exactly", () => {
  assert.equal(networkOf("testnet"), "testnet");
  for (const value of [undefined, "", "mainnet", "Testnet", "TESTNET", " testnet", "prod", "1"]) assert.equal(networkOf(value), "mainnet", String(value));
  // The build's own network is the flag's word — mainnet when the shell running these tests names none.
  assert.equal(NETWORK, networkOf(process.env.NEXT_PUBLIC_RXN_NETWORK));
  assert.deepEqual(HL, { ...networkConfig(NETWORK), trading: TRADING });
  // Whether it trades is what `next.config.ts` wrote out — «on» and nothing else opens it.
  assert.equal(TRADING, process.env.NEXT_PUBLIC_RXN_TRADING === "on");
});

test("mainnet: Hyperliquid's API and socket", () => {
  const net = networkConfig("mainnet");
  assert.deepEqual(net, {
    network: "mainnet",
    api: "https://api.hyperliquid.xyz",
    socket: "wss://api.hyperliquid.xyz",
    info: "https://api.hyperliquid.xyz/info",
    exchange: "https://api.hyperliquid.xyz/exchange",
    ws: "wss://api.hyperliquid.xyz/ws",
    chain: "Mainnet",
    app: "https://app.hyperliquid.xyz",
    allDexes: true,
  });
});

test("testnet: the testnet API and socket, and Hyperliquid's «Testnet» in its signatures", () => {
  const net = networkConfig("testnet");
  assert.deepEqual(net, {
    network: "testnet",
    api: "https://api.hyperliquid-testnet.xyz",
    socket: "wss://api.hyperliquid-testnet.xyz",
    info: "https://api.hyperliquid-testnet.xyz/info",
    exchange: "https://api.hyperliquid-testnet.xyz/exchange",
    ws: "wss://api.hyperliquid-testnet.xyz/ws",
    chain: "Testnet",
    app: "https://app.hyperliquid-testnet.xyz",
    allDexes: false,
  });
});

const BUILDER = "0x4480dcf81d177a4295b4ff32393ebeda35bb02e2";

test("RXN_PAUSED on mainnet: open only on an explicit «false», «close» keeps only closes — nothing, «true» or a typo is the preview", () => {
  for (const value of ["false", "0", " FALSE ", "False"]) assert.equal(switchOf("mainnet", value), "open", value);
  for (const value of ["close", " Close ", "CLOSE"]) assert.equal(switchOf("mainnet", value), "close", value);
  for (const value of [undefined, "", "true", "1", "no", "off", "flase", "fasle", "closed", "paused", "yes"]) assert.equal(switchOf("mainnet", value), "off", String(value));
  assert.equal(tradingOf("mainnet", "false"), true);
  assert.equal(tradingOf("mainnet", "close"), true, "closing needs the trading code");
  assert.equal(tradingOf("mainnet", undefined), false);
});

test("RXN_AGENTS: an agent opens positions only where the deployment says «open» — nothing, a typo or anything else keeps it to closing", () => {
  for (const value of ["open", " OPEN ", "Open"]) assert.equal(agentsOf(value), true, value);
  for (const value of [undefined, "", "true", "1", "on", "yes", "opne", "close", "false"]) assert.equal(agentsOf(value), false, String(value));
  const route = readFileSync(new URL("../app/api/trading/route.ts", import.meta.url), "utf8");
  assert.match(route, /agents: open && agentsOf\(process\.env\.RXN_AGENTS\)/, "only while trading is open");
});

test("RXN_PAUSED on testnet: open unless the switch says «true»; «close» as on mainnet", () => {
  for (const value of [undefined, "", "false", "0", "anything"]) assert.equal(switchOf("testnet", value), "open", String(value));
  for (const value of ["true", "1", " TRUE ", "True"]) assert.equal(switchOf("testnet", value), "off", value);
  assert.equal(switchOf("testnet", "close"), "close");
});

test("the build's words: the network, «on» / «off», the ways to deposit, the Predictions tab, the live grid, the bridge, the Assistant, the simple ticket, the smart order, several markets on Scalp, the arena, the autopilot, «Follow», shadow, one sentence → a bot, the best venue, the public API, the day limit, «My rules», the account's mode, the account's risk, the trader journal, the widgets, push, speed on Scalp, the creators' pages and the Seeker's sign-in, the live grid that leads its range, the bots with the terminal closed, and the day the points season opens, and the hosted MCP server, and Hyperliquid's rules on a market, the sub-builders on an order, one feed for every dex, priority on Scalp, the market wire and the notifications screen — what next.config.ts writes", () => {
  const env = (network, trading, deposits = "", predictions = "off", grid = "off", bridge = "off", ai = "off", simple = "off") => ({ NEXT_PUBLIC_RXN_NETWORK: network, NEXT_PUBLIC_RXN_TRADING: trading, NEXT_PUBLIC_RXN_DEPOSITS: deposits, NEXT_PUBLIC_RXN_EMBED: "off", NEXT_PUBLIC_RXN_PREDICTIONS: predictions, NEXT_PUBLIC_RXN_PREDICTIONS_BOTS: "off", NEXT_PUBLIC_RXN_PREDICT_DAY: "off", NEXT_PUBLIC_RXN_PREDICT_BRIEF: "off", NEXT_PUBLIC_RXN_PREDICT_AI: "off", NEXT_PUBLIC_RXN_PREDICT_SCREENER: "off", NEXT_PUBLIC_RXN_PREDICT_SHELF2: "off", NEXT_PUBLIC_RXN_PREDICT_POLYMARKET: "off", NEXT_PUBLIC_RXN_OUTCOME_BUY_FEE: "off", NEXT_PUBLIC_RXN_PUSH: "off", NEXT_PUBLIC_RXN_GRID: grid, NEXT_PUBLIC_RXN_GRID_FOLLOW: "off", NEXT_PUBLIC_RXN_PILOT: "off", NEXT_PUBLIC_RXN_BOTS_AWAY: "off", NEXT_PUBLIC_RXN_FOLLOW: "off", NEXT_PUBLIC_RXN_SHADOW: "off", NEXT_PUBLIC_RXN_SENTENCE: "off", NEXT_PUBLIC_RXN_BRIDGE: bridge, NEXT_PUBLIC_RXN_BRIDGE2: "off", NEXT_PUBLIC_RXN_AI: ai, NEXT_PUBLIC_RXN_API: "off", NEXT_PUBLIC_RXN_MCP_HOSTED: "off", NEXT_PUBLIC_RXN_ARENA: "off", NEXT_PUBLIC_RXN_ARENA_BOTS: "off", NEXT_PUBLIC_RXN_CREATORS: "off", NEXT_PUBLIC_RXN_TRADER_SCORE: "off", NEXT_PUBLIC_RXN_HONEST_FEED: "off", NEXT_PUBLIC_RXN_VENUE_RULES: "off", NEXT_PUBLIC_RXN_VERSUS: "off", NEXT_PUBLIC_RXN_WIRE: "off", NEXT_PUBLIC_RXN_SIMPLE: simple, NEXT_PUBLIC_RXN_FEE_METER: "off", NEXT_PUBLIC_RXN_ACCOUNT_MODE: "off", NEXT_PUBLIC_RXN_RISK: "off", NEXT_PUBLIC_RXN_JOURNAL: "off", NEXT_PUBLIC_RXN_JOURNAL_INSIGHT: "off", NEXT_PUBLIC_RXN_JOURNAL_PAGE: "off", NEXT_PUBLIC_RXN_JOURNAL_STORE: "off", NEXT_PUBLIC_RXN_PATH: "off", NEXT_PUBLIC_RXN_LADDER: "off", NEXT_PUBLIC_RXN_DOM: "off", NEXT_PUBLIC_RXN_PRO_DESK: "off", NEXT_PUBLIC_RXN_LEAGUES: "off", NEXT_PUBLIC_RXN_LEVELS: "off", NEXT_PUBLIC_RXN_LEVELS_SERVER: "off", NEXT_PUBLIC_RXN_SMART: "off", NEXT_PUBLIC_RXN_SPEED: "off", NEXT_PUBLIC_RXN_MULTI: "off", NEXT_PUBLIC_RXN_ONE_FEED: "off", NEXT_PUBLIC_RXN_OWN_ALGOS: "off", NEXT_PUBLIC_RXN_NOTIFY: "off", NEXT_PUBLIC_RXN_STREAM: "off", NEXT_PUBLIC_RXN_SUB_BUILDERS: "off", NEXT_PUBLIC_RXN_SUB_BUILDER_CEILING: "", NEXT_PUBLIC_RXN_BEST_VENUE: "off", NEXT_PUBLIC_RXN_DAY_LIMIT: "off", NEXT_PUBLIC_RXN_PLAN: "off", NEXT_PUBLIC_RXN_PRIORITY: "off", NEXT_PUBLIC_RXN_SAFETY: "off", NEXT_PUBLIC_RXN_SEEKER_CONNECT: "off", NEXT_PUBLIC_RXN_SEEKER_RELAY: "off", NEXT_PUBLIC_RXN_PRIVY: "off", NEXT_PUBLIC_RXN_AGG_SELF_CUSTODY: "off", NEXT_PUBLIC_RXN_SPOT_TRADE: "off", NEXT_PUBLIC_RXN_BOTS_PAGE: "off", NEXT_PUBLIC_RXN_EARN: "off", NEXT_PUBLIC_RXN_ELYSIUM_HUB: "off", NEXT_PUBLIC_RXN_NAV_GROUPS: "off", NEXT_PUBLIC_RXN_REWARDS_HUB: "off", NEXT_PUBLIC_RXN_SPOT_PAGE: "off", NEXT_PUBLIC_RXN_TICKET2: "off", NEXT_PUBLIC_RXN_MISSIONS: "off", NEXT_PUBLIC_RXN_CASHBACK: "off", NEXT_PUBLIC_RXN_SCREENER: "off", NEXT_PUBLIC_RXN_SCREENER_AI: "off", NEXT_PUBLIC_RXN_TODAY: "off", NEXT_PUBLIC_RXN_DAILY_CALL: "off", NEXT_PUBLIC_RXN_GIVEAWAY: "off", NEXT_PUBLIC_RXN_CREATOR_PROGRAM: "off", NEXT_PUBLIC_RXN_CUP: "off", NEXT_PUBLIC_RXN_HL_REFERRAL: "", NEXT_PUBLIC_RXN_SEASON_START: "" });
  assert.equal(buildEnv({ RXN_PREDICTIONS: "read", RXN_PREDICT_AI: "on" }).NEXT_PUBLIC_RXN_PREDICT_AI, "on", "prediction AI analyst: its own switch beside Predictions");
  assert.equal(buildEnv({ RXN_PREDICT_AI: "on" }).NEXT_PUBLIC_RXN_PREDICT_AI, "off", "prediction AI analyst stays off without Predictions");
  assert.equal(buildEnv({ RXN_PREDICTIONS: "read", RXN_PREDICT_POLYMARKET: "read" }).NEXT_PUBLIC_RXN_PREDICT_POLYMARKET, "off", "direct Polymarket stays off on every build until its proof run");
  assert.equal(buildEnv({ RXN_AI: "on" }).NEXT_PUBLIC_RXN_AI, "on", "RXN Assistant: its own flag");
  assert.equal(buildEnv({ RXN_AI: "yes" }).NEXT_PUBLIC_RXN_AI, "off", "a typo keeps it shut");
  assert.equal(buildEnv({ RXN_SCREENER: "on", RXN_SCREENER_AI: "on" }).NEXT_PUBLIC_RXN_SCREENER_AI, "on", "screener AI analyst: its own switch");
  assert.equal(buildEnv({ RXN_SCREENER: "on", RXN_SCREENER_AI: "on" }).NEXT_PUBLIC_RXN_AI, "off", "screener AI switch does not open /trade Assistant");
  // What to trade now: the page reads its own switch per request; the build writes it out for the desk.
  assert.equal(buildEnv({ RXN_SCREENER: "on" }).NEXT_PUBLIC_RXN_SCREENER, "on", "the screener: its own switch");
  assert.equal(buildEnv({ RXN_SCREENER: " ON " }).NEXT_PUBLIC_RXN_SCREENER, "on");
  assert.equal(buildEnv({ RXN_SCREENER: "yes" }).NEXT_PUBLIC_RXN_SCREENER, "off", "only on");
  assert.equal(buildEnv({ RXN_TODAY: "on" }).NEXT_PUBLIC_RXN_TODAY, "on", "today: its own switch");
  assert.equal(buildEnv({ RXN_TODAY: "yes" }).NEXT_PUBLIC_RXN_TODAY, "off", "only on");
  assert.equal(buildEnv({ RXN_TODAY: "on" }).NEXT_PUBLIC_RXN_SCREENER, "off", "today never opens the screener");
  assert.deepEqual(buildEnv({}), env("mainnet", "off"), "a build that names nothing is the preview");
  assert.deepEqual(buildEnv({ RXN_PAUSED: "true", RXN_BUILDER: BUILDER }), env("mainnet", "off"));
  assert.deepEqual(buildEnv({ RXN_PAUSED: "flase", RXN_BUILDER: BUILDER }), env("mainnet", "off"), "a typo is the preview");
  assert.deepEqual(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }), env("mainnet", "on"));
  assert.deepEqual(buildEnv({ RXN_PAUSED: "close", RXN_BUILDER: BUILDER }), env("mainnet", "on"));
  assert.deepEqual(buildEnv({ NEXT_PUBLIC_RXN_NETWORK: "testnet" }), env("testnet", "on", "unit,arbitrum,exchange"));
  assert.deepEqual(buildEnv({ NEXT_PUBLIC_RXN_NETWORK: "testnet", RXN_PAUSED: "true" }), env("testnet", "off"));
  // The environment's own NEXT_PUBLIC_RXN_TRADING says nothing: only the switch opens trading.
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_TRADING: "on" }).NEXT_PUBLIC_RXN_TRADING, "off");
  // Mainnet offers a way to deposit only when the deployment names it, and only with the trading code.
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_DEPOSITS: "unit, Route ,bogus" }).NEXT_PUBLIC_RXN_DEPOSITS, "unit,route");
  assert.equal(buildEnv({ RXN_PAUSED: "true", RXN_DEPOSITS: "unit" }).NEXT_PUBLIC_RXN_DEPOSITS, "");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_DEPOSITS: "unit" }).NEXT_PUBLIC_RXN_DEPOSITS, "", "the environment's own NEXT_PUBLIC_RXN_DEPOSITS says nothing");
});

test("a mainnet build that would trade without a builder address is refused — RXN would trade without its fee", () => {
  for (const builder of [undefined, "", "0x4480", "not an address", `${BUILDER}0`]) {
    assert.throws(() => buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: builder }), /RXN_BUILDER is not an address/, String(builder));
    assert.throws(() => buildEnv({ RXN_PAUSED: "close", RXN_BUILDER: builder }), /RXN_BUILDER is not an address/, String(builder));
  }
  assert.doesNotThrow(() => buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: ` ${BUILDER.toUpperCase().replace("0X", "0x")} ` }));
  assert.doesNotThrow(() => buildEnv({ RXN_PAUSED: "true" }), "a preview needs no builder");
  assert.doesNotThrow(() => buildEnv({ NEXT_PUBLIC_RXN_NETWORK: "testnet" }), "testnet trades without a fee when no builder is set");
});

test("RXN_API: the public REST at /v1 is off unless a deployment names it «on» — trading or not, it only reads", () => {
  for (const word of [undefined, "", "true", "1", "yes", "api", "onn", "off"]) assert.equal(apiOf(word), false, String(word));
  assert.equal(apiOf("on"), true);
  assert.equal(apiOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_API, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_API: "on" }).NEXT_PUBLIC_RXN_API, "on", "a preview without trading may serve it");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_API: "on" }).NEXT_PUBLIC_RXN_API, "on");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_API: "on" }).NEXT_PUBLIC_RXN_API, "off", "the environment's own NEXT_PUBLIC_RXN_API says nothing");
  assert.equal(PUBLIC_API, false, "this test's process names none");
});

test("the hosted MCP server at /mcp is its own flag — «on» alone opens it, on any network and whether or not the build trades", () => {
  for (const word of [undefined, "", "true", "1", "yes", "mcp", "onn", "off"]) assert.equal(mcpHostedOf(word), false, String(word));
  assert.equal(mcpHostedOf("on"), true);
  assert.equal(mcpHostedOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_MCP_HOSTED, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_MCP_HOSTED: "on" }).NEXT_PUBLIC_RXN_MCP_HOSTED, "on", "a build without trading may serve it: it reads only");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_NETWORK: "testnet", RXN_MCP_HOSTED: "on" }).NEXT_PUBLIC_RXN_MCP_HOSTED, "on");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_MCP_HOSTED: "on" }).NEXT_PUBLIC_RXN_MCP_HOSTED, "off", "the environment's own NEXT_PUBLIC_RXN_MCP_HOSTED says nothing");
  assert.equal(MCP_HOSTED, false, "the tests' build names nothing");
});

test("RXN_EMBED: the partners' widgets are off unless a deployment names it «on» — trading or not, they only read", () => {
  for (const word of [undefined, "", "true", "1", "yes", "embed", "onn", "off"]) assert.equal(embedOf(word), false, String(word));
  assert.equal(embedOf("on"), true);
  assert.equal(embedOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_EMBED, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_EMBED: "on" }).NEXT_PUBLIC_RXN_EMBED, "on", "a preview without trading may serve them");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_EMBED: "on" }).NEXT_PUBLIC_RXN_EMBED, "on");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_EMBED: "on" }).NEXT_PUBLIC_RXN_EMBED, "off", "the environment's own NEXT_PUBLIC_RXN_EMBED says nothing");
  assert.equal(EMBED, false, "this test's process names none");
});

test("RXN_PILOT: the autopilot is off unless a deployment names it «on», and only in a build that trades", () => {
  for (const word of [undefined, "", "true", "1", "yes", "pilot", "onn", "off"]) assert.equal(pilotOf(word, true), false, String(word));
  assert.equal(pilotOf("on", true), true);
  assert.equal(pilotOf(" ON ", true), true);
  assert.equal(pilotOf("on", false), false, "no trading code in the build: no autopilot");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_PILOT, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_PILOT, "off", "trading on, the autopilot still off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_PILOT: "on" }).NEXT_PUBLIC_RXN_PILOT, "on");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_NETWORK: "testnet", RXN_PILOT: "on" }).NEXT_PUBLIC_RXN_PILOT, "on", "testnet trades: the operator's run");
  assert.equal(buildEnv({ RXN_PILOT: "on" }).NEXT_PUBLIC_RXN_PILOT, "off", "a preview without trading: off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_PILOT: "on" }).NEXT_PUBLIC_RXN_PILOT, "off", "the environment's own NEXT_PUBLIC_RXN_PILOT says nothing");
  assert.equal(PILOT, false, "this test's process names none");
});

test("RXN_ARENA: the agents' arena is off unless a deployment names it «on» — with trading or without (it reads public data)", () => {
  for (const word of [undefined, "", "true", "1", "yes", "arena", "onn", "off"]) assert.equal(arenaOf(word), false, String(word));
  assert.equal(arenaOf("on"), true);
  assert.equal(arenaOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_ARENA, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_ARENA: "on" }).NEXT_PUBLIC_RXN_ARENA, "on", "a preview without trading may show it");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_ARENA: "on" }).NEXT_PUBLIC_RXN_ARENA, "on");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_ARENA: "on" }).NEXT_PUBLIC_RXN_ARENA, "off", "the environment's own NEXT_PUBLIC_RXN_ARENA says nothing");
  assert.equal(AGENT_ARENA, false, "this test's process names none");
});

test("RXN_ARENA_BOTS: bots' public pages and copies are off unless a deployment names it «on» — with trading or without (they read public data)", () => {
  for (const word of [undefined, "", "true", "1", "yes", "bots", "onn", "off"]) assert.equal(arenaBotsOf(word), false, String(word));
  assert.equal(arenaBotsOf("on"), true);
  assert.equal(arenaBotsOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_ARENA_BOTS, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_ARENA_BOTS: "on" }).NEXT_PUBLIC_RXN_ARENA_BOTS, "on", "a preview without trading may show it: a copy then runs in Demo");
  assert.equal(buildEnv({ RXN_ARENA: "on" }).NEXT_PUBLIC_RXN_ARENA_BOTS, "off", "the agents' arena does not turn it on");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_ARENA_BOTS: "on" }).NEXT_PUBLIC_RXN_ARENA_BOTS, "off", "the environment's own NEXT_PUBLIC_RXN_ARENA_BOTS says nothing");
  assert.equal(ARENA_BOTS, false, "this test's process names none");
});

test("RXN_VENUE_RULES: Hyperliquid's rules on a market are said only where a deployment names the flag «on» — reads only, with trading or without", () => {
  for (const word of [undefined, "", "true", "1", "yes", "rules", "onn", "off"]) assert.equal(venueRulesOf(word), false, String(word));
  assert.equal(venueRulesOf("on"), true);
  assert.equal(venueRulesOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_VENUE_RULES, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_VENUE_RULES: "on" }).NEXT_PUBLIC_RXN_VENUE_RULES, "on", "a build that does not trade may say them: they are reads");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_VENUE_RULES: "on" }).NEXT_PUBLIC_RXN_VENUE_RULES, "on");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_VENUE_RULES: "on" }).NEXT_PUBLIC_RXN_VENUE_RULES, "off", "the environment's own NEXT_PUBLIC_RXN_VENUE_RULES says nothing");
  assert.equal(VENUE_RULES, false, "this test's build names nothing");
});

test("RXN_PATH: the newcomer's path in Demo is off unless a deployment names it «on» — with trading or without, Demo is paper", () => {
  for (const word of [undefined, "", "true", "1", "yes", "path", "onn", "off"]) assert.equal(pathOf(word), false, String(word));
  assert.equal(pathOf("on"), true);
  assert.equal(pathOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_PATH, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PATH: "on" }).NEXT_PUBLIC_RXN_PATH, "on", "a preview without trading may show it: Demo needs no wallet");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_PATH: "on" }).NEXT_PUBLIC_RXN_PATH, "on");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_PATH: "on" }).NEXT_PUBLIC_RXN_PATH, "off", "the environment's own NEXT_PUBLIC_RXN_PATH says nothing");
  assert.equal(NEWCOMER_PATH, false, "this test's build names nothing");
});

test("RXN_WIRE: the market wire is off unless a deployment names it «on» — with trading or without, it only reads", () => {
  for (const word of [undefined, "", "true", "1", "yes", "wire", "onn", "off"]) assert.equal(wireOf(word), false, String(word));
  assert.equal(wireOf("on"), true);
  assert.equal(wireOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_WIRE, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_WIRE: "on" }).NEXT_PUBLIC_RXN_WIRE, "on", "a preview without trading may show it");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_WIRE: "on" }).NEXT_PUBLIC_RXN_WIRE, "on");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_WIRE: "on" }).NEXT_PUBLIC_RXN_WIRE, "off", "the environment's own NEXT_PUBLIC_RXN_WIRE says nothing");
  assert.equal(MARKET_WIRE, false, "this test's build names nothing");
});

test("RXN_VERSUS: Versus is off unless a deployment names it «on», and only with the arena — with trading or without (paper only)", () => {
  for (const word of [undefined, "", "true", "1", "yes", "versus", "onn", "off"]) assert.equal(versusOf(word, true), false, String(word));
  assert.equal(versusOf("on", true), true);
  assert.equal(versusOf(" ON ", true), true);
  assert.equal(versusOf("on", false), false, "never without the arena");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_VERSUS, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_VERSUS: "on" }).NEXT_PUBLIC_RXN_VERSUS, "off", "the arena off: Versus off");
  assert.equal(buildEnv({ RXN_ARENA: "on", RXN_VERSUS: "on" }).NEXT_PUBLIC_RXN_VERSUS, "on", "a preview without trading may show it");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_ARENA: "on", RXN_VERSUS: "on" }).NEXT_PUBLIC_RXN_VERSUS, "on");
  assert.equal(buildEnv({ RXN_ARENA: "on", NEXT_PUBLIC_RXN_VERSUS: "on" }).NEXT_PUBLIC_RXN_VERSUS, "off", "the environment's own NEXT_PUBLIC_RXN_VERSUS says nothing");
  assert.equal(VERSUS_ON, false, "this test's build names nothing");
});

test("RXN_CREATORS: the creators' pages are off unless a deployment names it «on» — with trading or without (they read public data)", () => {
  for (const word of [undefined, "", "true", "1", "yes", "creators", "onn", "off"]) assert.equal(creatorsOf(word), false, String(word));
  assert.equal(creatorsOf("on"), true);
  assert.equal(creatorsOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_CREATORS, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_CREATORS: "on" }).NEXT_PUBLIC_RXN_CREATORS, "on", "a preview without trading may show them");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_CREATORS: "on" }).NEXT_PUBLIC_RXN_CREATORS, "on");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_CREATORS: "on" }).NEXT_PUBLIC_RXN_CREATORS, "off", "the environment's own NEXT_PUBLIC_RXN_CREATORS says nothing");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_TRADER_SCORE, "off", "the trader score: off unless named");
  assert.equal(buildEnv({ RXN_TRADER_SCORE: "on" }).NEXT_PUBLIC_RXN_TRADER_SCORE, "on", "it reads public data only: a build without trading may show it");
  assert.equal(buildEnv({ RXN_TRADER_SCORE: "yes" }).NEXT_PUBLIC_RXN_TRADER_SCORE, "off", "a typo is off");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_HONEST_FEED, "off", "the honest feed: off unless named");
  assert.equal(buildEnv({ RXN_TRADER_SCORE: "on", RXN_HONEST_FEED: "on" }).NEXT_PUBLIC_RXN_HONEST_FEED, "on", "on with the trader score");
  assert.equal(buildEnv({ RXN_HONEST_FEED: "on" }).NEXT_PUBLIC_RXN_HONEST_FEED, "off", "its cards lead to the score's receipts: off without the score");
  assert.equal(buildEnv({ RXN_TRADER_SCORE: "on", RXN_HONEST_FEED: "yes" }).NEXT_PUBLIC_RXN_HONEST_FEED, "off", "a typo is off");
  assert.equal(CREATORS, false, "this test's process names none");
});

test("RXN_SMART: the smart order is off unless a deployment names it «on», and only in a build that trades", () => {
  for (const word of [undefined, "", "true", "1", "yes", "smart", "onn", "off"]) assert.equal(smartOf(word, true), false, String(word));
  assert.equal(smartOf("on", true), true);
  assert.equal(smartOf(" ON ", true), true);
  assert.equal(smartOf("on", false), false, "no trading code: no smart order");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_SMART, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_SMART, "off", "trading on, the smart order still off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_SMART: "on" }).NEXT_PUBLIC_RXN_SMART, "on");
  assert.equal(buildEnv({ RXN_SMART: "on" }).NEXT_PUBLIC_RXN_SMART, "off", "a preview without trading: off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_SMART: "on" }).NEXT_PUBLIC_RXN_SMART, "off", "the environment's own NEXT_PUBLIC_RXN_SMART says nothing");
  assert.equal(SMART_ORDER, false, "this test's process names none");
});

test("RXN_BEST_VENUE: the best venue is off unless a deployment names it «on», and only in a build that trades", () => {
  for (const word of [undefined, "", "true", "1", "yes", "venue", "onn", "off"]) assert.equal(bestVenueOf(word, true), false, String(word));
  assert.equal(bestVenueOf("on", true), true);
  assert.equal(bestVenueOf(" ON ", true), true);
  assert.equal(bestVenueOf("on", false), false, "no trading code: no ticket to say it in");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_BEST_VENUE, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_BEST_VENUE, "off", "trading on, the best venue still off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_BEST_VENUE: "on" }).NEXT_PUBLIC_RXN_BEST_VENUE, "on");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_BEST_VENUE: "on" }).NEXT_PUBLIC_RXN_SMART, "off", "one flag never opens another");
  assert.equal(buildEnv({ RXN_BEST_VENUE: "on" }).NEXT_PUBLIC_RXN_BEST_VENUE, "off", "a preview without trading: off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_BEST_VENUE: "on" }).NEXT_PUBLIC_RXN_BEST_VENUE, "off", "the environment's own NEXT_PUBLIC_RXN_BEST_VENUE says nothing");
  assert.equal(BEST_VENUE, false, "this test's process names none");
});

test("RXN_SPEED: the keys at the best price and the click-to-answer line are off unless a deployment names it «on», and only in a build that trades", () => {
  for (const word of [undefined, "", "true", "1", "yes", "fast", "onn", "off"]) assert.equal(speedOf(word, true), false, String(word));
  assert.equal(speedOf("on", true), true);
  assert.equal(speedOf(" ON ", true), true);
  assert.equal(speedOf("on", false), false, "no trading code: no key to send, nothing to measure");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_SPEED, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_SPEED, "off", "trading on, speed still off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_SPEED: "on" }).NEXT_PUBLIC_RXN_SPEED, "on");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_NETWORK: "testnet", RXN_SPEED: "on" }).NEXT_PUBLIC_RXN_SPEED, "on", "testnet trades unless paused");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_SPEED: "on" }).NEXT_PUBLIC_RXN_LADDER, "off", "one flag never opens another");
  assert.equal(buildEnv({ RXN_SPEED: "on" }).NEXT_PUBLIC_RXN_SPEED, "off", "a preview without trading: off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_SPEED: "on" }).NEXT_PUBLIC_RXN_SPEED, "off", "the environment's own NEXT_PUBLIC_RXN_SPEED says nothing");
  assert.equal(SPEED, false, "this test's process names none");
});

test("RXN_SENTENCE: one sentence → a bot is off unless a deployment names it «on» — in any build, for Demo is paper — and it opens neither the autopilot nor shadow", () => {
  for (const word of [undefined, "", "true", "1", "yes", "sentence", "onn", "off"]) assert.equal(sentenceOf(word), false, String(word));
  assert.equal(sentenceOf("on"), true);
  assert.equal(sentenceOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_SENTENCE, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_PILOT: "on", RXN_SHADOW: "on", RXN_AI: "on" }).NEXT_PUBLIC_RXN_SENTENCE, "off", "the autopilot, shadow and the Assistant never turn it on");
  const on = buildEnv({ RXN_SENTENCE: "on" });
  assert.equal(on.NEXT_PUBLIC_RXN_SENTENCE, "on", "a build that does not trade may have it: Demo is paper");
  assert.deepEqual([on.NEXT_PUBLIC_RXN_PILOT, on.NEXT_PUBLIC_RXN_SHADOW, on.NEXT_PUBLIC_RXN_TRADING, on.NEXT_PUBLIC_RXN_AI], ["off", "off", "off", "off"], "it turns on nothing else");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_SENTENCE: "on" }).NEXT_PUBLIC_RXN_SENTENCE, "off", "the environment's own NEXT_PUBLIC_RXN_SENTENCE says nothing");
  assert.equal(SENTENCE, false, "this test's build names nothing");
});

test("RXN_SHADOW: shadow is off unless a deployment names it «on», only in a build that trades — and it never opens the autopilot", () => {
  for (const word of [undefined, "", "true", "1", "yes", "shadow", "onn", "off"]) assert.equal(shadowOf(word, true), false, String(word));
  assert.equal(shadowOf("on", true), true);
  assert.equal(shadowOf(" ON ", true), true);
  assert.equal(shadowOf("on", false), false, "no trading code in the build: no shadow");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_SHADOW, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_SHADOW, "off", "trading on, shadow still off");
  const shadow = buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_SHADOW: "on" });
  assert.equal(shadow.NEXT_PUBLIC_RXN_SHADOW, "on");
  assert.equal(shadow.NEXT_PUBLIC_RXN_PILOT, "off", "shadow never turns on the autopilot");
  assert.equal(shadow.NEXT_PUBLIC_RXN_GRID, "off", "nor the live grid");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_PILOT: "on" }).NEXT_PUBLIC_RXN_SHADOW, "off", "the autopilot never turns on shadow");
  assert.equal(buildEnv({ RXN_SHADOW: "on" }).NEXT_PUBLIC_RXN_SHADOW, "off", "a preview without trading: off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_SHADOW: "on" }).NEXT_PUBLIC_RXN_SHADOW, "off", "the environment's own NEXT_PUBLIC_RXN_SHADOW says nothing");
  assert.equal(SHADOW, false, "this test's build names nothing");
});

test("RXN_SPOT_TRADE: spot in the ticket is off unless a deployment names it «on», and only in a build that trades", () => {
  for (const word of [undefined, "", "true", "1", "yes", "spot", "onn", "off"]) assert.equal(spotTradeOf(word, true), false, String(word));
  assert.equal(spotTradeOf("on", true), true);
  assert.equal(spotTradeOf(" ON ", true), true);
  assert.equal(spotTradeOf("on", false), false, "no trading code: no order to send");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_SPOT_TRADE, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_SPOT_TRADE, "off", "trading on, spot still off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_SPOT_TRADE: "on" }).NEXT_PUBLIC_RXN_SPOT_TRADE, "on");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_SPOT_TRADE: "on" }).NEXT_PUBLIC_RXN_SIMPLE, "off", "one flag never opens another");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_NETWORK: "testnet", RXN_SPOT_TRADE: "on" }).NEXT_PUBLIC_RXN_SPOT_TRADE, "on", "testnet trades unless paused");
  assert.equal(buildEnv({ RXN_SPOT_TRADE: "on" }).NEXT_PUBLIC_RXN_SPOT_TRADE, "off", "a preview without trading: off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_SPOT_TRADE: "on" }).NEXT_PUBLIC_RXN_SPOT_TRADE, "off", "the environment's own NEXT_PUBLIC_RXN_SPOT_TRADE says nothing");
  assert.equal(SPOT_TRADE, false, "this test's process names none");
});

test("RXN_TICKET2: the new ticket is off unless a deployment names it «on», and only in a build that trades", () => {
  for (const word of [undefined, "", "true", "1", "yes", "ticket2", "onn", "off"]) assert.equal(ticket2Of(word, true), false, String(word));
  assert.equal(ticket2Of("on", true), true);
  assert.equal(ticket2Of(" ON ", true), true);
  assert.equal(ticket2Of("on", false), false, "no trading code: no ticket to draw");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_TICKET2, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_TICKET2, "off", "trading on, the new ticket still off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_TICKET2: "on" }).NEXT_PUBLIC_RXN_TICKET2, "on");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_TICKET2: "on" }).NEXT_PUBLIC_RXN_SIMPLE, "off", "one flag never opens another");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_NETWORK: "testnet", RXN_TICKET2: "on" }).NEXT_PUBLIC_RXN_TICKET2, "on", "testnet trades unless paused");
  assert.equal(buildEnv({ RXN_TICKET2: "on" }).NEXT_PUBLIC_RXN_TICKET2, "off", "a preview without trading: off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_TICKET2: "on" }).NEXT_PUBLIC_RXN_TICKET2, "off", "the environment's own NEXT_PUBLIC_RXN_TICKET2 says nothing");
  assert.equal(TICKET2, false, "this test's process names none");
});

test("RXN_PLAN: «My rules» is off unless a deployment names it «on», and only in a build that trades", () => {
  for (const word of [undefined, "", "true", "1", "yes", "plan", "onn", "off"]) assert.equal(planOf(word, true), false, String(word));
  assert.equal(planOf("on", true), true);
  assert.equal(planOf(" ON ", true), true);
  assert.equal(planOf("on", false), false, "no trading code: no wallet to keep rules for");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_PLAN, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_PLAN, "off", "trading on, «My rules» still off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_PLAN: "on" }).NEXT_PUBLIC_RXN_PLAN, "on");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_PLAN: "on" }).NEXT_PUBLIC_RXN_DAY_LIMIT, "off", "one flag never opens another: the day limit keeps its own");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_DAY_LIMIT: "on" }).NEXT_PUBLIC_RXN_PLAN, "off", "nor the day limit «My rules»");
  assert.equal(buildEnv({ RXN_PLAN: "on" }).NEXT_PUBLIC_RXN_PLAN, "off", "a preview without trading: off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_PLAN: "on" }).NEXT_PUBLIC_RXN_PLAN, "off", "the environment's own NEXT_PUBLIC_RXN_PLAN says nothing");
  assert.equal(PLAN, false, "this test's process names none");
});

test("RXN_SAFETY: the safety catch is off unless a deployment names it «on», and only where «My rules» is on", () => {
  for (const word of [undefined, "", "true", "1", "yes", "safety", "onn", "off"]) assert.equal(safetyOf(word, true), false, String(word));
  assert.equal(safetyOf("on", true), true);
  assert.equal(safetyOf(" ON ", true), true);
  assert.equal(safetyOf("on", false), false, "no «My rules»: no screen to set it on");
  const on = { RXN_PAUSED: "false", RXN_BUILDER: BUILDER };
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_SAFETY, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ ...on, RXN_PLAN: "on" }).NEXT_PUBLIC_RXN_SAFETY, "off", "«My rules» on, the safety catch still off");
  assert.equal(buildEnv({ ...on, RXN_SAFETY: "on" }).NEXT_PUBLIC_RXN_SAFETY, "off", "without «My rules»: off");
  assert.equal(buildEnv({ ...on, RXN_PLAN: "on", RXN_SAFETY: "on" }).NEXT_PUBLIC_RXN_SAFETY, "on");
  assert.equal(buildEnv({ ...on, RXN_PLAN: "on", RXN_SAFETY: "on" }).NEXT_PUBLIC_RXN_DAY_LIMIT, "off", "one flag never opens another");
  assert.equal(buildEnv({ RXN_PLAN: "on", RXN_SAFETY: "on" }).NEXT_PUBLIC_RXN_SAFETY, "off", "a preview without trading: off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_SAFETY: "on" }).NEXT_PUBLIC_RXN_SAFETY, "off", "the environment's own NEXT_PUBLIC_RXN_SAFETY says nothing");
  assert.equal(SAFETY, false, "this test's process names none");
});

test("RXN_DAY_LIMIT: the account's day limit is off unless a deployment names it «on», and only in a build that trades", () => {
  for (const word of [undefined, "", "true", "1", "yes", "limit", "onn", "off"]) assert.equal(dayLimitOf(word, true), false, String(word));
  assert.equal(dayLimitOf("on", true), true);
  assert.equal(dayLimitOf(" ON ", true), true);
  assert.equal(dayLimitOf("on", false), false, "no trading code: no order to hold");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_DAY_LIMIT, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_DAY_LIMIT, "off", "trading on, the day limit still off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_DAY_LIMIT: "on" }).NEXT_PUBLIC_RXN_DAY_LIMIT, "on");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_DAY_LIMIT: "on" }).NEXT_PUBLIC_RXN_BEST_VENUE, "off", "one flag never opens another");
  assert.equal(buildEnv({ RXN_DAY_LIMIT: "on" }).NEXT_PUBLIC_RXN_DAY_LIMIT, "off", "a preview without trading: off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_DAY_LIMIT: "on" }).NEXT_PUBLIC_RXN_DAY_LIMIT, "off", "the environment's own NEXT_PUBLIC_RXN_DAY_LIMIT says nothing");
  assert.equal(DAY_LIMIT, false, "this test's process names none");
});

test("RXN_PUSH: Web Push is off unless a deployment names it «on» — with trading or without", () => {
  for (const word of [undefined, "", "true", "1", "yes", "push", "onn", "off"]) assert.equal(pushOf(word), false, String(word));
  assert.equal(pushOf("on"), true);
  assert.equal(pushOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_PUSH, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PUSH: "on" }).NEXT_PUBLIC_RXN_PUSH, "on", "it reads public data and signs nothing: a preview may have it");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_PUSH: "on" }).NEXT_PUBLIC_RXN_PUSH, "on");
  assert.equal(buildEnv({ RXN_PUSH: "on" }).NEXT_PUBLIC_RXN_AI, "off", "one flag never opens another");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_PUSH: "on" }).NEXT_PUBLIC_RXN_PUSH, "off", "the environment's own NEXT_PUBLIC_RXN_PUSH says nothing");
  assert.equal(PUSH, false, "this test's process names none");
});

test("RXN_SIMPLE: the simple ticket is off unless a deployment names it «on» — with trading or without (practice has it too)", () => {
  for (const word of [undefined, "", "true", "1", "yes", "simple", "onn", "off"]) assert.equal(simpleOf(word), false, String(word));
  assert.equal(simpleOf("on"), true);
  assert.equal(simpleOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_SIMPLE, "off", "rxn.gg's Production names nothing: off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_SIMPLE, "off", "trading on, the simple ticket still off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_SIMPLE: "on" }).NEXT_PUBLIC_RXN_SIMPLE, "on");
  assert.equal(buildEnv({ RXN_SIMPLE: "on" }).NEXT_PUBLIC_RXN_SIMPLE, "on", "a preview without trading: practice's simple ticket");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_SIMPLE: "on" }).NEXT_PUBLIC_RXN_SIMPLE, "off", "the environment's own NEXT_PUBLIC_RXN_SIMPLE says nothing");
});

test("RXN_GRID: the live grid is off unless a deployment names it «on», and only in a build that trades", () => {
  for (const word of [undefined, "", "true", "1", "yes", "open", "onn", "off"]) assert.equal(gridOf(word, true), false, String(word));
  assert.equal(gridOf("on", true), true);
  assert.equal(gridOf(" ON ", true), true);
  assert.equal(gridOf("on", false), false, "no trading code in the build: no live grid");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_GRID, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_GRID, "off", "trading on, the grid still off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_GRID: "on" }).NEXT_PUBLIC_RXN_GRID, "on");
  assert.equal(buildEnv({ RXN_GRID: "on" }).NEXT_PUBLIC_RXN_GRID, "off", "a preview carries no trading code");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_GRID: "on" }).NEXT_PUBLIC_RXN_GRID, "off", "the environment's own NEXT_PUBLIC_RXN_GRID says nothing");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_NETWORK: "testnet", RXN_GRID: "on" }).NEXT_PUBLIC_RXN_GRID, "on");
});

test("RXN_GRID_FOLLOW: the live grid leads its range only where a deployment names it «on», and only with the live grid", () => {
  for (const word of [undefined, "", "true", "1", "yes", "follow", "onn", "off"]) assert.equal(gridFollowOf(word, true), false, String(word));
  assert.equal(gridFollowOf("on", true), true);
  assert.equal(gridFollowOf(" ON ", true), true);
  assert.equal(gridFollowOf("on", false), false, "no live grid in the build: nothing to lead");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_GRID_FOLLOW, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_GRID: "on" }).NEXT_PUBLIC_RXN_GRID_FOLLOW, "off", "the live grid on: it stops at its ends as before");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_GRID: "on", RXN_GRID_FOLLOW: "on" }).NEXT_PUBLIC_RXN_GRID_FOLLOW, "on");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_GRID_FOLLOW: "on" }).NEXT_PUBLIC_RXN_GRID_FOLLOW, "off", "without the live grid: off");
  assert.equal(buildEnv({ RXN_GRID: "on", RXN_GRID_FOLLOW: "on" }).NEXT_PUBLIC_RXN_GRID_FOLLOW, "off", "a preview carries no trading code");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_GRID_FOLLOW: "on" }).NEXT_PUBLIC_RXN_GRID_FOLLOW, "off", "the environment's own NEXT_PUBLIC_RXN_GRID_FOLLOW says nothing");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_NETWORK: "testnet", RXN_GRID: "on", RXN_GRID_FOLLOW: "on" }).NEXT_PUBLIC_RXN_GRID_FOLLOW, "on", "the testnet stand");
});

test("RXN_MULTI: several markets on Scalp are off unless a deployment names it «on»; it reads only, so a preview may show it", () => {
  for (const word of [undefined, "", "true", "1", "yes", "multi", "onn", "off"]) assert.equal(multiOf(word), false, String(word));
  assert.equal(multiOf("on"), true);
  assert.equal(multiOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_MULTI, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_MULTI: "on" }).NEXT_PUBLIC_RXN_MULTI, "on", "read only: a preview (and Practice) may show it");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_MULTI: "on" }).NEXT_PUBLIC_RXN_MULTI, "on");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_MULTI, "off", "trading on, the flag still off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_MULTI: "on" }).NEXT_PUBLIC_RXN_MULTI, "off", "the environment's own NEXT_PUBLIC_RXN_MULTI says nothing");
  assert.equal(buildEnv({ RXN_LADDER: "on" }).NEXT_PUBLIC_RXN_MULTI, "off", "the ladder's flag is not this one");
  // This test runs with nothing set: Scalp holds one market.
  assert.equal(MULTI, false);
});

test("RXN_DOM: the Scalp desk's trading ladder is off unless a deployment names it «on»; Practice trades it on paper, so it is not tied to trading", () => {
  for (const word of [undefined, "", "true", "1", "yes", "dom", "ladder", "onn", "off"]) assert.equal(domOf(word), false, String(word));
  assert.equal(domOf("on"), true);
  assert.equal(domOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_DOM, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_DOM: "on" }).NEXT_PUBLIC_RXN_DOM, "on", "Practice trades it on paper: a preview may show it");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_DOM: "on" }).NEXT_PUBLIC_RXN_DOM, "on");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_DOM, "off", "trading on, the flag still off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_DOM: "on" }).NEXT_PUBLIC_RXN_DOM, "off", "the environment's own NEXT_PUBLIC_RXN_DOM says nothing");
  assert.equal(buildEnv({ RXN_LADDER: "on", RXN_MULTI: "on", RXN_SPEED: "on" }).NEXT_PUBLIC_RXN_DOM, "off", "the core's ladder, several markets and speed are other flags: none opens it");
  assert.equal(buildEnv({ RXN_DOM: "on" }).NEXT_PUBLIC_RXN_LADDER, "off", "nor does it open the core's ladder");
  // This test runs with nothing set: the desk is as it was.
  assert.equal(DOM, false);
});

test("RXN_ONE_FEED: Hyperliquid's streams of every dex at once are off unless a deployment names it «on»; it reads only, so it is not tied to trading", () => {
  for (const word of [undefined, "", "true", "1", "yes", "fast", "onn", "off"]) assert.equal(oneFeedOf(word), false, String(word));
  assert.equal(oneFeedOf("on"), true);
  assert.equal(oneFeedOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_ONE_FEED, "off", "rxn.gg's build names nothing: the page reads as it did");
  assert.equal(buildEnv({ RXN_ONE_FEED: "on" }).NEXT_PUBLIC_RXN_ONE_FEED, "on", "read only: a preview may have it");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_ONE_FEED: "on" }).NEXT_PUBLIC_RXN_ONE_FEED, "on");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_ONE_FEED, "off", "trading on, the flag still off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_ONE_FEED: "on" }).NEXT_PUBLIC_RXN_ONE_FEED, "off", "the environment's own NEXT_PUBLIC_RXN_ONE_FEED says nothing");
  assert.equal(buildEnv({ RXN_ONE_FEED: "on" }).NEXT_PUBLIC_RXN_PRIORITY, "off", "one flag never opens another");
  /* The path reads every dex at once, so it runs only where the page reads the venue's dexes whole: not on testnet's hundreds. */
  assert.equal(networkConfig("mainnet").allDexes, true);
  assert.equal(networkConfig("testnet").allDexes, false);
  assert.equal(ONE_FEED, false, "this test's process names none");
});

test("RXN_OWN_ALGOS: RXN's own TWAP and trailing stop are off unless a deployment names it «on», and only in a build that trades", () => {
  for (const word of [undefined, "", "true", "1", "yes", "onn", "off"]) assert.equal(ownAlgosOf(word, true), false, String(word));
  assert.equal(ownAlgosOf("on", true), true);
  assert.equal(ownAlgosOf(" ON ", true), true);
  assert.equal(ownAlgosOf("on", false), false, "no trading code, no orders of its own");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_OWN_ALGOS, "off", "rxn.gg's build names nothing: TWAP and trailing stop are Hyperliquid's own, as they were");
  assert.equal(buildEnv({ RXN_OWN_ALGOS: "on" }).NEXT_PUBLIC_RXN_OWN_ALGOS, "off", "a preview that does not trade has no ticket to offer it in");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_OWN_ALGOS: "on" }).NEXT_PUBLIC_RXN_OWN_ALGOS, "on");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_OWN_ALGOS, "off", "trading on, the flag still off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_OWN_ALGOS: "on" }).NEXT_PUBLIC_RXN_OWN_ALGOS, "off", "the environment's own NEXT_PUBLIC_RXN_OWN_ALGOS says nothing");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_OWN_ALGOS: "on" }).NEXT_PUBLIC_RXN_TICKET2, "off", "one flag never opens another");
  assert.equal(OWN_ALGOS, false, "this test's process names none");
});

test("RXN_PRIORITY: the Scalp desk's priority switch is off unless a deployment names it «on», and only in a build that trades", () => {
  for (const word of [undefined, "", "true", "1", "yes", "fast", "onn", "off"]) assert.equal(priorityOf(word, true), false, String(word));
  assert.equal(priorityOf("on", true), true);
  assert.equal(priorityOf(" ON ", true), true);
  assert.equal(priorityOf("on", false), false, "no trading code: no order to send with it");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_PRIORITY, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_PRIORITY, "off", "trading on, priority still off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_PRIORITY: "on" }).NEXT_PUBLIC_RXN_PRIORITY, "on");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_NETWORK: "testnet", RXN_PRIORITY: "on" }).NEXT_PUBLIC_RXN_PRIORITY, "on", "testnet trades unless paused");
  assert.equal(buildEnv({ RXN_PRIORITY: "on" }).NEXT_PUBLIC_RXN_PRIORITY, "off", "a preview without trading: off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_PRIORITY: "on" }).NEXT_PUBLIC_RXN_PRIORITY, "off", "the environment's own NEXT_PUBLIC_RXN_PRIORITY says nothing");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_PRIORITY: "on" }).NEXT_PUBLIC_RXN_SPEED, "off", "one flag never opens another");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_SPEED: "on" }).NEXT_PUBLIC_RXN_PRIORITY, "off");
  assert.equal(PRIORITY, false, "this test's process names none");
});

test("RXN_STREAM: the stream overlay is off unless a deployment names it «on»; it reads only, so it is not tied to trading", () => {
  for (const word of [undefined, "", "true", "1", "yes", "stream", "onn", "off"]) assert.equal(streamOf(word), false, String(word));
  assert.equal(streamOf("on"), true);
  assert.equal(streamOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_STREAM, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_STREAM: "on" }).NEXT_PUBLIC_RXN_STREAM, "on", "public data only: a preview may serve overlays");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_STREAM: "on" }).NEXT_PUBLIC_RXN_STREAM, "on");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_STREAM, "off", "trading on, the flag still off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_STREAM: "on" }).NEXT_PUBLIC_RXN_STREAM, "off", "the environment's own NEXT_PUBLIC_RXN_STREAM says nothing");
  // This test runs with nothing set: no overlay.
  assert.equal(STREAM, false);
});

test("RXN_FEE_METER: the fee meter is off unless a deployment names it «on»; it reads only, so a preview may show it", () => {
  for (const word of [undefined, "", "true", "1", "yes", "onn", "off"]) assert.equal(feeMeterOf(word), false, String(word));
  assert.equal(feeMeterOf("on"), true);
  assert.equal(feeMeterOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_FEE_METER, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_FEE_METER: "on" }).NEXT_PUBLIC_RXN_FEE_METER, "on", "read only: a preview may show it");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_FEE_METER: "on" }).NEXT_PUBLIC_RXN_FEE_METER, "on");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_FEE_METER: "on" }).NEXT_PUBLIC_RXN_FEE_METER, "off", "the environment's own NEXT_PUBLIC_RXN_FEE_METER says nothing");
  // This test runs with nothing set: the meter is off.
  assert.equal(FEE_METER, false);
});

test("RXN_JOURNAL: the trader journal is off unless a deployment names it «on»; it reads only, so a preview may show it", () => {
  for (const word of [undefined, "", "true", "1", "yes", "journal", "onn", "off"]) assert.equal(journalOf(word), false, String(word));
  assert.equal(journalOf("on"), true);
  assert.equal(journalOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_JOURNAL, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_JOURNAL: "on" }).NEXT_PUBLIC_RXN_JOURNAL, "on", "read only: a preview may show it");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_JOURNAL: "on" }).NEXT_PUBLIC_RXN_JOURNAL, "on");
  assert.equal(buildEnv({ RXN_JOURNAL: "on" }).NEXT_PUBLIC_RXN_RISK, "off", "one flag never opens another");
  assert.equal(buildEnv({ RXN_RISK: "on", RXN_FEE_METER: "on", RXN_DAY_LIMIT: "on" }).NEXT_PUBLIC_RXN_JOURNAL, "off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_JOURNAL: "on" }).NEXT_PUBLIC_RXN_JOURNAL, "off", "the environment's own NEXT_PUBLIC_RXN_JOURNAL says nothing");
  assert.equal(JOURNAL, false, "this test's process names none");
});

test("RXN_JOURNAL_INSIGHT: where the journal's money goes is off unless a deployment names it «on», and only on the journal's own page", () => {
  for (const word of [undefined, "", "true", "1", "yes", "insight", "onn", "off"]) assert.equal(journalInsightOf(word, true), false, String(word));
  assert.equal(journalInsightOf("on", true), true);
  assert.equal(journalInsightOf(" ON ", true), true);
  assert.equal(journalInsightOf("on", false), false, "no page, nothing of it");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_JOURNAL_INSIGHT, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_JOURNAL_INSIGHT: "on" }).NEXT_PUBLIC_RXN_JOURNAL_INSIGHT, "off", "without the page: off");
  assert.equal(buildEnv({ RXN_JOURNAL_PAGE: "on", RXN_JOURNAL_INSIGHT: "on" }).NEXT_PUBLIC_RXN_JOURNAL_INSIGHT, "on", "it places nothing: a preview may show it");
  assert.equal(buildEnv({ RXN_JOURNAL_PAGE: "on" }).NEXT_PUBLIC_RXN_JOURNAL_INSIGHT, "off", "the page alone opens nothing of it");
  assert.equal(buildEnv({ RXN_JOURNAL_PAGE: "on", RXN_JOURNAL_INSIGHT: "on" }).NEXT_PUBLIC_RXN_JOURNAL_STORE, "off", "one flag never opens another");
  assert.equal(buildEnv({ RXN_JOURNAL_PAGE: "on", NEXT_PUBLIC_RXN_JOURNAL_INSIGHT: "on" }).NEXT_PUBLIC_RXN_JOURNAL_INSIGHT, "off", "the environment's own NEXT_PUBLIC_RXN_JOURNAL_INSIGHT says nothing");
  assert.equal(JOURNAL_INSIGHT, false, "this test's process names none");
});

test("RXN_JOURNAL_PAGE: the journal's own page is off unless a deployment names it «on»; it places nothing, so a preview may show it", () => {
  for (const word of [undefined, "", "true", "1", "yes", "journal", "onn", "off"]) assert.equal(journalPageOf(word), false, String(word));
  assert.equal(journalPageOf("on"), true);
  assert.equal(journalPageOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_JOURNAL_PAGE, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_JOURNAL_PAGE: "on" }).NEXT_PUBLIC_RXN_JOURNAL_PAGE, "on", "it places nothing: a preview may show it");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_JOURNAL_PAGE: "on" }).NEXT_PUBLIC_RXN_JOURNAL_PAGE, "on");
  assert.equal(buildEnv({ RXN_JOURNAL_PAGE: "on" }).NEXT_PUBLIC_RXN_JOURNAL, "off", "one flag never opens another");
  assert.equal(buildEnv({ RXN_JOURNAL_PAGE: "on" }).NEXT_PUBLIC_RXN_JOURNAL_STORE, "off", "the page on, the store off: nothing kept on RXN's side");
  assert.equal(buildEnv({ RXN_JOURNAL: "on" }).NEXT_PUBLIC_RXN_JOURNAL_PAGE, "off", "the portfolio's journal never opens the page");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_JOURNAL_PAGE: "on" }).NEXT_PUBLIC_RXN_JOURNAL_PAGE, "off", "the environment's own NEXT_PUBLIC_RXN_JOURNAL_PAGE says nothing");
  assert.equal(JOURNAL_PAGE, false, "this test's process names none");
});

test("RXN_RISK: the account's risk is off unless a deployment names it «on»; it reads only, so a preview may show it", () => {
  for (const word of [undefined, "", "true", "1", "yes", "risk", "onn", "off"]) assert.equal(riskOf(word), false, String(word));
  assert.equal(riskOf("on"), true);
  assert.equal(riskOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_RISK, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_RISK: "on" }).NEXT_PUBLIC_RXN_RISK, "on", "read only: a preview may show it");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_RISK: "on" }).NEXT_PUBLIC_RXN_RISK, "on");
  assert.equal(buildEnv({ RXN_RISK: "on" }).NEXT_PUBLIC_RXN_ACCOUNT_MODE, "off", "one flag never opens another");
  assert.equal(buildEnv({ RXN_ACCOUNT_MODE: "on" }).NEXT_PUBLIC_RXN_RISK, "off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_RISK: "on" }).NEXT_PUBLIC_RXN_RISK, "off", "the environment's own NEXT_PUBLIC_RXN_RISK says nothing");
  assert.equal(RISK, false);
});

test("RXN_ACCOUNT_MODE: the account's mode is off unless a deployment names it «on»; it reads only, so a preview may show it", () => {
  for (const word of [undefined, "", "true", "1", "yes", "mode", "onn", "off"]) assert.equal(accountModeOf(word), false, String(word));
  assert.equal(accountModeOf("on"), true);
  assert.equal(accountModeOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_ACCOUNT_MODE, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_ACCOUNT_MODE: "on" }).NEXT_PUBLIC_RXN_ACCOUNT_MODE, "on", "read only: a preview may show it");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_ACCOUNT_MODE: "on" }).NEXT_PUBLIC_RXN_ACCOUNT_MODE, "on");
  assert.equal(buildEnv({ RXN_ACCOUNT_MODE: "on" }).NEXT_PUBLIC_RXN_FEE_METER, "off", "one flag never opens another");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_ACCOUNT_MODE: "on" }).NEXT_PUBLIC_RXN_ACCOUNT_MODE, "off", "the environment's own NEXT_PUBLIC_RXN_ACCOUNT_MODE says nothing");
  // This test runs with nothing set: the mode is not said.
  assert.equal(ACCOUNT_MODE, false);
});

test("RXN_PREDICTIONS: off unless a deployment names it; «trade» only in a build that trades, else «read»", () => {
  for (const word of [undefined, "", "on", "true", "1", "yes", "Trade it", "reads"]) assert.equal(predictionsOf(word, true), "off", String(word));
  assert.equal(predictionsOf("read", false), "read");
  assert.equal(predictionsOf(" READ ", true), "read");
  assert.equal(predictionsOf("trade", true), "trade");
  assert.equal(predictionsOf("trade", false), "read", "no trading code in the build: the tab only reads");
  // What next.config.ts writes: the preview keeps «soon»; a testnet build opens the tab only when told.
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_PREDICTIONS, "off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_NETWORK: "testnet" }).NEXT_PUBLIC_RXN_PREDICTIONS, "off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_NETWORK: "testnet", RXN_PREDICTIONS: "trade" }).NEXT_PUBLIC_RXN_PREDICTIONS, "trade");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_NETWORK: "testnet", RXN_PAUSED: "true", RXN_PREDICTIONS: "trade" }).NEXT_PUBLIC_RXN_PREDICTIONS, "read");
  assert.equal(buildEnv({ RXN_PREDICTIONS: "trade" }).NEXT_PUBLIC_RXN_PREDICTIONS, "read", "mainnet preview: no trading code, so at most «read»");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_PREDICTIONS: "trade" }).NEXT_PUBLIC_RXN_PREDICTIONS, "off", "the environment's own NEXT_PUBLIC_RXN_PREDICTIONS says nothing");
  // This test runs with nothing set: the tab is off.
  assert.equal(PREDICTIONS, "off");
});

test("RXN_BRIDGE: off by default, open only by its word on a mainnet build that trades", () => {
  for (const value of [undefined, "", "off", "false", "0", "yes", "opne"]) assert.equal(bridgeOf("mainnet", true, value), false, String(value));
  for (const value of ["on", "true", "1", " ON "]) assert.equal(bridgeOf("mainnet", true, value), true, value);
  assert.equal(bridgeOf("mainnet", false, "on"), false, "a build that does not trade has no wallet to sign with");
  assert.equal(bridgeOf("testnet", true, "on"), false, "Relay is mainnet alone");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_BRIDGE: "on" }).NEXT_PUBLIC_RXN_BRIDGE, "on");
  assert.equal(buildEnv({ RXN_BRIDGE: "on" }).NEXT_PUBLIC_RXN_BRIDGE, "off", "the preview does not trade");
});
test("RXN_BRIDGE2: off by default, «on» only, and only where the bridge page is", () => {
  for (const value of [undefined, "", "off", "true", "1", "yes", "onn"]) assert.equal(bridge2Of(true, value), false, String(value));
  for (const value of ["on", " ON "]) assert.equal(bridge2Of(true, value), true, value);
  assert.equal(bridge2Of(false, "on"), false, "no page, no layout of it");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_BRIDGE: "on", RXN_BRIDGE2: "on" }).NEXT_PUBLIC_RXN_BRIDGE2, "on");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_BRIDGE: "on" }).NEXT_PUBLIC_RXN_BRIDGE2, "off", "off unless named");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_BRIDGE2: "on" }).NEXT_PUBLIC_RXN_BRIDGE2, "off", "without the page");
});


test("RXN_PREDICTIONS_BOTS: the ladder bot's board is off unless a deployment names it «on», and only where the build has the Predictions tab; Demo needs no trading code", () => {
  for (const word of [undefined, "", "true", "1", "yes", "demo", "onn", "off"]) assert.equal(predictionsBotsOf(word, "trade"), false, String(word));
  assert.equal(predictionsBotsOf("on", "read"), true);
  assert.equal(predictionsBotsOf(" ON ", "trade"), true);
  assert.equal(predictionsBotsOf("on", "off"), false, "no tab, no board");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_PREDICTIONS_BOTS, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PREDICTIONS_BOTS: "on" }).NEXT_PUBLIC_RXN_PREDICTIONS_BOTS, "off", "without the tab: off");
  assert.equal(buildEnv({ RXN_PREDICTIONS: "read" }).NEXT_PUBLIC_RXN_PREDICTIONS_BOTS, "off", "the tab alone does not open it");
  assert.equal(buildEnv({ RXN_PREDICTIONS: "read", RXN_PREDICTIONS_BOTS: "on" }).NEXT_PUBLIC_RXN_PREDICTIONS_BOTS, "on", "Demo: a build that does not trade may show it");
  assert.equal(buildEnv({ RXN_PREDICTIONS: "trade", RXN_PREDICTIONS_BOTS: "on" }).NEXT_PUBLIC_RXN_PREDICTIONS_BOTS, "on", "«trade» without trading reads «read»: the tab is there");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_PREDICTIONS: "trade", RXN_PREDICTIONS_BOTS: "on" }).NEXT_PUBLIC_RXN_PREDICTIONS_BOTS, "on");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_PREDICTIONS: "trade" }).NEXT_PUBLIC_RXN_PREDICTIONS_BOTS, "off", "trading and the tab on, the flag still off");
  assert.equal(buildEnv({ RXN_PREDICTIONS: "read", NEXT_PUBLIC_RXN_PREDICTIONS_BOTS: "on" }).NEXT_PUBLIC_RXN_PREDICTIONS_BOTS, "off", "the environment's own NEXT_PUBLIC_RXN_PREDICTIONS_BOTS says nothing");
  assert.equal(buildEnv({ RXN_PREDICTIONS: "read", RXN_LADDER: "on" }).NEXT_PUBLIC_RXN_PREDICTIONS_BOTS, "off", "the Scalp ladder's flag is not this one");
  assert.equal(buildEnv({ RXN_PREDICTIONS: "read", RXN_PREDICTIONS_BOTS: "on" }).NEXT_PUBLIC_RXN_PREDICTIONS, "read", "and it changes nothing of the tab's own mode");
  // This test process has no NEXT_PUBLIC_RXN_PREDICTIONS_BOTS, as rxn.gg's build: the board is not there.
  assert.equal(PREDICTIONS_BOTS, false);
});

test("RXN_FOLLOW: «Follow» is off unless a deployment names it «on», and only in a build that trades", () => {
  for (const word of [undefined, "", "true", "1", "yes", "follow", "onn", "off"]) assert.equal(followOf(word, true), false, String(word));
  assert.equal(followOf("on", true), true);
  assert.equal(followOf(" ON ", true), true);
  assert.equal(followOf("on", false), false, "no trading code: no copy to run");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_FOLLOW, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_FOLLOW, "off", "trading on, «Follow» still off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_FOLLOW: "on" }).NEXT_PUBLIC_RXN_FOLLOW, "on");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_FOLLOW: "on" }).NEXT_PUBLIC_RXN_PILOT, "off", "one flag never opens another: the autopilot keeps its own");
  assert.equal(buildEnv({ RXN_FOLLOW: "on" }).NEXT_PUBLIC_RXN_FOLLOW, "off", "a preview without trading: off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_FOLLOW: "on" }).NEXT_PUBLIC_RXN_FOLLOW, "off");
  assert.equal(FOLLOW, false, "this test's build names nothing");
});

test("RXN_BOTS_AWAY: the bots with the terminal closed are off unless a deployment names it «on», and only beside the autopilot", () => {
  for (const word of [undefined, "", "true", "1", "yes", "away", "onn", "off"]) assert.equal(botsAwayOf(word, true), false, String(word));
  assert.equal(botsAwayOf("on", true), true);
  assert.equal(botsAwayOf(" ON ", true), true);
  assert.equal(botsAwayOf("on", false), false, "no autopilot: no executor to tell the app");
  const trading = { RXN_PAUSED: "false", RXN_BUILDER: BUILDER };
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_BOTS_AWAY, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ ...trading, RXN_PILOT: "on" }).NEXT_PUBLIC_RXN_BOTS_AWAY, "off", "the autopilot on, the bots with the terminal closed still off — as Production is now");
  assert.equal(buildEnv({ ...trading, RXN_PILOT: "on", RXN_BOTS_AWAY: "on" }).NEXT_PUBLIC_RXN_BOTS_AWAY, "on");
  assert.equal(buildEnv({ ...trading, RXN_BOTS_AWAY: "on" }).NEXT_PUBLIC_RXN_BOTS_AWAY, "off", "without the autopilot: off");
  assert.equal(buildEnv({ ...trading, RXN_BOTS_AWAY: "on" }).NEXT_PUBLIC_RXN_PILOT, "off", "one flag never opens another");
  assert.equal(buildEnv({ RXN_PILOT: "on", RXN_BOTS_AWAY: "on" }).NEXT_PUBLIC_RXN_BOTS_AWAY, "off", "a preview without trading: off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_BOTS_AWAY: "on" }).NEXT_PUBLIC_RXN_BOTS_AWAY, "off", "the environment's own NEXT_PUBLIC_RXN_BOTS_AWAY says nothing");
  assert.equal(BOTS_AWAY, false, "this test's build names nothing");
});

test("sign in with a Seeker or a Solana wallet: its own flag, «on» only, only in a build that trades — off on rxn.gg until its review", () => {
  for (const word of [undefined, "", "true", "1", "yes", "seeker", "onn", "off"]) assert.equal(seekerConnectOf(word, true), false, String(word));
  assert.equal(seekerConnectOf("on", true), true);
  assert.equal(seekerConnectOf(" ON ", true), true);
  assert.equal(seekerConnectOf("on", false), false, "no trading code: no master action to sign");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_SEEKER_CONNECT, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_SEEKER_CONNECT, "off", "trading on, the Seeker's sign-in still off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_SEEKER_CONNECT: "on" }).NEXT_PUBLIC_RXN_SEEKER_CONNECT, "on");
  assert.equal(buildEnv({ RXN_SEEKER_CONNECT: "on" }).NEXT_PUBLIC_RXN_SEEKER_CONNECT, "off", "a preview without trading: off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_SEEKER_CONNECT: "on" }).NEXT_PUBLIC_RXN_SEEKER_CONNECT, "off", "the environment's own NEXT_PUBLIC_RXN_SEEKER_CONNECT says nothing");
  assert.equal(SEEKER_CONNECT, false, "this test's build: off");
  // Seeker Connect over Solana Mobile's relay: its own switch, and never without the sign-in itself.
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_SEEKER_CONNECT: "on" }).NEXT_PUBLIC_RXN_SEEKER_RELAY, "off", "the sign-in alone: the phone's own wallets, no relay");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_SEEKER_CONNECT: "on", RXN_SEEKER_RELAY: "on" }).NEXT_PUBLIC_RXN_SEEKER_RELAY, "on");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_SEEKER_RELAY: "on" }).NEXT_PUBLIC_RXN_SEEKER_RELAY, "off", "the relay without the sign-in: off");
});

test("RXN_NOTIFY: the notifications screen is off unless a deployment names it «on» — with trading or without", () => {
  for (const word of [undefined, "", "true", "1", "yes", "notify", "onn", "off"]) assert.equal(notifyOf(word), false, String(word));
  assert.equal(notifyOf("on"), true);
  assert.equal(notifyOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_NOTIFY, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_NOTIFY: "on" }).NEXT_PUBLIC_RXN_NOTIFY, "on", "it reads and delivers only: a preview may have it");
  assert.equal(buildEnv({ RXN_NOTIFY: "on" }).NEXT_PUBLIC_RXN_PUSH, "off", "one flag never opens another");
  assert.equal(buildEnv({ RXN_PUSH: "on" }).NEXT_PUBLIC_RXN_NOTIFY, "off");
  assert.equal(NOTIFY, false, "this test's build names nothing");
});

test("the site's sections: the bar by sections and each section's page are off unless a deployment names them on, in its page's words", () => {
  const flags = [
    ["RXN_NAV_GROUPS", "NEXT_PUBLIC_RXN_NAV_GROUPS"],
    ["RXN_BOTS_PAGE", "NEXT_PUBLIC_RXN_BOTS_PAGE"],
    ["RXN_EARN", "NEXT_PUBLIC_RXN_EARN"],
    ["RXN_ELYSIUM_HUB", "NEXT_PUBLIC_RXN_ELYSIUM_HUB"],
    ["RXN_REWARDS_HUB", "NEXT_PUBLIC_RXN_REWARDS_HUB"],
  ];
  for (const [name, out] of flags) {
    assert.equal(buildEnv({})[out], "off", `${name}: rxn.gg's build names nothing — off`);
    // The same words the pages read on the server (`lib/{bots,earn,elysium}/switch.ts`): the bar never links a 404.
    for (const word of ["on", " ON ", "1", "true", "Yes"]) assert.equal(buildEnv({ [name]: word })[out], "on", `${name}=${word}`);
    for (const typo of ["off", "0", "no", "false", "onn", ""]) assert.equal(buildEnv({ [name]: typo })[out], "off", `${name}=${typo}: off, or a typo that keeps it shut`);
    // A page and the bar are read apart: one flag never opens another.
    for (const [, other] of [...flags, ["", "NEXT_PUBLIC_RXN_SPOT_PAGE"]]) if (other !== out) assert.equal(buildEnv({ [name]: "on" })[other], "off", `${name} opens ${other}`);
    // Nothing of trading: a section's page decides for itself what it signs.
    assert.equal(buildEnv({ [name]: "on" }).NEXT_PUBLIC_RXN_TRADING, "off");
  }
  // Spot's page stands only beside spot's trading code (`RXN_SPOT_TRADE`, a build that trades): without it the page sends
  // its address to the terminal, so the bar links no Spot.
  const trades = { NEXT_PUBLIC_RXN_NETWORK: "testnet" };
  assert.equal(buildEnv({ RXN_SPOT_PAGE: "on" }).NEXT_PUBLIC_RXN_SPOT_PAGE, "off", "no trading: no Spot page");
  assert.equal(buildEnv({ ...trades, RXN_SPOT_PAGE: "on" }).NEXT_PUBLIC_RXN_SPOT_PAGE, "off", "trading, no spot ticket: no Spot page");
  assert.equal(buildEnv({ ...trades, RXN_SPOT_TRADE: "on" }).NEXT_PUBLIC_RXN_SPOT_PAGE, "off", "the spot ticket alone: no Spot page");
  for (const word of ["on", "1", "true", "yes"]) assert.equal(buildEnv({ ...trades, RXN_SPOT_TRADE: "on", RXN_SPOT_PAGE: word }).NEXT_PUBLIC_RXN_SPOT_PAGE, "on", `RXN_SPOT_PAGE=${word}`);
  assert.equal(buildEnv({ ...trades, RXN_SPOT_TRADE: "on", RXN_SPOT_PAGE: "onn" }).NEXT_PUBLIC_RXN_SPOT_PAGE, "off");
  assert.equal(spotPageOf("on", false), false);
  assert.equal(spotPageOf("on", true), true);
  assert.equal(sectionOf(undefined), false);
  assert.equal(sectionOf("on"), true);
  assert.equal(sectionOf("TRUE"), true);
  assert.equal(sectionOf("onn"), false);
  for (const flag of [NAV_GROUPS, SPOT_PAGE, BOTS_PAGE, EARN, ELYSIUM_HUB, REWARDS_HUB]) assert.equal(flag, false, "this test's build names nothing");
});

test("the build's word for predictions bought from the person's own wallet: on only in a build that trades, with the server's own switch", async () => {
  const { aggSelfOf } = await import("./network.ts");
  for (const word of ["on", "ON", " on ", "1", "true", "yes"]) assert.equal(aggSelfOf(word, true), true, word);
  for (const word of [undefined, "", "off", "0", "no", "onn"]) assert.equal(aggSelfOf(word, true), false, String(word));
  assert.equal(aggSelfOf("on", false), false, "a build that does not trade names no site of AGG's");
});

test("Hyperliquid's referral step: the code reaches only a build that trades, and only by its own switch", () => {
  const code = (env) => buildEnv(env).NEXT_PUBLIC_RXN_HL_REFERRAL;
  const testnet = { NEXT_PUBLIC_RXN_NETWORK: "testnet" };
  assert.equal(code(testnet), "");
  assert.equal(code({ ...testnet, RXN_HL_REFERRAL_CODE: "RXN" }), "", "a code alone switches nothing on");
  assert.equal(code({ ...testnet, RXN_HL_REFERRAL: "on", RXN_HL_REFERRAL_CODE: "RXN" }), "RXN");
  assert.equal(code({ ...testnet, RXN_HL_REFERRAL: "on", RXN_HL_REFERRAL_CODE: "RX N" }), "", "a code Hyperliquid could not hold");
  assert.equal(code({ ...testnet, RXN_PAUSED: "true", RXN_HL_REFERRAL: "on", RXN_HL_REFERRAL_CODE: "RXN" }), "", "no trading code, no step");
  assert.equal(code({ RXN_HL_REFERRAL: "on", RXN_HL_REFERRAL_CODE: "RXN" }), "", "mainnet's preview carries no trading code");
});

test("RXN_JOURNAL_STORE: the journal keeps on RXN's side only where a deployment names it — «on», or «memory» off production", () => {
  for (const word of [undefined, "", "true", "1", "yes", "redis", "onn", "off"]) assert.equal(journalStoreSwitchOf(word, undefined), false, String(word));
  assert.equal(journalStoreSwitchOf("on", "production"), true);
  assert.equal(journalStoreSwitchOf(" ON ", undefined), true);
  assert.equal(journalStoreSwitchOf("memory", "preview"), true, "a stand or a preview");
  assert.equal(journalStoreSwitchOf("memory", "production"), false, "never a process's memory on production");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_JOURNAL_STORE, "off");
  assert.equal(buildEnv({ RXN_JOURNAL_STORE: "on" }).NEXT_PUBLIC_RXN_JOURNAL_STORE, "on");
  assert.equal(buildEnv({ RXN_JOURNAL_STORE: "memory", VERCEL_ENV: "production" }).NEXT_PUBLIC_RXN_JOURNAL_STORE, "off");
  assert.equal(JOURNAL_STORE, process.env.NEXT_PUBLIC_RXN_JOURNAL_STORE === "on");
});

test("the levels of Near a level kept on the server: their own flag RXN_LEVELS_SERVER, off unless it says «on» — and only with levels on the chart", async () => {
  const { buildEnv, levelsServerOf } = await import("./network.ts");
  for (const value of [undefined, "", "true", "1", "yes", "off"]) assert.equal(levelsServerOf(value), false, String(value));
  for (const value of ["on", " ON ", "On"]) assert.equal(levelsServerOf(value), true, value);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_LEVELS_SERVER, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_LEVELS_SERVER: "on" }).NEXT_PUBLIC_RXN_LEVELS_SERVER, "off", "without levels on the chart there is no such pick");
  assert.equal(buildEnv({ RXN_LEVELS: "on" }).NEXT_PUBLIC_RXN_LEVELS_SERVER, "off", "levels on the chart never open the store");
  assert.equal(buildEnv({ RXN_LEVELS: "on", RXN_LEVELS_SERVER: "on" }).NEXT_PUBLIC_RXN_LEVELS_SERVER, "on");
  assert.equal(buildEnv({ RXN_LEVELS: "on", RXN_LEVELS_SERVER: "yes" }).NEXT_PUBLIC_RXN_LEVELS_SERVER, "off", "a typo keeps it off");
  assert.equal(buildEnv({ RXN_LEVELS: "on", NEXT_PUBLIC_RXN_LEVELS_SERVER: "on" }).NEXT_PUBLIC_RXN_LEVELS_SERVER, "off", "the environment's own NEXT_PUBLIC_RXN_LEVELS_SERVER says nothing");
});

test("levels on the terminal's chart: their own flag RXN_LEVELS, off unless it says «on»", () => {
  for (const word of [undefined, "", "true", "1", "yes", "level", "onn", "off"]) assert.equal(chartLevelsOf(word), false, String(word));
  assert.equal(chartLevelsOf("on"), true);
  assert.equal(chartLevelsOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_LEVELS, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_LEVELS: "on" }).NEXT_PUBLIC_RXN_LEVELS, "on", "a preview without trading may show it");
  assert.equal(buildEnv({ RXN_LEVELS: "on" }).NEXT_PUBLIC_RXN_SCREENER, "off", "one flag never opens another");
  assert.equal(buildEnv({ RXN_SCREENER: "on" }).NEXT_PUBLIC_RXN_LEVELS, "off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_LEVELS: "on" }).NEXT_PUBLIC_RXN_LEVELS, "off", "the environment's own NEXT_PUBLIC_RXN_LEVELS says nothing");
  assert.equal(CHART_LEVELS, false, "this test's build names nothing");
});

test("RXN's fee on an outcome buy and sale: its own flag RXN_OUTCOME_BUY_FEE, off unless it says «on» — off, every order as before", async () => {
  const { OUTCOME_BUY_FEE, outcomeBuyFeeOf } = await import("./network.ts");
  for (const word of [undefined, "", "true", "1", "yes", "onn", "off", "5"]) assert.equal(outcomeBuyFeeOf(word), false, String(word));
  assert.equal(outcomeBuyFeeOf("on"), true);
  assert.equal(outcomeBuyFeeOf(" ON "), true);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_OUTCOME_BUY_FEE, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_OUTCOME_BUY_FEE: "on" }).NEXT_PUBLIC_RXN_OUTCOME_BUY_FEE, "on");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_OUTCOME_BUY_FEE: "on" }).NEXT_PUBLIC_RXN_OUTCOME_BUY_FEE, "off", "the environment's own NEXT_PUBLIC_ says nothing");
  assert.equal(OUTCOME_BUY_FEE, process.env.NEXT_PUBLIC_RXN_OUTCOME_BUY_FEE === "on");
});
