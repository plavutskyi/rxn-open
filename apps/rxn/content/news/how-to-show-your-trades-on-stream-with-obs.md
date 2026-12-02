---
{
  "slug": "how-to-show-your-trades-on-stream-with-obs",
  "title": "How to show your trades live on stream with an OBS overlay from RXN",
  "description": "Make a link of your account in the terminal and add it to OBS: open positions in percent, the ladder and your latest trades, with sizes and wallet hidden.",
  "rubric": "guides",
  "category": "learn",
  "flag": "stream",
  "level": "plan",
  "device": "desktop",
  "status": "published",
  "published": "2026-11-15T23:24:00Z",
  "updated": null,
  "author": "rxn-data-desk",
  "approved": {
    "by": "RXN",
    "at": "2026-11-15T23:23:00Z"
  },
  "image": null,
  "art": {
    "id": "stream",
    "alt": "The RXN stream overlay at an angle in the night sky, its cards laid over the terminal it streams."
  },
  "lead": null,
  "market": null,
  "facts": [
    { "text": "1920", "value": 1920, "what": "the long side of the overlay's browser source in OBS, in pixels (i18n/messages/en/stream.ts window.obs)" },
    { "text": "1080", "value": 1080, "what": "the short side of the overlay's browser source in OBS, in pixels (i18n/messages/en/stream.ts window.obs)" },
    { "text": "2", "value": 2, "what": "seconds between the overlay's asks for a new frame (lib/stream/link.ts FRAME_EVERY_MS)" }
  ],
  "sources": [
    { "name": "RXN docs: stream mode", "url": "https://rxn.gg/docs/portfolio#stream" }
  ],
  "corrections": []
}
---
In this lesson you put a live overlay of your account into OBS: your open positions in percent, the ladder of the market you trade and your latest trades.

Sizes, dollars and your wallet stay hidden unless you turn that off. You need a computer and a connected wallet.

```step stream-button
Press Stream, the antenna beside the market. | The top of the terminal with Stream beside the market, marked (1).
```

```step stream-make
Leave Hide sizes, dollars and wallet on and press Sign and create link. | The Stream mode window with Sign and create link, marked (2).
```

```step stream-copy
Press Copy link. | The window under your link, which stays hidden on screen, with Copy link marked (3).
```

```step stream-obs
In OBS add a browser source, paste the link and set its size. | The overlay as OBS draws it over a stream, marked (4).
```

```step stream-off
Press Turn off link when you no longer need it. | The window with Turn off link, marked (5).
```

```details What the overlay shows, how often, and what stays hidden
- **The size**: 1920 by 1080 for a landscape stream, 1080 by 1920 for a vertical one. The background is transparent: only the cards show over your stream.
- **Hidden**: with Hide sizes, dollars and wallet on, the frame shows markets, sides and percent, marks your orders on the ladder without sizes, and gives trade times to the minute. Turned off, it adds sizes, dollars, entry, leverage, exact times and the short wallet.
- **What can still lead to you**: Hyperliquid's public trade feed names both wallets of every trade, so a few of the overlay's trades matched by market, side and minute can still lead to your wallet.
- **Who reads what**: RXN's server reads your account from Hyperliquid's public data by its address, with no key, and the overlay asks it for a new frame every 2 seconds. The page behind the link never gets your wallet address.
- **What you sign**: words that say this account is yours, and nothing more. No transaction, no approval, no gas.
- **One link per account**: a new link turns off the last. Keep it to yourself, like a stream key: anyone who opens it sees the same overlay.
- **The percent** of a position is its return on margin before fees, as in Positions.
```

```wrong What can go wrong
There is no Stream beside the market | Connect your wallet on a computer: the overlay is made there, and the phone has no Stream.
The overlay says Reconnecting… | RXN's server is waiting for Hyperliquid's answer. The last frame stays up, and the overlay carries on by itself.
The overlay says Live · slower | Many overlays are live at once, so each is read less often. The frame still moves at that pace.
```

The overlay shows what your account did, not advice to anyone watching. Perps with leverage can lose your margin fast, on stream or off.

## Where the numbers come from

[RXN docs: stream mode](https://rxn.gg/docs/portfolio#stream), with how to add the link to OBS. This lesson explains how RXN works; it is not advice to trade.
