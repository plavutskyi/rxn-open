/**
 * RXN's Elysium reads on recorded sources (`recorded.mjs`, in the shape the sources answered on 11 November 2026:
 * pools of Uniswap v4 and Montra under 32-byte ids, quoted in native HYPE) — the chain now, the new pools with their
 * facts, one token, the bridge's flows, the gap of HYPE's pool price against HyperCore's mark with the way out said
 * without a figure RXN cannot stand behind; what a source listed and could not be read said as not read; every
 * answer stamped with its source, time and Elysium's block height, and what cannot be trusted said in words; each source
 * within its own budget, apart from Hyperliquid's weight; answers kept, failures said, the RPC's own address never. No
 * network.
 */

import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

import { CANONICAL_EXIT_DAYS, ELYSIUM } from "../../bridge/elysium.ts";
import { createHlReader } from "../hl.ts";
import { ReadError } from "../error.ts";
import { checkArgs } from "../schema.ts";
import { ELYSIUM_CHAIN, ELYSIUM_DOCS, ELYSIUM_NATIVE, ELYSIUM_TOKENS, NOT_THIS_ELYSIUM } from "./chain.ts";
import { ELYSIUM_READ_NAMES, ELYSIUM_READS, elysiumInputs, POOL_PRICE_WORDS } from "./read.ts";
import { createElysiumSources, ElysiumSpentError, ELYSIUM_BUDGETS, MAX_ANSWER_BYTES, rpcUrlOf, SourceError } from "./sources.ts";
import { ElysiumShareSpentError, memoryShares, reserveOf } from "./share.ts";
import { elysiumReadsOn, elysiumSwitchOf } from "./switch.ts";
import { ELYSIUM_NOW, FROG, HEAD, KNTQ, OWN_RPC, recordedElysium } from "./recorded.mjs";

function reads({ fail = {}, rpcUrl = OWN_RPC, budgets, shared = null, reserve = null } = {}) {
  const clock = { now: ELYSIUM_NOW };
  const now = () => clock.now;
  const venue = recordedElysium({ fail, now });
  const hl = createHlReader({ network: "mainnet", fetch: venue.fetch, now, budget: 600 });
  const sources = createElysiumSources({ fetch: venue.fetch, now, rpcUrl, budgets, shared, reserve });
  const deps = { sources, hl, now };
  const run = (name, args = {}) => {
    const problem = checkArgs(elysiumInputs()[name], args);
    if (problem) throw new Error(problem);
    return ELYSIUM_READS[name](deps, args);
  };
  return { run, venue, clock, sources, hl };
}

const VERDICT = /\b(safe|unsafe|danger(ous)?|scam|rug(ged)?|risky|avoid|trustworthy)\b/i;

const STAMP = { height: HEAD.latest, at: new Date(ELYSIUM_NOW).toISOString(), ageSec: 0, rpc: "own" };

test("the chain is Kinetiq's Elysium; every address and the node stand on a page of Elysium's own documentation — and kHYPE, which no page names, is not canonical", () => {
  assert.equal(ELYSIUM_CHAIN.chainId, 99901);
  // Chain 99901 and the bridge's days are declared once — by the bridge — and these reads write neither again.
  assert.equal(ELYSIUM_CHAIN.chainId, ELYSIUM);
  assert.equal(ELYSIUM_CHAIN.exitDays, CANONICAL_EXIT_DAYS);
  for (const name of readdirSync(new URL("./", import.meta.url)).filter((n) => n.endsWith(".ts"))) {
    const code = readFileSync(new URL(name, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    assert.doesNotMatch(code, /99901|\b5\.5\b/, `${name}: no chain id or bridge days of its own`);
  }
  assert.equal(ELYSIUM_CHAIN.gas, "HYPE");
  assert.equal(ELYSIUM_CHAIN.publicRpc, "https://rpc.elysium.kinetiq.xyz");
  assert.notEqual(NOT_THIS_ELYSIUM.chainId, ELYSIUM_CHAIN.chainId);
  assert.notEqual(NOT_THIS_ELYSIUM.defillamaKey, ELYSIUM_CHAIN.defillamaKey);
  // As read on elysium.kinetiq.xyz/docs on 11 November 2026: contract-addresses (WHYPE, USDC), bridging-hyperevm-tokens-to-elysium (KNTQ).
  assert.deepEqual(
    ELYSIUM_TOKENS.map((t) => [t.symbol, t.address, t.source]),
    [
      ["WHYPE", "0xbA876237B0F021A6c6D852d6c26E107997cC5E81", "https://elysium.kinetiq.xyz/docs/contract-addresses"],
      ["USDC", "0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65", "https://elysium.kinetiq.xyz/docs/contract-addresses"],
      ["KNTQ", "0xe45a355d9e9cAd2aD85F2d03E3eE3102A036acF0", "https://elysium.kinetiq.xyz/docs/bridging-hyperevm-tokens-to-elysium"],
    ],
  );
  for (const page of Object.values(ELYSIUM_DOCS)) assert.match(page, /^https:\/\/elysium\.kinetiq\.xyz\/docs\/[a-z-]+$/, "only Elysium's own documentation is a source");
  assert.ok(!ELYSIUM_TOKENS.some((t) => /khype/i.test(t.symbol)), "no page of the documentation names kHYPE's address: it is not here");
});

test("elysium_network: the block, the time a block and an estimate said as one from the deployment's RPC, the bridge's HYPE and the TVL from DefiLlama", async () => {
  const { run, venue } = reads();
  const { data, error } = await run("elysium_network");
  assert.equal(error, undefined);
  assert.deepEqual(data.chain, { name: "Elysium", by: "Kinetiq", chainId: 99901, gas: "HYPE" });
  assert.equal(data.asOf, new Date(ELYSIUM_NOW).toISOString());
  assert.deepEqual(data.block, STAMP);
  assert.equal(data.blockTimeSec, 1);
  assert.equal(data.transactions24h.sampledBlocks, 24);
  assert.equal(data.transactions24h.blocksIn24h, 86_400);
  assert.ok(data.transactions24h.estimate > 2 * 86_400 && data.transactions24h.estimate < 6 * 86_400);
  assert.match(data.transactions24h.method, /^An estimate: 24 blocks sampled evenly/);
  assert.deepEqual(data.bridge, { hypeHeld: 2_910_000, usdHeld: 137_672_100, asOf: "2026-11-10T11:00:00.000Z", source: "DefiLlama · kinetiq-elysium-bridge" });
  assert.equal(data.tvl.usd, 118_402_117);
  assert.equal(data.tvl.change24hPct, 188.64, "the last point against the nearest a day before it (9 Nov, 00:00)");
  assert.match(data.source, /Elysium RPC.*DefiLlama/);
  assert.equal(data.warnings, undefined, "nothing old, nothing silent: no warning");
  assert.equal(data.unanswered, undefined);
  // The RPC's own address may hold its provider's key: no answer ever says it.
  assert.doesNotMatch(JSON.stringify(data), /secret-key|elysium\.rpc\.example/);
  const rpc = venue.asked.filter((a) => a.url === OWN_RPC);
  assert.deepEqual(rpc.map((r) => r.body.length), [2, 2, 24], "the head, the stride's two ends, one batch of counts");
  // Kept: asked again within its time, nothing more is read.
  const before = venue.asked.length;
  await run("elysium_network");
  assert.equal(venue.asked.length, before);
});

test("elysium_network: the public RPC only to fall back on — fewer blocks asked of it; an RPC of another chain is never read as Elysium", async () => {
  const fallback = reads({ fail: { rpcOwn: "down" } });
  const a = await fallback.run("elysium_network");
  assert.equal(a.data.block.rpc, "public");
  assert.equal(a.data.block.height, HEAD.latest);
  assert.equal(a.data.transactions24h.sampledBlocks, 8, "every user shares the public RPC: a third of the sample");
  assert.ok(fallback.sources.spent("publicRpc") > 0 && fallback.sources.spent("publicRpc") <= ELYSIUM_BUDGETS.publicRpc);
  const none = reads({ rpcUrl: null });
  assert.equal(none.sources.rpcKind, "public");
  assert.equal((await none.run("elysium_network")).data.block.rpc, "public");
  assert.equal(none.sources.spent("publicRpc"), 12, "the head 2, the stride's two ends 2, 8 counts");
  // Vulcan Forged's chain (1339) behind the address: no block is taken from it — said in words, never a zero.
  const other = reads({ fail: { rpc: "chain" } });
  const b = await other.run("elysium_network");
  assert.equal(b.data.block, null);
  assert.equal(b.data.blockTimeSec, null);
  assert.equal(b.data.transactions24h, null);
  assert.ok(b.data.unanswered.some((w) => /chain 1339, not Elysium’s 99901/.test(w)), b.data.unanswered.join(" "));
  assert.match(b.data.warnings[0], /chain 1339.*No block height: this answer is not placed on the chain\./);
  assert.equal(b.data.bridge.hypeHeld, 2_910_000, "DefiLlama still answers");
  // Nothing at all: words, not a zero.
  const dark = reads({ fail: { rpcOwn: "down", rpcPublic: 429, defillama: 503 } });
  const c = await dark.run("elysium_network");
  assert.equal(c.error, true);
  assert.match(c.data, /Nothing about Elysium could be read now/);
  assert.doesNotMatch(c.data, /secret-key/);
});

test("an answer that cannot be trusted says so in words, never in zeros: the RPC silent, throttled, lagging; a source's figure old", async () => {
  // The RPC silent: the pools still answer, the stamp has no block and says why.
  const silent = reads({ fail: { rpcOwn: "down", rpcPublic: "down" } });
  const a = await silent.run("elysium_new_tokens");
  assert.equal(a.error, undefined);
  assert.equal(a.data.block, null);
  assert.deepEqual(a.data.warnings, ["Elysium RPC did not answer. No block height: this answer is not placed on the chain."]);
  assert.equal(a.data.pools.length, 4, "GeckoTerminal's pools stand without the RPC");
  // The RPC's latest block ten minutes old (a block is 100 ms): it lags or the chain stands — every answer says so.
  const lagging = reads({ fail: { headAgeSec: 600 } });
  for (const name of ELYSIUM_READ_NAMES) {
    const { data } = await lagging.run(name, name === "elysium_token" ? { address: KNTQ } : {});
    assert.equal(data.block.ageSec, 600, name);
    assert.match(data.warnings[0], /^Elysium’s latest block by its RPC \(150000\) is 10 min old: the RPC lags or the chain stands, so nothing here is as of now\.$/, name);
  }
  // The public RPC throttles inside a batch (-32017): the calls it refused are null, the estimate stands on the rest and says so.
  const throttled = reads({ rpcUrl: null, fail: { rpcThrottle: 3 } });
  const t = await throttled.run("elysium_network");
  assert.equal(t.data.transactions24h.sampledBlocks, 3);
  assert.match(t.data.transactions24h.method, /^An estimate: 3 blocks answered of 8 asked evenly/);
  assert.ok(t.data.unanswered.some((w) => /answered 3 of the 8 blocks asked/.test(w)));
  // The head itself refused: no chain id read — no block, and no «chain ?» guessed.
  const refused = reads({ rpcUrl: null, fail: { rpcThrottle: 0 } });
  const r = await refused.run("elysium_price_gap");
  assert.equal(r.data.block, null);
  assert.match(r.data.warnings[0], /^Elysium RPC did not answer\. No block height/);
  assert.equal(r.data.hype.geckoterminal.poolPriceUsd, 47.52, "the pools' prices stand");
  // Three days on with DefiLlama's last figure still of 10 November: said as old, with its age.
  const old = reads();
  old.clock.now = ELYSIUM_NOW + 3 * 86_400_000;
  const flows = await old.run("elysium_bridge_flows");
  assert.deepEqual(flows.data.warnings, ["DefiLlama’s last figure for the bridge is of 2026-11-10 11:00 UTC, 3 days old."]);
  assert.equal(flows.data.held.asOf, "2026-11-10T11:00:00.000Z");
  const network = await old.run("elysium_network");
  assert.deepEqual(network.data.warnings, ["DefiLlama’s last figure for the bridge is of 2026-11-10 11:00 UTC, 3 days old.", "DefiLlama’s last TVL of the chain is of 2026-11-10 11:00 UTC, 3 days old."]);
  const token = await old.run("elysium_token", { address: KNTQ });
  assert.deepEqual(token.data.warnings, ["GeckoTerminal’s count of the holders is of 2026-11-10 11:20 UTC, 3 days old."]);
});

test("every answer carries its source, its time and Elysium's block height; a kept answer says when it was asked, not when it is told", async () => {
  const { run, clock, venue } = reads();
  for (const name of ELYSIUM_READ_NAMES) {
    const { data } = await run(name, name === "elysium_token" ? { address: KNTQ } : {});
    assert.equal(data.asOf, new Date(ELYSIUM_NOW).toISOString(), name);
    assert.deepEqual(data.block, STAMP, name);
    assert.ok(typeof data.source === "string" && data.source.length > 0, name);
  }
  // Twelve seconds on: the pools are still kept (30 s) — `asOf` stays when GeckoTerminal was asked; the head is read anew.
  clock.now = ELYSIUM_NOW + 12_000;
  const asked = venue.asked.filter((a) => a.url.includes("geckoterminal")).length;
  const again = await run("elysium_new_tokens");
  assert.equal(venue.asked.filter((a) => a.url.includes("geckoterminal")).length, asked, "kept: not asked again");
  assert.equal(again.data.asOf, new Date(ELYSIUM_NOW).toISOString());
  assert.equal(again.data.block.at, new Date(ELYSIUM_NOW + 12_000).toISOString());
});

test("elysium_new_tokens: the newest pools first, the new token on its side, facts with numbers and no verdict", async () => {
  const { run, venue } = reads();
  const { data } = await run("elysium_new_tokens");
  assert.deepEqual(data.pools.map((p) => p.token.symbol), ["FROG", "NEWT", "USDC", "KNTQ"], "another network's pool is left out");
  assert.equal(data.total, 4);
  const [frog, newt, copy, kntq] = data.pools;
  assert.equal(frog.token.address, FROG);
  assert.equal(frog.ageMinutes, 23);
  // The live shape: a Uniswap v4 pool's 32-byte id, quoted in native HYPE — the zero address — which is HYPE.
  assert.equal(frog.pool, "0x4000000000000000000000000000000000000000000000000000000000000001");
  assert.equal(frog.dex, "Uniswap V4 (Elysium)");
  assert.deepEqual(frog.quote, { address: ELYSIUM_NATIVE.address, symbol: "HYPE", canonical: "HYPE" });
  for (const pool of data.pools) assert.match(pool.pool, /^0x[0-9a-f]{64}$/, "every new pool is a singleton DEX's, its id 32 bytes");
  assert.equal(data.unread, undefined, "everything listed was read");
  assert.equal(frog.liquidityUsd, 640.12);
  assert.deepEqual(frog.trades24h, { buys: 40, sells: 12, total: 52 });
  assert.equal(frog.fdvUsd, 25_100);
  assert.deepEqual(frog.flags.map((f) => [f.code, f.value]), [["liquidity-under-1k", 640.12], ["created-under-1h", 23]]);
  // HYPE / NEWT on Montra: native HYPE is the base, so the new token is the quote; its price is the quote's.
  assert.equal(newt.token.symbol, "NEWT");
  assert.equal(newt.dex, "Montra");
  assert.equal(newt.poolPriceUsd, 0.0412);
  assert.equal(newt.priceUsd, undefined, "a price is named a pool's");
  assert.ok(data.note.startsWith(POOL_PRICE_WORDS) && /not an oracle’s: Elysium has no price oracle yet/.test(data.note));
  assert.match(data.note, /canonical HYPE \(native\), WHYPE, USDC, KNTQ only/);
  assert.deepEqual(newt.flags.map((f) => f.code), ["created-under-1h"]);
  // A copy of USDC's symbol at another address: said as a fact.
  assert.equal(copy.token.canonical, null);
  assert.deepEqual(copy.flags.map((f) => f.code), ["symbol-of-canonical"]);
  assert.equal(kntq.token.canonical, "KNTQ");
  assert.deepEqual(kntq.flags, []);
  assert.doesNotMatch(JSON.stringify(data), VERDICT);
  // Filters, and the answer kept: one request to GeckoTerminal for all of it.
  assert.deepEqual((await run("elysium_new_tokens", { maxAgeHours: 1 })).data.pools.map((p) => p.token.symbol), ["FROG", "NEWT"]);
  assert.deepEqual((await run("elysium_new_tokens", { minLiquidityUsd: 1000, limit: 2 })).data.pools.map((p) => p.token.symbol), ["NEWT", "USDC"]);
  assert.equal(venue.asked.filter((a) => a.url.includes("geckoterminal")).length, 1);
  // GeckoTerminal down: words, an error — not an empty list taken for «nothing new».
  const down = reads({ fail: { geckoterminal: 503 } });
  const r = await down.run("elysium_new_tokens");
  assert.equal(r.error, true);
  assert.match(r.data, /GeckoTerminal answered 503/);
});

test("elysium_token: its pools on both sources, holders when GeckoTerminal gives them, a token no pool trades is a 404", async () => {
  const { run } = reads();
  const { data } = await run("elysium_token", { address: "0xe45a355d9e9cAd2aD85F2d03E3eE3102A036acF0" });
  assert.equal(data.address, KNTQ);
  assert.equal(data.symbol, "KNTQ");
  assert.equal(data.canonical, "KNTQ");
  assert.deepEqual(data.pools.map((p) => [p.pool.slice(0, 6), p.source]), [["0xaaaa", "GeckoTerminal"], ["0xbbbb", "GeckoTerminal"], ["0xcccc", "DexScreener"]], "a pair both list is GeckoTerminal's; another chain's is left out");
  assert.equal(data.poolPriceUsd, 48.91);
  assert.equal(data.pricePool, "0xaaaa00000000000000000000000000000000000000000000000000000000aaaa", "the deepest pool's price — a Uniswap v4 pool's 32-byte id — and which pool");
  assert.deepEqual(data.pools.map((p) => p.pool.length), [66, 42, 42], "a 32-byte pool and two 20-byte ones, read alike");
  assert.deepEqual(data.pools[0].quote, { address: ELYSIUM_NATIVE.address, symbol: "HYPE", canonical: "HYPE" }, "GeckoTerminal and DexScreener both name it by the same 32-byte id: one pool");
  assert.ok(data.note.startsWith(POOL_PRICE_WORDS));
  assert.match(data.source, /GeckoTerminal.*DexScreener/);
  assert.equal(data.liquidityUsd, 6_045_636.9);
  assert.deepEqual(data.holders, { count: 5321, top10Pct: 61.42, asOf: "2026-11-10T11:20:00.000Z", source: "GeckoTerminal" });
  assert.deepEqual(data.flags.map((f) => [f.code, f.value]), [["top10-holders", 61.4]]);
  assert.equal(data.firstPoolAt, "2026-11-09T14:02:11.000Z");
  assert.equal(data.unanswered, undefined);
  // Not traded anywhere: a 404 with where to look.
  await assert.rejects(run("elysium_token", { address: "0x9999999999999999999999999999999999999999" }), (e) => e instanceof ReadError && e.status === 404 && /elysium_new_tokens/.test(e.message));
  // GeckoTerminal throttled: DexScreener's pairs still answer, and the answer says what is missing.
  const half = reads({ fail: { geckoterminal: 429 } });
  const r = await half.run("elysium_token", { address: KNTQ });
  assert.deepEqual(r.data.pools.map((p) => p.source), ["DexScreener", "DexScreener"]);
  assert.equal(r.data.holders, null);
  assert.deepEqual(r.data.unanswered, ["GeckoTerminal answered 429."]);
  // Not found while a source was silent is not «no such token»: it is said as not read.
  const unsure = reads({ fail: { geckoterminal: 429 } });
  const u = await unsure.run("elysium_token", { address: "0x9999999999999999999999999999999999999999" });
  assert.equal(u.error, true);
  assert.match(u.data, /not every source answered: GeckoTerminal answered 429/);
  // An address that is not one never reaches a source.
  assert.ok(checkArgs(elysiumInputs().elysium_token, { address: "0x123" }));
  // Elysium's documentation names no address for kHYPE: RXN calls none canonical and marks none a copy of it.
  const { tokenFacts } = await import("../../../engine/elysium.ts");
  const canonical = ELYSIUM_TOKENS.map((t) => ({ symbol: t.symbol, address: t.address }));
  assert.deepEqual(tokenFacts({ address: "0x7777777777777777777777777777777777777777", symbol: "kHYPE", liquidityUsd: 5_000_000, createdAt: ELYSIUM_NOW - 86_400_000, top10Pct: null, now: ELYSIUM_NOW, canonical }), []);
});

test("elysium_bridge_flows: the bridge's net day by day, with the sums of the days that rose and fell", async () => {
  const { run } = reads();
  const { data } = await run("elysium_bridge_flows", { days: 7 });
  assert.equal(data.bridge, "Kinetiq Elysium Bridge");
  assert.deepEqual(data.held, { hype: 2_910_000, usd: 137_672_100, asOf: "2026-11-10T11:00:00.000Z" });
  assert.deepEqual(data.days.map((d) => [d.date, d.netHype, d.direction]), [["2026-11-09", 1_730_000, "in"], ["2026-11-10", 1_060_000, "in"]]);
  assert.deepEqual(data.window, { days: 2, inHype: 2_790_000, outHype: 0, netHype: 2_790_000, netUsd: 131_804_600 });
  assert.match(data.note, /net out/);
  assert.match(data.note, /pays out about 7 days after it is asked.*«out» lags.*Relay and other routes\) are not in these figures/);
  assert.equal(data.warnings, undefined);
  const missing = reads({ fail: { defillama: 404 } });
  const r = await missing.run("elysium_bridge_flows");
  assert.equal(r.error, true);
  assert.match(r.data, /DefiLlama has no figures for kinetiq-elysium-bridge/);
});

test("elysium_price_gap: HYPE's pool price on Elysium — native HYPE's pools first, WHYPE's after — on both sources against HyperCore's mark, and the way out without a figure", async () => {
  const { run, venue } = reads();
  const { data } = await run("elysium_price_gap");
  assert.equal(data.hypercore.mark, 47.311);
  assert.deepEqual(data.hype.tokens, { HYPE: ELYSIUM_NATIVE.address, WHYPE: "0xbA876237B0F021A6c6D852d6c26E107997cC5E81" });
  assert.deepEqual(data.hype.geckoterminal, { token: "HYPE", poolPriceUsd: 47.52, gapPct: 0.442, gapBps: 44.2 }, "native HYPE's price, not WHYPE's 47.55");
  assert.equal(data.hype.dexscreener.token, "HYPE");
  assert.equal(data.hype.dexscreener.poolPriceUsd, 47.49, "the deepest pair where HYPE is the base — a v4 pool of native HYPE — not the deeper pair it only quotes, nor the farthest price");
  assert.equal(data.hype.dexscreener.pool, "0xdddd00000000000000000000000000000000000000000000000000000000dddd");
  assert.equal(data.hype.dexscreener.gapBps, 37.8);
  // The way out without a figure RXN cannot stand behind: a Relay quote of the amount at the moment, the bridge's days.
  assert.deepEqual(Object.keys(data.wayOut), ["relay", "bridgeDays", "words", "source"]);
  assert.equal(data.wayOut.bridgeDays, 7);
  assert.match(data.wayOut.relay, /^A Relay quote of the amount, asked at the moment.*RXN gives no figure for it\.$/);
  assert.equal(data.wayOut.words, "Leaving Elysium has two ways. Through Relay it costs what a quote of the amount says at that moment — a price that moves with the amount, the hour and the direction, so RXN gives no figure of its own for it. Through Elysium’s own bridge it takes about 7 days, with no fee for speed. This gap of 0.38% is not profit: what is left of it, if anything, is what such a quote and the pool’s depth leave.");
  assert.match(data.wayOut.source, /elysium\.kinetiq\.xyz\/docs\/what-is-elysium/);
  assert.match(data.note, /not profit/);
  assert.ok(data.note.includes(POOL_PRICE_WORDS));
  assert.doesNotMatch(JSON.stringify(data), /\b(fast|cheap|instant|quick)\w*/i, "no promise of a fast or cheap way out");
  assert.doesNotMatch(JSON.stringify(data), /leftAfterRelay|relayCost|relayReadOn/, "no figure of Relay's cost, and nothing worked out from one");
  // kHYPE is not read: no page of Elysium's documentation names its address.
  assert.equal(data.khype, undefined);
  const named = new Set([ELYSIUM_NATIVE.address, ...ELYSIUM_TOKENS.map((t) => t.address.toLowerCase())]);
  for (const a of venue.asked) for (const address of a.url.match(/0x[0-9a-f]{40}/gi) ?? []) assert.ok(named.has(address.toLowerCase()), `asked about ${address}, which the documentation does not name`);
  assert.ok(venue.asked.some((a) => a.url.endsWith("/simple/networks/elysium/token_price/0x0000000000000000000000000000000000000000,0xba876237b0f021a6c6d852d6c26e107997cc5e81")), "one request for both: native HYPE and WHYPE");
  // HyperCore silent: Elysium's pool prices stand, the gap is not guessed.
  const silent = reads({ fail: { hyperliquid: 502 } });
  const r = await silent.run("elysium_price_gap");
  assert.equal(r.data.hypercore, null);
  assert.equal(r.data.hype.geckoterminal.gapPct, null);
  assert.match(r.data.wayOut.words, /^Leaving Elysium has two ways\. Through Relay it costs what a quote .* with no fee for speed\.$/, "without a gap the way out alone is said");
  assert.ok(r.data.unanswered.length > 0);
  assert.ok(r.data.unanswered.every((w) => /[.!?]$/.test(w)), `each source's words end as a sentence: ${r.data.unanswered.join(" | ")}`);
});

test("a gap of 7.5 % on the day Relay quoted −8.3 % out of Elysium is never called «larger than Relay's cost»", async () => {
  // HYPE at $50.86 in Elysium's pools against a mark of $47.311: a gap of about 7.5 %. Weighed against the «5–7 %» RXN
  // once wrote, it was «larger than Relay's cost» with 0.5–2.5 % «left»; Relay's own quote that day (−8.3 %) left −0.8 %.
  const { run } = reads({ fail: { hypePoolUsd: 50.86 } });
  const { data } = await run("elysium_price_gap");
  assert.equal(data.hype.geckoterminal.gapPct, 7.501);
  assert.equal(data.hype.dexscreener.gapPct, 7.501);
  const text = JSON.stringify(data);
  assert.doesNotMatch(text, /larger than|smaller than|within Relay|Relay’s cost|pays? for the way out/i, "no comparison with a cost RXN does not hold");
  assert.doesNotMatch(text, /leftAfterRelay|relayCost|fromPct|toPct/);
  assert.deepEqual(data.wayOut.words.match(/-?\d+(?:\.\d+)?\s?%/g), ["7.5%"], "the gap's own size is the only percent the words say");
  assert.match(data.wayOut.words, /This gap of 7\.5% is not profit: what is left of it, if anything, is what such a quote and the pool’s depth leave\.$/);
});

test("not read is said as not read, never as none: pools under an id no reader knows — the new tokens, a token, HYPE's pairs", async () => {
  // As the 32-byte ids of Uniswap v4 and Montra were to RXN's first reader: GeckoTerminal lists pools, none can be read.
  const unknown = reads({ fail: { poolIds: "unknown" } });
  const fresh = await unknown.run("elysium_new_tokens");
  assert.equal(fresh.error, true, "an empty list is not the answer");
  assert.match(fresh.data, /^GeckoTerminal listed 4 new pools of Elysium that RXN could not read — an id or a token in a form its reader does not know: not counted here, and not «none»\./);
  // A token whose every pool is unread is not «no such token» (404): it is not read.
  const token = await unknown.run("elysium_token", { address: KNTQ });
  assert.equal(token.data.pools?.length ?? 0, 0);
  assert.equal(token.error, undefined, "GeckoTerminal still knows the token: its holders and name answer");
  assert.equal(token.data.unread, 4, "GeckoTerminal's 2 pools and DexScreener's 2 pairs of Elysium");
  assert.ok(token.data.warnings.some((w) => /GeckoTerminal listed 2 pools of Elysium that RXN could not read/.test(w)));
  assert.ok(token.data.warnings.some((w) => /DexScreener listed 2 pairs of Elysium that RXN could not read/.test(w)));
  assert.equal(token.data.liquidityUsd, null, "liquidity not read is null — never a zero");
  // HYPE's pairs on DexScreener unread: GeckoTerminal's price stands, and the answer says what it could not read.
  const gap = await unknown.run("elysium_price_gap");
  assert.equal(gap.data.hype.dexscreener, null);
  assert.equal(gap.data.hype.geckoterminal.poolPriceUsd, 47.52);
  assert.ok(gap.data.warnings.some((w) => /^DexScreener listed 3 pairs of Elysium that RXN could not read/.test(w)));
  // Another chain's pools are left out as they should be — never counted as unread.
  const { run } = reads();
  assert.equal((await run("elysium_new_tokens")).data.unread, undefined);
  assert.equal((await run("elysium_token", { address: KNTQ })).data.unread, undefined);
});

test("budgets: each source its own, apart from Hyperliquid's weight; spent — refused with when to ask again, never sent", async () => {
  const { run, venue, sources, hl } = reads({ budgets: { geckoterminal: 2 } });
  await run("elysium_token", { address: KNTQ });
  assert.equal(sources.spent("geckoterminal"), 2);
  assert.equal(hl.spent(), 0, "no Hyperliquid weight for a token's read");
  const asked = venue.asked.length;
  await assert.rejects(run("elysium_new_tokens"), (e) => e instanceof ElysiumSpentError && e.source === "geckoterminal" && e.retryInMs >= 1_000 && /GeckoTerminal is spent/.test(e.message));
  assert.equal(venue.asked.length, asked, "nothing went out");
  // A shared budget that refuses counts nothing here either.
  const refusing = reads({ shared: { take: async (source) => { throw new ElysiumSpentError(source, 5_000); } } });
  await assert.rejects(refusing.run("elysium_new_tokens"), ElysiumSpentError);
  assert.equal(refusing.sources.spent("geckoterminal"), 0);
  // The caller's own share is taken first, and given back when the instances' budget refuses. The chain's head is asked
  // for everyone — the same block stamps every caller's answer — so it is never taken from one caller's share.
  const given = [];
  const taken = [];
  const share = reads({ reserve: async (budget, cost) => (taken.push([budget, cost]), () => (given.push([budget, cost]), Promise.resolve())), shared: { take: async (source) => { throw new ElysiumSpentError(source, 5_000); } } });
  await assert.rejects(share.run("elysium_bridge_flows"));
  assert.deepEqual(given, [["defillama", 1]]);
  assert.deepEqual(taken, [["defillama", 1]], "the head's two calls reserve nothing of the caller's");
  const mine = [];
  const whole = reads({ reserve: async (budget, cost) => (mine.push([budget, cost]), async () => undefined) });
  await whole.run("elysium_network");
  assert.deepEqual(mine.filter(([b]) => b === "rpc"), [["rpc", 2], ["rpc", 24]], "the caller's share pays for the chain's own figures, not for the stamp");
  assert.equal(whole.sources.spent("rpc"), 28, "this reader's budget counts every call");
  // The price gap reads HYPE's mark from Hyperliquid within Hyperliquid's own weight.
  const gap = reads();
  await gap.run("elysium_price_gap");
  assert.equal(gap.hl.spent(), 20);
});

/** A caller's share that answers after a moment — as a shared store does — and keeps what it was charged. */
function slowShare(ok) {
  const taken = [];
  return {
    taken,
    share: {
      async take(budget, cost) {
        await new Promise((resolve) => setTimeout(resolve, 5));
        if (!ok) return { ok: false, waitMs: 30_000 };
        taken.push([budget, cost]);
        return { ok: true, waitMs: 0, id: String(taken.length) };
      },
      async give() {},
    },
  };
}

test("a request in flight: answered to whoever waits on it, charged to its asker alone — and the asker's own refusal never reaches another caller", async () => {
  // A's share of GeckoTerminal is spent; B's is whole. A's miss sends the request; B asks the same while A's share is read.
  const { venue, sources, hl, clock } = reads();
  const now = () => clock.now;
  const spentA = slowShare(false);
  const wholeB = slowShare(true);
  const as = (share) => ({ sources: sources.as(reserveOf(share)), hl, now });
  const gecko = () => venue.asked.filter((x) => x.url.includes("geckoterminal")).length;
  const [a, b] = await Promise.allSettled([ELYSIUM_READS.elysium_new_tokens(as(spentA.share), {}), ELYSIUM_READS.elysium_new_tokens(as(wholeB.share), {})]);
  assert.equal(a.status, "rejected");
  assert.ok(a.reason instanceof ElysiumShareSpentError, "A hears its own share is spent");
  assert.equal(b.status, "fulfilled", `B is never handed A's refusal: ${b.reason?.message}`);
  assert.equal(b.value.data.pools.length, 4);
  assert.deepEqual(wholeB.taken, [["geckoterminal", 1]], "B asked again as itself, from its own share");
  assert.equal(gecko(), 1, "one request went out — B's");
  // The other way round: B's request in flight, A — spent — waits on it: answered, and charged nothing.
  clock.now += 60_000;
  const [b2, a2] = await Promise.all([ELYSIUM_READS.elysium_new_tokens(as(wholeB.share), {}), ELYSIUM_READS.elysium_new_tokens(as(spentA.share), {})]);
  assert.equal(b2.data.pools.length, 4);
  assert.equal(a2.data.pools.length, 4, "a request another caller asked is answered to A");
  assert.equal(gecko(), 2);
  assert.deepEqual(spentA.taken, [], "A was charged nothing, ever");
  // A whole reading kept as one (the chain now): A's refusal of the RPC's blocks fails A's reading only — B's stands.
  clock.now += 60_000;
  const [n1, n2] = await Promise.allSettled([ELYSIUM_READS.elysium_network(as(spentA.share), {}), ELYSIUM_READS.elysium_network(as(wholeB.share), {})]);
  assert.ok(n1.status === "rejected" && n1.reason instanceof ElysiumShareSpentError);
  assert.equal(n2.status, "fulfilled", n2.reason?.message);
  assert.equal(n2.value.data.transactions24h.sampledBlocks, 24);
});

test("each caller its share in memory: a quarter of each source's minute, given back when not asked, idle callers dropped", async () => {
  let at = ELYSIUM_NOW;
  const shares = memoryShares(() => at);
  const one = shares("203.0.113.7");
  for (let i = 0; i < 6; i += 1) assert.equal((await one.take("geckoterminal", 1)).ok, true);
  const refused = await one.take("geckoterminal", 1);
  assert.equal(refused.ok, false);
  assert.equal(refused.waitMs, 60_000, "the first of the six leaves the minute");
  assert.equal((await shares("198.51.100.4").take("geckoterminal", 1)).ok, true, "another caller's share is its own");
  const last = await shares("198.51.100.4").take("dexscreener", 30);
  assert.equal(last.ok, true);
  await shares("198.51.100.4").give("dexscreener", last);
  assert.equal((await shares("198.51.100.4").take("dexscreener", 30)).ok, true, "given back: it fits again");
  at += 61_000;
  assert.equal((await one.take("geckoterminal", 6)).ok, true, "a minute on, the share is whole");
  assert.ok(shares.size() <= 3);
});

test("an answer past its source's bound is not read: refused by its stated length, or cut where it passes — and said as not read", async () => {
  assert.deepEqual(MAX_ANSWER_BYTES, { geckoterminal: 1_000_000, dexscreener: 1_000_000, defillama: 8_000_000, rpc: 1_000_000 });
  const big = `{"data":[${'"x",'.repeat(300_000)}"x"]}`;
  let cancelled = false;
  const stated = async () => new Response(big, { status: 200, headers: { "content-type": "application/json", "content-length": String(big.length) } });
  const endless = async () => new Response(new ReadableStream({ pull: (c) => c.enqueue(new TextEncoder().encode(" ".repeat(65_536))), cancel: () => void (cancelled = true) }), { status: 200 });
  for (const fetch of [stated, endless]) {
    const sources = createElysiumSources({ fetch, now: () => ELYSIUM_NOW });
    await assert.rejects(sources.get("geckoterminal", "/networks/elysium/new_pools", 30_000), (e) => e instanceof SourceError && e.message === "GeckoTerminal answered more than 1 MB: not read.");
    // A refusal is never kept: the next ask asks again.
    await assert.rejects(sources.get("geckoterminal", "/networks/elysium/new_pools", 30_000), SourceError);
    assert.equal(sources.spent("geckoterminal"), 2);
  }
  assert.ok(cancelled, "an endless answer is cut where it passes the bound, never read to its end");
  // In an answer: words, never an empty list.
  const venue = recordedElysium();
  const huge = async (url, init) => (String(url).includes("/new_pools") ? stated() : venue.fetch(url, init));
  const hl = createHlReader({ network: "mainnet", fetch: venue.fetch, now: () => ELYSIUM_NOW, budget: 600 });
  const r = await ELYSIUM_READS.elysium_new_tokens({ sources: createElysiumSources({ fetch: huge, now: () => ELYSIUM_NOW, rpcUrl: OWN_RPC }), hl, now: () => ELYSIUM_NOW }, {});
  assert.equal(r.error, true);
  assert.equal(r.data, "GeckoTerminal answered more than 1 MB: not read. Ask again in a minute.");
});

test("every answer: read only, the canonical addresses only as data, no verdict word, no price under a name an oracle's could have, no address of the deployment's RPC", async () => {
  const { run } = reads();
  for (const name of ELYSIUM_READ_NAMES) {
    const args = name === "elysium_token" ? { address: KNTQ } : {};
    const text = JSON.stringify((await run(name, args)).data);
    assert.doesNotMatch(text, VERDICT, name);
    assert.doesNotMatch(text, /secret-key|rpc\.example/, name);
    assert.doesNotMatch(text, /"priceUsd"|"oraclePrice|"price":/, `${name}: a price is a pool's — poolPriceUsd`);
    assert.ok(text.length < 60_000, `${name}: an answer a chat can hold`);
  }
});

test("the switch and the RPC's address: on only for a word that says on; an RPC over https or on this machine", () => {
  for (const word of ["1", "true", "YES", " on "]) assert.equal(elysiumSwitchOf(word), true, word);
  for (const word of [undefined, "", "0", "false", "no", "OFF"]) assert.equal(elysiumSwitchOf(word), false, String(word));
  assert.equal(elysiumSwitchOf("maybe"), null);
  assert.equal(elysiumReadsOn({ RXN_ELYSIUM_READS: "on" }), true);
  assert.equal(elysiumReadsOn({ RXN_ELYSIUM_READS: "maybe" }), false);
  assert.equal(elysiumReadsOn({}), false);
  assert.equal(rpcUrlOf("https://rpc.example/key"), "https://rpc.example/key");
  assert.equal(rpcUrlOf("http://127.0.0.1:8545"), "http://127.0.0.1:8545/");
  assert.equal(rpcUrlOf("http://rpc.example"), null);
  assert.equal(rpcUrlOf("not a url"), null);
  assert.equal(rpcUrlOf(""), null);
});
