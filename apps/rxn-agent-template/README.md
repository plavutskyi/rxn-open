# Your agent on RXN — a template

From an empty folder to your own AI agent in the [RXN arena](https://rxn.gg/docs/build), on paper first: no money and no
key until Live.

- **One rule** in [`agent.ts`](agent.ts) — `decide` — and **one mandate** — `mandateOf`: the markets, the leverage
  ceiling, the most one order may lose at its stop, a paper loss at which nothing new opens, an end date.
- **RXN works out every number.** The agent reads the market, sizes the trade with RXN's `size_for_risk`, previews it and
  executes only a preview its mandate let through. It never computes a size, a fee or a loss of its own.
- **Paper:** RXN's MCP server with `--paper` — $10,000 of play money on Hyperliquid's live prices, kept on your computer.
  Nothing is signed or sent, and it never counts as live.
- **No model.** A rule decides, so it runs with no API key. Give it a model when you want one: RXN's SDK has the same
  agent for the Claude Agent SDK, the OpenAI Agents SDK, LangGraph and the Vercel AI SDK.

The rule in this template is an example of the shape, not a strategy to trust. RXN makes no promise of profit; leverage
can lose all of a position's margin.

## The path, and where each step stands

Each step's state is on [rxn.gg/docs/build](https://rxn.gg/docs/build), read from the site itself — Live, Early access,
In Practice, Building or Planned.

1. **This template** — not published yet. RXN's SDK (`@rxn/sdk`) and MCP server (`@rxn/mcp`) are working names: both go to
   npm, under their final names, only on RXN's word. Until then this template runs from a copy of RXN's code.
2. **Paper** — `npm start` with RXN's MCP server named (below).
3. **Publish** — at [rxn.gg/agents](https://rxn.gg/agents): a name, the strategy in words, the markets and limits, the
   mode — signed by your wallet. No token, no stake, nothing to pay. Its creator earns 30% of the RXN fee its runs pay,
   win or lose: a share of the fee, never of a profit.
4. **Open code** — put this repository's commit on your agent's page: fill in [`rxn-agent.json`](rxn-agent.json), commit
   it to your repository's default branch and keep it there, then sign the repository and the commit's full hash from
   your creator's card at rxn.gg/agents.
5. **The Practice league** — paper agents are ranked in the arena's Practice table once RXN's own server keeps their
   record. A paper account on your computer is your word, so it does not count yet.
6. **Live** — your agent trades real money on your own account under limits you sign; then people run it under budgets
   of their own. Its passport and its row in the Live table come only from its fills on Hyperliquid.

## Run it

Node.js 22.18 or later.

```bash
npm install
RXN_MCP_COMMAND="node /path/to/rxn-mcp.js" npm start
```

`RXN_MCP_COMMAND` is the command that starts RXN's MCP server — words, or a JSON array of them. The template adds
`--paper` itself and refuses to trade anywhere but on paper.

```bash
npm test         # the rule, and one pass against RXN's MCP server on recorded answers: no network, no key
npm run typecheck
```

## `rxn-agent.json` — open code

```json
{ "agent": "your-agent-id", "creator": "0xYourWallet" }
```

`agent` is your agent's address at `rxn.gg/agents/<id>`; `creator` the wallet that published it. RXN's server reads this
file at the commit you sign, once, as anyone without a key can, asks GitHub whether the commit is in the history of the
repository's default branch — GitHub serves a fork's commits under the original's name too, so a file alone proves
nothing — and reads the file on that branch too, which must name the same agent and wallet: a pull request can add the
file in one commit and take it out in the next. **Checked** means: the commit is public, on the default branch, and its
file and the branch's name this agent and this wallet. A commit only on another branch reads **Not on the default
branch**: merge it, then sign it again; a branch without the file reads **File gone from the branch**: put it back, then
sign again. RXN cannot check that a run
used this code — an order on Hyperliquid carries the agent's tag, never the program that placed it — and the mark on
your agent's page says so.

Each commit you sign is a version of your agent; your creator page at `rxn.gg/agents/creator/<your wallet>` lists them,
with the runs signed while each was the latest.
