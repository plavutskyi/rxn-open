/**
 * The fixtures of the parity test: the same calls on either engine, each
 * answer written as one exact string — hex for bytes, JSON (key order kept)
 * for an action or typed data, «throws: …» for a refusal. Two engines are the
 * same where every string is the same.
 *
 * Nothing here reads a clock, the network or a key of anyone's: the signing
 * keys are the SDK's own test key (`sdk-vectors.json`) and one derived here
 * from a fixed label; time is a fixed number.
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { keccak256, stringToHex } from "viem";

const VECTORS = JSON.parse(readFileSync(new URL("../sdk-vectors.json", import.meta.url), "utf8"));
const KEY_SDK = VECTORS.key;
const KEY_TWO = keccak256(stringToHex("rxn parity — a test key, never funded"));
const NONCE = 1_791_000_000_000;
const EXPIRES = NONCE + 15_000;
const VAULT = "0x1234567890abcdef1234567890abcdef12345678";
const BUILDER = "0xabababababababababababababababababababab";
const AGENT = "0x3333333333333333333333333333333333333333";
const CLOID = "0x0123456789abcdef0123456789abcd00";

const hex = (bytes) => `0x${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
const json = (value) => JSON.stringify(value, (_key, item) => (typeof item === "bigint" ? `${item}n` : item === undefined ? "<undefined>" : item));

/* A long answer is kept as its SHA-256, its length and its head: still exact, without a megabyte of hex in golden.json. */
const LONG = 4_096;
const fit = (text) => (text.length <= LONG ? text : `sha256:${createHash("sha256").update(text, "utf8").digest("hex")} length:${text.length} head:${text.slice(0, 66)}`);

/** One answer as a string; a throw is an answer too — its message. */
async function say(run) {
  try {
    const value = await run();
    if (value instanceof Uint8Array) return fit(hex(value));
    return fit(typeof value === "string" ? value : json(value));
  } catch (error) {
    return `throws: ${error?.message ?? String(error)}`;
  }
}

/* HIP-3 asset ids: 100000 + dex index · 10000 + index in its meta; spot: 10000 + its index. */
const HIP3_XYZ_0 = 110_000;
const HIP3_IO_11 = 200_011;
const SPOT_107 = 10_107;

function msgpackCases() {
  const ints = [0, 1, 127, 128, 255, 256, 65_535, 65_536, 4_294_967_295, 4_294_967_296, Number.MAX_SAFE_INTEGER, -1, -32, -33, -128, -129, -32_768, -32_769, -2_147_483_648, -2_147_483_649, Number.MIN_SAFE_INTEGER, HIP3_XYZ_0, HIP3_IO_11, SPOT_107];
  const bigs = [(1n << 64n) - 1n, -(1n << 63n), 1n << 64n, -(1n << 63n) - 1n, 0n, 200_011n];
  const text = (n) => "x".repeat(n);
  const strings = ["", "a", text(31), text(32), text(255), text(256), text(65_535), text(65_536), "Привіт ₿ 🚀", "xyz:TSLA", "PURR/USDC", "@107"];
  const list = (n) => Array.from({ length: n }, (_, i) => i);
  const map = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, i]));
  const values = [
    ["null", null],
    ["true", true],
    ["false", false],
    ...ints.map((n) => [`int ${n}`, n]),
    ...bigs.map((n) => [`bigint ${n}`, n]),
    ...strings.map((s) => [`str ${s.length > 40 ? `x×${s.length}` : JSON.stringify(s)}`, s]),
    ["array 0", []],
    ["array 15", list(15)],
    ["array 16", list(16)],
    ["array 65536", list(65_536)],
    ["array nested", [[1, [2, [3]]], { a: [null, true] }]],
    ["map 0", {}],
    ["map 15", map(15)],
    ["map 16", map(16)],
    ["map key order", { b: 1, a: 2, c: { z: 0, y: 1 } }],
    ["fraction", 1.5],
    ["NaN", Number.NaN],
    ["undefined in a map", { a: undefined }],
    ["unsafe integer", 2 ** 53],
    ["sdk msgpack vector", VECTORS.msgpack],
    ...Object.entries(VECTORS.vectors).map(([name, vector]) => [`sdk ${name}`, vector.action]),
  ];
  return values.map(([name, value]) => [`msgpack · ${name}`, (m) => say(() => m.msgpack.packb(value))]);
}

const ORDER_KINDS = [
  { limit: { tif: "Gtc" } },
  { limit: { tif: "Ioc" } },
  { limit: { tif: "Alo" } },
  { trigger: { isMarket: true, triggerPx: "70000", tpsl: "tp" } },
  { trigger: { isMarket: false, triggerPx: "56000", tpsl: "sl" } },
];

/** Every builder of an action, with the actions they build — HIP-3 and spot asset ids among them. */
function actionBuilds() {
  const builds = [];
  for (const [i, kind] of ORDER_KINDS.entries()) {
    for (const asset of [0, 5, HIP3_XYZ_0, HIP3_IO_11, SPOT_107]) {
      builds.push([`orderWire ${i} asset ${asset}`, (m) => m.actions.orderWire({ asset, isBuy: i % 2 === 0, price: "62000.5", size: "0.001", reduceOnly: i > 2, kind, cloid: i === 0 ? CLOID.toUpperCase().replace("0X", "0x") : null })]);
    }
  }
  const wire = (m, asset = 0) => m.actions.orderWire({ asset, isBuy: true, price: "62000.5", size: "0.001", reduceOnly: false, kind: { limit: { tif: "Alo" } }, cloid: CLOID });
  const exit = (m) => m.actions.orderWire({ asset: HIP3_XYZ_0, isBuy: false, price: "70000", size: "0.001", reduceOnly: true, kind: ORDER_KINDS[3] });
  builds.push(
    ["orderWire bad price «1.0»", (m) => m.actions.orderWire({ asset: 0, isBuy: true, price: "1.0", size: "1", reduceOnly: false, kind: ORDER_KINDS[0] })],
    ["orderWire bad size «1e5»", (m) => m.actions.orderWire({ asset: 0, isBuy: true, price: "1", size: "1e5", reduceOnly: false, kind: ORDER_KINDS[0] })],
    ["orderWire bad asset -1", (m) => m.actions.orderWire({ asset: -1, isBuy: true, price: "1", size: "1", reduceOnly: false, kind: ORDER_KINDS[0] })],
    ["orderWire bad cloid", (m) => m.actions.orderWire({ asset: 0, isBuy: true, price: "1", size: "1", reduceOnly: false, kind: ORDER_KINDS[0], cloid: "0x12" })],
    ["cancel", (m) => m.actions.cancelAction([{ asset: 0, oid: 77_738_308 }, { asset: HIP3_XYZ_0, oid: 1 }])],
    ["cancel fast", (m) => m.actions.cancelAction([{ asset: SPOT_107, oid: 9 }], true)],
    ["cancelByCloid", (m) => m.actions.cancelByCloidAction([{ asset: HIP3_IO_11, cloid: CLOID }])],
    ["cancelByCloid fast", (m) => m.actions.cancelByCloidAction([{ asset: 3, cloid: CLOID }], true)],
    ["modify by oid", (m) => m.actions.modifyAction(77_738_308, wire(m))],
    ["modify by cloid, always", (m) => m.actions.modifyAction(CLOID, exit(m), true)],
    ["batchModify", (m) => m.actions.batchModifyAction([{ oid: CLOID, order: wire(m, HIP3_XYZ_0) }, { oid: 77_738_309, order: exit(m) }])],
    ["batchModify always", (m) => m.actions.batchModifyAction([{ oid: 1, order: exit(m) }], true)],
    ["isolatedMargin +12.5", (m) => m.actions.isolatedMarginAction(HIP3_XYZ_0, 12.5)],
    ["isolatedMargin -0.000001", (m) => m.actions.isolatedMarginAction(0, -0.000001)],
    ["isolatedMargin refuses 0.0000004", (m) => m.actions.isolatedMarginAction(0, 0.0000004)],
    ["trailing pct", (m) => m.actions.trailingStopAction({ asset: 0, isBuy: false, size: "0.001", reduceOnly: true, retracement: { pct: "1.5%" }, activationPx: "64000" })],
    ["trailing pct without %", (m) => m.actions.trailingStopAction({ asset: HIP3_XYZ_0, isBuy: false, size: "2", reduceOnly: true, retracement: { pct: "3" }, activationPx: null })],
    ["trailing px", (m) => m.actions.trailingStopAction({ asset: 5, isBuy: true, size: "12", reduceOnly: true, retracement: { px: "0.35" }, activationPx: null })],
    ["twap", (m) => m.actions.twapOrderAction({ asset: HIP3_IO_11, isBuy: true, size: "0.01", reduceOnly: false, minutes: 30, randomize: true })],
    ["twap refuses 0 minutes", (m) => m.actions.twapOrderAction({ asset: 0, isBuy: true, size: "1", reduceOnly: false, minutes: 0, randomize: false })],
    ["twapCancel", (m) => m.actions.twapCancelAction(0, 77_738_308)],
    ["market order with builder 2 bps", (m) => m.market.marketOrderAction({ asset: HIP3_XYZ_0, isBuy: true, limitPrice: "63240", size: "0.001", reduceOnly: false, builder: { address: BUILDER.toUpperCase().replace("0X", "0x"), tenthsBps: 20 } })],
    ["market order with builder 0", (m) => m.market.marketOrderAction({ asset: 0, isBuy: false, limitPrice: "60760", size: "0.001", reduceOnly: true, builder: { address: BUILDER, tenthsBps: 0 } })],
    ["market order without builder", (m) => m.market.marketOrderAction({ asset: SPOT_107, isBuy: true, limitPrice: "1.02", size: "10", reduceOnly: false, builder: null })],
    ["market order refuses builder 51", (m) => m.market.marketOrderAction({ asset: 0, isBuy: true, limitPrice: "1", size: "1", reduceOnly: false, builder: { address: BUILDER, tenthsBps: 51 } })],
    ["isolated leverage 3", (m) => m.market.isolatedLeverageAction(HIP3_XYZ_0, 3)],
    ["isolated leverage refuses 1.5", (m) => m.market.isolatedLeverageAction(0, 1.5)],
  );
  return builds;
}

function actionCases() {
  return actionBuilds().flatMap(([name, build]) => [
    [`actions · ${name}`, (m) => say(() => build(m))],
    [`actions · ${name} · packed`, (m) => say(() => m.msgpack.packb(build(m)))],
  ]);
}

/** The L1 actions the signing cases sign: every SDK vector, every action above, and every intent's. */
function l1Actions() {
  return [
    ...Object.entries(VECTORS.vectors).map(([name, vector]) => [`sdk ${name}`, () => vector.action]),
    ...actionBuilds().filter(([name]) => !/refuses|bad|orderWire/.test(name)),
    ["not a trading action: withdraw3", () => ({ type: "withdraw3", destination: AGENT, amount: "1" })],
    ["not a trading action: usdClassTransfer", () => ({ type: "usdClassTransfer", amount: "1", toPerp: true })],
    ["order with a field out of place", () => ({ type: "order", grouping: "na", orders: [] })],
    ["cancel with f false", () => ({ type: "cancel", cancels: [], f: false })],
    ["order with an extra field", () => ({ type: "order", orders: [], grouping: "na", vaultAddress: VAULT })],
  ];
}

function signingCases() {
  const cases = [
    ["AGENT_ACTION_FIELDS", (m) => say(() => m.signing.AGENT_ACTION_FIELDS)],
    ["AGENT_ACTIONS", (m) => say(() => m.signing.AGENT_ACTIONS)],
    ["USER_SIGNED", (m) => say(() => m.signing.USER_SIGNED)],
    ["ZERO_ADDRESS", (m) => say(() => m.signing.ZERO_ADDRESS)],
  ];
  for (const [name, build] of l1Actions()) {
    cases.push(
      [`${name} · problem`, (m) => say(() => m.signing.agentActionProblem(build(m)) ?? "none")],
      [`${name} · hash`, (m) => say(() => m.signing.actionHash(build(m), NONCE))],
      [`${name} · hash vault`, (m) => say(() => m.signing.actionHash(build(m), NONCE, VAULT))],
      [`${name} · hash expires`, (m) => say(() => m.signing.actionHash(build(m), BigInt(NONCE), null, EXPIRES))],
      [`${name} · typed data testnet`, (m) => say(() => m.signing.l1TypedData(m.signing.actionHash(build(m), NONCE), "Testnet"))],
      [`${name} · L1 signature mainnet`, (m) => say(() => m.signing.signL1Action(KEY_SDK, build(m), NONCE))],
      [`${name} · L1 signature testnet expires`, (m) => say(() => m.signing.signL1Action(KEY_TWO, build(m), NONCE, "Testnet", EXPIRES))],
      [`${name} · agent signature`, (m) => say(() => m.signing.signAgentAction(KEY_TWO, build(m), NONCE, "Mainnet", EXPIRES))],
      [
        `${name} · signer recovered`,
        async (m) => say(async () => m.signing.recoverL1Signer(build(m), NONCE, await m.signing.signL1Action(KEY_SDK, build(m), NONCE), "Mainnet")),
      ],
    );
  }
  for (const [name, vector] of Object.entries(VECTORS.vectors)) {
    if (!vector.hashExpires) continue;
    cases.push([`sdk ${name} · hash expires at the SDK's own`, (m) => say(() => m.signing.actionHash(vector.action, VECTORS.nonce, null, VECTORS.expiresAfter))]);
  }

  /* The user-signed actions RXN asks a wallet for, built by the approvals module (`agent-key.ts` here, `transfer.ts` there). */
  const userActions = [
    ["approveAgent", (m) => m.agentKey.approveAgentAction({ agent: AGENT.toUpperCase().replace("0X", "0x"), signatureChainId: 42_161, nonce: NONCE, validUntil: NONCE + 86_400_000 })],
    ["approveAgent testnet", (m) => m.agentKey.approveAgentAction({ agent: AGENT, signatureChainId: 421_614, nonce: NONCE, validUntil: NONCE + 7 * 86_400_000, chain: "Testnet" })],
    ["approveAgent refuses a bad address", (m) => m.agentKey.approveAgentAction({ agent: "0x12", signatureChainId: 1, nonce: NONCE, validUntil: NONCE })],
    ["approveBuilderFee 0.05%", (m) => m.agentKey.approveBuilderFeeAction({ builder: BUILDER, maxFeeRate: m.market.RYNTRA_PERP_MAX_FEE_RATE, signatureChainId: 42_161, nonce: NONCE })],
    ["approveBuilderFee testnet", (m) => m.agentKey.approveBuilderFeeAction({ builder: BUILDER, maxFeeRate: "0.05%", signatureChainId: 1, nonce: NONCE + 1, chain: "Testnet" })],
  ];
  for (const [name, build] of userActions) {
    const kind = name.startsWith("approveAgent") ? "approveAgent" : "approveBuilderFee";
    cases.push(
      [`${name} · action`, (m) => say(() => build(m))],
      [`${name} · typed data`, (m) => say(() => m.signing.userSignedTypedData(kind, build(m)))],
      [`${name} · wallet JSON`, (m) => say(() => m.signing.walletTypedDataJson(kind, build(m)))],
      [`${name} · signature`, (m) => say(() => m.signing.signUserActionWithKey(KEY_SDK, kind, build(m)))],
      [`${name} · signer recovered`, async (m) => say(async () => m.signing.recoverUserSigner(kind, build(m), await m.signing.signUserActionWithKey(KEY_TWO, kind, build(m))))],
    );
  }
  cases.push(
    ["withdraw typed data (SDK vector only)", (m) => say(() => m.signing.userSignedTypedData("withdraw", { type: "withdraw3", signatureChainId: "0x66eee", hyperliquidChain: "Testnet", destination: AGENT, amount: "1", time: NONCE }))],
    ["user typed data refuses a missing field", (m) => say(() => m.signing.userSignedTypedData("approveAgent", { type: "approveAgent", signatureChainId: "0x1", hyperliquidChain: "Mainnet", agentAddress: AGENT, nonce: 1 }))],
    ["walletSignature v 0", (m) => say(() => m.signing.walletSignature(`0x${"11".repeat(32)}${"22".repeat(32)}00`))],
    ["walletSignature v 1c", (m) => say(() => m.signing.walletSignature(`0x${"11".repeat(32)}${"22".repeat(32)}1c`))],
    ["walletSignature refuses", (m) => say(() => m.signing.walletSignature("0x12"))],
    ["joinSignature short r", (m) => say(() => m.signing.joinSignature({ r: "0x1", s: "0x2", v: 27 }))],
  );
  return cases.map(([name, run]) => [`signing · ${name}`, run]);
}

function agentKeyCases() {
  const names = ["AGENT_NAME", "AGENT_DAYS", "AGENT_MAX_DAYS", "AGENT_DAY_CHOICES", "AGENT_WARN_MS", "AGENT_END_MARGIN_MS"];
  return [
    ...names.map((name) => [`agentKey · ${name}`, (m) => say(() => m.agentKey[name])]),
    ...[1, 3, 7, 8, 0, "3", "x", 2.5, null].map((value) => [`agentKey · agentDays ${json(value)}`, (m) => say(() => m.agentKey.agentDays(value))]),
    ...[`Ryntra valid_until ${NONCE}`, "Ryntra valid_until 1", "RXN valid_until 1791000000000", "Ryntra", 7].map((value) => [`agentKey · agentNameUntil ${json(value)}`, (m) => say(() => m.agentKey.agentNameUntil(value))]),
  ];
}

function marketCases() {
  const constants = ["RYNTRA_PERP_FEE_TENTHS_BPS", "RYNTRA_PERP_MAX_FEE_RATE", "HYPERLIQUID_PERP_BUILDER_CAP_TENTHS_BPS", "HYPERLIQUID_BASE_TAKER_RATE", "MIN_ORDER_USD", "MARKET_SLIPPAGE", "MARKET_CLOSE_SLIPPAGE", "DEFAULT_LEVERAGE", "CONFIRM_ABOVE_LEVERAGE"];
  const cases = constants.map((name) => [`market · ${name}`, (m) => say(() => m.market[name])]);
  for (const tenths of [0, 1, 20, 49, 50, 51, 100, -1, 2.5]) cases.push([`market · builderFee ${tenths}`, (m) => say(() => m.market.builderFee(tenths))]);
  const prices = [83_071.6, 2_865.64, 1.23456789, 0.012345678, 0.000123456, 123_456.789, 99_999.5, 7, 0.1, 1e-7];
  for (const price of prices) {
    for (const sz of [0, 1, 2, 4, 5, 6]) {
      cases.push([`market · wirePrice ${price} sz ${sz}`, (m) => say(() => m.market.wirePrice(price, sz))]);
      cases.push([`market · wireSize ${price} sz ${sz}`, (m) => say(() => m.market.wireSize(price, sz))]);
      cases.push([`market · marketLimitPrice buy ${price} sz ${sz}`, (m) => say(() => m.market.marketLimitPrice(price, true, sz))]);
      cases.push([`market · marketLimitPrice close sell ${price} sz ${sz}`, (m) => say(() => m.market.marketLimitPrice(price, false, sz, m.market.MARKET_CLOSE_SLIPPAGE))]);
    }
  }
  for (const [coin, max] of [["BTC", 40], ["ETH", 25], ["SOL", 20], ["xyz:TSLA", 10], ["DOGE", 3], ["para:US10Y", 50]]) {
    cases.push([`market · leverage ${coin} ${max}`, (m) => say(() => { const ceiling = m.market.leverageCeiling(coin, max); return { ceiling, default: m.market.defaultLeverage(ceiling), steps: m.market.leverageSteps(ceiling), consent: m.market.needsLiquidationConsent(ceiling) }; })]);
  }
  const tiers = [{ lowerBound: 0, maxLeverage: 40 }, { lowerBound: 150_000_000, maxLeverage: 20 }];
  for (const [i, input] of [
    { coin: "BTC", side: "long", margin: 100, leverage: 2, mid: 62_000.5, szDecimals: 5, marketMax: 40, tiers, takerRate: null, builderTenthsBps: 20, available: 1_000 },
    { coin: "xyz:TSLA", side: "short", margin: 50, leverage: 10, mid: 251.37, szDecimals: 3, marketMax: 10, tiers: null, takerRate: 0.0009, builderTenthsBps: 0, available: 40 },
    { coin: "ETH", side: "long", margin: 3, leverage: 3, mid: 2_865.6, szDecimals: 4, marketMax: 25, builderTenthsBps: 20 },
    { coin: "ETH", side: "long", margin: 100, leverage: 30, mid: 2_865.6, szDecimals: 4, marketMax: 25, builderTenthsBps: 20 },
    { coin: "BTC", side: "long", margin: 100, leverage: 2, mid: 0, szDecimals: 5, marketMax: 40, builderTenthsBps: 20 },
    { coin: "BTC", side: "long", margin: 100, leverage: 2, mid: 62_000, szDecimals: 5, marketMax: 40, builderTenthsBps: 60 },
  ].entries()) {
    cases.push([`market · buildTicket ${i}`, (m) => say(() => m.market.buildTicket(input))]);
  }
  cases.push(
    ["market · isolated liquidation long", (m) => say(() => m.market.isolatedLiquidationPrice({ side: "long", entry: 62_000, size: 0.01, margin: 31, maxLeverage: 40 }))],
    ["market · isolated liquidation short", (m) => say(() => m.market.isolatedLiquidationPrice({ side: "short", entry: 251.37, size: 2, margin: 50, maxLeverage: 10 }))],
    ["market · cross liquidation", (m) => say(() => m.market.crossLiquidationPrice({ side: "long", entry: 62_000, size: 0.01, accountValue: 500, otherMaintenance: 12, maxLeverage: 40 }))],
    ["market · minimumMargin", (m) => say(() => [m.market.minimumMargin(2, 62_000, 5), m.market.minimumMargin(10, 251.37, 3), m.market.minimumMargin(1, 0.0123, 0)])],
    ["market · maxLeverageAt", (m) => say(() => [m.market.maxLeverageAt(1e9, 40, tiers), m.market.maxLeverageAt(1, 40, tiers), m.market.maxLeverageAt(1, 40, null)])],
    ["market · orderRefusal", (m) => say(() => ["Builder fee has not been approved", "Order must have minimum value of $10", "Insufficient margin to place order.", "Order could not immediately match", "Leverage too high", "User or API Wallet 0x… does not exist.", "?"].map((text) => m.market.orderRefusal(text)))],
    ["market · readOrderOutcome", (m) => say(() => [{ status: "ok", response: { data: { statuses: [{ filled: { totalSz: "0.001", avgPx: "62001", oid: 7 } }] } } }, { status: "err", response: "Insufficient margin" }, { status: "ok", response: { data: { statuses: [{ error: "Builder fee" }] } } }, null].map((body) => m.market.readOrderOutcome(body)))],
  );
  return cases;
}

function ticketCases() {
  const cases = [["ticket · RYNTRA_FEE_TENTHS", (m) => say(() => m.ticket.RYNTRA_FEE_TENTHS)], ["ticket · TRIGGER_SLIPPAGE", (m) => say(() => m.ticket.TRIGGER_SLIPPAGE)], ["ticket · HYPERLIQUID_BASE_MAKER_RATE", (m) => say(() => m.ticket.HYPERLIQUID_BASE_MAKER_RATE)]];
  /* The fee each order carries: 2 bps, and 0 on post-only (Alo) and on a trailing stop. */
  for (const type of ["market", "limit", "stop", "trailing"]) for (const tif of ["Gtc", "Ioc", "Alo"]) cases.push([`ticket · ryntraTenthsFor ${type} ${tif}`, (m) => say(() => m.ticket.ryntraTenthsFor(type, tif))]);
  /* The fee change, RXN only: on a HIP-3 market in growth mode 0.5 bps, post-only and a trailing stop still 0. The original
     knows no growth mode — it takes no third argument and has no growth rate. */
  cases.push(["ticket · RYNTRA_GROWTH_TENTHS", (m) => say(() => m.ticket.RYNTRA_GROWTH_TENTHS)]);
  for (const type of ["market", "limit", "stop", "trailing"]) for (const tif of ["Gtc", "Ioc", "Alo"]) cases.push([`ticket · ryntraTenthsFor ${type} ${tif} growth`, (m) => say(() => m.ticket.ryntraTenthsFor(type, tif, true))]);
  const base = { coin: "BTC", side: "long", type: "market", tif: "Gtc", stopMarket: true, sizeMode: "margin", amount: 100, limitPrice: null, triggerPrice: null, trailPercent: null, tp: null, sl: null, reduceOnly: false, leverage: 2, marginMode: "isolated", mid: 62_000.5, szDecimals: 5, marketMax: 40, tiers: null, takerRate: null, makerRate: null, ryntraTenths: 20, available: 1_000, cross: null, holding: null };
  const inputs = [
    base,
    { ...base, type: "limit", tif: "Alo", limitPrice: 61_500, ryntraTenths: 0 },
    { ...base, type: "limit", tif: "Alo", limitPrice: 62_500, ryntraTenths: 0 },
    { ...base, type: "limit", tif: "Gtc", limitPrice: 61_500, tp: 70_000, sl: 56_000 },
    { ...base, type: "stop", triggerPrice: 63_000, side: "long" },
    { ...base, type: "stop", stopMarket: false, triggerPrice: 60_000, limitPrice: 59_900, side: "short" },
    { ...base, sizeMode: "risk", amount: 20, sl: 60_000 },
    { ...base, sizeMode: "size", amount: 0.01, marginMode: "cross", cross: { accountValue: 500, maintenance: 12 } },
    { ...base, coin: "xyz:TSLA", mid: 251.37, szDecimals: 3, marketMax: 10, leverage: 5, takerRate: 0.0009, makerRate: 0.0003 },
    { ...base, reduceOnly: true, side: "short", holding: { size: 0.01, entry: 61_000, margin: 305, marginMode: "isolated", leverage: 2 } },
    { ...base, type: "trailing", trailPercent: 1.5, reduceOnly: true, side: "short", holding: { size: 0.01, entry: 61_000, margin: 305, marginMode: "isolated", leverage: 2 }, ryntraTenths: 0 },
    { ...base, coin: "xyz:TSLA", mid: 251.37, szDecimals: 3, marketMax: 10, leverage: 5, takerRate: 0.00009, makerRate: 0.00003, ryntraTenths: 5, tp: 270, sl: 240 },
  ];
  const market = (input) => ({ asset: input.coin === "xyz:TSLA" ? HIP3_XYZ_0 + 7 : 0, coin: input.coin, szDecimals: input.szDecimals });
  for (const [i, input] of inputs.entries()) {
    cases.push([`ticket · buildOrderTicket ${i}`, (m) => say(() => m.ticket.buildOrderTicket(input))]);
    cases.push([`ticket · ticketOrders ${i}`, (m) => say(() => m.ticket.ticketOrders(input, m.ticket.buildOrderTicket(input), market(input), input.mid))]);
  }
  cases.push(
    ["ticket · triggerLimit", (m) => say(() => [m.ticket.triggerLimit(70_000, false, 5), m.ticket.triggerLimit(56_000, true, 5), m.ticket.triggerLimit(0.012345, true, 0)])],
    ["ticket · positionTpslOrders", (m) => say(() => m.ticket.positionTpslOrders({ asset: HIP3_XYZ_0, coin: "xyz:XYZ100", szDecimals: 4 }, -0.5, 24_000, 26_500))],
    ["ticket · reverseOrder", (m) => say(() => m.ticket.reverseOrder({ asset: 0, coin: "BTC", szDecimals: 5 }, 0.01, 62_000.5))],
    ["ticket · trailingPercent", (m) => say(() => [1.5, 0.004, 2.345, 0, -1].map((value) => m.ticket.trailingPercent(value)))],
    ...["limit", "stopMarket", "stopLimit", "takeProfitMarket", "trailing"].map((type) => [
      `ticket · movedOrder ${type}`,
      (m) => say(() => m.ticket.movedOrder({ side: "sell", type, limitPrice: 69_000, triggerPrice: type === "limit" ? null : 70_000, size: 0.01, reduceOnly: type !== "limit", tif: type === "limit" ? "Gtc" : null }, { asset: 0, coin: "BTC", szDecimals: 5 }, 71_000)),
    ]),
  );
  return cases;
}

const order = (over = {}) => ({ asset: 0, coin: "BTC", szDecimals: 5, isBuy: true, price: "62000", size: "0.001", reduceOnly: false, kind: { limit: { tif: "Gtc" } }, ...over });
const tp = order({ isBuy: false, price: "63000", reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "70000", tpsl: "tp" } } });
const sl = order({ isBuy: false, price: "50400", reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "56000", tpsl: "sl" } } });

const SPECS = [
  ["place market + builder 2 bps", { kind: "place", orders: [order({ kind: { limit: { tif: "Ioc" } }, price: "63240" })], grouping: "na", builder: { address: BUILDER, tenthsBps: 20 } }],
  ["place Alo + builder 0", { kind: "place", orders: [order({ kind: { limit: { tif: "Alo" } } })], grouping: "na", builder: { address: BUILDER, tenthsBps: 0 } }],
  ["place bracket normalTpsl", { kind: "place", orders: [order(), tp, sl], grouping: "normalTpsl", builder: { address: BUILDER, tenthsBps: 20 } }],
  ["place positionTpsl", { kind: "place", orders: [tp, sl], grouping: "positionTpsl", builder: null }],
  ["place HIP-3 xyz", { kind: "place", orders: [order({ asset: HIP3_XYZ_0 + 7, coin: "xyz:TSLA", szDecimals: 3, price: "251.37", size: "0.2" })], grouping: "na", builder: { address: BUILDER, tenthsBps: 20 } }],
  ["place HIP-3 growth + builder 0.5 bps", { kind: "place", orders: [order({ asset: HIP3_XYZ_0 + 7, coin: "xyz:TSLA", szDecimals: 3, price: "256.39", size: "0.2", kind: { limit: { tif: "Ioc" } } })], grouping: "na", builder: { address: BUILDER, tenthsBps: 5 } }],
  ["place under $10", { kind: "place", orders: [order({ size: "0.0001" })], grouping: "na", builder: null }],
  ["place bad tick", { kind: "place", orders: [order({ price: "62000.55" })], grouping: "na", builder: null }],
  ["place bad lot", { kind: "place", orders: [order({ size: "0.0000001" })], grouping: "na", builder: null }],
  ["place empty", { kind: "place", orders: [], grouping: "na", builder: null }],
  ["modify trigger exit (always place)", { kind: "modify", target: CLOID, order: tp, keepCloid: CLOID }],
  ["modify limit", { kind: "modify", target: 77_738_308, order: order({ kind: { limit: { tif: "Alo" } } }), keepCloid: null }],
  ["batchModify exits", { kind: "batchModify", modifies: [{ target: 1, order: tp, keepCloid: null }, { target: CLOID, order: sl, keepCloid: CLOID }] }],
  ["batchModify mixed", { kind: "batchModify", modifies: [{ target: 1, order: tp, keepCloid: null }, { target: 2, order: order(), keepCloid: null }] }],
  ["cancel by cloid", { kind: "cancel", by: "cloid", cancels: [{ asset: 0, coin: "BTC", cloid: CLOID }] }],
  ["cancel by oid", { kind: "cancel", by: "oid", cancels: [{ asset: HIP3_XYZ_0, coin: "xyz:XYZ100", oid: 5 }] }],
  ["leverage", { kind: "leverage", asset: HIP3_IO_11, coin: "io:ANTH", isCross: false, leverage: 3 }],
  ["leverage refuses 0", { kind: "leverage", asset: 0, coin: "BTC", isCross: true, leverage: 0 }],
  ["trailing", { kind: "trailing", asset: 0, coin: "BTC", szDecimals: 5, isBuy: false, size: "0.001", reduceOnly: true, retracementPct: "1.5", activationPx: null }],
  ["margin +5", { kind: "margin", asset: 0, coin: "BTC", usd: 5 }],
  ["margin -2.5", { kind: "margin", asset: HIP3_XYZ_0, coin: "xyz:TSLA", usd: -2.5 }],
];

function intentCases() {
  const fixedRandom = (bytes) => {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = (i * 37 + 11) & 0xff;
    return bytes;
  };
  const cases = [
    ["newOperationId", (m) => say(() => m.intent.newOperationId(fixedRandom))],
    ["legCloid", (m) => say(() => [0, 1, 2, 255].map((leg) => m.intent.legCloid(CLOID, leg)))],
    ["legCloid refuses", (m) => say(() => m.intent.legCloid("0x0123456789abcdef0123456789abcd01", 1))],
    ["operationOf", (m) => say(() => [m.intent.operationOf("0x0123456789ABCDEF0123456789ABCD02"), m.intent.operationOf("nope")])],
    ["VENUES · INTENT_STATES", (m) => say(() => [m.intent.VENUES, m.intent.INTENT_STATES, m.intent.EXPIRY_MS, m.intent.CLOCK_WINDOW_MS, m.intent.IN_FLIGHT_MS, m.intent.MAX_PRICE_AGE_MS, m.intent.TRAILING_MAX_PCT, m.intent.DEFAULT_GUARD])],
    ["validTick", (m) => say(() => ["62000", "62000.5", "2865.65", "0.012345", "0.0123456", "1.23456", "01", "1.", "-1"].flatMap((p) => [0, 4, 5].map((sz) => m.intent.validTick(p, sz))))],
    ["validLot", (m) => say(() => ["0.001", "0.00001", "0.000001", "12", "0", "1e3"].flatMap((s) => [0, 3, 5].map((sz) => m.intent.validLot(s, sz))))],
  ];
  for (const [name, spec] of SPECS) {
    const intent = { id: CLOID, spec };
    cases.push(
      [`${name} · action`, (m) => say(() => m.intent.intentAction(intent))],
      [`${name} · packed`, (m) => say(() => m.msgpack.packb(m.intent.intentAction(intent)))],
      [`${name} · hash expires`, (m) => say(() => m.signing.actionHash(m.intent.intentAction(intent), NONCE, null, EXPIRES))],
      [`${name} · cloids · cost · way out`, (m) => say(() => [m.intent.intentCloids(intent), m.intent.actionCost(spec), m.intent.isWayOut(spec)])],
      [`${name} · preflight bare`, (m) => say(() => m.intent.preflight(spec, { now: NONCE }))],
      [
        `${name} · preflight full`,
        (m) =>
          say(() =>
            m.intent.preflight(spec, {
              now: NONCE,
              priceAgeMs: 2_500,
              midOf: () => 62_000,
              required: 120,
              available: 100,
              liquidationPrice: 62_500,
              budget: { left: 0 },
              lastActionAt: NONCE - 1_000,
              builderApproved: 10,
              guard: { maxOpensPerMinute: 1, maxNotionalPerMarket: 50, maxNotionalTotal: 60 },
              recentOpens: [NONCE - 5_000],
              exposure: { signed: () => 40, resting: () => 5, total: () => 30 },
            }),
          ),
      ],
    );
  }
  for (const [i, body] of [
    { status: "ok", response: { type: "order", data: { statuses: [{ resting: { oid: 5, cloid: CLOID } }, "waitingForFill", { filled: { oid: 6, totalSz: "0.001", avgPx: "62001", cloid: CLOID.toUpperCase().replace("0X", "0x") } }] } } },
    { status: "ok", response: { type: "order", data: { statuses: [{ error: "Order has invalid price." }] } } },
    { status: "ok", response: { type: "order", data: { statuses: [{ error: "Action expired" }] } } },
    { status: "err", response: "User or API Wallet 0x0 does not exist." },
    { status: "err", response: "Action expired at 1791000015000" },
    { status: "ok", response: { type: "trailingStop", data: { oid: 99 } } },
    { status: "ok", response: { type: "default" } },
    null,
  ].entries()) {
    cases.push([`readAnswer ${i}`, (m) => say(() => m.intent.readAnswer(body))]);
  }

  /* The whole path of one intent through the engine: what is signed (with its expiry) and what goes to /exchange. */
  for (const [name, spec] of SPECS.filter(([label]) => !/under|bad|empty|refuses/.test(label))) {
    cases.push([
      `engine run · ${name}`,
      (m) =>
        say(async () => {
          let now = NONCE;
          const log = [];
          const engine = new m.intent.IntentEngine({
            user: AGENT,
            sign: async (action, expiresAfter) => {
              const signature = await m.signing.signAgentAction(KEY_TWO, action, now, "Mainnet", expiresAfter);
              log.push({ signed: action, expiresAfter, nonce: now });
              return { nonce: now, signature };
            },
            post: async (body) => {
              log.push({ posted: body });
              return { status: "ok", response: { type: "order", data: { statuses: [{ resting: { oid: 5, cloid: CLOID } }] } } };
            },
            info: async () => [],
            now: () => now,
            sleep: async (ms) => {
              now += ms;
            },
          });
          engine.observeVenueTime(NONCE + 250, NONCE);
          const states = [];
          const intent = await engine.run(spec, { midOf: () => 62_000, builderApproved: 50 }, (step) => states.push(step.state), CLOID);
          return { log, states, intent };
        }),
    ]);
  }
  return cases.map(([name, run]) => [`intent · ${name}`, run]);
}

/** Every case, by name, in a fixed order. */
export function allCases() {
  const cases = [...msgpackCases(), ...actionCases(), ...signingCases(), ...agentKeyCases(), ...marketCases(), ...ticketCases(), ...intentCases()];
  const seen = new Set();
  for (const [name] of cases) {
    if (seen.has(name)) throw new Error(`A parity case is named twice: ${name}`);
    seen.add(name);
  }
  return cases;
}

/** The answers of one engine to every case. */
export async function outputs(modules) {
  const out = {};
  for (const [name, run] of allCases()) out[name] = await run(modules);
  return out;
}

/** The module a case is about — the first word of its name. */
export function groupOf(name) {
  return name.split(" · ")[0];
}
