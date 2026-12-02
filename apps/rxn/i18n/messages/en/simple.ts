/**
 * Words of the simple ticket: English, the source. One amount and two buttons — «Buy NVDA for $50» — at 1×,
 * isolated; three lines under them; the market's passport behind its «i»; the switch to the professional ticket. Live and in practice alike. `{coin}` is a ticker («NVDA», «BTC»), `{usd}` and `{fee}` dollars
 * already written («$50», «$0.04»), `{time}` a day and an hour on the reader's own clock («Mon 15:30»).
 */
const simple = {
  /** The switch between the simple ticket and the professional one. */
  view: {
    label: 'Ticket',
    simple: 'Simple',
    pro: 'Pro',
  },
  /** The terms the simple ticket trades at, quietly, and the same for either side: the Guard's state, or no liquidation. */
  terms: '1× · isolated',
  guard: '{on, select, yes {Guard on} other {Guard off}}',
  /** No side a button opens has a liquidation price: nothing for the Guard to stand ahead of, so the row does not name it. */
  noLiquidation: 'no liquidation',
  guardTurnOn: 'Turn on',
  amount: 'Amount',
  free: 'Free {usd}',
  /** The two buttons, the act over the amount. A stock, an index, a commodity: buy and sell; crypto: long and short; a position held on the other side: close. `actFor` — the button's words whole, for a screen reader and the confirmation. */
  act: '{way, select, buy {Buy {coin}} sell {Sell {coin}} long {Long {coin}} close {Close {coin}} other {Short {coin}}}',
  actFor: '{way, select, buy {Buy {coin} for {usd}} sell {Sell {coin} for {usd}} long {Long {coin} · {usd}} other {Short {coin} · {usd}}}',
  /** The position held on the other side, closed whole in one press. */
  close: 'Close {coin} · {usd}',
  /** Under the buttons: the most it can lose, what it pays, whether the exchange is shut. */
  lines: {
    lose: 'Most you can lose ≈ {usd}',
    loseAbout: 'At 1× and isolated you can lose what you put in and no more: {usd} with the fee to open.',
    /** After `loseAbout`, one sentence for each side a button can open. `{way}` is `buy`, `sell`, `long` or `short`. */
    noLiquidation: '{way, select, buy {A buy} sell {A sell} long {A long} other {A short}} at 1× has no liquidation price, so no automatic stop is placed.',
    guardAbout: '{way, select, buy {On a buy} sell {On a sell} long {On a long} other {On a short}}, Guard closes the position before liquidation, but a price that jumps — at an open, on news — can fill past it.',
    pay: 'You pay ≈ {usd}',
    payAbout: 'To open now, on the live book: Hyperliquid’s fee, RXN’s fee and what the book’s depth adds for this size. Closing costs about the same; holding costs funding.',
    counting: 'Counting on the live book…',
    open: 'Exchange open until {time}',
    closed: 'Exchange closed until {time}: price follows the book, spread is wider',
    hoursAbout: 'Hyperliquid trades {coin} around the clock. While its US exchange is shut, the price follows Hyperliquid’s book alone: the spread is wider, and the open can jump past a stop.',
  },
  /** A position held here at other terms than 1× isolated. */
  held: 'You hold {coin} at {leverage}× {mode, select, cross {cross} other {isolated}}: this position trades in Pro.',
  /** The market's passport, behind the «i» beside its name. */
  passport: {
    about: 'About {coin}',
    what: 'What it is',
    future: '{stock, select, yes {A perpetual future, not a share: no ownership, no dividends} other {A perpetual future: you do not hold the coin itself}}',
    listed: 'Listed by',
    price: 'Price from',
    oracleDeployer: 'The deployer’s oracle',
    oracleHyperliquid: 'Hyperliquid’s oracle: a median of major exchanges',
    growth: 'Growth mode',
    growthYes: 'On: lower fees on this market',
    holding: 'A day of holding {usd}',
    holdingPays: '{stock, select, yes {a buy pays ≈ {fee}, a sell receives it} other {a long pays ≈ {fee}, a short receives it}}',
    holdingGets: '{stock, select, yes {a buy receives ≈ {fee}, a sell pays it} other {a long receives ≈ {fee}, a short pays it}}',
  },
};

export default simple;
