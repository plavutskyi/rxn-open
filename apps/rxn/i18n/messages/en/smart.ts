/**
 * Words of the smart order: English, the source. On the ticket's Market tab, three ways to fill the same order —
 * Passive, Balanced, Urgent — three buttons, each with its full price in dollars for the size typed, one line under the one
 * picked, the rest behind the «i». A comparison, never a promise: no word here says
 * what a way will earn or save, and none says RXN takes no fee. `{usd}` — dollars already written («$0.08», «≤ $0.29»),
 * `{s}` — seconds, `{cap}` and `{slip}` — percents already written («1%», «2%»), `{price}` — a full price already written.
 */
const smart = {
  // Over the three buttons: how the order meets the book.
  label: 'How it fills',
  // The ways' names (≤ 10 chars): a post-only order at the best price; a chase; a market order now.
  passive: 'Passive',
  balanced: 'Balanced',
  urgent: 'Urgent',
  // How sure the way picked is to fill, its line under the buttons starts with it. {s}: seconds.
  risk: { mayNot: 'May not fill', after: 'Market after {s}s', now: 'Fills now' },
  // The line under the buttons: {risk} — one of the three above; {usd} — RXN's fee on this way, «$0.23», «≤ $0.23».
  line: '{risk} · RXN fee {usd}',
  // On a button in place of its price (≤ 12 chars): the book does not hold the size, or the spread is past Balanced's worst price.
  sum: { thin: 'Thin book', pastCap: 'Wide spread' },
  // The line under the buttons when the way picked has no price for this size.
  thin: 'Book too thin',
  // Balanced when the spread is wider than its worst price: the other side is already past it.
  pastCap: 'Spread wider than {cap}',
  noExits: 'Balanced carries no TP/SL or risk size',
  about: 'About the three ways',
  aboutText: 'The same order, three ways to fill it, each counted for your size on the book now: the price it fills at, Hyperliquid’s fee and RXN’s, all in from the mid. Passive: one post-only order at the best bid (best ask to sell) — Hyperliquid’s maker fee; it waits and may never fill if the price moves away. Balanced: a chase — post-only at the best price, following it up to {cap} away, while this page is open; after {s} seconds what is left goes at the market, never past that price. Urgent: a market order now, within {slip} of the mid. A comparison, not advice: the book moves. Your pick stays on this device.',
  /** The send button for Passive or Balanced: {fill} is the way's name, «Passive». */
  button: {
    way: '{way, select, reduce {Reduce} long {Long} other {Short}} {coin} · {fill}',
    noExits: 'Balanced: no TP/SL',
  },
  // Balanced's line before the button: its range on the book, «1.5–6.5 bps · $0.08–$0.33».
  allIn: 'All-in {price}',
  /** Passive at the press: the book's top too old, the best price moved from the row drawn, or no best price. Nothing is sent. */
  press: {
    STALE: 'The book is not live: no price to rest at. Press again once it updates.',
    MOVED: 'The best price moved since the line was drawn. Check it and press again.',
    NO_PRICE: 'No best price to rest at yet. Press again in a moment.',
  },
};

export default smart;
