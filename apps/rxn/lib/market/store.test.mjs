import { test } from "node:test";
import assert from "node:assert/strict";

import { allMarkets, delistedAfter, useMarket } from "./store.ts";
import { parseDexAnswer, parseMetaAndCtxs } from "./hyperliquid.ts";

const asset = (coin) => ({ coin, szDecimals: 2, maxLeverage: 10, onlyIsolated: false });
const day = { markPx: 1, midPx: null, prevDayPx: 1, dayNtlVlm: 1, openInterest: 1, funding: 0, oraclePx: 1 };

test("every market of every dex: Hyperliquid's own first, then the dexes in the venue's order; a dex that fails a read keeps its list", () => {
  const store = useMarket.getState();
  store.setDexList([{ name: "xyz", fullName: "XYZ" }, { name: "io", fullName: "EntropyIO" }]);
  store.dexSnapshot("io", { assets: [asset("io:OAI")], ctx: { "io:OAI": day } });
  store.dexSnapshot("xyz", { assets: [asset("xyz:TSLA")], ctx: { "xyz:TSLA": day } });
  store.snapshot({ assets: [asset("BTC")], ctx: { BTC: day } });
  assert.deepEqual(allMarkets(useMarket.getState()).map((a) => a.coin), ["BTC", "xyz:TSLA", "io:OAI"]);
  store.dexSnapshot("xyz", null);
  assert.deepEqual(useMarket.getState().lists.xyz.map((a) => a.coin), ["xyz:TSLA"], "a failed read empties nothing");
  store.dexSnapshot("flx", null);
  assert.deepEqual(useMarket.getState().lists.flx, [], "a dex read with no markets has an empty list");
  assert.ok(useMarket.getState().dexes.includes("flx"));
  assert.equal(useMarket.getState().known["xyz:TSLA"].coin, "xyz:TSLA");
});

test("each dex's margin token as its meta says it: USDC on Hyperliquid's own and XYZ, USDH on Felix; none where the meta is silent", () => {
  const store = useMarket.getState();
  store.snapshot({ assets: [asset("BTC")], ctx: { BTC: day }, collateralToken: 0 });
  store.dexSnapshot("xyz", { assets: [asset("xyz:NVDA")], ctx: { "xyz:NVDA": day }, collateralToken: 0 });
  store.dexSnapshot("flx", { assets: [asset("flx:NVDA")], ctx: { "flx:NVDA": day }, collateralToken: 360 });
  store.dexSnapshot("km", { assets: [asset("km:NVDA")], ctx: { "km:NVDA": day } });
  store.dexSnapshot("flx", null);
  const { collaterals, collateral } = useMarket.getState();
  assert.equal(collateral, 0);
  assert.deepEqual({ ...collaterals }, { "": 0, xyz: 0, flx: 360 }, "a failed read keeps what was read; a silent meta says nothing");
});

test("a list never rolls a market's day back: what the socket said after the venue gave the list stays, and the arrow does not jerk", () => {
  const store = useMarket.getState();
  const at = (markPx) => ({ ...day, markPx });
  const list = (btc, eth, when) => ({ assets: [asset("BTC"), asset("ETH")], ctx: { BTC: at(btc), ETH: at(eth) }, at: when });
  store.snapshot(list(100, 10, 1_000));
  /* The socket follows the chosen market: its mark now. */
  store.day("BTC", at(130), 5_000);
  assert.equal(useMarket.getState().dir, "up");
  /* A list the venue gave before that — the reader's last answer through a 429, one kept longer on a busy minute — comes now. */
  store.snapshot(list(101, 11, 2_000));
  const after = useMarket.getState();
  assert.equal(after.ctx.BTC.markPx, 130, "the mark the socket gave is not stepped back — a grid weighs its stops by it");
  assert.equal(after.ctx.ETH.markPx, 11, "a market the socket does not follow takes the list's day");
  assert.equal(after.dir, "up");
  /* A list the venue gave after the socket's word is the newer one. */
  store.snapshot(list(140, 12, 6_000));
  assert.equal(useMarket.getState().ctx.BTC.markPx, 140);
  /* A HIP-3 dex's list the same; a list with no time said is of now. */
  store.dexSnapshot("xyz", { assets: [asset("xyz:TSLA")], ctx: { "xyz:TSLA": at(400) }, at: 1_000 });
  store.day("xyz:TSLA", at(410), 5_000);
  store.dexSnapshot("xyz", { assets: [asset("xyz:TSLA")], ctx: { "xyz:TSLA": at(399) }, at: 2_000 });
  assert.equal(useMarket.getState().ctx["xyz:TSLA"].markPx, 410);
  store.dexSnapshot("xyz", { assets: [asset("xyz:TSLA")], ctx: { "xyz:TSLA": at(420) } });
  assert.equal(useMarket.getState().ctx["xyz:TSLA"].markPx, 420);
});

test("a dex whose every market is delisted while the page is open: its list empties, its markets are marked delisted, their last day is no figure (Ventuals)", () => {
  const store = useMarket.getState();
  store.dexSnapshot("vntl", { assets: [asset("vntl:SPACEX"), asset("vntl:OPENAI")], ctx: { "vntl:SPACEX": day, "vntl:OPENAI": day } });
  assert.deepEqual(useMarket.getState().lists.vntl.map((a) => a.coin), ["vntl:SPACEX", "vntl:OPENAI"]);
  // The venue answers every market of the dex delisted: a list of none, never «no answer».
  const answer = [{ universe: [{ name: "vntl:SPACEX", szDecimals: 2, maxLeverage: 3, isDelisted: true }, { name: "vntl:OPENAI", szDecimals: 2, maxLeverage: 3, isDelisted: true }] }, [{}, {}]];
  assert.equal(parseMetaAndCtxs(answer), null, "no live market to show");
  const none = parseDexAnswer(answer);
  assert.deepEqual([none.assets, none.delisted], [[], ["vntl:SPACEX", "vntl:OPENAI"]]);
  store.dexSnapshot("vntl", none);
  const after = useMarket.getState();
  assert.deepEqual(after.lists.vntl, [], "out of every list and the screener");
  assert.deepEqual(Object.keys(after.delisted).filter((c) => c.startsWith("vntl:")).sort(), ["vntl:OPENAI", "vntl:SPACEX"]);
  assert.ok(!allMarkets(after).some((a) => a.coin.startsWith("vntl:")));
  // A failed read later keeps that: nothing comes back from a read that said nothing.
  store.dexSnapshot("vntl", null);
  assert.equal(useMarket.getState().delisted["vntl:SPACEX"], true);
  // Not an answer at all, or live markets it could not read: no list of none.
  assert.equal(parseDexAnswer(null), null);
  assert.equal(parseDexAnswer([{ universe: [{ name: "vntl:X", szDecimals: 2, maxLeverage: 3 }] }, [{ markPx: "0" }]]), null, "a live market with no day is not «delisted»");
  assert.deepEqual(parseDexAnswer([{ universe: [] }, []]).assets, [], "a dex that lists nothing answers none");
});

test("delisted markets: those an answer names, a whole list that answered none, less any listed live again; Hyperliquid's own list never goes whole", () => {
  const held = [asset("io:A"), asset("io:B")];
  assert.deepEqual(delistedAfter({}, held, { assets: [asset("io:A")], ctx: {}, delisted: ["io:B"] }), { "io:B": true });
  assert.deepEqual(delistedAfter({}, held, { assets: [], ctx: {} }), { "io:A": true, "io:B": true }, "an empty universe: what the list held is gone");
  assert.deepEqual(delistedAfter({ "io:B": true }, held, { assets: [asset("io:A"), asset("io:B")], ctx: {} }), {}, "listed again: live again");
  const same = { "io:B": true };
  assert.equal(delistedAfter(same, held, { assets: [asset("io:A")], ctx: {}, delisted: ["io:B"] }), same, "nothing new: the same object");
  // The main list answers MATIC delisted beside live markets: MATIC is marked, BTC stays.
  const store = useMarket.getState();
  store.snapshot({ assets: [asset("BTC")], ctx: { BTC: day }, delisted: ["MATIC"] });
  assert.equal(useMarket.getState().delisted.MATIC, true);
  store.snapshot({ assets: [], ctx: {}, delisted: ["OLD"] });
  assert.deepEqual(useMarket.getState().lists[""].map((a) => a.coin), ["BTC"], "an answer of none never empties Hyperliquid's own list");
  assert.equal(useMarket.getState().delisted.OLD, true);
});
