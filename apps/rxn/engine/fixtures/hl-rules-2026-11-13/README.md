# Hyperliquid's answers of 13.11.2026

Read from Hyperliquid's public API on 13.11.2026 and cut down for the engine's tests (`twap-state`, `margin-rule`,
`hyperp`, `dex-permit`, `venue-rules`). Shapes, field names and numbers are Hyperliquid's own; every address is replaced by
a made-up one. No test reaches the network.

| File | Read | What it holds |
| --- | --- | --- |
| `twap-history-running.json` | mainnet `twapHistory` | one account's newest entries: two TWAPs that run (their «activated» entries say `executedSz` 0.0) and four that ended |
| `twap-states.json` | mainnet WebSocket, `twapStates` | the same account's frame of the same seconds: the two running TWAPs with what each has sent |
| `twap-history-bounded.json` | mainnet `twapHistory` | whole sequences of TWAPs with a price bound (`stopPx`) or a trigger, from several accounts: «waitingForTrigger» then «activated» on 13 November, «activated» then «finished» short of its size on 12 November, «activated» then «terminated», «activated» then «stopped» on 29 October — before the bound became a limit — a trigger never reached, and an «error» |
| `meta-main.json` | mainnet `metaAndAssetCtxs` | six markets of Hyperliquid's own dex with their contexts and margin tables: BTC, ETH, SOL, ATOM, HPOS (delisted), XTEN |
| `meta-testnet.json` | testnet `metaAndAssetCtxs` | BTC, ZRO, BANANA, XTEN: strictly isolated markets that are and are not hyperps |
| `meta-hip3.json` | mainnet `metaAndAssetCtxs` per dex | the whole universe of each HIP-3 dex with a live market (xyz, para, io, mkts), by dex; margin tables and contexts left out |
| `user-star-state.json` | testnet `userStarState` | `recorded` — every kind of answer seen over about a hundred accounts; `documented` — the example of Hyperliquid's documentation, whose shape differs |
| `perp-dexs-testnet.json` | testnet `perpDexs` | the first entry (null) and five dexes: four that the recorded states name, one ordinary |

Each account's entries in the TWAP files stand under one made-up address; `twap-history-bounded.json` joins several
accounts' entries into one list.
