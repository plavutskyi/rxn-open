/**
 * Every perpetual Hyperliquid lists — its own and every HIP-3 dex — read
 * from its API, never from a list in the code.
 *
 * - **The dexes.** `perpDexs` answers a list: its first entry is null —
 *   Hyperliquid's own perps — and every other one is a builder-deployed dex
 *   (HIP-3), its index being its place in that list. On 31.10 ten were
 *   listed and four traded; a dex listed with no live market is kept, so it
 *   shows the moment it comes alive — without a new release.
 * - **The markets.** `metaAndAssetCtxs` per dex (`dex` names it; without
 *   it, Hyperliquid's own). A HIP-3 market's coin carries its dex
 *   («xyz:TSLA»), and so do its book, its trades and its candles.
 * - **The asset id** an order names: Hyperliquid's own perps by their index
 *   in the meta; a HIP-3 market by `100000 + dex index · 10000 + index in
 *   its meta` (for-developers/api/asset-ids). An order under a wrong id
 *   trades another market, so a market whose coin is not of the dex it was
 *   read from, or whose index would spill into the next dex's ids, is left
 *   out rather than numbered.
 *
 * - **Growth mode**: a deployer may put a HIP-3 market in growth mode,
 *   and Hyperliquid then takes 90 % or less of its usual fee there
 *   (trading/fees). The meta says it per market — `growthMode: "enabled"`;
 *   without it, or with anything else, the market is not in growth mode. RXN
 *   takes 0.5 bps on such a market and 2 bps elsewhere (`ticket.ts`).
 * - **Fills** of every dex (`parseDexFills`): `userFills` names a HIP-3 fill
 *   by its dex («xyz:TSLA»); the futures engine's reader keeps Hyperliquid's
 *   own perps only.
 *
 * Reads only. Margin lives per dex: a HIP-3 market trades on the USDC the
 * account holds on that dex (`clearinghouseState` with `dex`), moved there
 * from its perps with Hyperliquid's `sendAsset` — which the person's wallet
 * signs, never RXN's key (`dex-money.ts`).
 * `info.ts` is the futures engine's own, byte for byte; this module reads
 * beyond its first dex through it.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { parseMarkets, type InfoFetch, type PerpFill, type PerpMarket } from "./info.ts";

/** The first asset id of the HIP-3 dexes. */
export const HIP3_ASSET_BASE = 100_000;
/** Each HIP-3 dex numbers its markets within a block of this many ids. */
export const HIP3_DEX_STRIDE = 10_000;
/** The first asset id of spot pairs: `10000 + the pair's index` (`spot.ts`). */
export const SPOT_ASSET_BASE = 10_000;

/** A perp dex as `perpDexs` lists it. */
export type PerpDex = Readonly<{
  /** Its place in `perpDexs`: 0 — Hyperliquid's own perps; 1 and on — HIP-3 dexes. */
  index: number;
  /** «» for Hyperliquid's own; a HIP-3 dex's short name — the prefix of its coins and the `dex` of its reads. */
  name: string;
  fullName: string;
  deployer: string | null;
  oracleUpdater: string | null;
  feeRecipient: string | null;
  /** The cap of open interest per coin, in dollars, as its deployer set it. */
  oiCaps: Readonly<Record<string, number>>;
}>;

/** A market of any perp dex, with the id an order names. */
export type DexMarket = PerpMarket &
  Readonly<{
    /** The dex's short name: «» for Hyperliquid's own perps. */
    dex: string;
    dexIndex: number;
    /** Its index in its own dex's meta — `asset` for Hyperliquid's own perps, the last four digits of a HIP-3 id. */
    indexInMeta: number;
    /** The coin without its dex: «TSLA» of «xyz:TSLA». */
    symbol: string;
    /** In growth mode, as the dex's meta says (`growthMode: "enabled"`): never on Hyperliquid's own perps. */
    growth: boolean;
    /** The share its deployer adds to Hyperliquid's fee (`deployerFeeScale`, 1 — as much again); null on Hyperliquid's own perps or when not said. */
    feeScale: number | null;
  }>;

export type DexRead =
  | Readonly<{ dex: PerpDex; ok: true; collateralToken: number | null; markets: readonly DexMarket[] }>
  | Readonly<{ dex: PerpDex; ok: false; error: string }>;

const DEX_NAME = /^[a-z0-9]{1,16}$/;
const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const text = (value: unknown): string | null => (typeof value === "string" && value.length > 0 ? value : null);
const num = (value: unknown): number | null => {
  const n = typeof value === "string" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/* ------------------------------------------------------- asset ids -- */

/** The asset id of a perp: its index on Hyperliquid's own dex; `100000 + dex · 10000 + index` on a HIP-3 dex. */
export function perpAssetId(dexIndex: number, indexInMeta: number): number {
  if (!Number.isSafeInteger(dexIndex) || dexIndex < 0) throw new Error("A dex is its index in perpDexs.");
  if (!Number.isSafeInteger(indexInMeta) || indexInMeta < 0) throw new Error("A market is its index in its meta.");
  if (dexIndex === 0) return indexInMeta;
  if (indexInMeta >= HIP3_DEX_STRIDE) throw new Error("A HIP-3 dex numbers at most 10000 markets.");
  return HIP3_ASSET_BASE + dexIndex * HIP3_DEX_STRIDE + indexInMeta;
}

/** The asset id of a spot pair: `10000 + its index`. */
export function spotAssetId(index: number): number {
  if (!Number.isSafeInteger(index) || index < 0 || SPOT_ASSET_BASE + index >= HIP3_ASSET_BASE) throw new Error("A spot pair is its index in spotMeta.");
  return SPOT_ASSET_BASE + index;
}

export type AssetRef = Readonly<{ kind: "perp"; dexIndex: number; indexInMeta: number }> | Readonly<{ kind: "spot"; index: number }>;

/** What an asset id names — the inverse of `perpAssetId` and `spotAssetId`. */
export function assetRef(asset: number): AssetRef | null {
  if (!Number.isSafeInteger(asset) || asset < 0) return null;
  if (asset >= HIP3_ASSET_BASE) {
    const offset = asset - HIP3_ASSET_BASE;
    const dexIndex = Math.floor(offset / HIP3_DEX_STRIDE);
    return dexIndex === 0 ? null : { kind: "perp", dexIndex, indexInMeta: offset % HIP3_DEX_STRIDE };
  }
  if (asset >= SPOT_ASSET_BASE) return { kind: "spot", index: asset - SPOT_ASSET_BASE };
  return { kind: "perp", dexIndex: 0, indexInMeta: asset };
}

/** The dex a coin belongs to: «xyz» of «xyz:TSLA», «» of «BTC». */
export function dexOfCoin(coin: string): string {
  const at = coin.indexOf(":");
  return at > 0 ? coin.slice(0, at) : "";
}

/** An info read of one dex: `dex` only for a HIP-3 dex — Hyperliquid's own is the read without it. */
export function dexBody<T extends Readonly<Record<string, unknown>>>(body: T, dex: string): T | (T & Readonly<{ dex: string }>) {
  return dex === "" ? body : { ...body, dex };
}

/* ------------------------------------------------------------ dexes -- */

function caps(value: unknown): Readonly<Record<string, number>> {
  const out: Record<string, number> = {};
  if (!Array.isArray(value)) return out;
  for (const entry of value) {
    if (!Array.isArray(entry) || entry.length < 2) continue;
    const coin = text(entry[0]);
    const cap = num(entry[1]);
    if (coin && cap !== null) out[coin] = cap;
  }
  return out;
}

/**
 * `perpDexs`: Hyperliquid's own perps first (index 0, a null entry), then each
 * HIP-3 dex at its own index. An entry without a usable name is skipped, and
 * the others keep their indexes — an index is the dex's place in the list,
 * never its place among the ones read. A name listed twice is dropped both
 * times: which index its markets take could not be told. Null when the
 * answer is not a list.
 */
export function parsePerpDexs(body: unknown): readonly PerpDex[] | null {
  if (!Array.isArray(body) || body.length === 0) return null;
  const out: PerpDex[] = [];
  const named = body.slice(1).map((raw) => text(record(raw)?.name));
  const twice = new Set(named.filter((name, at) => name !== null && named.indexOf(name) !== at));
  body.forEach((raw, index) => {
    if (index === 0) {
      out.push({ index: 0, name: "", fullName: "Hyperliquid", deployer: null, oracleUpdater: null, feeRecipient: null, oiCaps: {} });
      return;
    }
    const entry = record(raw);
    const name = text(entry?.name);
    if (!entry || !name || !DEX_NAME.test(name) || twice.has(name)) return;
    out.push({
      index,
      name,
      fullName: text(entry.fullName) ?? name,
      deployer: text(entry.deployer)?.toLowerCase() ?? null,
      oracleUpdater: text(entry.oracleUpdater)?.toLowerCase() ?? null,
      feeRecipient: text(entry.feeRecipient)?.toLowerCase() ?? null,
      oiCaps: caps(entry.assetToStreamingOiCap),
    });
  });
  return out;
}

/* ---------------------------------------------------------- markets -- */

/**
 * `metaAndAssetCtxs` of one dex, each market with its asset id. A market of
 * another dex than the one read (its coin's prefix says), or one past the
 * dex's 10000 ids, is left out: numbered, it would name another market. A
 * delisted market only with `delisted` (`parseMarkets`), marked.
 */
export function parseDexMarkets(body: unknown, dex: PerpDex, { delisted = false }: Readonly<{ delisted?: boolean }> = {}): readonly DexMarket[] | null {
  /* A delisted market only where asked: a way out of a position the venue still holds there (`parseMarkets`). */
  const markets = parseMarkets(body, { delisted });
  if (!markets) return null;
  const growing = growthMarkets(body);
  const scales = feeScales(body);
  const out: DexMarket[] = [];
  for (const market of markets) {
    if (dexOfCoin(market.coin) !== dex.name) continue;
    if (dex.index > 0 && market.asset >= HIP3_DEX_STRIDE) continue;
    out.push({
      ...market,
      asset: perpAssetId(dex.index, market.asset),
      dex: dex.name,
      dexIndex: dex.index,
      indexInMeta: market.asset,
      symbol: dex.name === "" ? market.coin : market.coin.slice(dex.name.length + 1),
      growth: dex.index > 0 && growing.has(market.coin),
      feeScale: dex.index > 0 ? (scales.get(market.coin) ?? null) : null,
    });
  }
  return out;
}

/** A meta's markets, each with its entry as Hyperliquid wrote it. */
function universeOf(body: unknown): readonly Readonly<{ name: string; item: Record<string, unknown> }>[] {
  const meta = Array.isArray(body) ? record(body[0]) : record(body);
  const universe = Array.isArray(meta?.universe) ? meta.universe : [];
  const out: { name: string; item: Record<string, unknown> }[] = [];
  for (const raw of universe) {
    const item = record(raw);
    const name = text(item?.name);
    if (item && name) out.push({ name, item });
  }
  return out;
}

/** The coins a meta lists in growth mode: `growthMode` exactly «enabled» — anything else, or nothing, is not. */
export function growthMarkets(body: unknown): ReadonlySet<string> {
  return new Set(universeOf(body).filter(({ item }) => item.growthMode === "enabled").map(({ name }) => name));
}

/** The share each market's deployer adds to Hyperliquid's fee (`deployerFeeScale`, "1.0"), where the meta says it. */
export function feeScales(body: unknown): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  for (const { name, item } of universeOf(body)) {
    const scale = num(item.deployerFeeScale);
    if (scale !== null && scale >= 0) out.set(name, scale);
  }
  return out;
}

/** A HIP-3 perp's coin as fills and books name it: a dex's short name, a colon, its symbol. */
const HIP3_COIN = /^[a-z0-9]{1,16}:[^:/@\s]+$/;

/**
 * `userFills` across every perp dex — Hyperliquid's own and each HIP-3 dex
 * («xyz:TSLA») — with Hyperliquid's fee and the builder's on each, the
 * futures engine's reading (`info.ts`, `parseFills`) widened past its first
 * dex. Spot fills («@107», «PURR/USDC») are not perps, and a fee paid in
 * another token than USDC is not dollars: both left out, as there.
 */
export function parseDexFills(body: unknown): readonly PerpFill[] | null {
  if (!Array.isArray(body)) return null;
  const out: PerpFill[] = [];
  for (const raw of body) {
    const f = record(raw);
    const coin = text(f?.coin);
    const time = num(f?.time);
    const price = num(f?.px);
    const size = num(f?.sz);
    const perp = coin !== null && (HIP3_COIN.test(coin) || !/[:/@]/.test(coin));
    if (!f || !coin || !perp || (typeof f.feeToken === "string" && f.feeToken !== "USDC") || time === null || price === null || size === null) continue;
    out.push({
      coin,
      time,
      price,
      size,
      side: f.side === "B" ? "buy" : "sell",
      direction: typeof f.dir === "string" ? f.dir : "",
      /* Hyperliquid's `fee` is the total with the builder's inside: split once, so a sum of both never counts it twice. */
      fee: (num(f.fee) ?? 0) - (num(f.builderFee) ?? 0),
      builderFee: num(f.builderFee) ?? 0,
      closedPnl: num(f.closedPnl) ?? 0,
      startPosition: num(f.startPosition),
      hash: typeof f.hash === "string" ? f.hash : "",
      orderId: num(f.oid) ?? 0,
      tradeId: num(f.tid) ?? 0,
    });
  }
  return out;
}

/** The spot token a dex's margin is held in (`collateralToken` of its meta), or null when the meta does not say. */
export function parseCollateralToken(body: unknown): number | null {
  const meta = Array.isArray(body) ? record(body[0]) : null;
  const token = num(meta?.collateralToken);
  return token !== null && Number.isSafeInteger(token) && token >= 0 ? token : null;
}

/** The info read of one dex's markets. */
export function marketsBody(dex: PerpDex) {
  return dexBody({ type: "metaAndAssetCtxs" }, dex.name);
}

/** How many dexes are read at once: eleven dexes on 31.10 cost about 220 of Hyperliquid's 1200 weight a minute. */
const AT_ONCE = 4;

/**
 * Every perp dex and its markets: `perpDexs`, then `metaAndAssetCtxs` of each.
 * A dex whose read fails is said so (`ok: false`) and the others stand; a
 * listed dex with no live market reads as an empty list. Throws only when
 * the list of dexes itself cannot be read.
 */
export async function readAllPerps(info: InfoFetch, signal?: AbortSignal): Promise<readonly DexRead[]> {
  const dexes = parsePerpDexs(await info({ type: "perpDexs" }, signal));
  if (!dexes) throw new Error("Hyperliquid's list of dexes is not a list.");
  const out: DexRead[] = new Array(dexes.length);
  let next = 0;
  const worker = async () => {
    while (next < dexes.length) {
      const at = next++;
      const dex = dexes[at];
      try {
        const body = await info(marketsBody(dex), signal);
        const markets = parseDexMarkets(body, dex);
        out[at] = markets ? { dex, ok: true, collateralToken: parseCollateralToken(body), markets } : { dex, ok: false, error: "not a meta" };
      } catch (error) {
        out[at] = { dex, ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, dexes.length) }, worker));
  return out;
}

/** Every live market of every dex that answered, Hyperliquid's own first, each dex in its order. */
export function allDexMarkets(reads: readonly DexRead[]): readonly DexMarket[] {
  return reads.flatMap((read) => (read.ok ? read.markets : []));
}
