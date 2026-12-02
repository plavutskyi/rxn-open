import assert from "node:assert/strict";
import test from "node:test";

import { kindOf, LIST_TABS, NEW_COUNT, newestCoins, pairsIn } from "./categories.ts";

/* Hyperliquid's USDC spot pairs trading at least $10,000 a day, as the venue listed them on 24.11.2026: the pair's
   index, the base token's spot name and its full name. */
const LISTED = [
  [107, "HYPE", "Hyperliquid"],
  [142, "UBTC", "Unit Bitcoin"],
  [151, "UETH", "Unit Ethereum"],
  [156, "USOL", "Unit Solana"],
  [272, "UZEC", "Unit Zcash"],
  [188, "UPUMP", "Unit Pump Fun"],
  [1193, "HXMR", "Hyperliquid XMR - Wagyu.xyz"],
  [334, "KNTQ", "Kinetiq"],
  [702, "NVDAX", "Wrapped NVIDIA xStock"],
  [700, "DRV", "Derive"],
  [0, "PURR", null],
  [496, "ONEAR", "NEAR Protocol"],
  [166, "USDT0", "USDT0"],
  [465, "SPCXD", "Space Exploration Technologies Corp."],
  [1059, "TBC", "TuringBitChain"],
  [1189, "XMR2", "XMR - Beluga"],
  [150, "USDE", "USDe"],
  [206, "UENA", "Unit Ethena"],
  [182, "XAUT0", "XAUT0"],
  [210, "UXPL", "Unit Plasma"],
  [719, "TREAD", null],
  [230, "USDH", "USDH"],
  [704, "QQQX", "Wrapped Nasdaq xStock"],
  [305, "BASED", "Based Token"],
  [701, "WBRL", "Wrapped Brazilian Real"],
  [162, "UFART", "Unit Fartcoin"],
  [1155, "EQNVDA", "EQX Tokenized NVDA"],
  [336, "KHYPE", "Kinetiq Staked HYPE"],
  [1190, "EQANT", "EQX Tokenized ANT"],
  [307, "HTAO", "Hyper TAO"],
  [703, "SPYX", "Wrapped SP500 xStock"],
  [1, "HFUN", null],
  [243, "UMON", "Unit Monad"],
  [153, "FEUSD", "Felix USD"],
  [705, "SKHYX", "Wrapped SK hynix xStock"],
  [706, "MUX", "Wrapped Micron Technology xStock"],
  [1191, "XMRN", "XMR - noiho.xyz"],
  [367, "WARS", "Wrapped Peso Argentino"],
  [1158, "EQGOOG", "EQX Tokenized GOOGL"],
  [184, "HPENGU", "Pudgy Penguins"],
  [284, "QONE", "Quantum-resistant token"],
  [292, "ZAMA", "Zama"],
  [1162, "EQMU", "EQX Tokenized MU"],
  [174, "ANON", "HeyAnon"],
].map(([index, base, fullName]) => ({ coin: index === 0 ? "PURR/USDC" : `@${index}`, asset: 10_000 + index, base, fullName }));
const named = (list) => list.map((p) => p.base).sort();

test("the tabs, in their order", () => {
  assert.deepEqual(LIST_TABS, ["all", "favs", "crypto", "memes", "stocks", "new"]);
});

test("Stocks: every token its issuer calls a tokenized share, and SpaceX's — nothing else", () => {
  assert.deepEqual(named(pairsIn(LISTED, "stocks", new Set())), ["EQANT", "EQGOOG", "EQMU", "EQNVDA", "MUX", "NVDAX", "QQQX", "SKHYX", "SPCXD", "SPYX"]);
  /* HXMR is Monero brought over, not a share: its full name says XMR. */
  assert.equal(kindOf({ base: "HXMR", fullName: "Hyperliquid XMR - Wagyu.xyz" }), "crypto");
});

test("Memes and Crypto: only the tokens named here", () => {
  assert.deepEqual(named(pairsIn(LISTED, "memes", new Set())), ["HFUN", "HPENGU", "PURR", "UFART", "UPUMP"]);
  const crypto = named(pairsIn(LISTED, "crypto", new Set()));
  for (const base of ["HYPE", "UBTC", "UETH", "USOL", "USDT0", "KNTQ"]) assert.ok(crypto.includes(base), base);
  assert.ok(!crypto.includes("UPUMP") && !crypto.includes("NVDAX"));
});

test("a token nothing names stands in All only — never guessed into a kind", () => {
  const known = new Set(["crypto", "memes", "stocks"].flatMap((tab) => pairsIn(LISTED, tab, new Set()).map((p) => p.coin)));
  const unnamed = named(LISTED.filter((p) => !known.has(p.coin)));
  assert.deepEqual(unnamed, ["BASED", "QONE", "TBC", "TREAD", "WARS", "WBRL", "XAUT0"]);
  for (const pair of LISTED) assert.equal(kindOf(pair) === null, unnamed.includes(pair.base), pair.base);
  assert.equal(pairsIn(LISTED, "all", new Set()).length, LISTED.length);
  /* A token listed tomorrow under a name of its own. */
  assert.equal(kindOf({ base: "NEWCOIN", fullName: "New Coin" }), null);
});

test("New: the pairs Hyperliquid listed last, by the pair's own index", () => {
  assert.equal(NEW_COUNT, 10);
  const newest = pairsIn(LISTED, "new", new Set());
  assert.equal(newest.length, NEW_COUNT);
  assert.deepEqual(named(newest), ["EQANT", "EQGOOG", "EQMU", "EQNVDA", "HXMR", "MUX", "TBC", "TREAD", "XMR2", "XMRN"]);
  /* In the list's own order, not by index. */
  assert.deepEqual(newest.map((p) => p.base), LISTED.filter((p) => newestCoins(LISTED).has(p.coin)).map((p) => p.base));
});

test("Favourites: the person's stars, in the list's order; none starred — none", () => {
  assert.deepEqual(pairsIn(LISTED, "favs", new Set(["@142", "@107"])).map((p) => p.base), ["HYPE", "UBTC"]);
  assert.deepEqual(pairsIn(LISTED, "favs", new Set()), []);
});
