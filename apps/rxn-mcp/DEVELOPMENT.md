# RXN MCP — development

For work on this package in RXN's repository. The package's own README is [`README.md`](README.md); it is what npm
shows, so it names no internal record.

## Build and pack

The package runs from one file, `dist/rxn-mcp.js`: `scripts/build.mjs` bundles `src/cli.ts`, the layers of `apps/rxn` it
imports, the core's paper executor the practice book runs on (`@ryntra/core`'s `chart/replay/paper.js` alone — never the
replay's React controls beside it) and the few functions of viem the trading stage uses (`src/trading/crypto.ts`) into plain JavaScript — Node does
not strip types inside `node_modules`, so `src/*.ts` cannot be the published entry. Source comments are dropped (they
are notes for this repository); the licence notices of bundled code stay at the end.

```bash
npm run build          # dist/rxn-mcp.js
npm run sync           # configs/, .claude-plugin/, gemini-extension.json and every command in README and Skills, from package.json
npm pack               # prepack: build, then sync --check; the tarball holds dist/, skills/, configs/, the manifests, README
```

The name and version are in `package.json` only (`src/package.ts` reads them at run time), and whether the package is
published: `"private": true` — not yet. The name is a placeholder until a name is chosen. The `@rxn` scope on npm is
not RXN's, so while `private` stands nothing starts the package by its name:

- **What the server prints** (`connect`, `doctor`, `--help`, the notes) starts the file this process runs — `node
  <dist/rxn-mcp.js>`, or `node --no-warnings <src/cli.ts>` in the repository (`launchOf` in `src/package.ts`). Published, it
  is `npx -y <name>` (on Windows `cmd /c npx …`); a Windows path is quoted for cmd and PowerShell, not sh.
- **What `npm run sync` writes**: `configs/` and every command in README.md and the Skills start
  `node /path/to/apps/rxn-mcp/dist/rxn-mcp.js` (the person's own path goes there); the Claude Code plugin and the Gemini
  CLI extension start the build in their own folder (`${CLAUDE_PLUGIN_ROOT}/dist/rxn-mcp.js`,
  `${extensionPath}${/}dist${/}rxn-mcp.js`). With `private` out, the same `npm run sync` turns all of it into
  `npx -y <name>`; put `private` back, and it is the build again, byte for byte (a test holds both ways).

To publish — only on an explicit go-ahead: change the name, take `private` out (`tests/package.test.mjs` holds it, so its two
lines go with it), `npm run sync`, set `AGENTS.package` in `apps/rxn/lib/docs.ts` to the same name (a test holds the two —
that turns on the commands on rxn.gg/docs/agents and the run card), and take out by hand the «Not published yet» notes of
README.md and `skills/rxn-connect/SKILL.md` (sync drops the one in `configs/README.md`); the tests then hold that they are
gone. The SDK's notes (`apps/rxn-sdk`, which starts no server by itself until then) go with them.

`"private": true` makes npm refuse `npm publish` whatever the flags, `--ignore-scripts` included; `npm pack` and `npx` from
the tarball work as before. Behind it, `scripts/publish-guard.mjs` stops `npm publish` unless `RXN_MCP_PUBLISH` is the exact
`name@version` — and while rxn.gg/mcp is a 404: a keyless preview's link carries the whole order, which rxn.gg reads only
with its hosted server on (README, «Hosted at rxn.gg/mcp»).

`tests/package.test.mjs` packs the tarball, installs it in an empty folder outside this repository, starts the server from
it with `npx`, checks that the commands it prints start that build and never `npx`, and that nothing private went in.

The tests are written for Windows as well as Linux and macOS (CI runs them on both Linux and Windows): a child gets `childEnv()` (`tests/shell.mjs` — PATH and what Windows needs to
start a process), `npm` and `npx` go through `runNpm()` (on Windows they are `.cmd` files, which Node starts only through a
shell), and a path is made with `path.join`, never with `/`.

## Test

```bash
cd apps/rxn && npm ci            # RXN's packages: the engine's own imports and the types
cd ../rxn-mcp && npm ci
npm test                          # protocol, stdio, HTTP, every tool on recorded Hyperliquid answers, mandate, key, orders end to end, what the mandate holds against, x402, CLI, guard, the catalog build, paper
npm run typecheck
```

The tests never reach the network: Hyperliquid answers from the engine's fixtures and recorded answers
(`tests/fixtures/README.md`), listing stops as live testnet does, and every signed action is checked against the approved
agent with the engine's own `recoverL1Signer`. The live runs — reads on mainnet, an agent's trade on testnet — are
scripts kept outside this package.

| Path | What |
| --- | --- |
| `src/protocol.ts` | MCP over JSON-RPC: handshake, versions, tools, errors |
| `src/schema.ts` | the tools' argument schemas and their check — RXN's one copy, `apps/rxn/lib/reads/schema.ts`, re-exported |
| `src/stdio.ts`, `src/http.ts` | transports: stdio; Streamable HTTP with sessions, Origin check, CORS, size limit, the address's pace |
| `src/rate.ts` | the pace: calls a minute per session (`protocol.ts`) and requests a minute per address |
| `src/pages.ts`, `src/legal.ts` | the pages beside `/mcp`: the server and its tools, the privacy policy, the terms |
| `src/hl.ts` | Hyperliquid: reads with a weight budget and shared lists (`apps/rxn/lib/reads/hl.ts`), sending signed actions |
| `src/market.ts` | every market of every dex with its class (RXN's parsers) — `apps/rxn/lib/reads/market.ts`, re-exported |
| `src/tools/read.ts` | stage 1: the twelve read tools — names, words and schemas over RXN's shared reads (`apps/rxn/lib/reads/read.ts`; an account by its public address in `account.ts` there), the same functions the public REST at rxn.gg/v1 runs |
| `src/trading/` | stage 2: the mandate, the key, RXN's switch and builder, the tools, the page where the wallet signs the mandate; the tools' contract (`contract.ts`: arguments, `PREVIEW_MS`, `goesOut` — no signer) |
| `src/paper/` | `--paper`: the paper account over RXN Practice's books and account (`apps/rxn/lib/practice/{account,book,rules,drafts,ledger,guard}.ts`), its file and lock; the six trade tools against it, with the live tools' own arguments; the `paper` command |
| `src/x402.ts` | paid calls (off) |
| `src/server.ts`, `src/cli.ts` | assembly (the catalog build too); the command line |
| `src/connect.ts`, `src/doctor.ts`, `src/skills.ts` | the commands `connect`, `doctor`, `skills` |
| `src/clients.ts` | each AI app's command and config file for the server |
| `src/keyfile.ts`, `src/package.ts` | where `connect` keeps the key and the mandate; the package's name and version |
| `src/trading/crypto.ts` | the only door to viem |
| `scripts/build.mjs`, `scripts/sync.mjs`, `scripts/publish-guard.mjs` | the bundle; what is made from `package.json`; the stop on `npm publish` |
| `skills/`, `configs/`, `.claude-plugin/`, `gemini-extension.json` | what goes into the package beside the bundle |

It imports RXN's own layers, never a copy: the reads it shares with rxn.gg/v1 (`apps/rxn/lib/reads/`), the engine (`apps/rxn/engine`), the trade tools
(`apps/rxn/lib/trading/tools/`), unified accounts (`apps/rxn/lib/trading/unified.ts`), the market, screener, spot,
calendar and book parsers, Practice's pure layers and the chart's candle parser (paper) — never a page, a store, a
component, Practice's page module (`lib/practice/engine.ts`) or the browser's key (`tests/x402-cli-guard.test.mjs`).

Paper (`src/paper/account.ts`) runs Practice's books with Practice's own account around them —
`apps/rxn/lib/practice/account.ts`, the module the page's engine (`engine.ts`, a browser module) runs on too: the
figures, what a book stands on, one cross position, the checks before an order, the journal's lines, a kept position
closed. What is the server's own: Hyperliquid's candles as the clock (closed minutes whole; the minute of an action up to
it, and after it once it closes — a read never moves a book on), the Guard as a stop on the book, the file and its lock.
The six tools' arguments, `PREVIEW_MS` and `goesOut` live in `src/trading/contract.ts`, which brings no signer: paper
takes them from there, never from `trading/tools.ts`.
`tests/paper.test.mjs` holds the cycle and that paper never reaches anything live. An agent over stdio on recorded data,
end to end, is run in RXN's own repository.
