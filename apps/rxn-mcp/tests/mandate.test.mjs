/**
 * The mandate and the key: signed by the account's wallet or refused; its limits — loss, leverage, markets, time; what
 * the agent's key signs and what it never signs (no withdrawal, no transfer, no approval of any kind).
 *
 * Keys here are public test vectors, never anyone's money: the Hyperliquid SDK's test key (`apps/rxn/engine/sdk-vectors.json`)
 * for the agent, and Hardhat's published account #1 for the person.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { privateKeyToAccount } from "viem/accounts";

const { mandateTypedData, mandateTypedDataJson, parseMandate, mandateSigner, mandateProblem, inMandate, realizedLoss, pnlOfFills, pnlOfFunding, positionRisk, restingRisk, openRisk, openProblem, MAX_MANDATE_MS, MARKET_MAX_LEVERAGE_FROM, mandateLeverage, NOTIONAL_PER_LOSS, notionalCap, positionNotional, budgetView } = await import("../src/trading/mandate.ts");
const { createSigner, signProblem, AGENT_MCP_ACTIONS } = await import("../src/trading/signer.ts");
const { recoverL1Signer, AGENT_ACTIONS } = await import("../../rxn/engine/signing.ts");

const { AGENT_KEY, OWNER_KEY } = await import("./keys.mjs");
const ownerAccount = privateKeyToAccount(OWNER_KEY);
const OWNER = ownerAccount.address.toLowerCase();
const AGENT = privateKeyToAccount(AGENT_KEY).address.toLowerCase();
const NOW = Date.UTC(2026, 10, 3, 15, 0, 0);
const DAY = 86_400_000;

const draft = (over = {}) => ({ account: OWNER, agent: AGENT, network: "mainnet", maxLossUsd: 100, maxLeverage: 5, markets: ["BTC", "xyz:TSLA"], validUntil: NOW + 7 * DAY, issuedAt: NOW - 3_600_000, chainId: 42161, ...over });
async function signed(over = {}) {
  const m = draft(over);
  return { ...m, maxLossUsd: String(m.maxLossUsd), signature: await ownerAccount.signTypedData(mandateTypedData(m)) };
}

test("a mandate signed by the account's wallet stands; edited after signing — another limit, another key — it no longer recovers to the account", async () => {
  const raw = await signed();
  const { mandate } = parseMandate(raw);
  assert.equal(await mandateSigner(mandate), OWNER);
  assert.equal(mandateProblem(mandate, { signer: OWNER, agent: AGENT, network: "mainnet", now: NOW }), null);
  for (const edit of [{ maxLossUsd: "1000" }, { maxLeverage: 20 }, { markets: "*" }, { validUntil: NOW + 20 * DAY }]) {
    const { mandate: edited } = parseMandate({ ...raw, ...edit });
    const signer = await mandateSigner(edited);
    assert.notEqual(signer, OWNER, JSON.stringify(edit));
    assert.match(mandateProblem(edited, { signer, agent: AGENT, network: "mainnet", now: NOW }), /not signed by its account/);
  }
});

test("a mandate stands only for its key, its network and its time", async () => {
  const { mandate } = parseMandate(await signed());
  assert.match(mandateProblem(mandate, { signer: OWNER, agent: OWNER, network: "mainnet", now: NOW }), /another key/);
  assert.match(mandateProblem(mandate, { signer: OWNER, agent: AGENT, network: "testnet", now: NOW }), /for mainnet/);
  assert.match(mandateProblem(mandate, { signer: OWNER, agent: AGENT, network: "mainnet", now: NOW + 8 * DAY }), /ended/);
  assert.match(mandateProblem(mandate, { signer: OWNER, agent: AGENT, network: "mainnet", now: NOW - 2 * 3_600_000 }), /future/);
});

test("the mandate's shape: money, leverage, markets, at most 30 days, a 65-byte signature — anything else is said", () => {
  const sig = `0x${"1".repeat(130)}`;
  const base = { ...draft(), maxLossUsd: "100", signature: sig };
  assert.ok("mandate" in parseMandate(base));
  for (const [edit, words] of [
    [{ account: "0x12" }, /account/],
    [{ maxLossUsd: "-5" }, /maxLossUsd/],
    [{ maxLossUsd: "1.005" }, /maxLossUsd/],
    [{ maxLeverage: 0 }, /maxLeverage/],
    [{ maxLeverage: 2.5 }, /maxLeverage/],
    [{ markets: [] }, /markets/],
    [{ markets: ["<b>"] }, /markets/],
    [{ validUntil: NOW - 7_200_000 }, /after issuedAt/],
    [{ validUntil: base.issuedAt + MAX_MANDATE_MS + 1 }, /30 days/],
    [{ signature: "0x00" }, /signature/],
    [{ network: "arc" }, /network/],
  ]) {
    assert.match(parseMandate({ ...base, ...edit }).problem, words, JSON.stringify(edit));
  }
  const json = JSON.parse(mandateTypedDataJson(draft()));
  assert.equal(json.primaryType, "Mandate");
  assert.deepEqual(json.types.EIP712Domain.map((f) => f.name), ["name", "version", "chainId"]);
  assert.equal(json.message.maxLossUsd, "100");
  assert.equal(json.message.markets, "BTC,xyz:TSLA");
});

const fill = (coin, time, closedPnl, fee, extra = {}) => ({ coin, time, closedPnl: String(closedPnl), fee: String(fee), builderFee: "0.0", feeToken: "USDC", tid: time, oid: 1, sz: "1", ...extra });
const btc = (coin) => coin === "BTC";

test("loss since the mandate: fills less fees and funding on its markets, from the high-water mark — a gain never widens the budget", () => {
  const m = { issuedAt: NOW - DAY };
  const { rows } = pnlOfFills([fill("BTC", NOW - 1_000, -30, 1.2), fill("BTC", NOW - 2 * DAY, -500, 1), fill("ETH", NOW - 1_000, -80, 1)], btc);
  const funding = pnlOfFunding([{ time: NOW - 500, delta: { type: "funding", coin: "BTC", usdc: "-2.0" } }], btc);
  assert.equal(realizedLoss(m, [...rows, ...funding]).toFixed(2), "33.20", "Hyperliquid's fee holds RXN's; before the mandate and other markets are not counted");
  assert.equal(realizedLoss(m, pnlOfFills([fill("BTC", NOW, 50, 1)], btc).rows), 0);
  // A gain the person earned before the mandate, realized after it, then a loss: the loss counts from the peak.
  const old = pnlOfFills([fill("BTC", NOW - 3_000, 5_000, 0), fill("BTC", NOW - 2_000, -5_050, 0)], btc).rows;
  assert.equal(realizedLoss(m, old), 5_050);
  // Rows read twice across a page boundary count once.
  const twice = pnlOfFills([fill("BTC", NOW - 10, -20, 0), fill("BTC", NOW - 10, -20, 0)], btc).rows;
  assert.equal(realizedLoss(m, twice), 20);
});

test("fills read whole: one paid in another token than USDC is named, never dropped with its loss", () => {
  const read = pnlOfFills([fill("BTC", NOW, -90, 0.1), fill("BTC", NOW, -10, 0.1, { feeToken: "USDH", tid: 9 }), fill("@142", NOW, 0, 0.01, { tid: 7 })], (c) => c !== "@142");
  assert.deepEqual(read.foreign, ["BTC"]);
  assert.equal(read.rows.length, 1);
  assert.equal(pnlOfFills({}, btc), null);
});

test("at risk now: each stop covers its own size — a small stop never bounds the whole; what no stop covers loses its isolated margin, or is unbounded on cross", () => {
  const rate = 0.00065;
  const p = (over) => ({ coin: "BTC", size: 0.1, entry: 100_000, margin: 2_000, leverage: 5, marginMode: "isolated", stops: [], ...over });
  assert.equal(positionRisk(p({ stops: [{ trigger: 98_000, size: null }] }), rate).toFixed(2), (200 + 98_000 * 0.1 * rate).toFixed(2));
  assert.equal(positionRisk(p({ size: -0.1, stops: [{ trigger: 101_000, size: null }] }), rate).toFixed(2), (100 + 101_000 * 0.1 * rate).toFixed(2));
  assert.equal(positionRisk(p({}), rate), 2_000);
  assert.equal(positionRisk(p({ margin: 1_500 }), rate), 2_000, "the margin the entry put up, when Hyperliquid's figure has shrunk with the PnL");
  assert.equal(positionRisk(p({ marginMode: "cross" }), rate), null);
  // A 0.001 stop 0.3 % away on a 0.1 position: it covers 0.001; the rest stands on the isolated margin.
  const small = positionRisk(p({ stops: [{ trigger: 99_700, size: 0.001 }] }), rate);
  assert.ok(small > 1_970, `${small}`);
  assert.equal(positionRisk(p({ marginMode: "cross", stops: [{ trigger: 99_700, size: 0.001 }] }), rate), null, "cross: the uncovered rest is unbounded");
  // Two stops: the nearest covers its size first, the whole-position one the rest.
  const two = positionRisk(p({ stops: [{ trigger: 90_000, size: null }, { trigger: 99_000, size: 0.04 }] }), rate);
  assert.equal(two.toFixed(2), (1_000 * 0.04 + 10_000 * 0.06 + 99_000 * 0.04 * rate + 90_000 * 0.06 * rate).toFixed(2));
});

test("resting orders that may open count too: to their bracket's stop, or all they are worth", () => {
  const rate = 0.00065;
  assert.equal(restingRisk({ coin: "BTC", size: 0.01, price: 99_000, isBuy: true, stop: 97_000 }, rate).toFixed(2), (20 + 97_000 * 0.01 * rate).toFixed(2));
  assert.equal(restingRisk({ coin: "BTC", size: 0.01, price: 99_000, isBuy: true, stop: null }, rate), 990);
  const risk = openRisk((c) => c === "BTC" || c === "ETH", [
    { coin: "BTC", size: 0.1, entry: 100_000, margin: 2_000, leverage: 5, marginMode: "isolated", stops: [] },
    { coin: "ETH", size: 1, entry: 4_000, margin: 800, leverage: 5, marginMode: "cross", stops: [] },
    { coin: "SOL", size: 10, entry: 200, margin: 400, leverage: 5, marginMode: "cross", stops: [] },
  ], [{ coin: "BTC", size: 0.01, price: 99_000, isBuy: true, stop: null }, { coin: "SOL", size: 1, price: 200, isBuy: true, stop: null }], rate);
  assert.deepEqual([risk.usd, risk.unbounded], [2_990, ["ETH"]], "SOL is not covered: not counted");
});

test("an order against the mandate: its market, its leverage, the loss budget; a cross order without a stop is refused; a way out always goes while in time", async () => {
  const { mandate } = parseMandate(await signed());
  const usage = { realizedLossUsd: 30, openRiskUsd: 50, unbounded: [], heldNotionalUsd: 500 };
  const order = (over = {}) => ({ coin: "BTC", leverage: 3, atRisk: { usd: 15, kind: "stop" }, reduces: false, notionalUsd: 1_000, ...over });
  assert.equal(openProblem(mandate, order(), usage, NOW), null, "15 of the 20 left");
  assert.match(openProblem(mandate, order({ atRisk: { usd: 25, kind: "stop" } }), usage, NOW), /\$20\.00 of its \$100/);
  assert.match(openProblem(mandate, order({ coin: "ETH" }), usage, NOW), /not among the mandate/);
  assert.match(openProblem(mandate, order({ leverage: 6 }), usage, NOW), /above the mandate’s 5×/);
  /* Market maximum: a mandate of 50× signed after it opens up to the market's own maximum; one signed before keeps 20× / 10×. */
  const wide = { ...mandate, maxLeverage: 50 };
  assert.equal(openProblem(wide, order({ coin: "BTC", leverage: 40 }), usage, NOW), null);
  const old = { ...wide, issuedAt: MARKET_MAX_LEVERAGE_FROM - 3_600_000 };
  assert.match(openProblem(old, order({ coin: "BTC", leverage: 40 }), usage, NOW), /above the 20× this mandate keeps/);
  assert.match(openProblem(old, order({ coin: "xyz:TSLA", leverage: 15 }), usage, NOW), /above the 10× this mandate keeps/);
  assert.equal(openProblem(old, order({ coin: "BTC", leverage: 20 }), usage, NOW), null);
  assert.equal(mandateLeverage({ ...old, maxLeverage: 5 }, "BTC"), 5, "a mandate under the old ceiling keeps its own");
  assert.equal(mandateLeverage({ ...wide, issuedAt: MARKET_MAX_LEVERAGE_FROM }, "BTC"), 50);
  assert.match(openProblem(mandate, order({ atRisk: { usd: 5_000, kind: "account" } }), usage, NOW), /whole account/);
  assert.match(openProblem(mandate, order(), { ...usage, unbounded: ["xyz:TSLA"] }, NOW), /without a stop-loss \(xyz:TSLA\)/);
  assert.equal(openProblem(mandate, order({ reduces: true, atRisk: { usd: 900, kind: "margin" }, leverage: 20 }), { realizedLossUsd: 500, openRiskUsd: 0, unbounded: [], heldNotionalUsd: 50_000 }, NOW), null, "a way out is never stopped by the budget");
  assert.match(openProblem(mandate, order({ reduces: true }), usage, NOW + 8 * DAY), /ended/);
  assert.equal(inMandate({ markets: "*" }, "io:OAI"), true);
});

test("the notional ceiling — 20 × the loss budget: positions at their value now and every order that may open count; a way out is never held to it", async () => {
  const { mandate } = parseMandate(await signed());
  assert.equal(NOTIONAL_PER_LOSS, 20);
  assert.equal(notionalCap(mandate), 2_000);
  const usage = (held) => ({ realizedLossUsd: 0, openRiskUsd: 0, unbounded: [], heldNotionalUsd: held });
  const order = (notionalUsd, over = {}) => ({ coin: "BTC", leverage: 3, atRisk: { usd: 5, kind: "stop" }, reduces: false, notionalUsd, ...over });
  assert.equal(openProblem(mandate, order(1_500), usage(500), NOW), null, "exactly the ceiling");
  assert.match(openProblem(mandate, order(1_600), usage(500), NOW), /\$1600\.00 of notional; with \$500\.00 already held.*\$2000\.00 the mandate allows \(20 × its \$100 loss budget\).*Open at most \$1500\.00 of notional/);
  assert.match(openProblem(mandate, order(12), usage(1_995), NOW), /Close something first/, "less room than Hyperliquid's $10 minimum");
  assert.equal(openProblem(mandate, order(5_000, { reduces: true }), usage(5_000), NOW), null, "a way out");
  /* The loss is said first: it is the budget the person signed; the ceiling is the bound past a gap. */
  assert.match(openProblem(mandate, order(5_000, { atRisk: { usd: 500, kind: "stop" } }), usage(0), NOW), /loss budget left/);
  const rate = 0.0005;
  const risk = openRisk((c) => c === "BTC" || c === "ETH", [
    { coin: "BTC", size: -0.01, entry: 100_000, mark: 110_000, margin: 300, leverage: 5, marginMode: "isolated", stops: [{ trigger: 112_000, size: null }] },
    { coin: "ETH", size: 1, entry: 4_000, margin: 800, leverage: 5, marginMode: "isolated", stops: [] },
    { coin: "SOL", size: 10, entry: 200, margin: 400, leverage: 5, marginMode: "isolated", stops: [] },
  ], [{ coin: "BTC", size: 0.002, price: 99_000, isBuy: true, stop: null }, { coin: "SOL", size: 1, price: 200, isBuy: true, stop: null }], rate);
  assert.equal(risk.notional, 1_100 + 4_000 + 198, "BTC at its value now, ETH at its entry (no mark), the resting BTC order; SOL is not covered");
  assert.equal(positionNotional({ size: -2, entry: 50, mark: null }), 100);
  const view = budgetView(mandate, usage(1_250), NOW);
  assert.deepEqual([view.maxNotionalUsd, view.heldNotionalUsd, view.notionalLeftUsd], [2_000, 1_250, 750]);
  assert.deepEqual([budgetView(mandate, null, NOW).heldNotionalUsd, budgetView(mandate, null, NOW).notionalLeftUsd], [null, null]);
});

test("the agent's key signs trading actions only — never a withdrawal, a transfer, an approval, a margin move or a TWAP", async () => {
  const signer = await createSigner(AGENT_KEY, "mainnet", () => NOW);
  assert.equal(signer.address, AGENT);
  const forbidden = ["withdraw3", "usdSend", "spotSend", "sendAsset", "usdClassTransfer", "vaultTransfer", "subAccountTransfer", "cDeposit", "cWithdraw", "approveAgent", "approveBuilderFee", "setReferrer", "updateIsolatedMargin", "twapOrder", "twapCancel", "trailingStop", "scheduleCancel", "agentSetAbstraction", "noop"];
  for (const type of forbidden) {
    assert.match(signProblem({ type }), /never signs/, type);
    await assert.rejects(signer.sign({ type, destination: "0x0000000000000000000000000000000000000001", amount: "1" }, null), /never signs/, type);
  }
  assert.deepEqual([...AGENT_MCP_ACTIONS].sort(), ["cancel", "cancelByCloid", "modify", "order", "updateLeverage"]);
  for (const type of AGENT_MCP_ACTIONS) assert.ok(AGENT_ACTIONS.includes(type), `${type} is one of the engine's trading actions`);
  const action = { type: "updateLeverage", asset: 0, isCross: false, leverage: 3 };
  const a = await signer.sign(action, null);
  const b = await signer.sign(action, null);
  assert.ok(b.nonce > a.nonce, "nonces never repeat");
  assert.equal(await recoverL1Signer(action, a.nonce, a.signature, "Mainnet"), AGENT, "signed by the agent — the engine's own signature");
  await assert.rejects(createSigner("0x1234", "mainnet"), /not a private key/);
});
