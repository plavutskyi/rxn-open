/**
 * Words of the best venue: English, the source. On the ticket's Market tab, for a market that trades on several
 * venues, one line says where entering this size at the market costs the least all in, with funding beside it and the
 * venues compared a tap away. Only the entry is compared. A comparison, never a promise or advice: no word here says what
 * a venue will earn, none says RXN takes no fee. `{venue}` — a venue's name («EntropyIO»), `{bps}` — basis points already
 * written («1.2 bps»), `{usd}` — dollars already written, `{slip}`, `{apart}`, `{pct}` — percents already written («2%»),
 * `{token}` — a token's name («USDH»), `{price}` — a full price already written, `{gap}` — a price gap already said,
 * `{way}` — a way to fill, already named («Passive»), `{there}` and `{here}` — funding already said.
 */
const venue = {
  // The one line in the ticket, and the funding said under it.
  line: {
    // Another venue costs less to enter for this size; the dollars and the reason follow it.
    cheaper: 'Cheaper to enter on {venue} by {bps}',
    here: 'Cheapest entry here for this size',
    hereOf: 'Cheapest entry here: {n} of {m} venues compared',
    thinHere: 'Book too thin here; {venue} holds this size',
    thinAll: 'Book too thin on every venue for this size',
    reading: 'Comparing venues…',
    // The ticket's own venue: Hyperliquid's fee there not read yet.
    noRate: 'Fees here not read yet: no comparison',
    // Every other venue is another contract or holds margin in another token.
    alone: 'No other venue on the same terms',
    staleAll: 'Other venues’ books are not live: nothing to compare',
    funding: 'Funding now: {there} there, {here} here',
    fundingHere: 'Funding now: {here}',
  },
  // Why the cheaper venue is cheaper: its price, its book (spread and depth), its fees, its fees in growth mode.
  why: { price: 'better price', book: 'deeper book', fees: 'lower fees', growth: 'growth mode' },
  // Funding this hour in a few words, for the line.
  fund: { pays: 'you pay {bps}/h', gets: 'you receive {bps}/h', zero: 'none', unknown: 'not read yet' },
  // The toggle beside the line.
  compare: 'Compare',
  hide: 'Hide',
  // The comparison.
  region: 'Venues compared for this size',
  head: 'For {usd} at the market now, against the reference price',
  headSize: 'For your size',
  about: 'How venues are compared',
  aboutText: 'Each venue is priced for the same dollars, entering at the market now, from one price: the oracle of the venue your ticket is on. Its full price is its book’s spread and depth (the slippage from its mid), Hyperliquid’s fee there — a HIP-3 venue’s share and growth mode included — and RXN’s fee, plus how far its price stands from that oracle. A price more than {apart} away is another contract, and a venue whose margin is held in another token would leave yours idle: neither is called cheaper. The way you picked is shown for reference; the comparison is the market order’s. Funding is this hour’s rate on each venue and changes every hour. Depth is what rests on the side your order takes, within {slip} of the mid. A comparison, not advice: books, fees and funding move. RXN never moves your order: switching changes the market, and you review the order as usual.',
  aboutSign: 'Each figure is the entry against the reference price: below zero, a venue’s price beats the reference by more than its costs. Its fees are still paid, and the line under it says how much.',
  tag: { here: 'Here', cheapest: 'Cheapest', margin: 'Margin in {token}', marginUnknown: 'Margin token not read yet', apart: 'Another contract · {pct} apart' },
  anotherToken: 'another token',
  thin: 'Book too thin',
  reading: 'Reading the book…',
  stale: 'Book not live',
  noRate: 'Fees not read yet',
  // Under the entry: its fees, apart — never said as nothing while paid — and its book with its price.
  fees: 'Fees {price}',
  slip: 'Spread and depth {bps} · {gap}',
  slipOnly: 'Spread and depth {bps}',
  gap: { same: 'price at the reference', dearer: 'price {bps} dearer', better: 'price {bps} better' },
  // The way the ticket sends, beside the market order's figure.
  wayRef: '{way}, for reference: {price}',
  funding: {
    pays: 'Funding now: you pay {bps} · {usd} an hour',
    gets: 'Funding now: you receive {bps} · {usd} an hour',
    zero: 'Funding now: none',
    unknown: 'Funding not read yet',
  },
  depth: { usd: 'Depth {usd}', none: 'Depth —' },
  switch: 'Switch',
  switchTo: 'Trade on {venue}',
};

export default venue;
