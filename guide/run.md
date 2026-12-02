# Run it

Node.js 24 and npm 10.9. Every package installs on its own, from its own lock. Nothing here needs a key.

## The engine

```bash
cd apps/rxn/engine
npm ci
npm run typecheck
node --test --no-warnings "**/*.test.mjs"
```

About 1,500 tests in under a minute, from Hyperliquid's answers recorded in `fixtures/` and the SDK's own signature
vectors. No network.

## The terminal

```bash
cd apps/rxn
npm ci
npm test          # about 4,000 tests: stores, pages, dictionaries, the trade tools
npm run dev       # http://localhost:3600/trade
```

<img src="../apps/rxn/public/docs-shots/ticket2/en.webp" alt="The ticket: side, amount, leverage, and the margin, liquidation price and fee before the click" width="420">

What you get without any setting: the terminal on Hyperliquid's mainnet data — markets, the book, trades, any public
account — with trading off. The chart is a stand-in that says so: the chart core is another product's package and this
copy does not carry it. The build swaps in the site's own stand-ins (`lib/chart/no-core`) at the core's five entry points.

## Trade on Hyperliquid's testnet

Copy [`.env.example`](../.env.example) to `apps/rxn/.env.local`, keep `NEXT_PUBLIC_RXN_NETWORK=testnet`, and start the
terminal again. Testnet trades unless `RXN_PAUSED=true`.

1. Get testnet USDC from Hyperliquid's testnet faucet for a wallet you control.
2. Connect that wallet on <http://localhost:3600/trade> and press «Enable trading»: the wallet signs two approvals — the
   RXN key in this browser and the builder fee's ceiling. Nothing else is ever asked of it to trade.
3. Place an order. The ticket shows the full cost on the live book before the click; Guard stands on what it opens.

Mainnet trades only when a build says `RXN_PAUSED=false` on purpose: a missing variable or a typo keeps it read only.

## The build

```bash
cd apps/rxn
npm run build     # next build, then the static pages' CSP
```

The build checks no types it has not got (the chart core's). The site's own types are checked where the core is.

## The agent server, the SDK, the template

```bash
cd apps/rxn && npm ci                              # the MCP server reads the site's layers
cd ../rxn-mcp && npm ci && npm test
node --no-warnings src/cli.ts --read-only          # twelve read tools on stdio
cd ../rxn-sdk && npm ci && npm run typecheck && npm test
cd ../rxn-agent-template && npm ci && npm test
```

Then [the agent server](agent-server.md) and [an agent's mandate](mandate.md).

## The desktop app

Rust 1.88 or later, then:

```bash
cd apps/rxn-desktop
npm ci
npm test            # the bridge in every window: keys, notifications, windows, the key store
npm run test:rust   # the shell: addresses, windows, layout, permissions
npm run dev         # rxn.gg/trade in a window of its own
```

On Windows it needs Visual Studio Build Tools (C++) and WebView2. The installers are unsigned until a signing certificate
is set up; [`apps/rxn-desktop`](../apps/rxn-desktop) says how a release is checked.

## When something does not work

| You see | Why, and what to do |
| --- | --- |
| `npm ci` refuses the lock | an npm older than 10.9: `npm install -g npm@10.9.8` |
| a test says it skipped a part | that part needs the chart core or a recorded file this copy does not carry; the run's log says which |
| the chart says it is not here | expected: the chart core is not in this copy |
| «Enable trading» is not offered | the build is on mainnet without `RXN_PAUSED=false`, or on testnet with `RXN_PAUSED=true` |
| Hyperliquid answers 429 | its weight limit is per internet address and shared with every tab of RXN you have open: wait a minute |
