/**
 * A market's capitalisation: the price times the coins in circulation — only where RXN can say it honestly.
 * Beyond Hyperliquid's own tokens, the supplies of other coins and the shares of US companies come from public sources
 * read on RXN's server (`caps.ts`); this module keeps the venue's own and the arithmetic.
 *
 * The one source the page itself reads is Hyperliquid (`lib/csp.ts`): `spotMetaAndAssetCtxs` gives each spot token's
 * `circulatingSupply`. That number is the market's own only for a token that **lives on Hyperliquid** — its supply is
 * the venue's ledger. Checked 5.11.2026 against the venue's answer:
 *
 * - HYPE (Hyperliquid's own token) and PURR (its first, canonical) — the circulating supply is the token's whole story;
 *   still, a coin's cap is CoinGecko's count wherever the server has it, HYPE too — one
 *   method for every coin, the figure people see on other sites; the ledger stands only where the server has none;
 * - a bridged copy (Unit's UBTC, UETH, USOL…) carries the bridge's supply, not Bitcoin's or Ether's: 21M «UBTC» would
 *   make BTC worth $1.69T against the ~19.9M coins that exist; never used;
 * - a spot token that only shares a perp's name (TRUMP, BERA, MON on the spot side trade at a different price) is another
 *   coin altogether; and deployers' tokens give supplies off by orders of magnitude (STABLE: $48B). Never used.
 *
 * So the list is the venue's own tokens, by name (`CAP_TOKENS`); the pair read is the busiest USDC pair of a token of that
 * name — several deployers named a token HYPE — and its price must stand within 5% of the perp's mark, or the market has
 * no cap here. Stocks, indices, commodities, FX: no supply on Hyperliquid — `caps.ts` says what else counts, never a guess.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** The tokens whose circulating supply Hyperliquid keeps as their own: perp coin → spot token. */
export const CAP_TOKENS: Readonly<Record<string, string>> = { HYPE: 'HYPE', PURR: 'PURR' };

/** How far the spot pair's price may stand from the perp's mark and still be the same coin. */
export const SAME_COIN = 0.05;

/** Where a supply was read: Hyperliquid's ledger, CoinGecko's or CoinPaprika's list, a company's report at SEC EDGAR. */
export type CapSource = 'hyperliquid' | 'coingecko' | 'coinpaprika' | 'sec';

/**
 * A market's supply: the coins (or shares) in circulation, by the perp's unit. `spotPrice` is the venue's spot price the
 * perp's mark must stand with (`supplyFor`); a source matched on the server has none — it was matched there. `asOf` is
 * the filing date of a company's report.
 */
export type Supply = Readonly<{ token: string; circulating: number; total: number | null; spotPrice: number | null; at: number; source: CapSource; asOf: string | null }>;
export type Supplies = Readonly<Record<string, Supply>>;

const num = (value: unknown): number | null => {
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/**
 * The answer to `{ type: 'spotMetaAndAssetCtxs' }` as the supplies of `CAP_TOKENS`, by perp coin; a token not there, or
 * with no circulating supply, is left out. The contexts are matched to their pairs by name, never by place in the list.
 */
export function parseSupplies(body: unknown, at: number): Supplies {
  if (!Array.isArray(body) || body.length < 2) return {};
  const [meta, ctxs] = body as [unknown, unknown];
  const m = meta && typeof meta === 'object' ? (meta as Record<string, unknown>) : null;
  if (!m || !Array.isArray(m.tokens) || !Array.isArray(m.universe) || !Array.isArray(ctxs)) return {};
  const tokens = new Map<number, string>();
  for (const t of m.tokens as unknown[]) {
    const r = t && typeof t === 'object' ? (t as Record<string, unknown>) : null;
    if (r && typeof r.index === 'number' && typeof r.name === 'string') tokens.set(r.index, r.name);
  }
  const byPair = new Map<string, Record<string, unknown>>();
  for (const c of ctxs as unknown[]) {
    const r = c && typeof c === 'object' ? (c as Record<string, unknown>) : null;
    if (r && typeof r.coin === 'string') byPair.set(r.coin, r);
  }
  const usdc = [...tokens].find(([, name]) => name === 'USDC')?.[0];
  const wanted = new Map(Object.entries(CAP_TOKENS).map(([coin, token]) => [token, coin]));
  const best = new Map<string, { volume: number; supply: Supply }>();
  for (const u of m.universe as unknown[]) {
    const r = u && typeof u === 'object' ? (u as Record<string, unknown>) : null;
    if (!r || typeof r.name !== 'string' || !Array.isArray(r.tokens) || r.tokens.length !== 2) continue;
    const base = tokens.get(r.tokens[0] as number);
    if (!base || r.tokens[1] !== usdc) continue;
    const coin = wanted.get(base);
    const ctx = byPair.get(r.name);
    if (!coin || !ctx) continue;
    const circulating = num(ctx.circulatingSupply);
    const spotPrice = num(ctx.markPx) ?? num(ctx.midPx);
    const volume = num(ctx.dayNtlVlm) ?? 0;
    if (circulating === null || !(circulating > 0) || spotPrice === null || !(spotPrice > 0)) continue;
    const before = best.get(coin);
    if (before && before.volume >= volume) continue;
    const total = num(ctx.totalSupply);
    best.set(coin, { volume, supply: { token: base, circulating, total: total !== null && total > 0 ? total : null, spotPrice, at, source: 'hyperliquid', asOf: null } });
  }
  return Object.fromEntries([...best].map(([coin, b]) => [coin, b.supply]));
}

/** A market's supply, if it has one here and, for the venue's own token, the spot pair's price stands with the mark (`SAME_COIN`). */
export function supplyFor(supplies: Supplies, coin: string, mark: number | null): Supply | null {
  const s = supplies[coin];
  if (!s || mark === null || !(mark > 0)) return null;
  return s.spotPrice === null || Math.abs(s.spotPrice - mark) / mark <= SAME_COIN ? s : null;
}

/** The market cap at `price`: the price times the coins in circulation; null without a supply. */
export function capAt(supply: Supply | null, price: number | null): number | null {
  if (!supply || price === null || !(price > 0)) return null;
  return price * supply.circulating;
}

/**
 * The supplies the page uses: the server's (`caps.ts`: CoinGecko, else CoinPaprika, else SEC) for every market it matched —
 * one method for every coin, HYPE too. Hyperliquid's own ledger stands for the venue's tokens
 * (`CAP_TOKENS`) only where the server has no supply of that token. Either way a token has one cap on every venue a
 * market of it trades: the server's for its own perp, else the server's for any venue's market of it, else the ledger.
 */
export function mergeSupplies(own: Supplies, read: Supplies): Supplies {
  const out: Record<string, Supply> = { ...own, ...read };
  for (const [coin, token] of Object.entries(CAP_TOKENS)) {
    const one = read[coin] ?? Object.values(read).find((s) => s.token === token) ?? own[coin];
    if (!one) continue;
    for (const [c, s] of Object.entries(out)) if (s.token === token) out[c] = one;
    out[coin] = one;
  }
  return out;
}
