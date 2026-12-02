# RXN SDK

A thin TypeScript client for [RXN](https://rxn.gg) — perps on Hyperliquid — for your bot or your AI agent:

- **REST** — every route of the free, read-only API at `rxn.gg/v1`, typed from its own OpenAPI document.
- **Webhooks** — check RXN's signature on a delivery, or mount a whole endpoint in one line; ids shared across instances
  in Redis.
- **MCP** — RXN's MCP server over stdio, **paper first**: the trade tools against $10,000 of imaginary money on
  Hyperliquid's live prices, nothing signed or sent.
- **Agents** — RXN's tools for any agent framework, each behind a **mandate on paper**, with examples for the Claude
  Agent SDK, the OpenAI Agents SDK, LangGraph and the Vercel AI SDK.

RXN's server works out every number — sizes, fees, liquidation, the dollars at risk. The SDK carries them and compares
them with your limits; it never computes one of its own. No dependencies; Node.js 22 or later.

> **Not published yet.** `@rxn/sdk` is a working name: the package goes to npm, under its final name, only on RXN's
> word. Until then, use it from this folder (see [Development](#development)). The `@rxn` scope on npm is not RXN's:
> what npm serves under these names is someone else's. RXN's MCP server is not on npm yet either, so the SDK never starts
> one by itself: you name the command — [run it from a copy](#run-rxns-mcp-server).

RXN makes no promise of profit. Leverage can lose all of a position's margin.

## REST — `rxn.gg/v1`

```ts
import { createRest } from '@rxn/sdk';

const rxn = createRest(); // https://rxn.gg/v1 — no key

const btc = await rxn.getMarket({ coin: 'BTC' });
const size = await rxn.sizeForRisk({ coin: 'BTC', side: 'long', stop: 95_000, riskUsd: 50, leverage: 3 });
const movers = await rxn.screenMarkets({ view: 'movers', class: 'stocks', limit: 5 });
console.log(btc.price, size.size, size.lossAtStopUsd, movers.rows.map((r) => r.coin));
```

Each method is an operation of [`openapi.json`](openapi.json) — the copy of `rxn.gg/v1/openapi.json` the types are drawn
from — under its `operationId`: `listMarkets`, `getMarket`, `getOrderBook`, `getCandles`, `getFunding`, `sizeForRisk`,
`getRecentTrades`, `getSpotBasis`, `getEvents`, `screenMarkets`, `getIndex`, `getOpenApi`, and the webhooks' five. Path
and query parameters go in one object, under the document's names; the answer is the document's type, untouched.

- **Errors are words.** A status that is not the operation's own throws `RxnApiError` with RXN's message, the `status`
  and `retryInSeconds`.
- **Limits.** 60 requests a minute per address. `rateLimit()` says what the last answer's `RateLimit-*` headers said;
  `createRest({ retries: 2 })` asks again after a 429 or 503, only after the wait RXN names (at most `maxWaitS`).
- **Options.** `baseUrl`, `fetch` (a proxy, a recorder, a test), `headers`, `timeoutMs`.

## Webhooks

Subscribe from your server — the answer shows the secret once:

```ts
const sub = await rxn.createWebhook({ body: { url: 'https://example.com/rxn', events: [{ type: 'listing' }, { type: 'price', coin: 'BTC', above: 120_000 }] } });
// keep sub.secret; then rxn.getWebhook / pingWebhook / renewWebhook / deleteWebhook({ id: sub.id, secret })
```

Receive — a `(Request) => Response` handler, so a Next.js route, Bun, Deno, Hono or a worker take it as it is:

```ts
import { webhookHandler } from '@rxn/sdk';

export const POST = webhookHandler({
  secret: process.env.RXN_WEBHOOK_SECRET!,
  onEvent: async (delivery) => console.log(delivery.type, delivery.data),
});
```

It checks `RXN-Webhook-Signature` — HMAC-SHA256 of `<RXN-Webhook-Timestamp>.<raw body>` with the secret — in constant
time, refuses a timestamp more than 5 minutes off (401), answers the `verify` delivery with its challenge (that switches
the subscription on), and answers 500 when `onEvent` throws, so RXN tries again later. Answer within 5 seconds. Behind a
framework that parses JSON first, check the raw body yourself with `verifyWebhook({ secret, body, signature, timestamp })`.

**Each delivery once — as far as the store of ids reaches.** The handler reserves the delivery's id before `onEvent`: a
delivery of an id already handled answers 200 (`repeat: true`); one that arrives while the same id is in hand answers
409, so RXN tries it again later — if the first fails, the id is free again and that next try is handled.

- **By default the ids live in this process's memory** (`recentIds()`, the last 10,000). That holds for one long-running
  server. It does not hold on serverless (Vercel, Lambda, Workers) or behind a load balancer: a delivery may land on any of
  several instances, and a cold start remembers nothing — the same id can then reach `onEvent` again.
- **Several instances: one store they share.** `redisIds()` keeps the ids in Redis — the reservation is one atomic
  `SET … NX PX` and lapses after a minute if an instance dies holding it; a handled id is remembered for a day (RXN tries
  one event for about four hours). Any client, or Upstash's REST with no client at all:

  ```ts
  import { redisIds, upstashCommand, webhookHandler } from '@rxn/sdk';

  const seen = redisIds(upstashCommand({ url: process.env.UPSTASH_REDIS_REST_URL!, token: process.env.UPSTASH_REDIS_REST_TOKEN! }));
  // node-redis: redisIds((args) => client.sendCommand([...args])) · ioredis: redisIds(([name, ...rest]) => redis.call(name!, ...rest))
  export const POST = webhookHandler({ secret: process.env.RXN_WEBHOOK_SECRET!, seen, onEvent });
  ```

  If the store does not answer, the handler answers 503 and hands nothing over — RXN tries again. Your own store works
  too: `seen` is `reserve(id)` (one atomic step, answering `'reserved'`, `'handling'` or `'done'`), `done(id)` and
  `release(id)`.
- **By id, not by what the event says.** RXN sends one event under one id, on every try. But RXN queues a minute's events
  before it notes what it saw, so a minute that runs twice sends the same market event again under a **new id** — a
  listing, a price crossing or a funding record twice, never one missed. No store of ids can catch that: make what
  `onEvent` does bear a repeat — a listing is one `coin` and `dex` for good; a price crossing or a funding record a few
  minutes apart is the same one more likely than a new one.

## MCP — paper first

```ts
import { paper } from '@rxn/sdk';

const mcp = await paper(); // the command RXN_MCP_COMMAND names, with --paper
const preview = await mcp.call('preview_order', { coin: 'BTC', side: 'long', riskUsd: 20, sl: 95_000, leverage: 3 });
if (!preview.isError) {
  const receipt = await mcp.call('execute_preview', { previewId: preview.data.previewId! });
  console.log(receipt.data.state, receipt.data.account?.equityUsd); // paper: true on every answer
}
await mcp.close();
```

- **Modes:** `paper()` (`--paper`), `readOnly()` (`--read-only`: the 12 read tools only), or
  `connectMcp({ mode: 'default' })` — what the server's own environment turns on. The SDK never holds, reads or passes a
  key: live trading is set up with the server's own `connect` command, and then the MCP server holds the agent to the
  mandate the person signed in their wallet.
- **Answers:** `call(name, args)` gives `{ isError, data, text }` — `data` is the server's `structuredContent`. A tool
  that refused answers `isError: true` with the reason in `text`; that is an answer, not an exception. `McpError` is for
  no server named, a server that did not start, ended, or did not answer in `timeoutMs`.
- **Which server:** the one you name — `command` and `args`, or `RXN_MCP_COMMAND` (words, or a JSON array of them for a
  path with spaces). Name none, and `paper()`, `readOnly()`, `connectMcp()` and `serverCommand()` refuse with
  `McpError` saying how — they start nothing and never fall back to `npx`. `serverCommand({ mode })` gives the command
  for a framework that starts MCP servers itself.
- `listTools()` — the tools with the server's own words and JSON Schema; `instructions` — the server's guide for a model.

### Run RXN's MCP server

**Not published yet.** RXN's MCP server goes to npm only on RXN's word, under the name RXN gives it. `@rxn/mcp` is a
working name, and the `@rxn` scope on npm is not RXN's: whatever npm serves under that name is someone else's code. Do
not run it — not with `npx`, not as `RXN_MCP_COMMAND`. The server is in RXN's repository, `apps/rxn-mcp`; from a copy:

```bash
cd apps/rxn && npm ci                          # RXN's own layers the server is built from
cd ../rxn-mcp && npm ci && npm run build       # dist/rxn-mcp.js — the server in one file
export RXN_MCP_COMMAND="node $PWD/dist/rxn-mcp.js"
```

In PowerShell (Windows PowerShell 5.1 has no `&&`) — the command as JSON, so a path with spaces stays whole:

```powershell
cd apps\rxn; npm ci
cd ..\rxn-mcp; npm ci; npm run build
$env:RXN_MCP_COMMAND = ConvertTo-Json -Compress @('node', "$PWD\dist\rxn-mcp.js")
```

RXN builds it on Node.js 24, as its CI does; the built file runs on Node.js 22 or later. Then `paper()` starts
`node …/dist/rxn-mcp.js --paper`. In a shell, a path with spaces goes as JSON too:
`RXN_MCP_COMMAND='["node", "/path with spaces/apps/rxn-mcp/dist/rxn-mcp.js"]'`.

## Agents — a mandate on paper

```ts
import { agentTools, paper, paperFence } from '@rxn/sdk';

const fence = paperFence({ markets: ['BTC', 'ETH'], maxLeverage: 3, maxRiskUsd: 25, maxLossUsd: 100, validUntil: Date.now() + 86_400_000 });
const tools = await agentTools(await paper(), { fence });
// each: { name, description, inputSchema, run(args) → text for the model }
```

Live, the person signs a mandate and RXN's server holds the agent to it before every signature. On paper there is no
signature, so the fence stands in for it between the agent and the tools — and it **works nothing out**: the leverage
and the dollars at risk it weighs are RXN's preview's, the P/L is the paper account's.

| It holds | How |
| --- | --- |
| Paper only | executes only a preview that says `paper: true`; on a live server it executes nothing |
| Markets | orders, closes, cancels and protection on the mandate's markets only (`'*'` — any) |
| Leverage | said on every order that opens, at most `maxLeverage` — and RXN's preview at most that too |
| A stop | every order that opens carries `sl`; RXN's preview of it stands to lose at most `maxRiskUsd` |
| A loss floor | the paper account read first (`get_mandate`); at a P/L of `−maxLossUsd` nothing new opens |
| A way out | reduce-only, close, cancel, take-profit and stop go whatever the P/L |
| Execute | only a preview the fence let through, once; nothing past `validUntil` |

A refusal goes back to the model in words, like a tool's own, so it can do better within the limits.

## Examples

[`examples/`](examples/) — the same agent four ways: it reads BTC and its candles, picks a stop, reads the paper
account, sizes the trade with RXN's `size_for_risk`, previews it and executes it on paper, within the mandate.

| Framework | File | RXN's tools as |
| --- | --- | --- |
| Claude Agent SDK | [`claude-agent-sdk.ts`](examples/claude-agent-sdk.ts) | Claude Code starts RXN's MCP server itself; the fence in `PreToolUse` and `PostToolUse` hooks |
| OpenAI Agents SDK | [`openai-agents.ts`](examples/openai-agents.ts) | function tools with the server's JSON Schema |
| LangGraph | [`langgraph.ts`](examples/langgraph.ts) | LangChain tools in a model → tools graph |
| Vercel AI SDK | [`vercel-ai.ts`](examples/vercel-ai.ts) | `dynamicTool`s in `generateText` |

```bash
npm ci                                         # in apps/rxn-sdk: the SDK, built — the examples take it from ..
cd examples && npm ci
RXN_MCP_COMMAND="node /path/to/apps/rxn-mcp/dist/rxn-mcp.js" \
  RXN_EXAMPLE_MODEL=anthropic:claude-sonnet-5-5 ANTHROPIC_API_KEY=… npm run vercel
```

```powershell
npm ci                                         # in apps\rxn-sdk
cd examples; npm ci
$env:RXN_MCP_COMMAND = ConvertTo-Json -Compress @('node', 'C:\path\to\apps\rxn-mcp\dist\rxn-mcp.js')
$env:RXN_EXAMPLE_MODEL = 'anthropic:claude-sonnet-5-5'; $env:ANTHROPIC_API_KEY = '…'
npm run vercel
```

`RXN_MCP_COMMAND` is RXN's MCP server [built from a copy](#run-rxns-mcp-server); [`examples/README.md`](examples/README.md)
has every step.

The model is `RXN_EXAMPLE_MODEL`: `anthropic:<model>` or `openai:<model>` for LangGraph and the Vercel AI SDK (Anthropic's
Claude Sonnet unless said), a model name for the OpenAI Agents SDK (its default unless said) and the Claude Agent SDK
(Claude Code's default unless said); the provider's key as its SDK reads it. In CI each example runs with its framework's
real loop on fixtures — the model is a script in the framework's own model interface (for the Claude Agent SDK, a
stand-in of Anthropic's API on the machine), RXN's MCP server runs on paper with Hyperliquid's recorded answers — with
no network and no key.

## Development

```bash
npm ci              # and builds dist/ (prepare)
npm test            # REST, webhooks, MCP and the mandate on recorded answers and RXN's real MCP server, offline
npm run typecheck
npm run build       # dist/ — what is published
```

- `npm run openapi -- --from https://rxn.gg/v1/openapi.json` takes a new copy of the document and makes the types again.
- The tests read recorded answers (`test/fixtures/`) made by RXN's own code; `test/drift.test.mjs` holds them to it.

## Publishing

Only on RXN's word, which names the package. Then, from this folder:

```bash
npm ci && npm test && npm run build
RXN_SDK_PUBLISH=@rxn/sdk@0.1.0 npm publish --access public
```

after taking `"private": true` out of `package.json` (and putting the final name and licence in): npm refuses a private
package, and `prepublishOnly` refuses any publish whose name@version is not the one `RXN_SDK_PUBLISH` says. The «Not
published yet» notes go with it. Even once RXN's MCP server is on npm, the SDK starts only the command it is given: a
default of its own would be a change of the SDK's, with its own test.
