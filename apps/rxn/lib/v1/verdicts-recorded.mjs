/**
 * The recorded Hyperliquid of the verdicts' tests, on top of the record every read is tested on
 * (`recorded.mjs` here, `apps/rxn-mcp/tests/venue.mjs` for the MCP server): the same answers, and two things the record
 * lacks for a verdict to have something to say —
 *
 * - **a second venue of Tesla**: `flx:TSLA` on Felix Exchange (a dex the record lists with no live market), not in growth
 *   mode, its price 0.14 % above `xyz:TSLA` and its book four times as wide — so `best_venue` compares two venues of one
 *   asset, as the terminal's switch lists them (`lib/market/names.ts`);
 * - **a cap of open interest on `xyz:TSLA`**: $41M, as a deployer sets it (`perpDexs`, `assetToStreamingOiCap`), with
 *   $39.6M open — so `pretrade_check` has a cap to say.
 *
 * Shapes as Hyperliquid answers them; the numbers an illustration, not data. Wraps a `fetch`: what it does not answer
 * goes to the record it wraps.
 */

const sig = (x) => Number(x.toPrecision(6)).toString();

/** Felix's market of Tesla, in its dex's `metaAndAssetCtxs`. */
export const FLX_TSLA = { name: "flx:TSLA", szDecimals: 3, maxLeverage: 10, marginTableId: 10, onlyIsolated: true, marginMode: "strictIsolated", deployerFeeScale: "1.0" };
export const FLX_TSLA_CTX = { funding: "0.0000125", openInterest: "2210.0", prevDayPx: "452.0", dayNtlVlm: "8400000.0", premium: "0.0001", oraclePx: "448.9", markPx: "448.9", midPx: "448.9", impactPxs: ["448.8", "449.0"], dayBaseVlm: "0.0" };
/** The cap on `xyz:TSLA`'s open interest, in dollars. */
export const XYZ_TSLA_CAP = 41_000_000;

function bookAround(coin, mid, step, time) {
  const size = (i) => sig((20_000 / mid) * (1 + i * 0.5));
  return { coin, time, levels: [Array.from({ length: 20 }, (_, i) => ({ px: sig(mid - step * (i + 0.5)), sz: size(i), n: 2 + i })), Array.from({ length: 20 }, (_, i) => ({ px: sig(mid + step * (i + 0.5)), sz: size(i), n: 1 + i }))] };
}

/** The verdicts' venue: `fetch` answering as the record, with Felix's Tesla and the cap on XYZ's. */
export function verdictVenue(fetch, now) {
  return async (url, init = {}) => {
    const href = String(url);
    if (!href.endsWith("/info")) return fetch(url, init);
    const body = JSON.parse(String(init.body));
    const answer = (value) => new Response(JSON.stringify(value), { status: 200, headers: { "content-type": "application/json" } });
    if (body.type === "metaAndAssetCtxs" && body.dex === "flx") {
      const [meta, ctxs] = await (await fetch(url, init)).json();
      return answer([{ ...meta, universe: [...meta.universe, FLX_TSLA] }, [...ctxs, FLX_TSLA_CTX]]);
    }
    if (body.type === "l2Book" && body.coin === "flx:TSLA") return answer(bookAround("flx:TSLA", Number(FLX_TSLA_CTX.midPx), 0.18, now()));
    if (body.type === "perpDexs") {
      const dexes = await (await fetch(url, init)).json();
      return answer(dexes.map((d) => (d && d.name === "xyz" ? { ...d, assetToStreamingOiCap: [...d.assetToStreamingOiCap, ["xyz:TSLA", `${XYZ_TSLA_CAP}.0`]] } : d)));
    }
    return fetch(url, init);
  };
}
