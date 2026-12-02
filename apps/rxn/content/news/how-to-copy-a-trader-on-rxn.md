---
{
  "slug": "how-to-copy-a-trader-on-rxn",
  "title": "How to copy a trader on RXN with your own budget and a loss limit",
  "description": "Follow an account that runs an agent: your budget, your loss limit, your own Hyperliquid account, and Stop when you want out. Six steps on real screens.",
  "rubric": "guides",
  "category": "learn",
  "flag": "follow",
  "level": "bots",
  "device": "desktop",
  "status": "published",
  "published": "2026-11-16T07:01:00Z",
  "updated": null,
  "author": "rxn-data-desk",
  "approved": {
    "by": "RXN",
    "at": "2026-11-16T07:00:00Z"
  },
  "image": null,
  "art": {
    "id": "follow",
    "alt": "The RXN Follow window at an angle in the night sky, with a budget and a loss limit over an agent’s page."
  },
  "lead": { "value": "$100", "label": "the least budget a copy sizes from" },
  "market": null,
  "facts": [
    { "text": "$100", "value": 100, "what": "the least budget a copy sizes from (engine/follow.ts FOLLOW.minBudgetUsd)" },
    { "text": "3", "value": 3, "what": "the highest leverage a copy may use, in times the budget (engine/mandate.ts BOT_RULES.copy.maxLeverage)" },
    { "text": "7", "value": 7, "what": "days a copy lasts unless another span is picked (engine/follow.ts FOLLOW.days)" },
    { "text": "30", "value": 30, "what": "days a copy lasts at most (engine/follow.ts FOLLOW.maxDays)" },
    { "text": "$10", "value": 10, "what": "the least order on Hyperliquid (lib/docs.ts TICKET.minOrderUsd)" },
    { "text": "5", "value": 5, "what": "minutes at most between tries of a close that did not fill (engine/follow.ts CLOSE_AGAIN.maxMs)" }
  ],
  "sources": [
    { "name": "RXN docs: Follow", "url": "https://rxn.gg/docs/agents#copy" },
    { "name": "RXN docs: the autopilot", "url": "https://rxn.gg/docs/automation#autopilot" }
  ],
  "corrections": []
}
---
In this lesson you copy the trades of an account that runs an agent, with your own budget and a loss limit you set, on your own Hyperliquid account.

A copy places real orders with your money until you stop it, and it runs in the RXN desktop app.

```step follow-bots
Open Bots and press Agents. | Bots with Agents, marked (1).
```

```step follow-agent
Pick an agent that trades and press Follow on its page. | An agent’s page with Follow, marked (2).
```

```step follow-leader
Press Follow beside the account you want to copy. | Follow this agent with the accounts that let others copy them, Follow marked (3).
```

Only an account that signed Copyable in its own wallet is listed here, and it sees nothing of your account.

```step follow-budget
Type your budget and your loss limit. | The Follow window with Budget and Loss limit, marked (4).
```

Under them the window says in one sentence what will happen with your numbers, and what a month of fees eats of your budget at the leader’s pace. Details holds the leverage, the days and the markets, each already set.

```step follow-sign
Press Sign and follow, then approve it in your wallet. | The Follow window with Sign and follow, marked (5).
```

From here the copy places real orders on your account, sized from your budget, each with its own stop on Hyperliquid the moment it fills.

Losses are copied as well as gains, a copy can fill at a worse price than the leader, and a gap or an outage can lose more than the loss limit.

```step follow-stop
Press Stop on the copy’s card in Portfolio when you want out. | Portfolio’s Following with the copy’s Stop, marked (6).
```

Stop ends the copy: it copies nothing more. What it holds stays open with its stops, so close it in Positions, or press Stop all and close bot positions on the Autopilot page.

On a phone, a copy does not run: it runs only in the RXN desktop app, where the autopilot drives it. You can still open the window there and read its numbers, and the button says where a copy runs.

```details The rules a copy keeps, and the numbers
- A copy sizes each trade at your budget’s share of the leader’s capital, from a budget of $100. The loss limit starts at a fifth of the budget; once the copy falls that far below its best result, it stops for good and closes what it holds.
- Leverage goes up to 3 times the budget, set in Details. A copy lasts 7 days unless you pick another span there, at most 30.
- The money never moves to the leader or to RXN: copied orders go with your RXN key, which cannot withdraw.
- A copy keeps its own count apart from your trades by hand: its stops cover only what it bought, and on a market you trade by hand it opens nothing more.
- A trade is skipped when the price ran too far from the leader’s, the leader closed first, it is under Hyperliquid’s $10, or it breaks your limits. The leader’s exit never opens anything.
- A close after the leader goes again until it fills, each wait twice as long as the one before, up to 5 minutes.
- RXN’s fee on each copied order is behind the «i» by the month of fees. The window says whether the leader earns anything from your copy: any share comes only out of RXN’s fee, never from your money.
```

```wrong What can go wrong
Sign and follow is grey and says a copy runs in the desktop app | Open RXN in the desktop app and follow from there: a copy runs where the autopilot drives.
The window asks you to connect your wallet and turn trading on | Connect your wallet at the top of the page, turn trading on in the terminal, then open the window again.
The window says the loss limit is too small for a stop | Raise the loss limit, or lower the leverage in Details.
```

## Where the numbers come from

[RXN docs: Follow](https://rxn.gg/docs/agents#copy) and [RXN docs: the autopilot](https://rxn.gg/docs/automation#autopilot). This lesson explains how RXN works; it is not advice to trade.
