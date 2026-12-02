/**
 * Rxn.gg/elysium's reads on recorded sources (`recorded.mjs`) — the radar of new tokens with their
 * flags as facts (a mint function in the contract, an upgradeable proxy, the ten largest holders' share, locked
 * liquidity), the board of traders by real swaps, a wallet's balance on Elysium priced by its pools, the radar's event
 * format, and the section's server half: off is 404, the reads off is `off`, a refusal is an answer. No network.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createHlReader } from "../hl.ts";
import { ELYSIUM_TABS, elysiumHubOn, SOON_TABS, tabOf } from "../../elysium/switch.ts";
import { BALANCE_TOKENS, HUB_LIMITS, hubBalance, hubBoard, hubRadar, NOT_TRADERS } from "./hub.ts";
import { readFileSync } from "node:fs";
import { balanceOfData, parseGtLocked, parseGtTrades, unitsText } from "./hub-parse.ts";
import { HUB_PER_MINUTE, serveHub } from "./hub-serve.ts";
import { hubSellCheck, managerIn, parseRun, poolOf, runCall, SELL_MARK, SELL_WALLETS, V4_SWAP_TOPIC } from "./sell-check.ts";
import { SELL_CHECK_HASH, SELL_CHECK_RUNTIME } from "./sell-check/runtime.ts";
import { newEvents, plainOf, radarEventOf, radarKey, radarText, RADAR_EVENT } from "./radar.ts";
import { createElysiumSources, rpcWeightOf, RPC_MONTH, RPC_UNITS } from "./sources.ts";
import { memoryShares, sitePartOf } from "./share.ts";
import { ELYSIUM_NOW, FROG, FROG_POOL, KNTQ, NEWT, NEWT_IMPLEMENTATION, NEWT_POOL, OWN_RPC, recordedElysium, V4_MANAGER, WALLET } from "./recorded.mjs";
import { keccak_256 } from "@noble/hashes/sha3";

const keccak256 = (input) => `0x${Buffer.from(keccak_256(typeof input === "string" ? Buffer.from(input.slice(2), "hex") : input)).toString("hex")}`;

function hub({ fail = {} } = {}) {
  const clock = { now: ELYSIUM_NOW };
  const now = () => clock.now;
  const venue = recordedElysium({ fail, now });
  const hl = createHlReader({ network: "mainnet", fetch: venue.fetch, now, budget: 600 });
  const sources = createElysiumSources({ fetch: venue.fetch, now, rpcUrl: OWN_RPC });
  return { deps: { sources, hl, now }, venue, clock, sources };
}

const rpcMethods = (venue) => venue.asked.filter((a) => Array.isArray(a.body)).flatMap((a) => a.body.map((c) => c.method));

test("the radar — the newest pools' new tokens, newest first, each with its figures and its flags as facts", async () => {
  const { deps, venue } = hub();
  const answer = await hubRadar(deps);
  assert.equal(answer.ok, true);
  const { tokens, network, block, missing, unread, stale } = answer.data;
  /* KNTQ's pool is Elysium's own token: not new. The copy of USDC's symbol is a token of its own, and is. */
  assert.deepEqual(tokens.map((t) => t.symbol), ["FROG", "NEWT", "USDC"]);
  assert.ok(tokens.length <= HUB_LIMITS.radar);
  const frog = tokens[0];
  assert.equal(frog.address, FROG);
  assert.equal(frog.ageMinutes, 23);
  assert.equal(frog.liquidityUsd, 640.12);
  assert.equal(frog.volume24hUsd, 1210.5);
  assert.equal(frog.trades24h, 52);
  assert.deepEqual(frog.holders, { count: 152, top10Pct: 71.2 });
  assert.equal(frog.mint, "found");
  assert.equal(frog.upgradeable, false);
  assert.equal(frog.lockedPct, null, "GeckoTerminal says nothing: not «0 %»");
  assert.deepEqual(frog.flags.map((f) => f.code), ["can-mint", "top10-holders", "liquidity-under-1k", "created-under-1h"]);
  assert.equal(frog.risk, 1, "the ten largest holders' share is not red: the pool is among them");
  assert.deepEqual(frog.unchecked, []);
  /* NEWT is the quote of its pool: the new side is read. Its proxy's implementation has no mint; its code can be replaced; its pool's liquidity is all locked. */
  const newt = tokens[1];
  assert.equal(newt.address, NEWT);
  assert.equal(newt.quote, "HYPE");
  assert.equal(newt.mint, "none");
  assert.equal(newt.upgradeable, true);
  assert.equal(newt.lockedPct, 100);
  assert.equal(newt.holders, null, "no info for it: not read is not zero");
  assert.deepEqual(newt.flags.map((f) => [f.code, f.tone]), [["upgradeable", "warn"], ["created-under-1h", "warn"], ["liquidity-locked", "info"]]);
  assert.equal(tokens[2].flags[0].code, "symbol-of-canonical");
  /* The chain now beside it, from the agents' own read. */
  assert.equal(network.tvlUsd !== null, true);
  assert.equal(block.height, 150_000);
  assert.equal(stale, false);
  assert.deepEqual(missing, []);
  assert.equal(unread, 0);
  /* The contracts read once each; only the proxy's slots (it has DELEGATECALL), and its implementation once. */
  const methods = rpcMethods(venue);
  assert.equal(methods.filter((m) => m === "eth_getCode").length, 4, "three tokens and NEWT's implementation");
  assert.equal(methods.filter((m) => m === "eth_getStorageAt").length, 2, "NEWT's implementation and beacon slots, no one else's");
  assert.ok(venue.asked.some((a) => Array.isArray(a.body) && a.body.some((c) => c.method === "eth_getCode" && c.params[0] === NEWT_IMPLEMENTATION)));
});

test("the radar kept a half-minute, the code six hours; a source silent is said, never a zero", async () => {
  const { deps, venue, clock } = hub();
  await hubRadar(deps);
  const asked = venue.asked.length;
  clock.now += 10_000;
  await hubRadar(deps);
  assert.equal(venue.asked.length, asked, "kept: nothing asked again");
  clock.now += 31_000;
  await hubRadar(deps);
  assert.equal(rpcMethods(venue).filter((m) => m === "eth_getCode").length, 4, "the code is kept six hours");
  /* GeckoTerminal down: the radar says so, with when to ask again. */
  const down = hub({ fail: { geckoterminal: 503 } });
  assert.deepEqual(await hubRadar(down.deps), { ok: false, code: "source", retryInSec: 60 });
  /* The RPC down: the tokens stand, their code facts unknown — no flag of mint, and `code` and `head` said missing. */
  const silent = hub({ fail: { rpcOwn: "down", rpcPublic: "down" } });
  const radar = await hubRadar(silent.deps);
  assert.equal(radar.ok, true);
  assert.equal(radar.data.tokens[0].mint, null);
  assert.ok(!radar.data.tokens[0].flags.some((f) => f.code === "can-mint"));
  assert.deepEqual(radar.data.tokens[0].unchecked, ["mint", "upgradeable"], "not «No flags»: not checked");
  assert.ok(radar.data.missing.includes("code") && radar.data.missing.includes("head"));
  assert.equal(radar.data.block, null);
});

test("the board — traders by the swaps in the busiest pools, volume and round trips, the window said", async () => {
  const { deps } = hub();
  const answer = await hubBoard(deps);
  assert.equal(answer.ok, true);
  const board = answer.data;
  assert.deepEqual(board.pools.map((p) => [p.name, p.read]), [["KNTQ / HYPE", 8], ["FROG / HYPE", 1]], "busiest first, each pool's swaps read");
  assert.equal(board.trades, 9);
  assert.equal(board.traders, 4);
  assert.equal(board.cut, false, "no pool's list reached the source's cap");
  assert.equal(board.unread, 1, "a swap with no sender is not counted; another network's is not Elysium's");
  assert.equal(board.from, "2026-11-10T07:00:00.000Z");
  assert.equal(board.to, "2026-11-10T11:58:00.000Z");
  const [first] = board.byVolume;
  assert.equal(first.trader, "0xa11ce00000000000000000000000000000000001");
  assert.equal(first.volumeUsd, 172_030.5);
  assert.equal(first.trades, 3);
  /* Bought 2 000 at 48.91, sold 1 500 for 74 210.50: +845.50 on what was sold back. */
  assert.equal(first.realizedUsd, 845.5);
  assert.deepEqual(board.byRealized.map((r) => r.trader), ["0xa11ce00000000000000000000000000000000001", "0xc0ffee0000000000000000000000000000000003"], "only traders with a round trip");
  assert.equal(board.byVolume.find((r) => r.trader.startsWith("0xb0b")).realizedUsd, null, "only bought: no figure");
});

test("a wallet's balance on Elysium — HYPE, WHYPE, USDC, KNTQ from the RPC, each priced by its pools", async () => {
  const { deps, venue } = hub();
  const answer = await hubBalance(deps, WALLET);
  assert.equal(answer.ok, true);
  const { holdings, totalUsd, unpriced, missing, complete } = answer.data;
  assert.equal(complete, true);
  assert.deepEqual(holdings.map((h) => [h.symbol, h.amount, h.usd]), [["HYPE", "2.5", 118.8], ["WHYPE", "0", 0], ["USDC", "150.5", 150.45], ["KNTQ", "1000", 48_910]]);
  assert.equal(totalUsd, 49_179.25);
  assert.deepEqual(unpriced, []);
  assert.deepEqual(missing, []);
  assert.deepEqual(BALANCE_TOKENS.map((t) => t.symbol), ["HYPE", "WHYPE", "USDC", "KNTQ"]);
  assert.ok(venue.asked.some((a) => Array.isArray(a.body) && a.body.some((c) => c.method === "eth_call" && c.params[0].data === balanceOfData(WALLET))));
  /* A dearer call weighs two in the RPC's budget: the balance's batch is 1 + 3 × 2. */
  assert.equal(rpcWeightOf("eth_call"), 2);
  assert.equal(rpcWeightOf("eth_getBalance"), 1);
  assert.equal(rpcWeightOf("eth_getBlockTransactionCountByNumber"), 1, "the reads' dearest call before: one, as the budget was sized");
  assert.ok(Object.values(RPC_UNITS).every((u) => Math.ceil(u / RPC_MONTH.maxUnitsPerCall) <= 2));
});

test("parse — locked liquidity only where said, a swap's side by its kind, exact units", () => {
  const locked = parseGtLocked({ data: [{ id: "elysium_0x" + "4".repeat(64), type: "pool", attributes: { address: "0x" + "4".repeat(64), locked_liquidity_percentage: "62.5" } }, { id: "elysium_0x" + "5".repeat(64), type: "pool", attributes: { address: "0x" + "5".repeat(64), locked_liquidity_percentage: null } }, { id: "base_0x" + "6".repeat(40), type: "pool", attributes: { address: "0x" + "6".repeat(40), locked_liquidity_percentage: "100" } }] });
  assert.deepEqual([...locked], [["0x" + "4".repeat(64), 62.5]]);
  const { trades } = parseGtTrades({ data: [{ id: "elysium_1", type: "trade", attributes: { kind: "sell", tx_from_address: "0x" + "A".repeat(40), from_token_address: KNTQ, from_token_amount: "3", to_token_address: "0x" + "0".repeat(40), to_token_amount: "1", volume_in_usd: "150", block_timestamp: "2026-11-10T10:00:00Z" } }] }, "0xPOOL");
  assert.deepEqual(trades, [{ id: "elysium_1", tx: null, trader: "0x" + "a".repeat(40), pool: "0xpool", token: KNTQ, kind: "sell", tokenAmount: 3, usd: 150, at: Date.UTC(2026, 10, 10, 10) }]);
  assert.equal(unitsText(150_500_000n, 6), "150.5");
  assert.equal(unitsText(5n, 18), "0.000000000000000005");
  assert.equal(unitsText(0n, 6), "0");
});

test("the radar's event — one key a token and pool, facts as the page says them, the token's own words made safe", async () => {
  const { deps } = hub();
  const radar = await hubRadar(deps);
  const events = radar.data.tokens.map((t) => radarEventOf(t, ELYSIUM_NOW, radar.data.block.height));
  const frog = events[0];
  assert.equal(frog.type, RADAR_EVENT);
  assert.equal(frog.version, 1);
  assert.equal(frog.key, radarKey(FROG, radar.data.tokens[0].pool));
  assert.equal(frog.chainId, 99901);
  assert.equal(frog.link, `https://rxn.gg/elysium?token=${FROG}`);
  assert.equal(
    radarText(frog),
    "New on Elysium: FROG (0x1111…1111) · liquidity $640 · 152 holders. Its contract has mint(address,uint256): more of it can be made. The 10 largest holders hold 71.2% of the supply. The source counts its pools and the burn address among them. Liquidity $640, under $1,000. Its pool was created 23 min ago, under 1 hour. Not advice: facts as read. https://rxn.gg/elysium?token=0x1111111111111111111111111111111111111111",
  );
  /* Sent once: a sender keeps the keys. */
  assert.deepEqual(newEvents(events, new Set([frog.key])).map((e) => e.token.symbol).sort(), ["NEWT", "USDC"]);
  assert.equal(newEvents(events, new Set(events.map((e) => e.key))).length, 0);
  /* A symbol is the token maker's word: no link, no markup, cut short. */
  assert.equal(plainOf("<b>FREE</b> https://scam.example"), "bFREEb httpsscam.exa");
  assert.equal(plainOf("🚀🚀"), null);
});

test("the section's server half — off is 404, the reads off say so, a bad ask is 400, a balance from the caller's share", async () => {
  const { deps } = hub();
  const ask = (q) => new Request(`https://rxn.gg/api/elysium?${q}`);
  const shares = memoryShares(() => ELYSIUM_NOW);
  const base = { on: true, elysium: deps, callerOf: () => "caller", limit: async () => ({ ok: true, waitMs: 0 }), shareOf: shares };
  assert.equal((await serveHub(ask("read=radar"), { ...base, on: false })).status, 404);
  assert.deepEqual(await (await serveHub(ask("read=radar"), { ...base, elysium: null })).json(), { ok: false, code: "off", retryInSec: 300 });
  assert.equal((await serveHub(ask("read=nothing"), base)).status, 400);
  assert.equal((await serveHub(ask("read=balance&address=0x12"), base)).status, 400);
  const radar = await serveHub(ask("read=radar"), base);
  assert.equal(radar.status, 200);
  assert.equal((await radar.json()).data.tokens[0].symbol, "FROG");
  const balance = await (await serveHub(ask(`read=balance&address=${WALLET}`), base)).json();
  assert.equal(balance.data.holdings[0].amount, "2.5");
  assert.ok(shares("caller") !== undefined);
  const limited = await serveHub(ask("read=board"), { ...base, limit: async () => ({ ok: false, waitMs: 12_500 }) });
  assert.deepEqual(await limited.json(), { ok: false, code: "spent", retryInSec: 13 });
  assert.equal(HUB_PER_MINUTE, 40);
});

test("the section's switch — off unless the deployment says on; the tabs and a link's tab", () => {
  assert.equal(elysiumHubOn({}), false);
  assert.equal(elysiumHubOn({ RXN_ELYSIUM_HUB: "On" }), true);
  assert.equal(elysiumHubOn({ RXN_ELYSIUM_HUB: "maybe" }), false);
  assert.deepEqual(ELYSIUM_TABS, ["discover", "swap", "vaults", "agents", "perps", "leaderboard"]);
  assert.deepEqual(SOON_TABS, ["vaults", "agents", "perps"]);
  assert.equal(tabOf("swap"), "swap");
  assert.equal(tabOf("../admin"), "discover");
});

test("a balance with a token not read is said as at least its total, never as whole", async () => {
  const { deps } = hub({ fail: { rpcThrottle: 2 } });
  const answer = await hubBalance(deps, WALLET);
  assert.equal(answer.ok, true);
  assert.deepEqual(answer.data.holdings.map((h) => h.amount), ["2.5", "0", null, null], "the RPC refused USDC's and KNTQ's calls");
  assert.equal(answer.data.complete, false);
  assert.ok(answer.data.missing.includes("balance"));
});

test("the sale simulated on Elysium — a v4 pool's manager from its own Swap, FROG sold with its tax, NEWT a honeypot", async () => {
  const { deps, venue } = hub();
  const frog = await hubSellCheck(deps, FROG, 1_000n * 10n ** 18n);
  assert.equal(frog.ok, true);
  assert.equal(frog.data.pool, FROG_POOL);
  assert.equal(frog.data.holder, V4_MANAGER, "the contract that emitted the pool's Swap");
  assert.deepEqual(frog.data.check, { verdict: "passed", buyTaxPct: 0, transferTaxPct: 0, sellTaxPct: 2 });
  assert.deepEqual(frog.data.run, { sent: "1000000000000000000000", bought: "1000000000000000000000", moved: "1000000000000000000000", sold: "980000000000000000000" });
  /* The call itself: to the manager, the simulation's code at it and the two made-up wallets, nothing else. */
  const call = venue.asked.filter((a) => Array.isArray(a.body)).flatMap((a) => a.body).find((c) => c.method === "eth_call" && c.params.length === 3);
  assert.equal(call.params[0].to, V4_MANAGER);
  assert.deepEqual(Object.keys(call.params[2]).sort(), [V4_MANAGER, SELL_WALLETS.buyer, SELL_WALLETS.next].sort());
  assert.ok(Object.values(call.params[2]).every((o) => o.code === SELL_CHECK_RUNTIME));
  const newt = await hubSellCheck(deps, NEWT, 0n);
  assert.deepEqual(newt.data.check, { verdict: "failed", at: "sale" });
  assert.equal(newt.data.pool, NEWT_POOL);
  /* A token with no pool: not checked, never «sellable». */
  assert.deepEqual((await hubSellCheck(deps, "0x8888888888888888888888888888888888888888", 1n)).data.check, { verdict: "unchecked", why: "no-pool" });
  /* Kept: the same token and amount ask nothing again. */
  const asked = venue.asked.length;
  await hubSellCheck(deps, FROG, 1_000n * 10n ** 18n);
  assert.equal(venue.asked.length, asked);
});

test("the sale not simulated is said so — an RPC that refuses or ignores the override, an RPC down, no manager", async () => {
  for (const override of ["refused", "ignored"]) {
    const { deps } = hub({ fail: { override } });
    assert.deepEqual((await hubSellCheck(deps, FROG, 1n)).data.check, { verdict: "unchecked", why: "not-read" }, override);
  }
  const down = hub({ fail: { rpcOwn: "down", rpcPublic: "down" } });
  assert.deepEqual((await hubSellCheck(down.deps, FROG, 1n)).data.check, { verdict: "unchecked", why: "no-manager" }, "no receipt read: the manager not found");
  const gt = hub({ fail: { geckoterminal: 503 } });
  assert.deepEqual((await hubSellCheck(gt.deps, FROG, 1n)).data.check, { verdict: "unchecked", why: "not-read" });
});

test("the simulation's code and answers — its hash held, its mark required, a Swap of another pool is not the manager", () => {
  assert.equal(keccak256(SELL_CHECK_RUNTIME), SELL_CHECK_HASH);
  assert.equal(keccak256(new TextEncoder().encode(["rxn", "sell-check", "v1"].join("."))), SELL_MARK);
  const w = (n) => n.toString(16).padStart(64, "0");
  assert.deepEqual(parseRun(`${SELL_MARK}${w(4n)}${w(10n)}${w(9n)}${w(9n)}${w(8n)}`), { stage: 4, sent: 10n, bought: 9n, moved: 9n, sold: 8n });
  assert.equal(parseRun(`0x${"0".repeat(64)}${w(4n)}${w(10n)}${w(9n)}${w(9n)}${w(8n)}`), null, "no mark: the pool's own code answered");
  assert.equal(parseRun(`${SELL_MARK}${w(5n)}${w(0n)}${w(0n)}${w(0n)}${w(0n)}`), null);
  assert.equal(parseRun("0x"), null);
  assert.equal(managerIn({ logs: [{ address: V4_MANAGER, topics: [V4_SWAP_TOPIC, NEWT_POOL] }] }, FROG_POOL), null);
  assert.equal(managerIn({ logs: [{ address: V4_MANAGER, topics: [V4_SWAP_TOPIC, FROG_POOL] }] }, FROG_POOL), V4_MANAGER);
  assert.equal(managerIn(null, FROG_POOL), null);
  /* A pool of its own holds the token: it is the holder; a v4 id is a singleton's. */
  const pools = { data: [{ id: `elysium_0x${"ab".repeat(20)}`, type: "pool", attributes: { address: `0x${"ab".repeat(20)}`, name: "FROG / HYPE", reserve_in_usd: "10" }, relationships: { base_token: { data: { id: `elysium_${FROG}` } }, quote_token: { data: { id: "elysium_0x0000000000000000000000000000000000000000" } }, dex: { data: { id: "uniswap-v3" } } } }] };
  assert.deepEqual(poolOf(pools, FROG), { pool: `0x${"ab".repeat(20)}`, dex: "uniswap-v3", singleton: false });
  assert.equal(runCall(`0x${"ab".repeat(20)}`, FROG, 5n).params[0].data.slice(0, 10), "0x24499bae");
});

test("the section's part — its reads take at most half of a source's budget a minute, the agents keep the rest", async () => {
  const { deps } = hub();
  const window = new Map();
  /* A part that keeps count in memory, as the REST's window does. */
  const part = {
    take: async (budget, cost) => {
      const used = window.get(budget) ?? 0;
      if (used + cost > sitePartOf(budget)) return { ok: false, waitMs: 30_000 };
      window.set(budget, used + cost);
      return { ok: true, waitMs: 0 };
    },
    give: async () => undefined,
  };
  const shares = memoryShares(() => ELYSIUM_NOW);
  const base = { on: true, elysium: deps, callerOf: () => "caller", limit: async () => ({ ok: true, waitMs: 0 }), shareOf: shares, sitePart: part };
  const radar = await (await serveHub(new Request("https://rxn.gg/api/elysium?read=radar"), base)).json();
  assert.equal(radar.ok, true);
  assert.ok((window.get("geckoterminal") ?? 0) <= sitePartOf("geckoterminal"));
  assert.equal(sitePartOf("geckoterminal"), 12);
  assert.equal(sitePartOf("rpc"), 55);
  /* The part spent: the section is told when to ask again; the agents' own reads are not. */
  window.set("geckoterminal", sitePartOf("geckoterminal"));
  const board = await (await serveHub(new Request("https://rxn.gg/api/elysium?read=board"), base)).json();
  assert.equal(board.ok, false);
  assert.equal(board.code, "spent");
  const agents = await deps.sources.get("geckoterminal", "/networks/elysium/pools?include=base_token,quote_token,dex&page=1&sort=h24_volume_usd_desc", 300_000);
  assert.ok(agents, "the same request asked by the agents' reads, outside the section's part, is answered");
  assert.equal((await serveHub(new Request(`https://rxn.gg/api/elysium?read=sell&token=0x12&amount=1`), base)).status, 400);
  assert.equal((await serveHub(new Request(`https://rxn.gg/api/elysium?read=sell&token=${FROG}&amount=-1`), base)).status, 400);
});

test("the board's one non-trader is the solver the bridge pins — read from its file, not imported", () => {
  const check = readFileSync(new URL("../../bridge/check.ts", import.meta.url), "utf8");
  const pinned = /export const EVM_SOLVER = '(0x[0-9a-f]{40})'/.exec(check)?.[1];
  assert.deepEqual(NOT_TRADERS, [pinned]);
});
