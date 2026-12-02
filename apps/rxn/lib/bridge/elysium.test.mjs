import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decodeFunctionData, decodeFunctionResult, parseAbi } from "viem";

import { routeCost } from "../../engine/route-cost.ts";
import { format, argumentsOf } from "../../i18n/icu.ts";
import { chainsOf, FEATURED, isPublicNode, nodeOf, publicChain, SETTLER_NODES, tokensOf } from "./chains.ts";
import { askOf, checkQuote, emptyContext, EVM_DEPOSITORY, MAX_IMPACT_PCT, NEEDS_CHAIN, priceRefusal, quoteRequest, RELAY_PROXIES, RELAY_ROUTERS, ZEROEX_ALLOWANCE_HOLDER, ZEROEX_DEPLOYER } from "./check.ts";
import { ERROR_VALUES, quoteErrorOf } from "./client.ts";
import { CANONICAL_EXIT_DAYS, CHALLENGE_DAYS, costRefusal, ELYSIUM, ELYSIUM_EXIT_WARN_PCT, ELYSIUM_UNIT_ASSETS, ELYSIUM_FLAG, ELYSIUM_GAS, ELYSIUM_MAX_LOSS_PCT, ELYSIUM_USDC, ELYSIUM_WHYPE, elysiumAsset, elysiumOn, gasNote, gasProblem, touchesElysium } from "./elysium.ts";
import { feeConfig } from "./fees.ts";
import { ARB_USDC, ARBITRUM, askBody, BASE, BASE_SETTLER, BASE_USDC, EL, HYPEREVM, listWith, moved, priced, Q, RECORDED, RELAY, ROUTES, SETTLER, USDC_E } from "./fixtures/elysium-routes.mjs";
import { registryAsk, settlersFromRegistry, TAKER_SUBMITTED } from "./registry.ts";
import { docFacts, flagsOf } from "../docs/facts.ts";
import { FEATURES } from "../docs/features.ts";

/*
 * Elysium (chain 99901) in the bridge. NOT recorded on Elysium: neither Relay, 0x's docs and API, Kinetiq's
 * docs nor a node of Elysium was reached when this was written. What is checked here is RXN's own reading of Relay's
 * answers for 99901, on Relay's live 4.11 answers for Base, Arbitrum, HyperEVM and HyperCore moved onto 99901
 * (`fixtures/elysium-routes.mjs` `moved`), with Relay's /chains entry for HyperEVM re-addressed as Elysium's
 * (`fixtures/relay-elysium.json`, its `note`). 0x's own chain config for Elysium and the chain registry's entry for
 * 99901 were read live (`zeroEx`, `chainRegistry`); Kinetiq's own addresses through a web search of its site
 * (`kinetiq`). Before `RXN_BRIDGE_ELYSIUM=on`, live quotes from Relay go through the same check.
 */

const clone = (v) => JSON.parse(JSON.stringify(v));

const E = ELYSIUM;
const ON = chainsOf(listWith(EL.chain), { elysium: true });
const OFF = chainsOf(listWith(EL.chain));
const NO_FEE = feeConfig({});
const FEE_TO = "0x2222222222222222222222222222222222222222";
/** Production's rates: 20 bps a swap, 10 a bridge, a deposit into Hyperliquid none. */
const RATES = feeConfig({ RXN_BRIDGE_SWAP_BPS: "20", RXN_BRIDGE_BRIDGE_BPS: "10", RXN_BRIDGE_FEE_RECIPIENT: FEE_TO });

const ATTACKER = "0x9999999999999999999999999999999999999999";

/** The person's ask for a quote, through RXN's own check of an ask, on a list with Elysium served (or not). */
const askOn = (q, fees = NO_FEE, chains = ON) => askOf(askBody(q), chains, fees);

/** What 0x's registry on each chain names: the 4.11 reads, and on Elysium the Settler now and the one before. */
const REGISTRY = [...Object.entries(RECORDED).filter(([k]) => k !== "note").flatMap(([chain, list]) => list.map((a) => `${chain}:${a}`)), `${E}:${SETTLER.now}`, `${E}:${SETTLER.before}`];
const checkOn = (q, fees = NO_FEE, settlers = REGISTRY) => checkQuote(askOn(q, fees), q.response, emptyContext(settlers));

const SWAP = ROUTES["HYPE → USDC on Elysium (0x)"].q;

/* ------------------------------------------------------------------ flag -- */

test("Elysium is served only on the deployment's word: off, chain 99901 is not shown, asked or quoted, whatever Relay lists", () => {
  for (const v of [undefined, "", "off", "no", "0", "yes", "onn"]) assert.equal(elysiumOn({ [ELYSIUM_FLAG]: v }), false, String(v));
  for (const v of ["on", " ON ", "true", "1"]) assert.equal(elysiumOn({ [ELYSIUM_FLAG]: v }), true, v);
  assert.equal(ELYSIUM_FLAG, "RXN_BRIDGE_ELYSIUM");
  assert.equal(elysiumOn({}), false, "unset is off");

  assert.equal(OFF.find((c) => c.id === E), undefined, "Relay lists it; RXN does not serve it");
  assert.equal(OFF.length, chainsOf(RELAY).length, "and nothing else changes");
  const ask = (o) => askOf({ fromChain: E, toChain: 1337, fromCurrency: ELYSIUM_GAS.address, toCurrency: "0x00000000000000000000000000000000", amount: "1000000000000000000", sender: ATTACKER, recipient: ATTACKER, ...o }, OFF, NO_FEE);
  assert.equal(ask(), "Unknown source chain.");
  assert.equal(ask({ fromChain: BASE, fromCurrency: BASE_USDC, toChain: E, toCurrency: ELYSIUM_GAS.address }), "Unknown destination chain.");
  assert.equal(tokensOf([{ chainId: E, address: USDC_E, symbol: "USDC", decimals: 6 }], OFF).length, 0, "its tokens are not listed either");

  const elysium = ON.find((c) => c.id === E);
  assert.ok(elysium, "on, Relay's Elysium is served");
  assert.equal(elysium.name, "Elysium");
  assert.equal(elysium.vm, "evm");
  assert.equal(elysium.from && elysium.to, true, "from and to");
  assert.equal(elysium.rpc, null, "no node is taken from Relay's list");
  assert.equal(tokensOf([{ chainId: E, address: USDC_E, symbol: "USDC", decimals: 6 }], ON).length, 1);
  /* The featured chains stay first, in their order; Elysium joins the rest by its name (the picker is a later step). */
  assert.deepEqual(ON.slice(0, FEATURED.length).map((c) => c.id), [...FEATURED]);
  assert.ok(!FEATURED.includes(E));
  assert.ok(!("rpc" in publicChain(elysium)) && !("assets" in publicChain(elysium)), "the page sees nothing of the server's");
});

/* ------------------------------------------------------------------- gas -- */

test("Elysium's gas is HYPE as the chain has it — 18 decimals at the zero address — never another coin Relay names", () => {
  const elysium = ON.find((c) => c.id === E);
  assert.deepEqual({ symbol: elysium.native.symbol, decimals: elysium.native.decimals, address: elysium.native.address, asset: elysium.native.asset }, { symbol: "HYPE", decimals: 18, address: ELYSIUM_GAS.address, asset: "hype" });
  assert.equal(elysium.decimals[ELYSIUM_GAS.address], 18);
  assert.equal(elysium.assets[ELYSIUM_GAS.address], "hype", "HYPE's asset, as on HyperEVM");
  assert.equal(ON.find((c) => c.id === HYPEREVM).assets[ELYSIUM_GAS.address], "hype");

  /* A list naming another coin, other decimals or another address for its gas drops the chain rather than show it wrong. */
  const as = (edit) => chainsOf(listWith(edit(clone(EL.chain))), { elysium: true }).find((c) => c.id === E);
  assert.equal(as((c) => ({ ...c, currency: { ...c.currency, symbol: "ETH" } })), undefined);
  assert.equal(as((c) => ({ ...c, currency: { ...c.currency, decimals: 8 } })), undefined);
  assert.equal(as((c) => ({ ...c, currency: { ...c.currency, address: ATTACKER } })), undefined);
  assert.equal(as((c) => ({ ...c, vmType: "svm" })), undefined, "an EVM chain or nothing");
  assert.match(gasProblem({ ...EL.chain.currency, decimals: 6 }), /other units/);
  assert.equal(gasProblem(EL.chain.currency), null);
  assert.equal(gasProblem(null) !== null, true);
  /* Whatever id Relay gives HYPE there, it is HYPE's asset: HYPE to HYPE on HyperEVM stays a bridge. */
  const renamed = as((c) => ({ ...c, currency: { ...c.currency, id: "hype-elysium" }, featuredTokens: c.featuredTokens.map((t) => (t.address === ELYSIUM_GAS.address ? { ...t, id: "hype-elysium" } : t)), solverCurrencies: c.solverCurrencies.map((t) => (t.address === ELYSIUM_GAS.address ? { ...t, id: "hype-elysium" } : t)) }));
  assert.equal(renamed.assets[ELYSIUM_GAS.address], "hype");
  assert.equal(renamed.native.asset, "hype");

  /* Nothing keys on a name: Vulcan Forged's chain also called Elysium (1339) is any other EVM chain, flag or not. */
  const vulcan = { ...clone(EL.chain), id: 1339, name: "elysium-vulcan", currency: { id: "lava", symbol: "LAVA", name: "LAVA", address: ELYSIUM_GAS.address, decimals: 18 } };
  for (const elysiumFlag of [false, true]) {
    const list = chainsOf(listWith(vulcan), { elysium: elysiumFlag });
    assert.equal(list.find((c) => c.id === 1339)?.native.symbol, "LAVA", `flag ${elysiumFlag}`);
    assert.equal(list.find((c) => c.id === E), undefined);
  }
});

/* ------------------------------------------------------------------ node -- */

test("Elysium's node is the deployment's alone (RXN_EVM_RPC_99901): none pinned, never Relay's, only on a public name", () => {
  assert.equal(SETTLER_NODES[E], undefined, "no default node for Elysium");
  assert.equal(nodeOf(E, {}), null, "without one its swaps are refused and its balances not shown");
  assert.equal(nodeOf(E, { RXN_EVM_RPC_99901: " https://node.example.org/elysium " }), "https://node.example.org/elysium");
  for (const bad of ["http://node.example.org", "https://10.0.0.1", "https://localhost", "https://node.internal", "https://node.example.org:8545"]) assert.equal(nodeOf(E, { RXN_EVM_RPC_99901: bad }), null, bad);
  assert.equal(nodeOf(BASE, {}), SETTLER_NODES[BASE], "a pinned chain keeps RXN's own node");
  assert.equal(nodeOf(BASE, { RXN_EVM_RPC_8453: "https://base.example.org" }), "https://base.example.org", "the deployment's comes first");
  /* The server reads the registry and the balances through `nodeOf` alone: the chain's own list is never asked. */
  const route = readFileSync(new URL("../../app/api/bridge/route.ts", import.meta.url), "utf8");
  const settlers = route.slice(route.indexOf("async function settlersOf"), route.indexOf("async function solanaAccounts"));
  assert.match(settlers, /nodeOf\(chain\.id, process\.env\)/);
  assert.match(settlers, /settlersFromRegistry\(chain\.id, await rpc\(node, registryAsk\(\)\)\)/);
  assert.doesNotMatch(route, /chain\.rpc\b|SETTLER_NODES\[|RXN_EVM_RPC_\$/, "no node of Relay's list, no second way to a node");
  assert.match(route, /chainsOf\(answer\.body, \{ elysium: elysiumOn\(process\.env\) \}\)/, "the flag is read where the chains are");
});

/* ------------------------------------------------------------------- 0x -- */

test("0x on Elysium: AllowanceHolder and the registry are 0x's own for 99901; the Settler is the registry's, never written here", () => {
  const zx = EL.zeroEx.elysium;
  assert.equal(zx.chainId, E, "0x's chain_config names Elysium 99901");
  assert.equal(zx.hardfork.cancun, true, "a Cancun chain: AllowanceHolder at its Cancun address");
  assert.equal(zx.deployment.allowanceHolder.toLowerCase(), ZEROEX_ALLOWANCE_HOLDER);
  assert.equal(ZEROEX_ALLOWANCE_HOLDER, "0x0000000000001ff3684f28c67538d4d072c22734");
  assert.equal(zx.deployment.deployer.toLowerCase(), ZEROEX_DEPLOYER);

  /* One batch: the Settler now (`ownerOf(2)`) and the one before (`prev(2)`), at 0x's registry. */
  const ask = registryAsk();
  const abi = parseAbi(["function ownerOf(uint256 tokenId) view returns (address)", "function prev(uint128 tokenId) view returns (address)"]);
  assert.deepEqual(ask.map((a) => [a.id, a.method, a.params[0].to, a.params[1]]), [[0, "eth_call", ZEROEX_DEPLOYER, "latest"], [1, "eth_call", ZEROEX_DEPLOYER, "latest"]]);
  assert.deepEqual(ask.map((a) => { const c = decodeFunctionData({ abi, data: a.params[0].data }); return [c.functionName, c.args[0]]; }), [["ownerOf", TAKER_SUBMITTED], ["prev", TAKER_SUBMITTED]]);

  const word = (address) => `0x${"0".repeat(24)}${address.slice(2)}`;
  const answer = (now, before) => [{ jsonrpc: "2.0", id: 1, ...before }, { jsonrpc: "2.0", id: 0, ...now }];
  /* 0x moved Elysium's Settler (0xB276… → 0x8717…): while it keeps both, both are taken, the new one first. */
  assert.deepEqual(settlersFromRegistry(E, answer({ result: word(SETTLER.now) }, { result: word(SETTLER.before) })), [`${E}:${SETTLER.now}`, `${E}:${SETTLER.before}`]);
  assert.deepEqual(settlersFromRegistry(E, answer({ result: word(SETTLER.now) }, { result: word("0x0000000000000000000000000000000000000000") })), [`${E}:${SETTLER.now}`], "once 0x drops the old one");
  /* Paused (`ownerOf` reverts): neither is taken, the one before not alone. Nothing readable — nothing taken. */
  assert.deepEqual(settlersFromRegistry(E, answer({ error: { code: 3, message: "execution reverted" } }, { result: word(SETTLER.before) })), []);
  for (const junk of [null, {}, "0x", [{ id: 0, result: "0x" }], [{ id: 0, result: word(SETTLER.now).slice(0, 40) }], [{ id: 0, result: `0x${"f".repeat(64)}` }]]) assert.deepEqual(settlersFromRegistry(E, junk), [], JSON.stringify(junk));

  /* A swap on Elysium passes through the Settler the registry names now, and through the one before while 0x keeps it. */
  assert.equal(typeof checkOn(SWAP), "object");
  const before = moved("evm-swap-native", { [BASE]: E }, { [BASE_USDC]: USDC_E, [BASE_SETTLER]: SETTLER.before });
  assert.equal(typeof checkOn(before), "object");
  /* Once the registry names it no more, a route into it is a contract RXN does not know: the check stops for the chain. */
  const ctx = emptyContext([`${E}:${SETTLER.now}`]);
  assert.equal(checkQuote(askOn(before), before.response, ctx), NEEDS_CHAIN);
  assert.deepEqual([...ctx.need.settlers], [`${E}:${SETTLER.before}`]);
  /* Nor is a Settler of another chain taken on Elysium: the registry is read per chain. */
  assert.equal(checkQuote(askOn(SWAP), SWAP.response, emptyContext([`${BASE}:${SETTLER.now}`])), NEEDS_CHAIN);
  /* No Settler of Elysium stands in RXN's code. */
  for (const file of ["check.ts", "chains.ts", "elysium.ts", "registry.ts", "fees.ts", "../../app/api/bridge/route.ts"]) {
    assert.doesNotMatch(readFileSync(new URL(`./${file}`, import.meta.url), "utf8"), /0x8717|0xb276/i, file);
  }
});

/* ---------------------------------------------------------------- routes -- */

test("Elysium's routes — HYPE and USDC to Hyperliquid, HyperEVM and other chains, and back — each checked step by step", () => {
  for (const [name, route] of Object.entries(ROUTES)) {
    const q = checkOn(route.q);
    assert.equal(typeof q, "object", `${name}: ${q}`);
    assert.equal(q.kind, route.kind, name);
    assert.equal(q.steps.map((s) => `${s.kind}:${s.role ?? s.id}`).join(","), route.shape, name);
    assert.ok(BigInt(q.to.min) <= BigInt(q.to.units), name);
    const r = route.q.request;
    assert.ok(r.originChainId === E || r.destinationChainId === E, name);
    /* From Elysium every transaction is signed on 99901, to Relay's own contracts or the input token's approval. */
    for (const step of q.steps.filter((s) => s.kind === "evm-tx")) {
      assert.equal(step.tx.chainId, r.originChainId, name);
      assert.ok([EVM_DEPOSITORY, ...RELAY_ROUTERS, ...RELAY_PROXIES].includes(step.tx.to) || (step.role === "approve" && step.tx.to === askOn(route.q).from.currency), `${name}: ${step.tx.to}`);
    }
  }
});

test("out of Elysium the route is Relay's: a step into any other contract — its own bridge among them — is refused", () => {
  /* Elysium's own bridge holds a withdrawal for a week — longer than the challenge period alone — and RXN signs Relay's route alone. */
  assert.equal(CANONICAL_EXIT_DAYS, 7);
  assert.equal(CHALLENGE_DAYS, 5.5);
  assert.ok(CANONICAL_EXIT_DAYS >= CHALLENGE_DAYS, "the longer is said");
  for (const name of ["HYPE Elysium → HYPE HyperEVM", "USDC Elysium → USDC Arbitrum", "HYPE Elysium → Hyperliquid"]) {
    const q = clone(ROUTES[name].q);
    const step = q.response.steps.find((s) => s.id === "deposit").items[0].data;
    step.to = ATTACKER;
    assert.match(checkOn(q), /somewhere RXN does not send|approval is for another contract/, name);
  }
  /* A deposit for someone else, or another amount, is refused on Elysium as on every chain. */
  const other = clone(ROUTES["HYPE Elysium → Hyperliquid"].q);
  other.response.steps[0].items[0].data.value = String(BigInt(other.request.amount) + 1n);
  assert.match(checkOn(other), /not the person’s/);
  /* A transaction Relay writes for another chain than Elysium is not the one asked for. */
  const elsewhere = clone(ROUTES["HYPE Elysium → Hyperliquid"].q);
  elsewhere.response.steps[0].items[0].data.chainId = HYPEREVM;
  assert.match(checkOn(elsewhere), /not the one asked for/);
  /* The swap's output to someone else: 0x pays the router, the router sweeps to the person alone. */
  const payee = clone(SWAP);
  payee.response.details.recipient = ATTACKER;
  assert.match(checkOn(payee), /someone else/);
});

/* ------------------------------------------------------------------ fees -- */

test("RXN's fees on Elysium stay the bridge's: into Hyperliquid 0, the same asset elsewhere the bridge rate, a swap the swap rate", () => {
  for (const [name, route] of Object.entries(ROUTES)) {
    const ask = askOn(route.q, RATES);
    assert.equal(ask.kind, route.kind, name);
    assert.equal(ask.bps, route.bps, name);
    const request = quoteRequest(ask, RATES);
    if (route.bps === 0) assert.ok(!("appFees" in request), `${name}: no fee`);
    else assert.deepEqual(request.appFees, [{ recipient: FEE_TO, fee: String(route.bps) }], name);
    /* A swap from Elysium is asked of 0x alone, the one venue RXN reads. */
    if (route.q.request.originChainId === E) assert.deepEqual(request.includedOriginSwapSources, ["0x"], name);
  }
  /* Without a recipient every rate is 0, on Elysium too. */
  for (const route of Object.values(ROUTES)) assert.equal(askOn(route.q, feeConfig({ RXN_BRIDGE_SWAP_BPS: "20", RXN_BRIDGE_BRIDGE_BPS: "10" })).bps, 0);
  /* Relay's quote carrying a fee RXN did not ask for is refused, as anywhere. */
  const deposit = clone(ROUTES["HYPE Elysium → Hyperliquid"].q);
  deposit.response.fees.app = { ...deposit.response.fees.app, amount: "1000", currency: deposit.response.details.currencyIn.currency };
  assert.match(checkOn(deposit, RATES), /did not ask/);
});

/* ------------------------------------------------------------------ docs -- */

test("the docs carry Elysium's state: its own feature, behind its own switch, building until it is on", () => {
  const feature = FEATURES.find((f) => f.id === "bridge-elysium");
  assert.ok(feature, "a feature of the registry");
  assert.deepEqual({ chapter: feature.chapter, anchor: feature.anchor, state: feature.state, flag: feature.flag }, { chapter: "account", anchor: "elysium", state: "building", flag: { name: "bridgeElysium", on: "live" } });
  assert.ok(feature.tasks.includes("RXN-143"));
  /* The docs read the flag and every figure from the bridge's own module — never a copy of them. */
  const factsSource = readFileSync(new URL("../docs/facts.ts", import.meta.url), "utf8");
  assert.match(factsSource, /import \{ CANONICAL_EXIT_DAYS, ELYSIUM_EXIT_WARN_PCT, ELYSIUM_MAX_LOSS_PCT, elysiumOn \} from '\.\.\/bridge\/elysium\.ts';/);
  assert.doesNotMatch(factsSource, /RXN_BRIDGE_ELYSIUM\?|= 7\b|= 5\.5|elysiumIn\b/, "no second reading of the flag, no second figure of days");
  const said = docFacts("en", {}).values;
  assert.equal(said.elysiumExitDays, String(CANONICAL_EXIT_DAYS));
  assert.equal(said.elysiumMaxLoss, `${ELYSIUM_MAX_LOSS_PCT}%`);
  assert.equal(said.elysiumExitWarn, `${ELYSIUM_EXIT_WARN_PCT}%`);
  /* No figure for the fast way out anywhere in the docs: each quote says its own — the same words as the reads'. */
  assert.equal(said.elysiumExitCost, undefined);
  for (const locale of ["en", "es", "fr", "id", "ja", "ko", "pt", "ru", "tr", "uk", "vi", "zh"]) {
    const text = readFileSync(new URL(`../docs/content/${locale}.ts`, import.meta.url), "utf8");
    assert.doesNotMatch(text, /elysiumExitCost|8–9|8-9/, `${locale}: no fixed price of leaving`);
    assert.match(text, /\{elysiumExitWarn\}/, `${locale}: the yellow line said`);
  }
  /* Behind the bridge: Elysium is on only where rxn.gg/bridge is, and never without its own flag. */
  assert.equal(flagsOf({ [ELYSIUM_FLAG]: "on" }).bridgeElysium, flagsOf({}).bridge);
  assert.equal(flagsOf({}).bridgeElysium, false);
});

/* ----------------------------------------------------------------- price -- */

const LOCALES = ["en", "es", "fr", "id", "ja", "ko", "pt", "ru", "tr", "uk", "vi", "zh"];
const wordsOf = async (locale) => (await import(`../../i18n/messages/${locale}/bridge.ts`)).default;
const near = (a, b) => Math.abs(a - b) < 1e-3;

test("Elysium's price limit is one constant: a route out of it or into it that costs the person more is not signed, and says why", () => {
  assert.equal(ELYSIUM_MAX_LOSS_PCT, 10);
  assert.ok(ELYSIUM_MAX_LOSS_PCT < MAX_IMPACT_PCT, "far below what every other chain's routes are held to");
  assert.ok(ELYSIUM_EXIT_WARN_PCT < ELYSIUM_MAX_LOSS_PCT, "yellow long before refused: the price is in front of the person first");
  /* Written once: the check, the page's refusal and the docs read it from `elysium.ts` (the live check holds the same, by its own test). */
  for (const file of ["check.ts", "chains.ts", "client.ts", "fees.ts", "registry.ts", "../../app/api/bridge/route.ts", "../docs/facts.ts", "../../components/trading/Bridge.tsx"]) {
    const at = new URL(`./${file}`, import.meta.url);
    assert.doesNotMatch(readFileSync(at, "utf8"), /MAX_LOSS_PCT\s*=|LOSS_LIMIT\s*=\s*\d/, `${file}: no second limit`);
  }
  assert.equal((readFileSync(new URL("./elysium.ts", import.meta.url), "utf8").match(/ELYSIUM_MAX_LOSS_PCT = /g) ?? []).length, 1);

  for (const [name, route] of Object.entries(ROUTES)) {
    assert.equal(touchesElysium(route.q.request.originChainId, route.q.request.destinationChainId), true, name);
    /* Within the limit — nothing lost, the usual 8–9 %, a hair under 10 — the route is offered, its cost on the quote. */
    for (const loss of [0, 5, 8.3, 9.9]) {
      const q = checkOn(priced(route.q, loss));
      assert.equal(typeof q, "object", `${name} at ${loss}%: ${q}`);
      assert.ok(near(q.cost.lossPct, loss), `${name}: ${q.cost.lossPct}`);
    }
    /* Over it — a hair, the bridge's old 29 %, more — it is refused: one sentence, the cost, the limit, the way left. */
    for (const loss of [10.1, 12.4, 29, 31, 60]) {
      const refused = checkOn(priced(route.q, loss));
      assert.equal(typeof refused, "string", `${name} at ${loss}%`);
      assert.match(refused, new RegExp(`^This route would cost about ${loss.toFixed(1).replace(".", "\\.")}% \\(\\$[\\d,]+\\.\\d\\d\\), above RXN’s 10% limit for Elysium: try another amount, or use Elysium’s own bridge, which takes about 7 days\\.$`), `${name}: ${refused}`);
      assert.ok(!/[.!?]\s+\p{Lu}/u.test(refused), `${name}: one sentence`);
    }
  }
  /* The worse of the two counts: Relay's own word for the route's loss, where it says more than its two amounts do. */
  const hidden = priced(ROUTES["HYPE Elysium → HYPE HyperEVM"].q, 3);
  hidden.response.details.totalImpact.percent = "-15.00";
  assert.match(checkOn(hidden), /would cost about 15\.0% /);
  /* A gain is no cost: more out than in passes. */
  assert.equal(checkOn(priced(ROUTES["USDC Base → HYPE Elysium"].q, -2)).cost.lossPct, 0);
});

test("a route of Elysium Relay did not price is not signed either: a price RXN cannot show is not one the person agreed to", () => {
  for (const [name, route] of Object.entries(ROUTES)) {
    for (const side of ["currencyIn", "currencyOut"]) {
      const q = clone(route.q);
      delete q.response.details[side].amountUsd;
      assert.match(checkOn(q), /^Relay gave no price for this Elysium route, so RXN does not offer it: try another amount, or use Elysium’s own bridge, which takes about 7 days\.$/, `${name} ${side}`);
    }
    const zero = clone(route.q);
    zero.response.details.currencyIn.amountUsd = "0";
    assert.match(checkOn(zero), /gave no price/, `${name}: an input worth nothing is not priced`);
  }
  assert.deepEqual(costRefusal(null), { code: "elysiumUnpriced", values: { days: "7" }, detail: checkOn((() => { const q = clone(SWAP); delete q.response.details.currencyOut.amountUsd; return q; })()) });
  assert.equal(costRefusal(routeCost(100, 93)), null);
  assert.equal(costRefusal(routeCost(100, 90)), null, "exactly the limit is within it");
  assert.deepEqual(costRefusal(routeCost(200, 175.2)).values, { pct: "12.4", usd: "$24.80", limit: "10", days: "7" });
  assert.equal(costRefusal(routeCost(100, 89.99)).values.pct, "10.1", "a hair over the limit never reads as the limit");
});

test("every other chain's routes are as they were: the bridge's own 30 %, no word about gas, an unpriced route still offered", () => {
  assert.equal(MAX_IMPACT_PCT, 30);
  const plain = chainsOf(RELAY);
  let held = 0;
  for (const [name, q] of Object.entries(Q)) {
    const ask = askOf(askBody(q), plain, NO_FEE);
    if (typeof ask === "string") continue;
    const check = (quote) => checkQuote(ask, quote.response, emptyContext(REGISTRY));
    const now = check(q);
    if (typeof now !== "object") continue;
    held += 1;
    assert.equal(touchesElysium(ask.from.chainId, ask.to.chainId), false, name);
    assert.equal(priceRefusal(ask, q.response), null, name);
    assert.equal(now.gas, null, name);
    assert.equal(now.exit, null, `${name}: no way out of Elysium to weigh`);
    /* The cost is the page's own figure — what goes in less what comes out, its share of what goes in — and no other. */
    assert.deepEqual(now.cost, routeCost(now.from.usd, now.to.usd), name);
    assert.equal(now.cost.lossUsd, Math.max(0, now.from.usd - now.to.usd), name);
    assert.equal(now.cost.lossPct.toFixed(2), ((Math.max(0, now.from.usd - now.to.usd) / now.from.usd) * 100).toFixed(2), name);
    /* Nothing of the quote but the three new fields: the same answer with them taken off is the same quote. */
    const { cost: _cost, gas: _gas, exit: _exit, ...before } = now;
    assert.deepEqual(Object.keys(before), ["requestId", "kind", "bps", "from", "to", "recipient", "fees", "seconds", "impact", "swapImpact", "rate", "via", "steps"], name);
    /* 29 % lost is still offered there, 31 % still refused in the bridge's own words; unpriced is still offered. */
    const lossy = check(priced(q, 29));
    assert.equal(typeof lossy, "object", `${name}: ${lossy}`);
    assert.equal(lossy.gas, null);
    assert.equal(check(priced(q, 31)), "This route loses too much to price impact.", name);
    const unpriced = clone(q);
    delete unpriced.response.details.currencyOut.amountUsd;
    const still = check(unpriced);
    assert.equal(typeof still, "object", `${name}: ${still}`);
    assert.equal(still.cost, null);
  }
  assert.ok(held >= 12, `the recorded routes of other chains held: ${held}`);
  /* Elysium's own figures are on its routes alone. */
  for (const [name, route] of Object.entries(ROUTES)) assert.deepEqual(checkOn(route.q).gas, { chainId: E, symbol: "HYPE" }, name);
});

/* ------------------------------------------------------------------- gas -- */

test("gas on Elysium is HYPE, and the person is told in one line before signing — on every route that touches it, in 12 languages", async () => {
  assert.deepEqual(gasNote(E, HYPEREVM), { chainId: E, symbol: ELYSIUM_GAS.symbol });
  assert.deepEqual(gasNote(BASE, E), { chainId: E, symbol: "HYPE" });
  assert.deepEqual(gasNote(E, E), { chainId: E, symbol: "HYPE" });
  assert.equal(gasNote(BASE, ARBITRUM), null);
  assert.equal(gasNote(1339, BASE), null, "Vulcan Forged's Elysium is another chain");
  for (const locale of LOCALES) {
    const words = await wordsOf(locale);
    assert.deepEqual(argumentsOf(words.gasIn), ["chain", "symbol"], locale);
    const line = format(words.gasIn, { chain: "Elysium", symbol: "HYPE" }, locale);
    assert.ok(line.includes("Elysium") && line.includes("HYPE") && !line.includes("\n") && line.length <= 110, `${locale}: ${line}`);
  }
  /* The page says it from the server's quote, above the button the person presses. */
  const page = readFileSync(new URL("../../components/trading/Bridge.tsx", import.meta.url), "utf8");
  const line = page.indexOf("{shownQuote?.gas && <p className={b.hint}>{t('gasIn', { chain: (chainOfId(shownQuote.gas.chainId) ?? from.chain).name, symbol: shownQuote.gas.symbol })}</p>}");
  assert.ok(line > 0 && line < page.indexOf("className={b.act}"), "before the button");
});

/* ---------------------------------------------------------------- refusal -- */

test("a refusal for the price reaches the person as one sentence in their language, with its figures — never a sentence with a hole", async () => {
  const over = priced(ROUTES["USDC Elysium → USDC Arbitrum"].q, 12.4);
  const ask = askOn(over);
  const refusal = priceRefusal(ask, over.response);
  assert.equal(refusal.code, "elysiumCost");
  assert.equal(refusal.detail, checkQuote(ask, over.response, emptyContext(REGISTRY)), "the check's own words");
  assert.deepEqual(Object.keys(refusal.values).sort(), [...ERROR_VALUES.elysiumCost].sort());
  assert.deepEqual({ pct: refusal.values.pct, limit: refusal.values.limit, days: refusal.values.days }, { pct: "12.4", limit: String(ELYSIUM_MAX_LOSS_PCT), days: String(CANONICAL_EXIT_DAYS) });
  assert.match(refusal.values.usd, /^\$\d+\.\d\d$/);
  assert.equal(priceRefusal(askOn(SWAP), SWAP.response), null, "a route within the limit has none");

  /* The server hands the page the code and the figures (`route.ts`); the page says its own word with them. */
  const route = readFileSync(new URL("../../app/api/bridge/route.ts", import.meta.url), "utf8");
  assert.match(route, /const priced = priceRefusal\(ask, answer\.body\);\s+if \(priced && priced\.detail === checked\) return refuse\(priced, 422\);/);
  assert.match(route, /json\(\{ error: r\.detail, code: r\.code, \.\.\.\(r\.values \? \{ values: r\.values \} : \{\}\) \}, status\)/);
  assert.match(readFileSync(new URL("../../components/trading/Bridge.tsx", import.meta.url), "utf8"), /\{t\(`errors\.\$\{error\.code\}`, error\.values\)\}/);

  const sent = { error: refusal.detail, code: refusal.code, values: refusal.values };
  assert.deepEqual(quoteErrorOf(422, sent), { error: null, code: "elysiumCost", values: refusal.values });
  assert.deepEqual(quoteErrorOf(422, { error: "…", code: "elysiumUnpriced", values: { days: "7" } }), { error: null, code: "elysiumUnpriced", values: { days: "7" } });
  /* A figure missing or not a figure: the page says the route could not be checked, the server's words behind «details». */
  for (const values of [undefined, null, {}, { ...refusal.values, usd: undefined }, { ...refusal.values, pct: 12.4 }, { ...refusal.values, days: "<b>5</b>" }, { ...refusal.values, limit: "" }]) {
    assert.deepEqual(quoteErrorOf(422, { ...sent, values }), { error: refusal.detail, code: "unreadable" }, JSON.stringify(values));
  }
  /* Every refusal the page already knew reads as it did: the code, the server's words, nothing more. */
  for (const code of ["ask", "busy", "relayDown", "chainDown", "noRoute", "impact", "slippage", "unreadable"]) {
    assert.deepEqual(quoteErrorOf(422, { error: "why", code, values: { pct: "1" } }), { error: "why", code }, code);
  }
  assert.deepEqual(quoteErrorOf(429, { error: "Too many asks." }), { error: "Too many asks.", code: "busy" });
  assert.deepEqual(quoteErrorOf(502, null), { error: null, code: "relayDown" });
  assert.deepEqual(quoteErrorOf(422, { error: "x", code: "made-up" }), { error: "x", code: "relayDown" });

  for (const locale of LOCALES) {
    const words = await wordsOf(locale);
    assert.deepEqual(argumentsOf(words.errors.elysiumCost), [...ERROR_VALUES.elysiumCost].sort(), locale);
    assert.deepEqual(argumentsOf(words.errors.elysiumUnpriced), [...ERROR_VALUES.elysiumUnpriced].sort(), locale);
    const cost = format(words.errors.elysiumCost, refusal.values, locale);
    for (const figure of ["12.4", refusal.values.usd, "10", "7", "Elysium", "RXN"]) assert.ok(cost.includes(figure), `${locale}: «${figure}» in «${cost}»`);
    const unpriced = format(words.errors.elysiumUnpriced, { days: "7" }, locale);
    assert.ok(unpriced.includes("7") && unpriced.includes("Relay") && unpriced.includes("Elysium"), `${locale}: ${unpriced}`);
    if (locale !== "en") assert.notEqual(words.errors.elysiumCost, (await wordsOf("en")).errors.elysiumCost, `${locale}: translated`);
  }
  assert.equal(format((await wordsOf("en")).errors.elysiumCost, refusal.values, "en"), refusal.detail, "in English the page's sentence is the check's");
  assert.equal(format((await wordsOf("en")).errors.elysiumUnpriced, { days: "7" }, "en"), costRefusal(null).detail);
});

/* ---------------------------------------------------------------- tokens -- */

test("Elysium's addresses are Kinetiq's own: USDC is one address, a look-alike Relay names `usdc` is not the same asset", () => {
  /* The two sources that could be read agree with what is written (`elysium.ts`, its sources). */
  assert.equal(ELYSIUM_USDC, EL.kinetiq.contracts.usdc.toLowerCase());
  assert.equal(ELYSIUM_WHYPE, EL.kinetiq.contracts.whype.toLowerCase());
  assert.equal(ELYSIUM_WHYPE, EL.zeroEx.elysium.wnative.toLowerCase(), "Kinetiq's WHYPE is 0x's `wnative` for 99901");
  assert.equal(CHALLENGE_DAYS, EL.kinetiq.exit.days, "the challenge period is the documentation's");
  const listed = EL.chainRegistry.entry;
  assert.deepEqual({ id: listed.chainId, symbol: listed.nativeCurrency.symbol, decimals: listed.nativeCurrency.decimals }, { id: ELYSIUM, symbol: ELYSIUM_GAS.symbol, decimals: ELYSIUM_GAS.decimals });
  assert.equal(SETTLER_NODES[E], undefined, "the registry's RPC is not taken as RXN's node: the deployment names it");
  /* No other address of Elysium stands in the module: the zero address of its gas, its USDC, its WHYPE. */
  const written = [...readFileSync(new URL("./elysium.ts", import.meta.url), "utf8").matchAll(/0x[0-9a-fA-F]{40}\b/g)].map((m) => m[0].toLowerCase());
  assert.deepEqual([...new Set(written)].sort(), [ELYSIUM_GAS.address, ELYSIUM_USDC, ELYSIUM_WHYPE].sort());
  assert.match(readFileSync(new URL("./elysium.ts", import.meta.url), "utf8"), /https:\/\/elysium\.kinetiq\.xyz\/docs\/contract-addresses/);

  assert.equal(elysiumAsset(ELYSIUM_GAS.address, null), "hype");
  assert.equal(elysiumAsset(EL.kinetiq.contracts.usdc, "usdc-e"), "usdc", "whatever id Relay gives it, and however the address is cased");
  assert.equal(elysiumAsset(ATTACKER, "usdc"), null);
  assert.equal(elysiumAsset(ATTACKER, "hype"), null);
  assert.equal(elysiumAsset(ATTACKER, "usdt"), "usdt", "another asset keeps Relay's id");
  assert.equal(elysiumAsset(ATTACKER, null), null);

  const elysium = ON.find((c) => c.id === E);
  assert.equal(USDC_E, ELYSIUM_USDC);
  assert.equal(elysium.assets[ELYSIUM_USDC], "usdc");
  /* Relay's list naming another address `usdc` on Elysium: it is served as a token of its own, never as USDC. */
  const fake = clone(EL.chain);
  for (const list of [fake.featuredTokens, fake.erc20Currencies, fake.solverCurrencies]) for (const t of list) if (t.id === "usdc") t.address = ATTACKER;
  const withFake = chainsOf(listWith(fake), { elysium: true });
  const served = withFake.find((c) => c.id === E);
  assert.equal(served.assets[ATTACKER], undefined);
  assert.equal(served.featured.find((t) => t.address === ATTACKER).asset, null);
  const bridge = ROUTES["USDC Elysium → USDC Arbitrum"].q;
  assert.equal(askOn(bridge, RATES).kind, "bridge");
  const lookalike = askOf({ ...askBody(bridge), fromCurrency: ATTACKER }, withFake, RATES);
  assert.deepEqual({ kind: lookalike.kind, bps: lookalike.bps }, { kind: "swap", bps: 20 }, "not «the same asset on another chain»");
  /* A search finds tokens the same way; on every other chain a token keeps the asset Relay gives it. */
  const found = tokensOf([{ chainId: E, address: ATTACKER, symbol: "USDC", decimals: 6, id: "usdc" }, { chainId: E, address: EL.kinetiq.contracts.usdc, symbol: "USDC", decimals: 6 }, { chainId: BASE, address: ATTACKER, symbol: "USDC", decimals: 6, id: "usdc" }, { chainId: BASE, address: BASE_USDC, symbol: "USDC", decimals: 6 }], ON);
  assert.deepEqual(found.map((t) => [t.chainId, t.asset]), [[E, null], [E, "usdc"], [BASE, "usdc"], [BASE, "usdc"]]);
});

/* -------------------------------------------------- outside the flag -- */

test("outside the flag, 0x's registry reads as before wherever `ownerOf(2)` names a Settler; only a paused or broken answer differs", () => {
  /* The read as it stood in `route.ts` before the Elysium route, word for word. */
  const abi = parseAbi(["function ownerOf(uint256 tokenId) view returns (address)", "function prev(uint128 tokenId) view returns (address)"]);
  const before = (chainId, answers) => {
    const settlers = [];
    for (const a of Array.isArray(answers) ? answers : []) {
      if (typeof a?.result !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(a.result)) continue;
      const address = decodeFunctionResult({ abi, functionName: a.id === 1 ? "prev" : "ownerOf", data: a.result });
      if (/^0x[0-9a-fA-F]{40}$/.test(address) && !/^0x0{40}$/i.test(address)) settlers.push(`${chainId}:${address.toLowerCase()}`);
    }
    return settlers;
  };
  const word = (address) => `0x${"0".repeat(24)}${address.slice(2)}`;
  const same = (chainId, answers, why) => assert.deepEqual([...new Set(settlersFromRegistry(chainId, answers))].sort(), [...new Set(before(chainId, answers))].sort(), why);
  const ZERO = "0x0000000000000000000000000000000000000000";
  const reverted = { error: { code: 3, message: "execution reverted" } };
  let chains = 0;
  /* Every chain RXN has a node for, with the Settlers 0x's registry named there on 4.11. */
  for (const [chain, list] of Object.entries(RECORDED).filter(([k]) => k !== "note")) {
    chains += 1;
    const id = Number(chain);
    const [now, old = ATTACKER] = list;
    same(id, [{ id: 0, result: word(now) }, { id: 1, result: word(old) }], `${chain}: a Settler now and the one before`);
    same(id, [{ id: 1, result: word(old) }, { id: 0, result: word(now) }], `${chain}: in either order`);
    same(id, [{ id: 0, result: word(now) }, { id: 1, result: word(ZERO) }], `${chain}: none before`);
    same(id, [{ id: 0, result: word(now) }, { id: 1, ...reverted }], `${chain}: \`prev\` not answered`);
    same(id, [{ id: 0, result: word(now) }, { id: 1, result: word(now) }], `${chain}: the same Settler twice`);
    same(id, [{ id: 0, result: word(now) }], `${chain}: \`ownerOf\` alone`);
    same(id, [{ id: 0, result: word(ZERO) }, { id: 1, result: word(ZERO) }], `${chain}: nothing named`);
    same(id, [], `${chain}: no answer`);
    /* What differs, and only this: 0x paused the Settler (`ownerOf` reverts) — the one before was taken alone, now none is. */
    const paused = [{ id: 0, ...reverted }, { id: 1, result: word(old) }];
    assert.deepEqual(before(id, paused), [`${id}:${old.toLowerCase()}`]);
    assert.deepEqual(settlersFromRegistry(id, paused), []);
    /* …and a word that is not an address (its first 12 bytes not zero) was cut to 20 bytes and taken, now it is not. */
    const junk = [{ id: 0, result: `0x${"f".repeat(24)}${now.slice(2)}` }];
    assert.deepEqual(before(id, junk), [`${id}:${now.toLowerCase()}`]);
    assert.deepEqual(settlersFromRegistry(id, junk), []);
  }
  assert.ok(chains >= 4, `chains with a recorded registry: ${chains}`);
});

test("outside the flag, a chain's node is the one it was: RXN's own or the deployment's; only a node on no public name differs", () => {
  /* The node as `route.ts` chose it before the Elysium route; `rpc()` then refused one that was not public, and still does. */
  const before = (chainId, env) => env[`RXN_EVM_RPC_${chainId}`]?.trim() || SETTLER_NODES[chainId];
  const pinned = Object.keys(SETTLER_NODES).map(Number);
  assert.ok(pinned.length >= 14 && !pinned.includes(E));
  for (const id of pinned) {
    assert.equal(nodeOf(id, {}), before(id, {}), String(id));
    assert.equal(isPublicNode(SETTLER_NODES[id]), true, String(id));
    const named = { [`RXN_EVM_RPC_${id}`]: " https://rpc.example.org/v1/key " };
    assert.equal(nodeOf(id, named), before(id, named), `${id}: the deployment's first`);
    /* Another chain's variable changes nothing here. */
    assert.equal(nodeOf(id, { RXN_EVM_RPC_99901: "https://node.example.org" }), SETTLER_NODES[id]);
    /* What differs: a node the deployment names on no public name. Before, the read threw («the chain did not answer»);
       now the chain has no node — its swaps are refused and its balances not shown, as on a chain without one. */
    for (const bad of ["http://rpc.example.org", "https://10.0.0.1", "https://rpc.example.org:8545", "https://localhost"]) {
      const env = { [`RXN_EVM_RPC_${id}`]: bad };
      assert.equal(isPublicNode(before(id, env)), false);
      assert.equal(nodeOf(id, env), null, `${id} ${bad}`);
    }
  }
  /* A chain with no node of RXN's and none named has none, as before. */
  assert.equal(nodeOf(7777777, {}), null);
  assert.equal(before(7777777, {}), undefined);
});

/* ------------------------------------------------------- both ways out -- */

test("a quote out of Elysium shows both ways before the click — this fast route at its own price, and Elysium's own bridge's days with no fee for speed; yellow above 1 %", async () => {
  assert.equal(ELYSIUM_EXIT_WARN_PCT, 1);
  const out = Object.keys(ROUTES).filter((name) => ROUTES[name].q.request.originChainId === E && ROUTES[name].q.request.destinationChainId !== E);
  assert.ok(out.length >= 3, out.join(", "));
  for (const name of out) {
    for (const [loss, warn] of [[0.125, false], [0.25, false], [0.99, false], [1.01, true], [8.3, true]]) {
      const q = checkOn(priced(ROUTES[name].q, loss));
      assert.equal(typeof q, "object", `${name} at ${loss}%: ${q}`);
      assert.ok(near(q.exit.fast.lossPct, loss), `${name}: the quote's own price`);
      assert.equal(q.exit.fast.lossUsd, q.cost.lossUsd, "the same figure as «Total cost»");
      assert.equal(q.exit.fast.warn, warn, `${name} at ${loss}%: yellow ${warn}`);
      assert.deepEqual(q.exit.native, { days: CANONICAL_EXIT_DAYS, speedFeeUsd: 0 });
      assert.equal(q.exit.warnPct, ELYSIUM_EXIT_WARN_PCT);
    }
  }
  /* Into Elysium, or a swap on it: nothing to weigh — the way out is a quote of its own. */
  for (const [name, route] of Object.entries(ROUTES)) {
    if (out.includes(name)) continue;
    const q = checkOn(priced(route.q, 0.5));
    if (typeof q === "object") assert.equal(q.exit, null, name);
  }
  /* The yellow line in every language: the figure, the line and the days — each said, none left as a hole. */
  for (const locale of LOCALES) {
    const words = (await wordsOf(locale)).exitWays;
    const warn = format(words.warn, { pct: "8.30", usd: "$8.30", limit: "1", days: "7" }, locale);
    for (const figure of ["8.30", "$8.30", "1", "7"]) assert.ok(warn.includes(figure), `${locale}: «${figure}» in «${warn}»`);
    assert.ok(format(words.native, { days: "7" }, locale).includes("7"), locale);
    assert.ok(format(words.fast, { usd: "$2.50", pct: "0.25" }, locale).includes("0.25"), locale);
    assert.ok(words.title.length > 0 && words.title.length <= 40, `${locale}: a short title`);
  }
});

test("Unit's BTC, ETH and SOL on Elysium — routed when Relay lists them, «the same asset» only at an address a published page names; none is named yet", () => {
  assert.deepEqual({ ...ELYSIUM_UNIT_ASSETS }, { btc: null, eth: null, sol: null }, "no address until Kinetiq's or Unit's documentation gives one");
  for (const id of ["btc", "eth", "sol"]) assert.equal(elysiumAsset(ATTACKER, id), null, `a token Relay names ${id}: a token of its own, a swap`);
  /* The day a page names one: that address alone is the asset; a look-alike under the same id is still a token of its own. */
  const UBTC = "0x1234567890123456789012345678901234567890";
  const pinned = { ...ELYSIUM_UNIT_ASSETS, btc: UBTC };
  assert.equal(elysiumAsset(UBTC.toUpperCase().replace("0X", "0x"), "btc", pinned), "btc");
  assert.equal(elysiumAsset(UBTC, null, pinned), "btc", "whatever id Relay gives it");
  assert.equal(elysiumAsset(ATTACKER, "btc", pinned), null);
  assert.equal(elysiumAsset(ATTACKER, "usdt", pinned), "usdt", "other assets keep Relay's id, as before");
  /* Relay's list giving Elysium a `btc`: it is served — listed and quoted — as a token of its own. */
  const withUnit = clone(EL.chain);
  withUnit.erc20Currencies = [...withUnit.erc20Currencies, { id: "btc", symbol: "UBTC", name: "Unit Bitcoin", address: ATTACKER, decimals: 8, supportsBridging: true }];
  const served = chainsOf(listWith(withUnit), { elysium: true }).find((c) => c.id === E);
  assert.ok(served, "the chain stays served");
  assert.equal(served.assets[ATTACKER], undefined, "not «btc»: a route through it is a swap");
  assert.equal(tokensOf([{ chainId: E, address: ATTACKER, symbol: "UBTC", decimals: 8 }], chainsOf(listWith(withUnit), { elysium: true })).length, 1, "and it is listed");
});
