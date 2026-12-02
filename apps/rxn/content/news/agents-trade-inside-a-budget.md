---
{
  "slug": "agents-trade-inside-a-budget",
  "title": "An AI agent on RXN trades inside a budget you sign",
  "description": "Your agent reads RXN’s markets and trades from your account within a loss limit, a size cap and a time you set.",
  "rubric": "guides",
  "category": "rxn-updates",
  "status": "published",
  "published": "2026-11-04T12:12:00Z",
  "updated": null,
  "author": "rxn-data-desk",
  "approved": {
    "by": "RXN",
    "at": "2026-11-04T12:10:00Z"
  },
  "image": null,
  "lead": {
    "value": "30",
    "label": "days at most, then you sign again"
  },
  "market": null,
  "facts": [
    {
      "text": "12",
      "value": 12,
      "what": "read tools of RXN's MCP server: markets, any account and the calendar (lib/docs.ts AGENTS.readTools, Nov 3, 2026)"
    },
    {
      "text": "20",
      "value": 20,
      "what": "the most an agent may hold, as a multiple of the loss limit signed (AGENTS.notionalPerLoss)"
    },
    {
      "text": "$50",
      "value": 50,
      "what": "the loss limit of the worked example"
    },
    {
      "text": "$1,000",
      "value": 1000,
      "what": "the most the agent of the example may hold: $50 times 20"
    },
    {
      "text": "30",
      "value": 30,
      "what": "days a signed mandate lasts at most (AGENTS.maxDays)"
    }
  ],
  "sources": [
    {
      "name": "RXN docs: agents and the limits you sign",
      "url": "https://rxn.gg/docs#agents"
    },
    {
      "name": "Hyperliquid docs: API wallets (agent wallets)",
      "url": "https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/nonces-and-api-wallets"
    },
    {
      "name": "Model Context Protocol",
      "url": "https://modelcontextprotocol.io/"
    }
  ],
  "corrections": []
}
---
An AI agent can read every market RXN shows and trade from your Hyperliquid account. It does so inside limits you sign: how much it may lose, how much it may hold, which markets, and for how long. Its key trades and can never withdraw.

```figures
12 | tools to read markets, any account and the calendar
20 | times the loss limit: the most it may hold
30 | days at most, then you sign again
```

## The limits you sign

- **Loss limit.** The most it may lose from when you sign: fees, funding, and what each position would lose at its stop. A win after a loss refills nothing.
- **Size.** What it holds stays within 20 times the loss limit, however tight its stops. A $50 loss limit allows $1,000 of positions.
- **Leverage and markets.** The highest leverage and the markets it may trade, never above a market’s own maximum.
- **Time.** Up to 30 days. Then you sign again.

## How it connects

RXN’s server runs on your own computer, next to your agent, and speaks MCP. Claude Code, Claude Desktop or your own bot can call it, over stdio or HTTP, and every answer is JSON. Then you ask in plain words, for example: “Which markets pay the most funding to shorts?”

To let it trade, you approve a key for the agent on Hyperliquid’s API page. It is the agent’s own key, not the RXN key in your browser, and Hyperliquid lets it trade but never withdraw.

```details Where it stands today
The limits above are what RXN’s server holds an agent to, as rxn.gg/docs lists them from the code.

An agent can lose money within its limits, as any trader can. Perpetual futures carry risk of loss.
```
