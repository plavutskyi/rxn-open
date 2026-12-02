/**
 * Elysium's routes for the tests. NOT recorded on Elysium: Relay's live 4.11 answers for Base, Arbitrum,
 * HyperEVM and HyperCore (`relay-routes.json`) moved onto chain 99901, with Relay's /chains entry for HyperEVM
 * re-addressed as Elysium's (`relay-elysium.json`, its `note`). The bridge's own tests (`../elysium.test.mjs`) and the
 * live check's replay read the same routes from here.
 */

import { readFileSync } from "node:fs";

import { ELYSIUM } from "../elysium.ts";

const fixture = (name) => JSON.parse(readFileSync(new URL(`./${name}`, import.meta.url), "utf8"));

/** Relay's live /chains of 4.11, the routes recorded then with 0x's Settlers of that day, and Elysium's own fixture. */
export const RELAY = fixture("relay-chains.json");
export const { quotes: Q, settlers: RECORDED } = fixture("relay-routes.json");
export const EL = fixture("relay-elysium.json");

export const BASE = 8453;
export const ARBITRUM = 42161;
export const HYPEREVM = 999;
export const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const ARB_USDC = "0xaf88d065e77c8cC2239327C5EDb3A432268e5831";
export const BASE_SETTLER = RECORDED["8453"][0];
/** Elysium's USDC as the fixture's list writes it, and the Settlers standing for 0x's change there (placeholders). */
export const USDC_E = EL.usdc;
export const SETTLER = EL.registry.settlers;

/** Relay's list with more chains in it. */
export const listWith = (...extra) => ({ ...RELAY, chains: [...RELAY.chains, ...extra] });

/**
 * A quote Relay answered live on 4.11 moved onto Elysium: every chain id `chains` maps replaced where a chain id
 * stands, and every address `tokens` maps replaced where it stands — in calldata too, where an address is its own 20
 * bytes, so each call decodes to the same call on 99901.
 */
export function moved(name, chains, tokens = {}) {
  let text = JSON.stringify(Q[name]);
  for (const [from, to] of Object.entries(tokens)) text = text.replace(new RegExp(from.slice(2), "gi"), to.slice(2).toLowerCase());
  const walk = (v) => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== "object") return v;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, /chainid$/i.test(k) && typeof x === "number" && x in chains ? chains[x] : walk(x)]));
  };
  return walk(JSON.parse(text));
}

/** Each route of Elysium the tests hold: Relay's live answer it was moved from, its kind, its steps, RXN's rate on it. */
export const ROUTES = {
  "HYPE Elysium → Hyperliquid": { q: moved("hyperevm-to-hl", { [HYPEREVM]: ELYSIUM }), kind: "deposit", shape: "evm-tx:deposit", bps: 0 },
  "USDC Elysium → Hyperliquid": { q: moved("evm-to-hl", { [BASE]: ELYSIUM }, { [BASE_USDC]: USDC_E }), kind: "deposit", shape: "evm-tx:approve,evm-tx:deposit", bps: 0 },
  "HYPE Elysium → HYPE HyperEVM": { q: moved("evm-bridge-eth", { [BASE]: ELYSIUM, [ARBITRUM]: HYPEREVM }), kind: "bridge", shape: "evm-tx:deposit", bps: 10 },
  "USDC Elysium → USDC Arbitrum": { q: moved("evm-bridge-usdc", { [BASE]: ELYSIUM }, { [BASE_USDC]: USDC_E }), kind: "bridge", shape: "evm-tx:approve,evm-tx:deposit", bps: 10 },
  "HYPE Elysium → USDC Arbitrum": { q: moved("evm-xswap-eth-usdc", { [BASE]: ELYSIUM }), kind: "swap", shape: "evm-tx:deposit", bps: 20 },
  "HYPE → USDC on Elysium (0x)": { q: moved("evm-swap-native", { [BASE]: ELYSIUM }, { [BASE_USDC]: USDC_E, [BASE_SETTLER]: SETTLER.now }), kind: "swap", shape: "evm-tx:swap", bps: 20 },
  "USDC Base → HYPE Elysium": { q: moved("base-to-hyperevm", { [HYPEREVM]: ELYSIUM }), kind: "swap", shape: "evm-tx:approve,evm-tx:deposit", bps: 20 },
  "USDC Hyperliquid → USDC Elysium": { q: moved("hl-to-arb", { [ARBITRUM]: ELYSIUM }, { [ARB_USDC]: USDC_E }), kind: "bridge", shape: "hl-authorize:authorize,hl-send:deposit", bps: 10 },
};

/** The ask the page would send for a recorded quote: what `askOf` reads. */
export const askBody = (q) => {
  const r = q.request;
  return { fromChain: r.originChainId, toChain: r.destinationChainId, fromCurrency: r.originCurrency, toCurrency: r.destinationCurrency, amount: r.amount, sender: r.user, recipient: r.recipient };
};

/**
 * A recorded quote with another price: what comes out worth `lossPct` percent less than what goes in, in Relay's own
 * two dollar amounts and its own word for the whole route's loss. Nothing else of the answer changes.
 */
export function priced(q, lossPct) {
  const copy = JSON.parse(JSON.stringify(q));
  const d = copy.response.details;
  d.currencyOut.amountUsd = (Number(d.currencyIn.amountUsd) * (1 - lossPct / 100)).toFixed(6);
  d.totalImpact = { ...d.totalImpact, percent: (-lossPct).toFixed(2) };
  return copy;
}
