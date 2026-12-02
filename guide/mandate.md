# An agent's mandate

An agent trades for a person only within limits that person signed in their own wallet. The limits are data, the
signature is the person's, and the engine checks both before every order the agent's key signs.

<img src="schemes/mandate.svg" alt="preview_order, the check, a preview; execute_preview, the check again, the signature" width="100%">

## What a mandate holds

| Field | What | Bounds |
| --- | --- | --- |
| `account` | the person's Hyperliquid account — the wallet that signs | |
| `agent` | the agent key's public address; the key itself never leaves the agent's computer | |
| `network` | `mainnet` or `testnet` | |
| `markets` | the markets it may trade, by Hyperliquid's names (`BTC`, `xyz:TSLA`) | 1 to 10; Hyperliquid's own perps, and a HIP-3 dex only once the engine names it |
| `maxLossUsd` | the most it may lose, counted from the moment of signing | $10 to $100,000 |
| `maxLeverage` | the highest leverage of an order it opens; each market's own maximum holds too | 1× to 50× |
| `validUntil` | until when | 1 to 30 days, never past the key's own approval |

What it may hold is 20 × `maxLossUsd`. The mandate is EIP-712 typed data — «RXN Mandate», version 1 — signed with no gas
and sent nowhere (`engine/agent-mandate.ts`). The MCP server reads the same typed data, field for field.

## Give an agent a key and a mandate

```bash
node apps/rxn-mcp/dist/rxn-mcp.js connect
```

1. It makes a key on this computer (`~/.rxn/agent-key`, readable by your user only) and prints a link —
   `https://rxn.gg/agents/connect?agent=0x…` — with a QR code. Only the key's public address is in it.
2. On that page your wallet approves the key on Hyperliquid (under any name but `RXN`, the terminal's own) and signs the
   mandate. The page gives back a code.
3. `connect --mandate-code rxnm1.…` checks the code — signed by your account, for this key and network, in time — and
   saves it as `~/.rxn/mandate.json`. It prints the line that adds RXN to your AI app: it names the key's file and the
   mandate's file, never the key.
4. `doctor` checks this computer, Hyperliquid, rxn.gg, the key, the mandate and the approval.

## Two calls for every action

```text
preview_order   { coin: "ETH", side: "long", riskUsd: 30, sl: 3900, leverage: 3 }
→ previewId · the quote · the full cost · where Guard stands · expiresAt    (nothing signed yet)
execute_preview { previewId }
→ checks again on the account as it is now → signed by the agent's key → Hyperliquid
```

The second call runs every check again: a budget spent since, a position gone, a market that left the list. A preview
lives two minutes. A refusal is `isError` with the reason in words, and nothing is signed. Closes, cancels, stops and
Guard always go: a way out never waits on the limits.

## Paper first

```bash
node apps/rxn-mcp/dist/rxn-mcp.js --paper
```

The same six trade tools against $10,000 of play money on Hyperliquid's live prices, kept in `~/.rxn/paper.json`: no key,
no mandate, nothing sent, never counted as live. An agent built on paper runs unchanged on a real account later.

## The night watch

A mandate under which an agent may only make risk smaller: close, reduce, cancel what would open, add a stop — never
open (`engine/reduce-only.ts`, `RXN_MCP_REDUCE_ONLY`). For an agent that watches a book while its person sleeps.

## Stop an agent

Remove its key on Hyperliquid's API page — rxn.gg/agents/connect lists your keys and opens it. The mandate ends on its
own at `validUntil`. A revocation signed in the wallet stops the night watch before its next preview.

<img src="schemes/keys.svg" alt="The wallet, the RXN key and an agent's key: what each may do" width="100%">
