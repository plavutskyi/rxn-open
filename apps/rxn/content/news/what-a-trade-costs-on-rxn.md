---
{
  "slug": "what-a-trade-costs-on-rxn",
  "title": "What a trade costs on RXN, shown before you click",
  "description": "RXN’s fee sits on top of Hyperliquid’s own. The ticket walks the order book for your size and shows the whole price before you sign.",
  "rubric": "guides",
  "category": "learn",
  "flag": "none",
  "level": "look",
  "device": "both",
  "status": "published",
  "published": "2026-11-04T12:13:00Z",
  "updated": null,
  "author": "rxn-data-desk",
  "approved": {
    "by": "RXN",
    "at": "2026-11-04T12:10:00Z"
  },
  "image": null,
  "lead": {
    "value": "2 bps",
    "label": "RXN’s fee on most markets"
  },
  "market": null,
  "facts": [
    {
      "text": "2 bps",
      "value": 0.0002,
      "what": "RXN's builder fee on crypto and standard markets, as rxn.gg/docs states it on Nov 3, 2026 (lib/landing.ts FEE_TENTHS.standard)"
    },
    {
      "text": "0.02%",
      "value": 0.0002,
      "what": "the same fee as a percentage"
    },
    {
      "text": "0.5 bps",
      "value": 5e-05,
      "what": "RXN's builder fee on HIP-3 markets in growth mode, Nov 3, 2026"
    },
    {
      "text": "0.005%",
      "value": 5e-05,
      "what": "the same fee as a percentage"
    },
    {
      "text": "1",
      "value": 1,
      "what": "basis point RXN takes on each post-only order a chase or a scale rests, Nov 3, 2026"
    },
    {
      "text": "0.045%",
      "value": 0.00045,
      "what": "Hyperliquid's base taker fee on its main perps, its fee schedule's first tier, Nov 3, 2026"
    },
    {
      "text": "0.015%",
      "value": 0.00015,
      "what": "Hyperliquid's base maker fee on perps, same tier"
    },
    {
      "text": "5 bps",
      "value": 0.0005,
      "what": "the ceiling a wallet approves for RXN's builder fee, once"
    },
    {
      "text": "20",
      "value": 20,
      "what": "levels of the order book Hyperliquid's API shows on each side"
    },
    {
      "text": "$10,000",
      "value": 10000,
      "what": "the size of the worked example: a market order on a crypto perp"
    },
    {
      "text": "$4.50",
      "value": 4.5,
      "what": "Hyperliquid's base taker fee on $10,000: 0.045%"
    },
    {
      "text": "$2",
      "value": 2,
      "what": "RXN's fee on $10,000 at 2 bps"
    },
    {
      "text": "$6.50",
      "value": 6.5,
      "what": "both fees on $10,000, before slippage"
    }
  ],
  "sources": [
    {
      "name": "RXN docs: fees and how the full price is counted",
      "url": "https://rxn.gg/docs#fees"
    },
    {
      "name": "Hyperliquid docs: fees",
      "url": "https://hyperliquid.gitbook.io/hyperliquid-docs/trading/fees"
    },
    {
      "name": "Hyperliquid docs: builder codes",
      "url": "https://hyperliquid.gitbook.io/hyperliquid-docs/trading/builder-codes"
    }
  ],
  "corrections": []
}
---
Every order on RXN goes to Hyperliquid and settles there. It pays Hyperliquid’s fee, and RXN’s fee on top. Before you sign, the ticket shows the whole price of the order at your size: what it fills at, how far that is from the mid, and both fees.

```figures
2 bps | RXN’s fee on most markets
0.5 bps | on HIP-3 markets in growth mode
0.045% | Hyperliquid’s base taker fee, main perps
```

## The two fees

**Hyperliquid’s.** On its main perps, its fee schedule starts at 0.045% for a taker and 0.015% for a maker, and falls as an account trades more. HIP-3 markets have rates of their own, set with their deployers. The ticket uses your own rate on each market.

**RXN’s.** 2 bps (0.02%) on crypto and standard markets, and 0.5 bps (0.005%) on HIP-3 markets in growth mode, which their deployers set per market. A post-only limit order you place pays no RXN fee. A chase or a scale pays 1 bp on each post-only order it rests, or the market’s own rate where that is lower.

## A worked example

A market order of $10,000 on a crypto perp, at Hyperliquid’s base rate: its fee is $4.50, and RXN’s is $2. Together, $6.50 before slippage. The ticket adds what the order would lose to the book on the way through, so the figure you see is the one you pay at that moment.

## How the full price is counted

“All-in” walks the live order book level by level for your size: the average fill, its distance from the mid, Hyperliquid’s fee at your rate and RXN’s fee. A limit order that rests counts no slippage and the maker fee. Where the 20 levels Hyperliquid shows on each side can’t fill the size, the ticket says “book too thin” rather than guess.

```details How the fee is approved
Your wallet approves a ceiling for RXN’s fee once, 5 bps, and Hyperliquid never takes more than you approved. Each order then carries the rate for its market. Without that approval, orders go with no RXN fee: they are never refused for it.

Hyperliquid takes a builder fee per order, not per fill. A resting limit order pays RXN’s fee even when it fills as a maker; only a post-only order you place is sure to pay none.
```
