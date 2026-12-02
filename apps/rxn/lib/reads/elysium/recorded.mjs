/**
 * Elysium's sources on recorded answers, for the Elysium tests (`elysium.test.mjs`, `lib/v1`, the MCP server's):
 * GeckoTerminal, DexScreener and DefiLlama from `fixtures/` (their documented shapes; the numbers an illustration —
 * `fixtures/README.md` says how they were made), Elysium's RPC worked out from the block asked, and Hyperliquid's `/info`
 * from the engine's own record (`lib/v1/recorded.mjs`). A `fetch` that writes down every request; anything else is
 * refused (599) — no test reaches the network.
 *
 * `fail` makes a source fail as asked: `{ geckoterminal: 429 }`, `{ rpcOwn: "down" }`, `{ rpc: "chain" }` (an RPC of
 * another chain), `{ defillama: 404 }`, `{ headAgeSec: 600 }` (the RPC's latest block that old: it lags, or the chain
 * stands), `{ rpcThrottle: 3 }` (the RPC answers the first three calls of a batch and refuses the rest, as the public
 * one does: «Rate Limit Exceeded», code -32017), `{ poolIds: "unknown" }` (every pool and pair of Elysium under an id in a
 * form no reader knows — as the 32-byte ids of Uniswap v4 and Montra were to RXN's first reader), `{ hypePoolUsd: 50.86 }`
 * (HYPE's price in Elysium's pools, on both sources, at that many dollars), `{ override: "refused" }` (the RPC refuses an
 * `eth_call` with a state override, as a node may) or `{ override: "ignored" }` (it runs the call without it: the
 * pool's own code answers, not the simulation).
 *
 * The sale's simulation (`sell-check.ts`): the radar's pools are Uniswap v4 ids; each has one recorded swap
 * whose receipt names `V4_MANAGER` as the emitter of the pool's `Swap`; the run at the manager answers FROG — bought,
 * passed on, sold with 2 % taken on the sale — and NEWT — bought and passed on, refused on the sale (a honeypot).
 */

import { readFileSync } from "node:fs";
import { infoOf } from "../../v1/recorded.mjs";

const FIX = new URL("./fixtures/", import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, FIX), "utf8"));

/** Tuesday 10 November 2026, 12:00 UTC: the day after Elysium's mainnet. */
export const ELYSIUM_NOW = Date.UTC(2026, 10, 10, 12, 0, 0);
export const OWN_RPC = "https://elysium.rpc.example/v1/secret-key-123";
/** KNTQ, at the address Elysium's documentation gives (`chain.ts`): the token the records of one token are about. */
export const KNTQ = "0xe45a355d9e9cad2ad85f2d03e3ee3102a036acf0";
export const FROG = "0x1111111111111111111111111111111111111111";

/** The chain's head as the record has it: block 150 000, one a second, its last at the clock's second. */
export const HEAD = { latest: 150_000, blockTimeSec: 1 };
const countOf = (n) => 2 + (n % 5);

function rpcAnswer(call, now, fail) {
  const block = (n) => ({ number: `0x${n.toString(16)}`, timestamp: `0x${(Math.floor(now / 1000) - (fail.headAgeSec ?? 0) - (HEAD.latest - n) * HEAD.blockTimeSec).toString(16)}`, hash: `0x${"ab".repeat(32)}`, transactions: Array.from({ length: countOf(n) }, (_, i) => `0x${String(i).padStart(64, "0")}`) });
  switch (call.method) {
    case "eth_chainId":
      return fail.rpc === "chain" ? "0x53b" : "0x1863d";
    case "eth_blockNumber":
      return `0x${HEAD.latest.toString(16)}`;
    case "eth_getBlockByNumber":
      return block(call.params[0] === "latest" ? HEAD.latest : Number.parseInt(call.params[0], 16));
    case "eth_getBlockTransactionCountByNumber":
      return `0x${countOf(Number.parseInt(call.params[0], 16)).toString(16)}`;
    case "eth_getCode":
      return CODES[String(call.params[0]).toLowerCase()] ?? "0x";
    case "eth_getStorageAt":
      return String(call.params[0]).toLowerCase() === NEWT && call.params[1] === IMPLEMENTATION_SLOT ? `0x${"0".repeat(24)}${NEWT_IMPLEMENTATION.slice(2)}` : `0x${"0".repeat(64)}`;
    case "eth_getTransactionReceipt": {
      const pool = RECEIPTS[String(call.params[0]).toLowerCase()];
      return pool ? { status: "0x1", logs: [{ address: "0x7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a", topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"] }, { address: V4_MANAGER, topics: [V4_SWAP, pool, `0x${"0".repeat(24)}${"7a".repeat(20)}`] }] } : null;
    }
    case "eth_getBalance":
      return `0x${WALLET_HYPE.toString(16)}`;
    case "eth_call": {
      const { to, data } = call.params[0];
      const token = String(to).toLowerCase();
      if (String(data).startsWith(SELL_RUN)) return sellRun(call, fail);
      if (data === "0x313ce567") return DECIMALS[token] === undefined ? "0x" : word(DECIMALS[token]);
      if (String(data).startsWith("0x70a08231")) return BALANCES[token] === undefined ? "0x" : word(BALANCES[token]);
      return "0x";
    }
    default:
      return undefined;
  }
}

/**
 * The Elysium section's records: the contracts of the radar's tokens — FROG with `mint(address,uint256)` in its
 * dispatcher, NEWT an EIP-1967 proxy whose implementation has none, the copy of USDC's symbol a plain token — and a
 * wallet's balances: 2.5 HYPE, 150.5 USDC (6 decimals), 1 000 KNTQ, no WHYPE.
 */
export const NEWT = "0x3333333333333333333333333333333333333333";
export const NEWT_IMPLEMENTATION = "0x7777777777777777777777777777777777777777";
export const WALLET = "0x9999999999999999999999999999999999999999";
const dispatch = (...selectors) => `0x608060405260043610${selectors.map((s, i) => `8063${s}146100${(0x10 + i).toString(16).padStart(2, "0")}57`).join("")}00`;
const CODES = {
  [FROG]: dispatch("06fdde03", "40c10f19", "a9059cbb"),
  "0x2222222222222222222222222222222222222222": dispatch("06fdde03", "a9059cbb"),
  /* A proxy: its own dispatcher, then DELEGATECALL into the implementation its EIP-1967 slot names. */
  [NEWT]: `${dispatch("5c60da1b")}5af4`,
  [NEWT_IMPLEMENTATION]: dispatch("06fdde03", "a9059cbb", "70a08231"),
};
const WALLET_HYPE = 2_500_000_000_000_000_000n;
const USDC = "0xb47c4c8f73f009cc0c0d3f92b388d13e293f0b65";
const WHYPE = "0xba876237b0f021a6c6d852d6c26e107997cc5e81";
const DECIMALS = { [USDC]: 6n, [WHYPE]: 18n, [KNTQ]: 18n };
const BALANCES = { [USDC]: 150_500_000n, [WHYPE]: 0n, [KNTQ]: 1_000n * 10n ** 18n };
const word = (n) => `0x${n.toString(16).padStart(64, "0")}`;

/** EIP-1967's implementation slot: NEWT's names its implementation, every other slot is empty. */
const IMPLEMENTATION_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
/** The singleton that holds the radar's v4 pools' tokens, as the receipts of their swaps name it. */
export const V4_MANAGER = "0x6666666666666666666666666666666666666666";
const V4_SWAP = "0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f";
export const FROG_POOL = "0x4000000000000000000000000000000000000000000000000000000000000001";
export const NEWT_POOL = "0x4000000000000000000000000000000000000000000000000000000000000003";
/** One recorded swap of each pool: its transaction, and the pool its receipt's `Swap` names. */
const SWAP_TX = { [FROG_POOL]: `0x${"f1".repeat(32)}`, [NEWT_POOL]: `0x${"f3".repeat(32)}` };
const RECEIPTS = Object.fromEntries(Object.entries(SWAP_TX).map(([pool, tx]) => [tx, pool]));
const SELL_RUN = "0x24499bae";
const SELL_MARK = "cfeb1add21eee617ddcda141efa996953e52dca8093e46a3c7fa6846174818e0";

/** The simulation's answer at the manager: FROG sold with 2 % taken, NEWT refused on the sale, anything else — none held. */
function sellRun(call, fail) {
  if (fail.override === "ignored") return "0x";
  const overrides = call.params[2];
  if (!overrides || typeof overrides !== "object") return "0x";
  const token = `0x${String(call.params[0].data).slice(10 + 24, 10 + 64)}`;
  const amount = BigInt(`0x${String(call.params[0].data).slice(10 + 192, 10 + 256)}`) || 10n ** 21n;
  const w = (n) => n.toString(16).padStart(64, "0");
  const answer = (stage, sent, bought, moved, sold) => `0x${SELL_MARK}${w(BigInt(stage))}${w(sent)}${w(bought)}${w(moved)}${w(sold)}`;
  if (token === FROG) return answer(4, amount, amount, amount, (amount * 98n) / 100n);
  if (token === NEWT) return answer(3, amount, amount, amount, 0n);
  return answer(0, 0n, 0n, 0n, 0n);
}

/** An id of a pool in a form no reader knows: 33 bytes. */
const UNKNOWN_ID = `0x${"f".repeat(66)}`;
const HYPE_ADDRESSES = ["0x0000000000000000000000000000000000000000", "0xba876237b0f021a6c6d852d6c26e107997cc5e81"];

/** GeckoTerminal's pools as `fail` asks: their ids in an unknown form. */
function gtPoolsAs(body, fail) {
  if (fail.poolIds !== "unknown") return body;
  for (const pool of body.data) if (pool.id.startsWith("elysium_")) (pool.id = `elysium_${UNKNOWN_ID}`), (pool.attributes.address = UNKNOWN_ID);
  return body;
}

/** DexScreener's pairs as `fail` asks: their ids in an unknown form, HYPE's price where it is the base. */
function dsPairsAs(body, fail) {
  for (const pair of body) {
    if (pair.chainId !== "elysium") continue;
    if (fail.poolIds === "unknown") pair.pairAddress = UNKNOWN_ID;
    if (typeof fail.hypePoolUsd === "number" && HYPE_ADDRESSES.includes(pair.baseToken.address.toLowerCase())) pair.priceUsd = String(fail.hypePoolUsd);
  }
  return body;
}

/** GeckoTerminal's prices as `fail` asks: HYPE's — native and WHYPE — at `hypePoolUsd`. */
function gtPricesAs(body, fail) {
  if (typeof fail.hypePoolUsd !== "number") return body;
  const prices = body.data.attributes.token_prices;
  for (const address of Object.keys(prices)) if (HYPE_ADDRESSES.includes(address)) prices[address] = String(fail.hypePoolUsd);
  return body;
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export function recordedElysium({ fail = {}, now = () => ELYSIUM_NOW } = {}) {
  const asked = [];
  const fetch = async (url, init = {}) => {
    const href = String(url);
    asked.push(init.method === "POST" && !/hyperliquid/.test(href) ? { url: href, body: JSON.parse(String(init.body)) } : { url: href });
    if (/api\.hyperliquid\.xyz\/info$/.test(href)) {
      if (fail.hyperliquid) return new Response("", { status: fail.hyperliquid });
      return json(infoOf(JSON.parse(String(init.body))));
    }
    if (href === OWN_RPC || href.startsWith("https://rpc.elysium.kinetiq.xyz")) {
      const own = href === OWN_RPC;
      const failing = own ? fail.rpcOwn : fail.rpcPublic;
      if (failing === "down") throw new TypeError("fetch failed");
      if (typeof failing === "number") return new Response("", { status: failing });
      const calls = JSON.parse(String(init.body));
      const throttled = (i) => typeof fail.rpcThrottle === "number" && i >= fail.rpcThrottle;
      const refused = (c) => fail.override === "refused" && c.method === "eth_call" && c.params.length > 2;
      return json(calls.map((c, i) => (throttled(i) ? { jsonrpc: "2.0", id: c.id, error: { code: -32017, message: "Rate Limit Exceeded." } } : refused(c) ? { jsonrpc: "2.0", id: c.id, error: { code: -32602, message: "too many arguments, want at most 2" } } : { jsonrpc: "2.0", id: c.id, result: rpcAnswer(c, now(), fail) })));
    }
    const gt = /^https:\/\/api\.geckoterminal\.com\/api\/v2(\/[^?]*)/.exec(href)?.[1];
    if (gt !== undefined) {
      if (fail.geckoterminal) return new Response("", { status: fail.geckoterminal });
      if (gt === "/networks/elysium/new_pools") return json(gtPoolsAs(read("gt-new-pools.json"), fail));
      if (gt === `/networks/elysium/tokens/${KNTQ}/pools`) return json(gtPoolsAs(read("gt-token-pools-kntq.json"), fail));
      if (gt === `/networks/elysium/tokens/${KNTQ}/info`) return json(read("gt-token-info-kntq.json"));
      if (gt.startsWith("/simple/networks/elysium/token_price/")) return json(gtPricesAs(read("gt-simple-prices.json"), fail));
      if (gt === `/networks/elysium/tokens/${FROG}/info`) return json(read("gt-token-info-frog.json"));
      if (gt === "/networks/elysium/pools") return json(read("gt-top-pools.json"));
      if (gt === "/networks/elysium/pools/0xaaaa00000000000000000000000000000000000000000000000000000000aaaa/trades") return json(read("gt-pool-trades-kntq.json"));
      /* A token's pools: its pools among the newest, as GeckoTerminal lists them by token. */
      const byToken = /^\/networks\/elysium\/tokens\/(0x[0-9a-f]{40})\/pools$/.exec(gt)?.[1];
      if (byToken) {
        const body = gtPoolsAs(read("gt-new-pools.json"), fail);
        const mine = body.data.filter((p) => p.id.startsWith("elysium_") && [p.relationships.base_token.data.id, p.relationships.quote_token.data.id].includes(`elysium_${byToken}`));
        return json({ ...body, data: mine });
      }
      const swapped = /^\/networks\/elysium\/pools\/(0x[0-9a-f]{64})\/trades$/.exec(gt)?.[1];
      if (swapped && SWAP_TX[swapped]) return json({ data: [{ id: `elysium_150000_${SWAP_TX[swapped]}_0_2026-11-10T11:58:00Z`, type: "trade", attributes: { kind: "buy", tx_hash: SWAP_TX[swapped], tx_from_address: "0x" + "7a".repeat(20), from_token_address: "0x" + "0".repeat(40), from_token_amount: "1", to_token_address: swapped === FROG_POOL ? FROG : NEWT, to_token_amount: "1000", volume_in_usd: "47.5", block_timestamp: "2026-11-10T11:58:00Z" } }] });
      if (/^\/networks\/elysium\/pools\/0x[0-9a-f]+\/trades$/.test(gt)) return json({ data: [] });
      return json({ errors: [{ status: "404", title: "Not Found" }] }, 404);
    }
    const ds = /^https:\/\/api\.dexscreener\.com(\/[^?]*)/.exec(href)?.[1];
    if (ds !== undefined) {
      if (fail.dexscreener) return new Response("", { status: fail.dexscreener });
      if (ds === `/token-pairs/v1/elysium/${KNTQ}`) return json(dsPairsAs(read("ds-token-pairs-kntq.json"), fail));
      if (ds.startsWith("/token-pairs/v1/elysium/")) return json([]);
      if (ds.startsWith("/tokens/v1/elysium/")) return json(dsPairsAs(read("ds-tokens-hype.json"), fail));
      return json({ error: "not found" }, 404);
    }
    const llama = /^https:\/\/api\.llama\.fi(\/[^?]*)/.exec(href)?.[1];
    if (llama !== undefined) {
      if (fail.defillama) return new Response("", { status: fail.defillama });
      if (llama === "/protocol/kinetiq-elysium-bridge") return json(read("llama-bridge.json"));
      if (llama === "/v2/historicalChainTvl/Elysium%20Kinetiq") return json(read("llama-chain-tvl.json"));
      return new Response("Not Found", { status: 404 });
    }
    return new Response("not recorded", { status: 599 });
  };
  return { fetch, asked };
}
