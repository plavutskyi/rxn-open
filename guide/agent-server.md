# The agent server

`apps/rxn-mcp` is an [MCP](https://modelcontextprotocol.io) server: it lets Claude, Codex, Cursor, Gemini CLI or a
program of yours read every market RXN trades and, with trading turned on, trade under a mandate the person signed. It
reads the site's own layers and the engine by path, so every number is the terminal's. Its package README is the short
version: [`apps/rxn-mcp`](../apps/rxn-mcp).

## Modes

| Start it with | What it serves |
| --- | --- |
| `--read-only` | the twelve read tools; refuses to start beside a key, a mandate or trading |
| `--paper` | the trade tools against $10,000 of play money on live prices, kept in `~/.rxn/paper.json`; nothing sent |
| `--trading` with `RXN_AGENT_KEY_FILE` and `RXN_MANDATE` | the trade tools on a real account, within the signed mandate |
| `--http` | any of the above over Streamable HTTP at `http://127.0.0.1:3720/mcp` |
| `--catalog` | read and check only, for a public host; refuses trading, keys, mandates and paid calls |
| `--testnet` | Hyperliquid's testnet |

A switch is on for `1`, `true`, `yes`, `on`; off for nothing, `0`, `false`, `no`, `off`. Anything else — a typo, an
unknown flag, `--name=value` — refuses to start: a misspelt switch never leaves a live server running.

## Tools

| Read (always) | What it gives |
| --- | --- |
| `list_markets`, `screen_markets` | every market by class — crypto, stocks, indices, commodities, FX, pre-IPO — and the screener |
| `get_market`, `get_order_book`, `get_recent_trades`, `get_candles` | one market now: prices, depth, trades, candles |
| `get_funding`, `get_spot_basis` | funding now and predicted, across venues; a perp against its spot pair |
| `get_account` | any public address: value, positions on every dex, liquidation distance, Guard, orders |
| `size_for_risk`, `quote_order` | «I can lose $X at this stop» → a size; an order's full cost before anyone signs |
| `get_events` | earnings, US data, Fed decisions, market closures, and the leverage RXN suggests through each |

| Trade (paper or a mandate) | What it does |
| --- | --- |
| `preview_order`, `preview_close`, `preview_cancel`, `preview_protection` | what would be sent and what it costs, with an id |
| `execute_preview` | sends that preview, after every check again |
| `get_mandate` | the limits in force, what is spent, the positions and their Guard |

Every answer is JSON in `structuredContent`, the same text in `content`. A tool that cannot do what was asked answers
`isError: true` with the reason in words.

## Built, off by default

Each of these is in the code and tested, and stays off until its switch is on.

| Switch | What it adds |
| --- | --- |
| `RXN_ELYSIUM_READS` | five read tools for Elysium, an L2 of Hyperliquid's |
| `RXN_VERDICTS` | four ready answers in one call: what holding a position costs, how risky an order is |
| `RXN_WIRE` | `get_market_wire`: what is new on a market |
| `RXN_PREDICT_BOTS_LIVE` | outcome markets (HIP-4): events, a book, shares held, a buy previewed and never bought |
| `RXN_RECEIPTS` | a signed receipt on every read and `verify_receipt`, to check any answer later |
| `RXN_MCP_REDUCE_ONLY` | the night watch: a mandate that may only make risk smaller |
| `RXN_SKILLS` | skills, memory and passports: an agent's rules as versioned files, and what each version really did |
| `RXN_MCP_X402` | x402: paid calls for deeper data, paid per call |

## Hosted at rxn.gg/mcp

The same read tools and a keyless `preview_order`, served by rxn.gg over Streamable HTTP: no key, no sign-in, nothing to
install. Limits per address: 30 tool calls a minute, 600 an hour. A keyless preview is a link that fills rxn.gg's ticket
with the whole order, where the person signs it.

```bash
claude mcp add --transport http rxn https://rxn.gg/mcp
```

## Your own agent

Any MCP client works. With the official TypeScript SDK:

```ts
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const rxn = new Client({ name: 'my-agent', version: '1.0.0' });
await rxn.connect(new StdioClientTransport({ command: 'node', args: ['apps/rxn-mcp/src/cli.ts', '--read-only'] }));
const movers = await rxn.callTool({ name: 'screen_markets', arguments: { view: 'movers', class: 'stocks', limit: 5 } });
```

[`apps/rxn-sdk`](../apps/rxn-sdk) wraps the server and rxn.gg's REST API with types; [`apps/rxn-agent-template`](../apps/rxn-agent-template)
is an agent from nothing on top of it.

## The settings that matter

| Variable | What |
| --- | --- |
| `RXN_AGENT_KEY_FILE` | the file `connect` made with the agent key — local only, never over HTTP without a token |
| `RXN_MANDATE` | the signed mandate: a file's path or its JSON |
| `RXN_MCP_DAY_LIMIT` | the account's day limit: `loss=100,volume=50000,leverage=5` |
| `RXN_MCP_TOKEN` | a bearer token every HTTP request must carry; required for HTTP with an agent key |
| `RXN_MCP_WEIGHT` | the share of Hyperliquid's weight a minute this server may spend (100–1,200) |
| `RXN_MCP_PAPER_FILE` | where the paper account is kept |

`node --no-warnings apps/rxn-mcp/src/cli.ts --help` lists every flag and variable.

## Privacy

The server receives a tool call's name and arguments — a market, numbers, a public address — never the conversation. It
reads Hyperliquid's public API with them, writes no log of calls, and keeps a session's counters in memory only. The full
policy is served by the server itself at `/privacy`.
