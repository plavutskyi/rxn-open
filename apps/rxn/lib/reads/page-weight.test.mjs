import { test } from "node:test";
import assert from "node:assert/strict";

import { weightOf as pageWeight } from "../market/info.ts";
import { weightOf } from "./hl.ts";

/**
 * A page may not import the server's reads (`tests/door.test.mjs`), so the page's one reader (`lib/market/info.ts`) keeps
 * its own copy of Hyperliquid's weights. Here — inside the reads — the two are held equal, read by read.
 */
test("the page's reader weighs every read as the server's reader does", () => {
  const now = Date.UTC(2026, 10, 9, 12);
  const reads = [
    { type: "metaAndAssetCtxs" },
    { type: "metaAndAssetCtxs", dex: "xyz" },
    { type: "perpDexs" },
    { type: "l2Book", coin: "BTC" },
    { type: "allMids" },
    { type: "clearinghouseState", user: "0x00" },
    { type: "spotClearinghouseState", user: "0x00" },
    { type: "orderStatus", user: "0x00", oid: 1 },
    { type: "exchangeStatus" },
    { type: "userRole", user: "0x00" },
    { type: "userFills", user: "0x00" },
    { type: "recentTrades", coin: "BTC" },
    { type: "fundingHistory", coin: "BTC", startTime: now - 20 * 86_400_000, endTime: now },
    ...["1m", "5m", "15m", "1h", "4h", "1d", "1w", "1M", "7m"].flatMap((interval) => [
      { type: "candleSnapshot", req: { coin: "BTC", interval, startTime: now - 86_400_000, endTime: now } },
      { type: "candleSnapshot", req: { coin: "BTC", interval, startTime: now - 400 * 86_400_000, endTime: now } },
    ]),
    { type: "candleSnapshot", req: { coin: "BTC", interval: "1h", startTime: now, endTime: now - 1 } },
    null,
    {},
  ];
  for (const read of reads) assert.equal(pageWeight(read), weightOf(read), JSON.stringify(read));
});
