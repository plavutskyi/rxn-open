# Recorded Hyperliquid for the MCP tests

The tests never reach the network. Hyperliquid answers from:

- **`apps/rxn/engine/fixtures/`** — `perpDexs`, `metaAndAssetCtxs` of every dex, `spotMetaAndAssetCtxs`: the shape of the
  live answers of 31.10.2026, prices an illustration, growth
  mode and deployer share as in the live `meta` of 01.11.
- **`unified-account-2026-11-01.json`** — a made-up unified account in the shape Hyperliquid answered on mainnet 1.11 (18.41
  USDC in spot, zeros in the perps state) — a case met on mainnet.
- **`annotations.json`** — `perpConciseAnnotations` as answered 31.10 (spelled as sent), for the fixtures' markets.
- **`predicted-fundings.json`** — `predictedFundings` in its shape (a delisted coin still listed, Binance without Bybit).
- Books, trades, candles, funding history, accounts with positions and orders, fills and funding payments are written
  by `tests/venue.mjs` in Hyperliquid's documented shapes from each market's listed price — deterministic, not prices.
