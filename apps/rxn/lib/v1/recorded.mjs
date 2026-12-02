/**
 * Hyperliquid's info API on recorded answers, for the public REST's tests: the engine's own fixtures
 * (`engine/fixtures/` — the live shapes of 31.10.2026, their prices an illustration) for the lists, and a book, trades,
 * candles and funding history drawn from each market's own price — the same shapes the MCP server's tests answer with
 * (`apps/rxn-mcp/tests/venue.mjs`). A `fetch` that writes down every read; anything that is not a read is refused.
 */

import { readFileSync } from "node:fs";

const FIX = new URL("../../engine/fixtures/", import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, FIX), "utf8"));

const META = { "": read("meta-main.json"), xyz: read("meta-xyz.json"), para: read("meta-para.json"), io: read("meta-io.json"), mkts: read("meta-mkts.json"), ...read("meta-empty.json") };
const DEXES = read("perp-dexs.json");
const SPOT = read("spot.json");

/** Tuesday 3 November 2026, 10:00 in New York. */
export const NOW = Date.UTC(2026, 10, 3, 15, 0, 0);

const CTX = {};
for (const [, [meta, ctxs]] of Object.entries(META)) meta.universe.forEach((u, i) => (CTX[u.name] = ctxs[i]));
for (const ctx of SPOT[1]) CTX[ctx.coin] = ctx;
const priceOf = (coin) => Number(CTX[coin]?.midPx ?? CTX[coin]?.markPx ?? 0);
const sig = (x) => Number(x.toPrecision(6)).toString();
const PERIOD = { "1m": 60_000, "3m": 180_000, "5m": 300_000, "15m": 900_000, "30m": 1_800_000, "1h": 3_600_000, "2h": 7_200_000, "4h": 14_400_000, "8h": 28_800_000, "12h": 43_200_000, "1d": 86_400_000, "3d": 259_200_000, "1w": 604_800_000, "1M": 2_592_000_000 };

function book(coin) {
  const mid = priceOf(coin);
  const step = Number((mid / 10_000).toPrecision(2));
  const size = (i) => sig((50_000 / mid) * (1 + i * 0.5));
  return { coin, time: NOW, levels: [Array.from({ length: 20 }, (_, i) => ({ px: sig(mid - step * (i + 0.5)), sz: size(i), n: 3 + i })), Array.from({ length: 20 }, (_, i) => ({ px: sig(mid + step * (i + 0.5)), sz: size(i), n: 2 + i }))] };
}

function candles(coin, interval, start, end) {
  const period = PERIOD[interval];
  const out = [];
  for (let t = Math.floor(start / period) * period; t <= end && out.length < 5_000; t += period) {
    const o = priceOf(coin) * (1 + 0.002 * Math.sin(t / period / 7));
    const c = priceOf(coin) * (1 + 0.002 * Math.sin((t / period + 1) / 7));
    out.push({ t, T: t + period - 1, s: coin, i: interval, o: sig(o), c: sig(c), h: sig(Math.max(o, c) * 1.0005), l: sig(Math.min(o, c) * 0.9995), v: "12.5", n: 40 });
  }
  return out;
}

export function infoOf(body, now = NOW) {
  switch (body?.type) {
    case "perpDexs":
      return DEXES;
    case "metaAndAssetCtxs":
      return META[body.dex ?? ""] ?? null;
    case "perpConciseAnnotations":
    case "predictedFundings":
      return [];
    case "spotMetaAndAssetCtxs":
      return SPOT;
    case "l2Book":
      return CTX[body.coin] ? book(body.coin) : null;
    case "recentTrades":
      return Array.from({ length: 40 }, (_, i) => ({ coin: body.coin, side: i % 3 === 0 ? "A" : "B", px: sig(priceOf(body.coin)), sz: "0.5", time: now - i * 1_000, tid: i }));
    case "candleSnapshot":
      return candles(body.req.coin, body.req.interval, body.req.startTime, body.req.endTime);
    case "fundingHistory": {
      const rate = Number(CTX[body.coin]?.funding ?? 0);
      const rows = [];
      for (let t = Math.ceil(body.startTime / 3_600_000) * 3_600_000; t <= (body.endTime ?? now) && rows.length < 500; t += 3_600_000) rows.push({ coin: body.coin, fundingRate: String(rate * (1 + 0.2 * Math.sin(t / 3_600_000))), premium: "0.0001", time: t });
      return rows;
    }
    default:
      return null;
  }
}

/** A `fetch` that answers Hyperliquid's `/info` from the record, writing down each read; nothing else is answered. */
export function recordedHyperliquid() {
  const asked = [];
  const fetch = async (url, init = {}) => {
    if (!/\/info$/.test(String(url))) return new Response("not a read", { status: 599 });
    const body = JSON.parse(String(init.body));
    asked.push(body);
    return new Response(JSON.stringify(infoOf(body)), { status: 200, headers: { "content-type": "application/json" } });
  };
  return { fetch, asked };
}
