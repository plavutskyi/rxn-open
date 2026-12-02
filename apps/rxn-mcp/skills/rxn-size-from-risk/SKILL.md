---
name: rxn-size-from-risk
description: Size a Hyperliquid perps trade from the dollars a person accepts to lose and where their stop is, with RXN's own ticket arithmetic — size, margin, both fees, liquidation price and the round-trip cost check — before anyone signs. Use it when someone asks how big a position should be, what a stop costs, or whether an order makes sense at a given leverage.
compatibility: Needs RXN's MCP server (node /path/to/apps/rxn-mcp/dist/rxn-mcp.js) connected to the AI app; read tools only, no key.
---

# Sizing from risk

Start from the loss the person accepts, not from the size they want. The stop decides the size.

## Steps

1. **Ask for what is missing**: the market, the side, the stop price and the dollars they accept to lose if the stop is hit. Do not pick a stop for them.
2. **`size_for_risk`** with `coin`, `side`, `stop`, `riskUsd` (and `leverage` if they named one). It returns the size in coins, its value, the margin, and the loss at the stop with fees on both sides.
3. **`quote_order`** with the same market, side and size (or `riskUsd` and `sl`). Give `address` when they want it checked against their own account's free margin. It returns the liquidation price, the dollars at risk, an hour of funding and RXN's cost check.
4. **Check before you say "fine"**:
   - The liquidation price must be beyond the stop. If it is not, the leverage is too high for this stop: lower it and quote again.
   - RXN does not open an order whose open-and-close costs more than a tenth of its margin. If the quote says so, the stop is too tight or the size too small.
   - For stocks, indices, commodities and FX, read `get_events`: earnings or a closed market can gap the price past the stop.
   - Funding is paid every hour; on a long hold it adds up. `get_funding` shows the rate.
5. **Say it in one line**, then the detail. For example, a BTC long at 105,000 with a stop at 104,500 and $30 at risk: "0.05 BTC (≈ $5,250, $1,050 margin at 5×). If the stop fills, you lose about $30 with fees. Liquidation near 85,000, far past the stop." Use the numbers the tools return, never these.

## Words to keep

- A stop limits the loss only when it fills near its price. A fast market or a gap can fill it worse.
- These are the numbers now. Say when you read them.
- Never say the trade will work, and never size so the person "makes back" a loss.
