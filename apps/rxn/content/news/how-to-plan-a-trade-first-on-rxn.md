---
{
  "slug": "how-to-plan-a-trade-first-on-rxn",
  "title": "How to plan a trade before you open it on RXN: your rules, the trend and a stop",
  "description": "Set a weekly budget in My rules, read the trend by Long and Short, and let a plan of three lines size the trade from its stop. Five steps on real screens.",
  "rubric": "guides",
  "category": "learn",
  "flag": "plan",
  "level": "plan",
  "device": "both",
  "status": "published",
  "published": "2026-11-16T07:02:00Z",
  "updated": null,
  "author": "rxn-data-desk",
  "approved": {
    "by": "RXN",
    "at": "2026-11-16T07:01:00Z"
  },
  "image": null,
  "art": {
    "id": "plan",
    "alt": "The RXN ticket at an angle in the night sky, with My rules and a plan of three lines beside the order book."
  },
  "lead": { "value": "5%", "label": "of your weekly budget is one trade’s risk by default" },
  "market": null,
  "facts": [
    { "text": "5%", "value": 0.05, "what": "of the weekly budget: the risk of one trade when the person leaves it empty (lib/docs.ts PLAN_FACTS.riskShare)" },
    { "text": "0.1%", "value": 0.001, "what": "slippage each way the plan sizes a trade with (PLAN_FACTS.slippage)" },
    { "text": "30", "value": 30, "what": "minutes a plan card stands untouched before it starts over (PLAN_FACTS.keepMinutes)" },
    { "text": "2", "value": 2, "what": "times Guard closed a market and side before the ticket warns of a re-entry (PLAN_FACTS.reentryGuards)" },
    { "text": "6", "value": 6, "what": "hours in which those closes are counted (PLAN_FACTS.reentryHours)" }
  ],
  "sources": [
    { "name": "RXN docs: My rules", "url": "https://rxn.gg/docs/portfolio#my-rules" },
    { "name": "RXN docs: trend and plan", "url": "https://rxn.gg/docs/portfolio#plan" }
  ],
  "corrections": []
}
---
In this lesson you set your own limits once, read what the price did, and let a plan of three lines size your next trade from its stop.

Your rules are kept in this browser for your wallet, and nothing here opens a trade by itself.

```step plan-rules plan-rules-phone
Press Set on the My rules line above the ticket's button. | The ticket with My rules and Set, marked (1).
```

On a phone, open Me at the bottom: My rules is a tile there.

```step plan-budget
Type your weekly budget and press Save. | My rules with a weekly budget typed and Save, marked (2).
```

A stricter rule holds at once and a looser one from Monday. Closing, stops, Guard and Panic always go.

```step plan-lights
Read the trend lights under Long and Short. | The trend lights of the market, marked (3).
```

```step plan-card
Press Add on the Plan line, pick why you enter, and type where you are wrong and where you take. | The plan with why you enter, where you are wrong and where you take, marked (4).
```

```step plan-use
Press Use to put the size, the stop and the take in the ticket. | The plan's risk and size with Use, marked (5).
```

Under the three lines the plan says what you risk at the stop, the size and what is left of this week's budget. Then press Long or Short as always: the stop and the take go with the order.

```details How the plan counts, and the yellow lines
- **Risk per trade** is the most one trade may lose at its stop, fees and slippage in. Left empty, it is 5% of the weekly budget.
- **The size** comes from your risk at the stop, both fees and 0.1% slippage each way. Only the plan of now goes with the order: it is priced at the book's middle when you press, and starts over after 30 minutes untouched.
- **The trend** is up, down or sideways on three frames of Hyperliquid's candles, from the hour to the day. It is what the price did, not a forecast.
- **Yellow lines warn and never block**: a trade against the trend on all three frames, Guard closing this market and side 2 times in 6 hours, money added after the day's loss limit, a position held through the night.
- **Plan only** is off by default. On, a trade opens only with a plan of its market and side, never larger than the plan.
- **The weekly budget** counts closed trades, fees and funding from Monday on your device. Once it is spent, new trades wait for Monday and closing still goes.
```

```wrong What can go wrong
The ticket has no My rules and no Plan line | Connect your wallet: your rules and your plan are kept for a wallet. Without one the ticket shows the trend lights only.
The plan asks how much to risk | Set a weekly budget in My rules, or type the risk in the plan's own field.
Long or Short waits, with a line above it | Read the line: Plan only wants a plan of this side first, or this week's budget is spent. Closing always goes.
```

## Where the numbers come from

[RXN docs: My rules](https://rxn.gg/docs/portfolio#my-rules) and [RXN docs: trend and plan](https://rxn.gg/docs/portfolio#plan). The rules are yours; RXN says what the price did and what the plan risks. This lesson explains how RXN works; it is not advice to trade.
