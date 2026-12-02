# Changelog

What changes in this copy of RXN's code. What changes on the live site, feature by feature, is at
[rxn.gg/changelog](https://rxn.gg/changelog).

Each release here is one commit made from RXN's own repository: the files the allowlist lets out, as they are there.

## Unreleased — the first open copy

- **The terminal** (`apps/rxn`): perpetuals on Hyperliquid's own markets and on HIP-3 markets — stocks, indices,
  commodities, FX, pre-IPO — the order book, the ticket with the full cost before the click, Guard on every position,
  the simple ticket, the Scalp desk, algorithms (Chase, Scale, TWAP), bots on paper and live, outcome markets (HIP-4),
  the portfolio and its risk, twelve languages.
- **The engine** (`apps/rxn/engine`): orders, fees, risk, Guard, liquidation, mandates, signing and recorded history, in
  plain TypeScript, held byte for byte to Hyperliquid's SDK vectors where it signs.
- **The MCP server** (`apps/rxn-mcp`): twelve read tools, paper trading, trading under a signed mandate, a hosted catalog
  build.
- **The SDK** (`apps/rxn-sdk`) and **an agent template** (`apps/rxn-agent-template`).
- **The desktop app** (`apps/rxn-desktop`): rxn.gg in windows of its own, Tauri 2.
- Not in this copy: the chart core (another product's package), RXN's recorded trades, the operations around the site.
