# Elysium's sources, recorded for the tests

What GeckoTerminal, DexScreener and DefiLlama answer about Elysium (Kinetiq's L2, chain 99901), as the tests of RXN's
Elysium reads use it. **Not a live recording:** each file is built by hand in the shape the source's public API
documentation gives — field names, numbers as strings where the source sends strings, JSON:API `data` / `included` for
GeckoTerminal, a plain list of pairs for DexScreener's `v1` routes, `date` in seconds for DefiLlama. The addresses of
new tokens (`0x1111…`, `0x2222…`, `0x3333…`) and of pools (`0x4000…`, `0xaaaa…`) are made up; the canonical tokens —
WHYPE, USDC, KNTQ — are at the addresses Elysium's own documentation gives (`../chain.ts`, each with its page). kHYPE is
in no file: no page of the documentation names its address on Elysium. The numbers are an illustration, not a record of
the market — KNTQ's price here says nothing of KNTQ's.

**The live shape, as seen on 11 November 2026** (these files were written without a live read of GeckoTerminal or
DexScreener; the shape is the one seen that day): Elysium's new pools are Uniswap v4's and Montra's —
20 of the 20 newest — named by a **32-byte pool id** (`0x` + 64 hex), not a contract's address, and quoted in **native
HYPE**, the zero address, not WHYPE. The files follow it: every pool of `gt-new-pools.json` has a 32-byte id
(`0x4000…0001` to `…0004`) on «Uniswap V4 (Elysium)» or «Montra», and HYPE (`0x0000…0000`) on one side; KNTQ's deepest
pool (`0xaaaa…aaaa`, 32 bytes) is the same pool on both sources and quotes native HYPE, beside a 20-byte one
(`0xbbbb…`, `0xcccc…`); HYPE's deepest pair on DexScreener is a v4 pool of native HYPE (`0xdddd…dddd`). `recorded.mjs`
can also turn every pool id into a form no reader knows (`poolIds: "unknown"`) — what the 32-byte ids were to RXN's
first reader — and put HYPE's pool price where a test needs it (`hypePoolUsd`).

| File | The request it answers |
| --- | --- |
| `gt-new-pools.json` | `GET api.geckoterminal.com/api/v2/networks/elysium/new_pools?include=base_token,quote_token,dex&page=1` — with a young pool under $1 000, a copy of USDC's symbol, a pool whose new token is the quote, and one pool of another network that must be left out |
| `gt-token-pools-kntq.json` | `GET …/networks/elysium/tokens/<KNTQ>/pools?include=base_token,quote_token,dex&page=1` |
| `gt-token-info-kntq.json` | `GET …/networks/elysium/tokens/<KNTQ>/info` — `holders.count`, `holders.distribution_percentage.top_10` |
| `gt-simple-prices.json` | `GET …/simple/networks/elysium/token_price/<HYPE>,<WHYPE>` — native HYPE (the zero address) and WHYPE in one request |
| `ds-token-pairs-kntq.json` | `GET api.dexscreener.com/token-pairs/v1/elysium/<KNTQ>` — one pair GeckoTerminal also lists, one it does not, one of another chain |
| `ds-tokens-hype.json` | `GET api.dexscreener.com/tokens/v1/elysium/<HYPE>,<WHYPE>` — a v4 pair where native HYPE is the base, a pair where WHYPE is, and a deeper one native HYPE only quotes |
| `llama-bridge.json` | `GET api.llama.fi/protocol/kinetiq-elysium-bridge` — `tvl`, `tokens` (HYPE), per chain and in all |
| `llama-chain-tvl.json` | `GET api.llama.fi/v2/historicalChainTvl/Elysium%20Kinetiq` |
| `gt-token-info-frog.json` | `GET …/networks/elysium/tokens/<FROG>/info` — the radar's holders of a new token: 152, the ten largest 71.24 % |
| `gt-top-pools.json` | `GET …/networks/elysium/pools?include=base_token,quote_token,dex&page=1&sort=h24_volume_usd_desc` — the board's busiest pools: KNTQ's and FROG's, from the files above |
| `gt-pool-trades-kntq.json` | `GET …/networks/elysium/pools/<KNTQ's pool>/trades` — the board's swaps: eight by three made-up traders, one of another network and one with no sender (not counted) |

Elysium's RPC and Hyperliquid are answered in code (`../recorded.mjs`): blocks one a second up to block 150 000 — the
chain itself makes one every 100 ms; a second keeps the tests' arithmetic plain — and the engine's own record of
Hyperliquid's lists for HYPE's mark. The RPC's live shape was seen on 11 November 2026 (`eth_chainId` 0x1863d, a batch
answered as a list, a throttled call as `error.code -32017` inside it).

To take them again from the live APIs: read each request of the table, compare the shapes with these files, and say
here on what day they were read.

The Elysium section's records were written the same way, by hand in the documented shapes, on
17 November 2026, without a live read: none of the sources could be reached where they were written. NEWT's new pool
says its liquidity is all locked (`locked_liquidity_percentage`), and the simple prices name USDC and KNTQ too. The RPC
answers the section's calls in code (`../recorded.mjs`): FROG's contract with `mint(address,uint256)` in its dispatcher,
NEWT an EIP-1967 proxy whose implementation has none, and a made-up wallet's 2.5 HYPE, 150.5 USDC and 1 000 KNTQ.
