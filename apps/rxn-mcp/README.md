# RXN MCP

Hyperliquid perps for your AI. An [MCP](https://modelcontextprotocol.io) server that lets Claude, Codex, Cursor, Gemini
CLI or your own agent read every market RXN trades — crypto, stocks, indices, commodities, FX, pre-IPO — the screener,
funding, any account's positions and risk, the size for a risk and the calendar. With trading turned on, it places
orders through a key you approved, under limits you signed in your wallet. The key cannot withdraw.

- **Read only by default.** Twelve tools, public data, nothing signed. `--read-only` makes it certain.
- **Paper first.** `--paper`: the same trade tools against $10,000 of play money on live prices — no key, nothing sent.
- **Orders only under your mandate.** Every action is a preview, then an execute, checked against the limits you signed.
- **Your key stays with you.** It is made on your computer and never leaves it — or there is no key, and each action
  comes back as a link that fills the ticket on [rxn.gg](https://rxn.gg), where you send it.

> **Not published yet.** `@rxn/mcp` is a working name. The `@rxn` scope on npm is not RXN's, so whatever npm serves
> under that name is someone else's code: never run it with `npx`. Every command here and every file in
> [`configs/`](configs/) starts a build of the server on your computer, `node /path/to/apps/rxn-mcp/dist/rxn-mcp.js`:
> put the path of yours there.
>
> ```bash
> cd apps/rxn && npm ci                        # the layers the server is built from
> cd ../rxn-mcp && npm ci && npm run build     # dist/rxn-mcp.js — the server in one file
> node dist/rxn-mcp.js --read-only             # what an AI app starts
> ```
>
> In PowerShell (Windows PowerShell 5.1 has no `&&`):
>
> ```powershell
> cd apps\rxn; npm ci
> cd ..\rxn-mcp; npm ci; npm run build
> node dist\rxn-mcp.js --read-only
> ```
>
> The build bundles the chart core, which this copy does not carry; `node --no-warnings src/cli.ts` runs the server from
> its source without it — every read tool works, the paper account does not.

RXN makes no promise of profit. Leverage can lose all of a position's margin.

## Connect — read only, one command

| App | Command |
| --- | --- |
| Claude Code | `claude mcp add rxn --scope user -- node /path/to/apps/rxn-mcp/dist/rxn-mcp.js --read-only` |
| Codex | `codex mcp add rxn -- node /path/to/apps/rxn-mcp/dist/rxn-mcp.js --read-only` |
| Gemini CLI | `gemini mcp add -s user rxn node -- /path/to/apps/rxn-mcp/dist/rxn-mcp.js --read-only` |
| Cursor | `~/.cursor/mcp.json` — [`configs/cursor.mcp.json`](configs/cursor.mcp.json), or the one-tap link in [`configs/README.md`](configs/README.md) |
| Claude Desktop | Settings → Developer → Edit Config — [`configs/claude-desktop.json`](configs/claude-desktop.json) |

Then ask: *"What are the biggest movers among stocks on Hyperliquid right now?"*

From a program, with the official TypeScript SDK:

```ts
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const rxn = new Client({ name: 'my-agent', version: '1.0.0' });
await rxn.connect(new StdioClientTransport({ command: 'node', args: ['/path/to/apps/rxn-mcp/dist/rxn-mcp.js', '--read-only'] }));
const size = await rxn.callTool({ name: 'size_for_risk', arguments: { coin: 'ETH', side: 'long', stop: 3900, riskUsd: 50 } });
```

## Hosted at rxn.gg/mcp — nothing to install (live)

The same read tools and `preview_order`, served by rxn.gg itself over Streamable HTTP — no key, no sign-in, no
session, nothing to run on your computer. Live: rxn.gg serves it, and its `tools/list` answers with
13 tools — 14 while its receipts are on, `verify_receipt` the fourteenth.

```bash
claude mcp add --transport http rxn https://rxn.gg/mcp
```

Limits per address: 30 tool calls a minute, 600 an hour. It keeps nothing but those counters, under a hash of the address.

**Released only while rxn.gg reads its links.** Without a key, a preview links to rxn.gg's ticket with the whole order,
and rxn.gg fills a ticket from such a link only while its hosted server is on: one switch for both. So `npm publish`
asks rxn.gg/mcp first and stops unless it answers (`scripts/publish-guard.mjs`).

## Skills

Four [Agent Skills](https://agentskills.io) teach an AI to use the tools well: `rxn-markets`, `rxn-size-from-risk`,
`rxn-trade-under-mandate` and `rxn-connect`. Copy them to where your apps read Skills:

```bash
node /path/to/apps/rxn-mcp/dist/rxn-mcp.js skills
```

This folder is also a Claude Code plugin (`.claude-plugin/`) and a Gemini CLI extension (`gemini-extension.json`).

## Paper — practise without money

```bash
claude mcp add rxn-paper --scope user -- node /path/to/apps/rxn-mcp/dist/rxn-mcp.js --paper
```

The six trade tools trade a paper account: Hyperliquid's live prices, its fees and RXN's, leverage ceilings, funding,
liquidation and Guard, kept in `~/.rxn/paper.json` on your computer. Every answer says `paper: true`; nothing is sent.
The paper book stands on the chart core, which this copy does not carry: here the server starts and reads, and the
paper book does not load.

## Trading within limits you sign

```bash
node /path/to/apps/rxn-mcp/dist/rxn-mcp.js connect
```

It makes an agent key on your computer and prints a link to rxn.gg/agents/connect, where your wallet approves the key
and signs its limits — markets, the most it may lose, leverage, days. The code the page gives back is your mandate.
`doctor` then checks the key, the mandate and the approval. Every action is `preview_…`, then `execute_preview`.

## Tools

| Tool | What it gives |
| --- | --- |
| `list_markets`, `screen_markets` | every market by class, with price, change, volume, open interest, funding; the screener |
| `get_market`, `get_order_book`, `get_recent_trades`, `get_candles` | one market now: prices, depth, trades, candles |
| `get_funding`, `get_spot_basis` | funding now, predicted and across venues; the perp against its spot pair |
| `get_account` | any public address: value, positions on every dex, liquidation distance, Guard, orders |
| `size_for_risk`, `quote_order` | a size from a stop and a loss; an order's full cost before anyone signs |
| `get_events` | earnings, US data, Fed decisions, market closures — and RXN's suggested leverage through each |
| `preview_order`, `preview_close`, `preview_cancel`, `preview_protection`, `execute_preview`, `get_mandate` | trading: on paper, or under a mandate |

Market names are Hyperliquid's: `BTC`, `kPEPE`, HIP-3 markets with their dex — `xyz:TSLA`, `xyz:SP500`.

## Privacy Policy

The server serves its privacy policy at **`/privacy`** and its terms at **`/terms`**; the text lives in `src/legal.ts`.
In short: no account, no sign-in, no cookies. It receives each tool call's name and arguments — never your conversation,
files or memory — uses them only to read Hyperliquid's public API, and writes no log of calls. Contact: support@rxn.gg.

## More

Modes, every tool, the features built and off by default, the catalog build for a public host, all settings and what
holds before every signature: [guide/agent-server.md](../../guide/agent-server.md) and
[guide/mandate.md](../../guide/mandate.md). `node --no-warnings src/cli.ts --help` lists every flag.
