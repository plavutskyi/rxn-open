---
{
  "slug": "how-to-bridge-and-swap-tokens-on-rxn",
  "title": "How to bridge and swap tokens on RXN, with every fee shown before you sign",
  "description": "Move a token to another chain, swap it, or send it straight to your Hyperliquid account on the Bridge page. Six steps on real screens.",
  "rubric": "guides",
  "category": "learn",
  "flag": "bridge",
  "level": "first-trade",
  "device": "both",
  "status": "published",
  "published": "2026-11-17T11:33:00Z",
  "updated": null,
  "author": "rxn-data-desk",
  "approved": {
    "by": "RXN",
    "at": "2026-11-17T11:29:00Z"
  },
  "image": null,
  "art": {
    "id": "bridge-swap",
    "alt": "RXN's Bridge page at an angle in the night sky: what you pay, what you get and every fee before you sign."
  },
  "lead": null,
  "market": null,
  "facts": [
    { "text": "0.1%", "value": 0.001, "what": "RXN's fee on the same token to another chain, as rxn.gg sets it (RXN_BRIDGE_BRIDGE_BPS; lib/editor/built.ts LESSON_FIGURES.bridgeFee)" },
    { "text": "0.2%", "value": 0.002, "what": "RXN's fee when the token changes, as rxn.gg sets it (RXN_BRIDGE_SWAP_BPS; LESSON_FIGURES.swapFee)" },
    { "text": "30%", "value": 0.3, "what": "price impact over which RXN refuses a route (lib/bridge/check.ts MAX_IMPACT_PCT)" },
    { "text": "90%", "value": 0.9, "what": "of what Relay says arrives: a minimum under it is refused (lib/bridge/check.ts MIN_FILL)" }
  ],
  "sources": [
    { "name": "RXN docs: bridge and swap", "url": "https://rxn.gg/docs/account#bridge" },
    { "name": "RXN docs: every fee", "url": "https://rxn.gg/docs/fees#other" }
  ],
  "corrections": []
}
---
In this lesson you move a token to another chain, swap it for another token, or send it straight to your Hyperliquid account, and read every fee before your wallet signs.

Relay moves the money and RXN never holds it: each step is signed in your own wallet.

```step swap-open swap-open-phone
Open Bridge in the bar at the top of any RXN page. | The bar at the top of RXN with Bridge, marked (1).
```

On a phone, tap Me at the bottom: Bridge is a tile there.

```step swap-pay
Press the token under You pay and pick its network and token. | Choose a token, with Base picked and USDC, marked (2).
```

```step swap-get
Press the token under You get and pick what should arrive. | Choose a token, with Base picked and ETH, marked (3).
```

Swap works on one chain and across two. To fund your trading account, pick Hyperliquid under You get, or press Deposit to Hyperliquid at the top of the form.

```step swap-fees
Type the amount and press Fee details to see every fee before you sign. | The form with the amount, the least you receive, the total cost and each fee, marked (4).
```

```step swap-sign
Press Swap, or Deposit to Hyperliquid, and sign each step in your wallet. | The button under the price lines, marked (5).
```

```step swap-transfers
Press Your transfers to follow each order until it arrives. | Your transfers, each order with its state, marked (6).
```

```details What RXN takes, checks and refuses
- **RXN's fee** is 0.1% on the same token to another chain and 0.2% when the token changes. A deposit into Hyperliquid pays RXN nothing. The fee is part of Relay's quote and stands on its own line.
- **Relay's fee and the network fee** have their lines too, beside the price impact, the total cost and the least you receive.
- **RXN reads every step** before your wallet sees it, and refuses the whole route if one does something it cannot read.
- **Limits:** a route that loses more than 30% to price impact, or whose minimum is under 90% of what Relay says arrives, is refused.
- **Networks:** Solana, Robinhood Chain, Hyperliquid, Ethereum, Base and Arbitrum come first, and every other network Relay serves is one search away. Bitcoin works as a destination only.
- **A price can move** between the quote and the fill: the order fills at no less than the minimum shown, or it is refunded.
```

```wrong What can go wrong
The button says Connect wallet | Connect the wallet that holds the token: an EVM wallet for Ethereum, Base, Arbitrum and Hyperliquid, a Solana wallet for Solana.
The form says there is no route, or that RXN could not check it | Try another amount or token: RXN offers only routes it can read step by step.
An order shows Refunded in Your transfers | Relay could not fill it at the minimum shown and sent the money back where it came from. Ask again for a fresh price.
```

## Where the numbers come from

[RXN docs: bridge and swap](https://rxn.gg/docs/account#bridge) and [RXN docs: every fee](https://rxn.gg/docs/fees#other). Prices and amounts on the screens are an illustration. This lesson explains how RXN works; it is not advice to trade.
