// The deposit window's one card — which balance it offers, what the press costs and asks, and what it says when
// there is money on Hyperliquid, in the wallet, only gas, or nothing. On answers recorded from rxn.gg on 18.11.2026
// (`fixtures/one-tap.json`): the bridge's networks, a wallet's balances on them, the server's quotes into the account.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { bestQuoted, candidatesOf, cardOf, CARD_CHAINS, freshCheck, holdingsOf, landingUsdc, midsOf, MIN_MOVE_USD, priceOf, quoteCostUsd, signaturesOf, tokensToRead } from "./one-tap.ts";

const REC = JSON.parse(readFileSync(new URL("./fixtures/one-tap.json", import.meta.url), "utf8"));
const RICH = "0x1111111111111111111111111111111111111111";
const FRESH = "0x9c41000000000000a7e3d2b8f6c4e1a0b9d8c7e6";
const GAS = "0xfedcba9876543210fedcba9876543210fedcba98";
const chain = (id) => REC.chains.find((c) => c.id === id);
const mids = midsOf(REC.mids);

/** The wallet on every network of the card, as the window reads it: the server's balances, priced. */
function wallet(owner, only = null) {
  return CARD_CHAINS.filter((id) => chain(id) && (only === null || only.includes(id)) && REC.balances[owner][id]).flatMap((id) => holdingsOf(chain(id), REC.balances[owner][id], mids));
}

const name = (c) => `${c.holding.token.symbol} on ${c.holding.chain.name}`;

test("a network is read for its own coin and its dollar coins, as the bridge features them", () => {
  assert.deepEqual(tokensToRead(chain(8453)).map((t) => t.symbol), ["ETH", "USDC", "USDT"]);
  assert.deepEqual(tokensToRead(chain(43114)).map((t) => t.symbol), ["AVAX", "USDC"]);
  assert.deepEqual(tokensToRead(chain(792703809)).map((t) => t.symbol), ["SOL", "USDC", "USDT"]);
});

test("prices: a dollar coin at a dollar, a network's coin at Hyperliquid's middle, anything else unpriced", () => {
  const base = chain(8453);
  assert.equal(priceOf(base.featured.find((t) => t.symbol === "USDC"), false, mids), 1);
  assert.equal(priceOf(base.native, true, mids), REC.mids.ETH);
  assert.equal(priceOf(chain(137).native, true, mids), REC.mids.POL, "Polygon's coin is POL on Hyperliquid");
  assert.equal(priceOf(base.featured.find((t) => t.symbol === "WETH"), false, mids), null, "a wrapped token: not the card's");
  assert.equal(priceOf(base.native, true, {}), null);
  assert.deepEqual(Object.keys(midsOf({ ETH: "1768.75", BTC: "90000", SOL: "x" })), ["ETH"]);
});

test("money in the wallet: USDC first, the cheaper network first — Arbitrum, then Base, Polygon, BNB, Ethereum last", () => {
  const ranked = candidatesOf(wallet(RICH));
  assert.deepEqual(ranked.slice(0, 5).map(name), ["USDC on Arbitrum", "USDC on Base", "USDC on Polygon", "USDC on BNB", "USDC on Ethereum"]);
  /* Then the other dollar coins, then the coins: never 6 units of USDC on Optimism, nor AVAX worth cents. */
  const kinds = ranked.map((c) => c.kind);
  assert.deepEqual(kinds, [...kinds].sort((a, b) => a - b));
  assert.ok(ranked.every((c) => c.sendableUsd >= MIN_MOVE_USD));
  assert.ok(!ranked.some((c) => c.holding.chain.id === 10 && c.holding.token.symbol === "USDC"), "6 units of USDC are dust");
  const base = ranked.find((c) => name(c) === "USDC on Base");
  assert.equal(base.sendable, 280_539_606n, "a token goes whole");
  assert.equal(base.offer, 100_000_000n, "$280.54 on Base: the first offer is $100");
  const eth = ranked.find((c) => name(c) === "ETH on Base");
  assert.equal(eth.sendable, (354_910_038_853_477_846n * 97n) / 100n, "a coin keeps 3 % for the gas");
});

test("money only on Base: that is the card's one offer", () => {
  const ranked = candidatesOf(wallet(RICH, [8453]));
  assert.deepEqual(ranked.map(name), ["USDC on Base", "ETH on Base"]);
  assert.equal(cardOf({ access: "unfunded", hlUsd: 0, holdings: wallet(RICH, [8453]) }).kind, "move");
});

test("of the quoted, the cheapest wins — the network's fee counts; a tie within cents goes to USDC, then to the faster", () => {
  const ranked = candidatesOf(wallet(RICH));
  const of = (label) => ranked.find((c) => name(c) === label);
  const q = REC.quotes;
  assert.ok(Math.abs(quoteCostUsd(q.baseUsdc100) - (q.baseUsdc100.cost.lossUsd + q.baseUsdc100.fees.gasUsd)) < 1e-12);
  assert.ok(quoteCostUsd(q.ethUsdc100) > quoteCostUsd(q.baseUsdc100), "Ethereum's gas makes it dearer");
  const pick = bestQuoted([
    { candidate: of("USDC on Base"), quote: q.baseUsdc100, error: null },
    { candidate: of("USDC on Ethereum"), quote: q.ethUsdc100, error: null },
    { candidate: of("ETH on Base"), quote: q.baseEth003, error: null },
  ]);
  assert.equal(name(pick.candidate), "USDC on Base");
  /* Arbitrum's route lost nothing but its gas; Base's 2 cents: within the tie, both USDC, both a second — the cheaper. */
  const arb = bestQuoted([
    { candidate: of("USDC on Base"), quote: q.baseUsdc100, error: null },
    { candidate: of("USDC on Arbitrum"), quote: q.arbUsdc100, error: null },
  ]);
  assert.equal(name(arb.candidate), "USDC on Arbitrum");
  /* A coin's route is never taken over USDC for a cent or two. */
  const cheapCoin = { ...q.baseEth003, cost: { ...q.baseEth003.cost, lossUsd: 0 }, fees: { ...q.baseEth003.fees, gasUsd: 0 } };
  assert.equal(name(bestQuoted([{ candidate: of("ETH on Base"), quote: cheapCoin, error: null }, { candidate: of("USDC on Base"), quote: q.baseUsdc100, error: null }]).candidate), "USDC on Base");
  /* No route for one: the others still stand; none at all — null. */
  assert.equal(name(bestQuoted([{ candidate: of("USDC on Arbitrum"), quote: null, error: { code: "noRoute", error: null } }, { candidate: of("USDC on Base"), quote: q.baseUsdc100, error: null }]).candidate), "USDC on Base");
  assert.equal(bestQuoted([{ candidate: of("USDC on Base"), quote: null, error: { code: "relayDown", error: null } }]), null);
  /* An unpriced route comes after every priced one. */
  const unpriced = { ...q.arbUsdc100, cost: null };
  assert.equal(name(bestQuoted([{ candidate: of("USDC on Arbitrum"), quote: unpriced, error: null }, { candidate: of("USDC on Ethereum"), quote: q.ethUsdc100, error: null }]).candidate), "USDC on Ethereum");
});

test("the signatures said before the press: the route's steps, and what turning trading on still needs", () => {
  const q = REC.quotes;
  assert.deepEqual(signaturesOf(q.baseUsdc100, { key: true, fee: true }), { move: 2, enable: 2, total: 4 }, "USDC: approve and deposit, then the key and the fee");
  assert.deepEqual(signaturesOf(q.baseEth003, { key: false, fee: false }), { move: 1, enable: 0, total: 1 }, "ETH on an account that trades: one");
  assert.deepEqual(signaturesOf(null, { key: true, fee: false }), { move: 0, enable: 1, total: 1 }, "money on Hyperliquid: only the key");
});

test("the card: money on Hyperliquid and trading off — pick it up, no deposit", () => {
  for (const access of ["off", "replaced", "fee"]) assert.deepEqual(cardOf({ access, hlUsd: 1250, holdings: null }), { kind: "ready", usd: 1250 }, access);
  /* Trading on already: Deposit means more money — the wallet's offer. */
  assert.equal(cardOf({ access: "ready", hlUsd: 1250, holdings: wallet(RICH) }).kind, "move");
  /* Asked to add more: the offer, not the pick-up. */
  assert.equal(cardOf({ access: "off", hlUsd: 1250, holdings: wallet(RICH), add: true }).kind, "move");
  /* Nothing on Hyperliquid: never the pick-up. */
  assert.equal(cardOf({ access: "unfunded", hlUsd: 0, holdings: wallet(RICH) }).kind, "move");
});

test("the card: still reading, only gas, nothing", () => {
  assert.equal(cardOf({ access: "loading", hlUsd: null, holdings: wallet(RICH) }).kind, "reading", "the account first");
  assert.equal(cardOf({ access: "unfunded", hlUsd: 0, holdings: null }).kind, "reading");
  assert.deepEqual(cardOf({ access: "unfunded", hlUsd: 0, holdings: wallet(FRESH) }), { kind: "empty" }, "a fresh address: nothing anywhere");
  /* A few cents of ETH on Ethereum and Base and of AVAX — the gas, under what is worth moving: said as that. */
  const card = cardOf({ access: "unfunded", hlUsd: 0, holdings: wallet(GAS) });
  assert.equal(card.kind, "short");
  assert.deepEqual(card.holdings.map((h) => `${h.token.symbol} on ${h.chain.name}`).sort(), ["AVAX on Avalanche", "ETH on Base", "ETH on Ethereum"]);
  assert.ok(card.holdings.every((h) => h.usd < MIN_MOVE_USD), "each under the least worth moving");
});

test("the press: the quote asked again is signed only for the same amount and account, and not worse than shown", () => {
  const shown = REC.quotes.baseUsdc100;
  assert.equal(freshCheck(shown, shown, 100_000_000n, RICH), "ok");
  assert.equal(freshCheck(shown, shown, 50_000_000n, RICH), "changed", "another amount");
  assert.equal(freshCheck(shown, shown, 100_000_000n, "0x2222222222222222222222222222222222222222"), "changed", "another account");
  const worse = { ...shown, to: { ...shown.to, units: String((BigInt(shown.to.units) * 99n) / 100n) } };
  assert.equal(freshCheck(shown, worse, 100_000_000n, RICH), "moved", "1 % less arrives: shown first");
  const hair = { ...shown, to: { ...shown.to, units: String((BigInt(shown.to.units) * 9_999n) / 10_000n) } };
  assert.equal(freshCheck(shown, hair, 100_000_000n, RICH), "ok", "a hair less: within 0.5 %");
});

test("a deposit lands in the margin's own USDC: the perps' for a standard account, spot's for a unified one", () => {
  assert.equal(landingUsdc(false), REC.quotes.baseUsdc100.to.address);
  assert.equal(landingUsdc(true), "0x6d1e7cde53ba9467b783cb7c530ce054");
});
