<p align="center">
  <img src="apps/rxn/public/landing/poster/desk-en.webp" alt="RXN's terminal on a desktop screen: a chart, the order book and the ticket of a perpetual on Hyperliquid" width="100%">
</p>

<h1 align="center">RXN</h1>

<p align="center">
  <b>A trader's whole day on Hyperliquid, in one terminal.</b><br>
  Perpetuals on crypto, stocks, indices, gold and FX — a plan for the day, a screener, the terminal, a scalper desk,
  bots, AI agents and a journal. An engine checks every order before your key signs it.
</p>

<p align="center">
  <a href="https://rxn.gg"><b>Open rxn.gg</b></a> ·
  <a href="https://youtu.be/YrDykEtUdSQ"><b>Product demo (2:50)</b></a> ·
  <a href="https://youtu.be/kTkwBRzsSHs">Pitch (1:36)</a> ·
  <a href="ARCHITECTURE.md">Architecture</a>
</p>

<p align="center">
  <a href="https://rxn.gg"><img alt="live: rxn.gg" src="guide/badges/live.svg"></a>
  <img alt="built on Hyperliquid" src="guide/badges/hyperliquid.svg">
  <img alt="agents: MCP" src="guide/badges/mcp.svg">
  <img alt="TypeScript 5.9" src="guide/badges/typescript.svg">
  <img alt="Next.js 15" src="guide/badges/next.svg">
  <img alt="Node.js 24" src="guide/badges/node.svg">
</p>

## The trader's day

Live on Hyperliquid mainnet since November 1, 2026, in twelve languages, on the web, Windows and Android (Solana dApp
Store). No account to make: Demo gives $10,000 of paper money on live prices; to trade for real, connect a wallet.

<table>
  <tr>
    <td width="50%"><img src="guide/screens/today.webp" alt="Today: the market in one line, the day's events and the markets worth a look"><br><b>Today</b> — the market in one line, the day's events, the markets worth a look.</td>
    <td width="50%"><img src="guide/screens/screener.webp" alt="Screener: every market ranked by what moves it, with the reason in words"><br><b>Screener</b> — every market ranked, with the reason in words and a plan to take.</td>
  </tr>
  <tr>
    <td><img src="guide/screens/terminal.webp" alt="The terminal: chart, order book and ticket with Guard"><br><b>Terminal</b> — chart, book and ticket; Guard shows the most you can lose before you sign.</td>
    <td><img src="guide/screens/desk.webp" alt="The scalper desk: chart and order-book ladder, click to place"><br><b>Scalper desk</b> — charts and book ladders side by side, one click to place.</td>
  </tr>
  <tr>
    <td><img src="guide/screens/bots.webp" alt="Bots: grid, DCA and market-making, tried in Demo first"><br><b>Bots</b> — grid, DCA and market-making, tried in Demo before money.</td>
    <td><img src="guide/screens/agents.webp" alt="Agents: an arena of AI agents trading under signed mandates"><br><b>Agents</b> — AI agents trade only within the mandate your wallet signed.</td>
  </tr>
  <tr>
    <td><img src="guide/screens/journal.webp" alt="Journal: result after costs, discipline and a calendar of the month"><br><b>Journal</b> — every trade after costs, discipline and what to change tomorrow.</td>
    <td><img src="guide/screens/apps.webp" alt="Get RXN: Windows, Solana Seeker and Android, home-screen shortcut"><br><b>Everywhere</b> — Windows app, Solana Seeker and Android, a home-screen shortcut.</td>
  </tr>
</table>

## What RXN holds to

| What RXN holds to | How the code keeps it |
| --- | --- |
| **Your money stays in your Hyperliquid account.** | RXN holds no funds. The key that trades for you lives in your browser and cannot withdraw: Hyperliquid itself refuses it. |
| **The engine checks every order before it is signed.** | Size, leverage, the venue's own rules, your day limit, the sanctions list and the fee — in one TypeScript package, the same in the page, the agent server and the tests. |
| **An agent trades only within the mandate you signed.** | Markets, the most it may lose, leverage and days, signed in your wallet. Every action is a preview, then an execute that is checked again. |

## How it fits together

<p align="center"><img src="guide/schemes/layers.svg" alt="Three layers: people and agents use the terminal, the MCP server or the desktop app; the engine decides; Hyperliquid settles" width="100%"></p>

The screens ask, the engine decides, Hyperliquid matches and settles. Every order and every fee is public on
Hyperliquid's chain. Eight schemes — the way of an order, the keys, an agent's mandate, Guard, fees, the packages — are in
[ARCHITECTURE.md](ARCHITECTURE.md).

## Run it

You need Node.js 24 and npm 10.9 (`engines` and `packageManager` in [package.json](package.json)). Each package has its
own lock and installs on its own.

```bash
cd apps/rxn/engine && npm ci && node --test --no-warnings "**/*.test.mjs"
```

The engine's tests, about 1,500, pass in under a minute: no network, no key.

```bash
cd .. && npm ci && npm test
```

The site's tests, about 4,000, from recorded and synthetic answers.

```bash
npm run dev
```

The terminal at <http://localhost:3600/trade> on Hyperliquid's live data, read only. To trade on Hyperliquid's testnet,
see [`.env.example`](.env.example). The chart is a stand-in here: its core is another product's package (below).

```bash
cd ../rxn-mcp && npm ci && node --no-warnings src/cli.ts --read-only
```

An MCP server with twelve read tools on stdio. Add it to Claude, Codex, Cursor or Gemini CLI: [guide/agent-server.md](guide/agent-server.md).

More — testnet trading, the build, the desktop app — in [guide/run.md](guide/run.md).

## What is where

| Folder | What it is |
| --- | --- |
| [`apps/rxn`](apps/rxn) | the terminal, rxn.gg: Next.js pages, the terminal's blocks, twelve languages |
| [`apps/rxn/engine`](apps/rxn/engine) | the engine: orders, fees, risk, Guard, liquidation, mandates, signing — pure TypeScript |
| [`apps/rxn-mcp`](apps/rxn-mcp) | the MCP server: markets, accounts and risk for agents; orders only under a signed mandate |
| [`apps/rxn-sdk`](apps/rxn-sdk) | a thin TypeScript client for the REST API at rxn.gg/v1 and the MCP server |
| [`apps/rxn-agent-template`](apps/rxn-agent-template) | an agent from nothing: one rule, a mandate on paper, the SDK |
| [`apps/rxn-desktop`](apps/rxn-desktop) | RXN on the desktop: rxn.gg in windows of its own (Tauri 2) |
| [`guide`](guide) | how to run it, the engine, an agent's mandate, the agent server |

## Security and keys

<p align="center"><img src="guide/schemes/keys.svg" alt="Three keys: your wallet, the RXN key in the browser, an agent's key on your computer" width="100%"></p>

- **Your wallet** approves the RXN key, the builder fee's ceiling and an agent's mandate. RXN never holds it.
- **The RXN key** is made in your browser and sealed there (AES-GCM under a non-extractable WebCrypto key). It trades for
  1 to 7 days and cannot withdraw. «Turn off» removes it at once.
- **An agent's key** is made on your computer and trades only within the mandate your wallet signed.
- **No secret in this repository**, and no workflow here reads one. Report a vulnerability privately: [SECURITY.md](SECURITY.md).

The code has not been audited by an independent firm yet.

## Not in this copy

- **The chart core**, another product's closed package: no package of this copy lists it: `npm ci` installs the rest and
  never looks for it, and the site builds with its own stand-ins in the core's place (`apps/rxn/lib/chart/no-core`): they
  draw no chart and say so. So it builds, but it does not typecheck here, and the tests that load the core run where it is.
- **RXN's recorded trades** and the tests that read them: a real trade leads to its account.
- **The operations around the site**: its admin, publishing, the scheduled jobs that keep its data, and every key and
  deployment setting.

Each CI run says in its summary what this copy does not check.

## License

The source is published to be read, run and checked; all rights are reserved until a `LICENSE` file is added here. Third-party fonts, logos and packages keep their own terms: [NOTICE.md](NOTICE.md).

## Risks

Perpetual futures are leveraged: a position can lose all of its margin, and a fast market can close it past its stop.
RXN makes no promise of profit, and nothing here is financial advice. Changes are in [CHANGELOG.md](CHANGELOG.md);
contributions are welcome: [CONTRIBUTING.md](CONTRIBUTING.md).
