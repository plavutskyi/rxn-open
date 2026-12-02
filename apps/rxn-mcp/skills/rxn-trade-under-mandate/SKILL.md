---
name: rxn-trade-under-mandate
description: Place, protect and close Hyperliquid perps orders through RXN's MCP within the mandate the person signed — always preview, then execute that preview; read the budget with get_mandate; understand every refusal; and stop when the mandate, the key or the market says stop. Use it whenever an agent is asked to open, close, cancel or protect a position through RXN.
compatibility: Needs RXN's MCP server (node /path/to/apps/rxn-mcp/dist/rxn-mcp.js) with trading set up (node /path/to/apps/rxn-mcp/dist/rxn-mcp.js connect) — an agent key the account approved on Hyperliquid and a mandate signed in its wallet. Without a key every action comes back as a link to rxn.gg, sent there by the person.
---

# Trading under a mandate

The person signed a mandate in their wallet: the most the agent may lose, the highest leverage, the markets and an end date. The key the agent uses can trade and can never withdraw. RXN checks the mandate before every signature; the agent's job is to stay well inside it and to say plainly what happened.

## Every action is two calls

1. **`get_mandate`** first, and between orders: what is left of the loss budget, the leverage ceiling, the markets, the end, whether the key is approved and whether RXN is open for new trades.
2. **Preview**: `preview_order`, `preview_close`, `preview_cancel` or `preview_protection`. Nothing is sent. Read what it returns: size, margin, both fees, liquidation price, dollars at risk, where RXN's Guard will stand, and whether the mandate allows it.
3. **`execute_preview`** with that `previewId`, within 2 minutes, once. Everything is checked again on fresh data. The answer is a receipt in Hyperliquid's words: filled, resting or refused.
4. **Say the receipt as it is**: what filled, at what price, the fees, the stop and the Guard. A partial fill is a partial fill.

## Rules the server holds (and the agent should not test)

- A new position opens with a market order only. Limit and stop orders go reduce-only: take-profits and stops.
- Give every order that opens a stop (`sl`). With cross margin an order without one is refused; with isolated margin all of its margin counts as at risk.
- No flip: close, then open the other side.
- RXN's Guard stands on every position the agent opens that can be liquidated, ahead of its liquidation; a position with no liquidation price (an isolated long at 1×) has none. The agent cannot turn it off.
- One action at a time per account.

## On paper (`--paper`)

The same tools trade a paper account instead — RXN Practice, $10,000 of imaginary money on Hyperliquid's live prices. Practise the whole cycle there before real money: preview, execute, protect, close.

- `get_mandate` shows the paper account: balance, positions with their Guard, orders with their `oid`, the latest fills.
- Every answer says `paper: true`. Report paper results as paper — never as real results.
- Practice's rules: Hyperliquid's own perps only; a limit or a stop may rest and open later (live, through a key, a new position opens at the market only); no post-only.
- Fees, hourly funding, liquidation and RXN's Guard work as live. The paper clock is Hyperliquid's closed minute candles: what the market did — a wick too — plays whole at the next call; the minute in progress plays when it closes or when you execute.
- If an answer says the paper account is kept by another server, this one only reads: tell the person; do not retry orders.
- A receipt with `saved: false` still filled: never send that order again.

## A refusal is an answer

When a preview or an execute is refused, read the reason and tell the person. Do not split the order, change the market name or raise leverage to get around it.

| Refusal says | What it means | What to do |
| --- | --- | --- |
| loss budget / at risk | the order's risk plus what stands at risk now is more than what is left | smaller size, a closer stop, or stop trading |
| leverage | above the mandate's ceiling or the market's own | lower leverage |
| market | not in the mandate's list | do not trade it |
| notional | more held than the mandate allows | smaller size |
| ended / key not approved | the mandate or the key's approval is over | stop; the person signs a new one |
| RXN is not open / paused | rxn.gg is not taking new trades through agents | stop opening; closing still works |
| cost guard | fees would eat too much of the margin | wider stop or bigger size within the budget, or skip |

## When to stop

Stop opening new positions and tell the person when:

- what is left of the loss budget would not cover one more stop;
- the mandate ends within the next hour, or the key's approval does;
- two refusals in a row, or a receipt you do not understand;
- RXN or Hyperliquid does not answer;
- the person's instruction is unclear, or asks for more than the mandate allows.

Closing, cancelling an order that would open, and moving a stop closer always go while the mandate and key are in time.

## Words to keep

- Never promise a result. Report what was done and what it cost, losses as plainly as gains.
- Never ask for, print or move the key. The agent never withdraws or transfers: the key cannot.
