---
name: rxn-markets
description: Read Hyperliquid perps markets through RXN's MCP tools — find a market's exact name, rank markets, read one market's price, book, trades, candles, funding and spot basis, check the calendar before stocks or indices, and read any public account's positions and risk. Use it whenever someone asks about a Hyperliquid market, a mover, funding, liquidity or a wallet's positions.
compatibility: Needs RXN's MCP server (node /path/to/apps/rxn-mcp/dist/rxn-mcp.js) connected to the AI app; read tools only, no key.
---

# Reading markets with RXN

RXN's read tools answer from Hyperliquid's live public data. They sign nothing and place nothing.

## Pick the tool

| The question | Tool | Notes |
| --- | --- | --- |
| "What is the exact name of …?" | `list_markets` with `search` | Names are Hyperliquid's: `BTC`, `kPEPE`, `xyz:TSLA`. Use the name it returns, exactly. |
| "What's moving / busiest / paying funding?" | `screen_markets` | `view`: `movers`, `volume`, `funding`, `equities`. Floors keep thin markets out. |
| "Tell me about one market" | `get_market` | Price, 24h change, volume, open interest, funding, leverage limits, spread, fees. |
| "Is it liquid?" | `get_order_book` | Spread and dollars resting within 0.5%, 1% and 2% of the middle. |
| "Who is pushing it?" | `get_recent_trades` | Buy and sell volume among the latest trades. |
| Levels and history | `get_candles` | Up to 500 candles a call, newest last. |
| Cost of holding, carry | `get_funding` | Positive funding: longs pay shorts. Per hour, per 8h, per year. |
| Perp against spot | `get_spot_basis` | Crypto with a liquid spot pair only. |
| Stocks, indices, commodities, FX | `get_events` | Earnings, CPI, jobs, Fed, market closures, and RXN's suggested leverage through each. |
| "What does wallet 0x… hold?" | `get_account` | Positions on every dex, liquidation distance, stops, flags. Public data. |

## How to answer

1. Find the exact name first when the person says it loosely ("Tesla", "the S&P").
2. Read, then say what the data shows, with its time. Prices move: say "at 14:05 UTC", not "now" an hour later.
3. Give the number the person needs first, then one or two that explain it. Leave the rest unless asked.
4. For a stock, index, commodity or FX market, check `get_events` before saying anything about holding it overnight or over a weekend.
5. When a tool answers with an error, say what it said in plain words; do not guess the number instead.

## What not to do

- Do not forecast prices or say how a trade will turn out. Describe what is, and the risk on both sides.
- Do not present funding or basis as free income: funding changes every hour and can turn against a position.
- Do not invent a market name. If `list_markets` does not find it, say so.
- Leverage can lose all of a position's margin. Say so when leverage comes up.
