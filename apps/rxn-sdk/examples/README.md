# RXN SDK — examples

One agent, four frameworks. Each reads BTC and its last 24 hourly candles, picks a stop beyond their range, reads the
paper account, sizes the trade with RXN's `size_for_risk` for the most the mandate lets an order risk, previews it and
executes it on paper — and answers what it opened, the stop, and the dollars at risk as RXN's preview said them.

The mandate (`shared.ts`): BTC and ETH, at most 3×, at most $25 at risk an order, nothing new past a $100 paper loss, one
day. Paper only: RXN Practice, imaginary money on Hyperliquid's live prices, nothing signed or sent.

| Command | Framework | Model (`RXN_EXAMPLE_MODEL`) |
| --- | --- | --- |
| `npm run claude` | Claude Agent SDK | a Claude model name; Claude Code's default unless said · `ANTHROPIC_API_KEY` |
| `npm run openai` | OpenAI Agents SDK | an OpenAI model name; the SDK's default unless said · `OPENAI_API_KEY` |
| `npm run langgraph` | LangGraph | `anthropic:<model>` (Claude Sonnet unless said) or `openai:<model>` · the provider's key |
| `npm run vercel` | Vercel AI SDK | `anthropic:<model>` (Claude Sonnet unless said) or `openai:<model>` · the provider's key |

**Not published yet** — neither the SDK nor RXN's MCP server. Both come from a copy of RXN's repository, and the
examples start no server by themselves: `RXN_MCP_COMMAND` names it. From the repository's root (Node.js 24, as RXN's CI):

```bash
# 1. The SDK, built: the examples take it from .. — `npm ci` there builds dist/ (prepare)
cd apps/rxn-sdk && npm ci
# 2. RXN's MCP server, built from the same copy: RXN's own layers, then the server in one file
cd ../rxn && npm ci
cd ../rxn-mcp && npm ci && npm run build
export RXN_MCP_COMMAND="node $PWD/dist/rxn-mcp.js"
# 3. The examples
cd ../rxn-sdk/examples && npm ci
RXN_EXAMPLE_MODEL=anthropic:claude-sonnet-5-5 ANTHROPIC_API_KEY=… npm run langgraph
```

In PowerShell (Windows PowerShell 5.1 has no `&&`), from the same root:

```powershell
cd apps\rxn-sdk; npm ci
cd ..\rxn; npm ci
cd ..\rxn-mcp; npm ci; npm run build
$env:RXN_MCP_COMMAND = ConvertTo-Json -Compress @('node', "$PWD\dist\rxn-mcp.js")   # JSON: a path with spaces stays whole
cd ..\rxn-sdk\examples; npm ci
$env:RXN_EXAMPLE_MODEL = 'anthropic:claude-sonnet-5-5'; $env:ANTHROPIC_API_KEY = '…'
npm run langgraph
```

Without `RXN_MCP_COMMAND` an example stops at once and says how to name the server — it never runs `npx`. `@rxn/mcp` is
only a working name, and the `@rxn` scope on npm is not RXN's: whatever npm serves under that name is someone else's
code. Do not run it, and do not point `RXN_MCP_COMMAND` at it.

`npm test` runs all four on fixtures: each framework's real loop with a scripted model in its own model interface (the
Claude Agent SDK talks to a stand-in of Anthropic's API on this machine), RXN's real MCP server on paper with
Hyperliquid's recorded answers. No network, no key. The script asks for 10× once, on purpose: the mandate refuses it,
and the agent goes on within 3×.

RXN makes no promise of profit.
