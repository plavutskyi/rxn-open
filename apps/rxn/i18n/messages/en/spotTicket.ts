/**
 * Words of spot in the ticket: English, the source. Buying and selling a perp's spot pair on Hyperliquid
 * (UBTC/USDC beside BTC) with the same RXN key. A spot order buys the token itself: no leverage, no liquidation — said
 * plainly, never as a promise. RXN's fee applies to sales only (Hyperliquid's builder codes do not apply to a spot buy).
 * `{base}` — the token's name («UBTC»), `{quote}` — the quote's («USDC»), `{pair}` — «UBTC/USDC», `{usd}` and `{price}`
 * — dollars and a price already written («$1,204.50», «109,190»), `{coins}` and `{size}` — a size already written,
 * `{rate}` — a rate already written («0.02%»).
 */
const spotTicket = {
  // The switch over the ticket: the perp, or its spot pair.
  market: { label: 'Perp or spot', perp: 'Perp', spot: 'Spot' },
  head: { about: 'About {pair}' },
  about: 'Spot: you buy {base} itself, paid in full from your spot {quote}. No leverage, no liquidation, no funding. Selling needs the {base} you hold. Hyperliquid’s spot fee is taken from what you receive; RXN’s fee applies to sales only.',
  side: { label: 'Buy or sell', buy: 'Buy', sell: 'Sell' },
  // What the amount is typed in: coins of the token, or dollars of it.
  unit: { label: 'Amount in', coins: '{base}', usd: 'USD' },
  amount: 'Amount',
  // The spot balance, both tokens, free of holds.
  held: 'In spot: {coins} {base} · {usd} {quote}',
  reading: 'Reading your spot balance…',
  // The full price, before the button.
  lines: {
    pay: 'You pay',
    get: 'You get',
    hyperliquid: 'Hyperliquid fee',
    // A resting limit may take liquidity: its fee is «up to» the taker rate.
    hyperliquidUpTo: 'Hyperliquid fee, up to',
    rxn: 'RXN fee',
    rxnNone: 'none on a buy',
    slippage: 'Slippage',
    total: 'Full price',
    // «0.07% · $0.07».
    feeAt: '{rate} · {usd}',
    // A buy's fee, in dollars, taken from the coins it receives.
    inCoins: '{rate} · {usd} in {base}',
    worst: 'Fills no worse than {price}',
  },
  linesAbout: 'What this order costs',
  linesAboutText: 'Hyperliquid takes its spot fee from what the order receives: {base} on a buy, {quote} on a sale. RXN’s fee is {rate} on a sale that may take liquidity, 0 on post-only, and none on a buy. Slippage is the walk through the book on screen against its middle. A market order fills now at no worse than the price shown, or not at all.',
  act: { buy: 'Buy {base}', sell: 'Sell {base}', buyFor: 'Buy {base} for {usd}', sellFor: 'Sell {usd} of {base}' },
  // The simple view: one amount, two buttons; the dearer side's full price.
  simple: { cost: 'Fees and slippage up to {usd}', none: 'You hold no {base} to sell' },
  problem: {
    NO_AMOUNT: 'Type an amount',
    NO_PRICE: 'No price for {pair} yet',
    NO_TOKEN: 'You hold no {base} to sell',
    NOT_ENOUGH_TOKEN: 'You hold less {base} than this sale',
    NOT_ENOUGH: 'Not enough {quote} in spot for this buy',
    BELOW_MINIMUM: 'Hyperliquid takes orders of $10 or more',
    POST_ONLY_CROSSES: 'Post-only would take liquidity at this price: it would be cancelled',
    DEPTH: 'The book holds less than this size right now',
    NOT_ENABLED: 'Spot trading is not on in this build',
    // No live book for the pair: nothing is sent until it is back.
    NO_BOOK: 'No live book for {pair} right now: nothing was sent',
    STALE: 'The book for {pair} has not updated for a few seconds: nothing was sent',
  },
  // Short in spot with the USDC on the perps: one move, signed by the wallet, then the buy.
  move: { needed: 'Your spot holds less {quote} than this buy. Move {usd} from perps first.', act: 'Move {usd} to spot', confirm: 'Confirm in your wallet', after: 'Moved. The balance updates in a moment.' },
  // After a press, in a line.
  done: {
    bought: 'Bought {size} {base} at {price}',
    sold: 'Sold {size} {base} at {price}',
    // A fill read back after a lost answer: its size is known, its average price is not.
    boughtSize: 'Bought {size} {base}',
    soldSize: 'Sold {size} {base}',
    resting: 'Your order rests at {price}',
    unmatched: 'Nothing filled: the book had no match within the price',
    silent: 'No answer from Hyperliquid yet. Check your spot balance before trying again',
    expired: 'Hyperliquid refused it as late. Nothing was traded',
    cancelled: 'Order cancelled',
  },
  orders: { title: 'Open spot orders', cancel: 'Cancel', cancelLabel: 'Cancel the order: {side} {size} at {price}', side: { buy: 'Buy', sell: 'Sell' } },
  confirm: { title: '{act}?', send: 'Send' },
  // rxn.gg/spot: the spot's own page — a pair, its book, and the ticket. {amount} — a balance already written.
  page: {
    title: 'Spot',
    sub: 'Buy and hold tokens on Hyperliquid. No leverage, no liquidation.',
    metaTitle: 'Spot: buy and sell tokens on Hyperliquid | RXN',
    metaDescription: 'Buy and sell tokens on Hyperliquid’s spot from your own wallet. No leverage, no liquidation, the fee before you press.',
    pairs: 'Pairs',
    noLeverage: 'No leverage',
    available: 'Available {amount}',
    shares: 'Share of what you hold',
    unit: 'Amount in {unit}. Change',
    youGet: 'You get',
    fee: 'Fee',
    details: 'Details',
    hide: 'Hide',
    go: '{side, select, buy {Buy} other {Sell}} {base} · {amount}',
    reading: 'Reading Hyperliquid’s spot pairs…',
    none: 'No spot pair to show right now. Try again in a minute.',
    perp: 'Trade {coin} with leverage →',
  },
};

export default spotTicket;
