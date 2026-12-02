/**
 * Words of stream mode: English, the source. The terminal's «Stream» window (`window`), which makes the link
 * of an overlay for OBS, and the overlay itself (`overlay`), which a stream's viewers see — few words, large, and none
 * of them a promise. `{symbol}` is a market's name («BTC»), `{code}` a partner's code, `{count}` a number.
 */
const stream = {
  /** The terminal's button and window. */
  window: {
    button: 'Stream',
    buttonLabel: 'Stream mode: a live overlay of this account for OBS',
    title: 'Stream mode',
    lead: 'A live overlay for OBS: your open positions in percent, the ladder and your latest trades.',
    hide: 'Hide sizes, dollars and wallet',
    // Honest: the frame names no wallet and no exact moment, but Hyperliquid's public feed names both wallets of a trade —
    // a few trades matched by market, side and minute can lead to the wallet.
    hideHint: 'On — the frame shows markets, sides and percent, marks your orders on the ladder without sizes, and gives trade times to the minute. Hyperliquid’s public trade feed names both wallets of every trade, so matching a few of these trades by market, side and minute can still lead to your wallet.',
    // Who reads what: the server reads the account; the page behind the link is handed the frame alone. Shown only with
    // the switch on: off, the frame itself adds the short wallet.
    server: 'RXN’s server reads your account and sends the overlay only its frame: whoever opens the link never gets your wallet address.',
    make: 'Sign and create link',
    signs: 'Your wallet signs that this account is yours — words only: no transaction, no approval, no gas.',
    signing: 'Sign in your wallet…',
    // One link an account: a new one turns off the last, wherever it was made.
    one: 'One link per account: a new one turns off the last.',
    ready: 'Your overlay link',
    // The terminal is often on the stream: the link is dots until its field has the focus.
    masked: 'Hidden on screen. Click the field to see it and select it.',
    copy: 'Copy link',
    copied: 'Copied',
    open: 'Open',
    obs: 'In OBS add a browser source, paste the link and set 1920 × 1080 or 1080 × 1920.',
    how: 'How to add it to OBS',
    // Like a stream key: the link is the overlay.
    keep: 'Keep the link to yourself, like a stream key: anyone who opens it sees the same overlay.',
    partner: 'Your partner link is in the frame: a QR code and rxn.gg/r/{code}.',
    off: 'Turn off link',
    offAsk: 'Turn off this link? The overlay goes blank.',
    gone: 'This link is off. Make a new one when you need it.',
    changeFailed: 'The switch did not change. Try again.',
    failed: 'The link could not be made. Try again in a minute.',
    busy: 'Too many tries. Try again in a few minutes.',
    unsigned: 'Only this account’s wallet can make its overlay. Sign to create the link.',
    signature: 'The signature is not this account’s wallet’s. Nothing was made.',
    stale: 'That signature is too old or already used. Sign again.',
    declined: 'The wallet did not sign. Nothing was made.',
    silent: 'The wallet gave no signature. Try again.',
    close: 'Close',
  },
  /** The overlay rxn.gg/stream/<id>: what the stream's viewers read. */
  overlay: {
    title: 'RXN stream overlay',
    live: 'Live',
    connecting: 'Connecting…',
    reconnecting: 'Reconnecting…',
    // Read slower than full pace — many overlays at once: still moving, said calmly.
    busy: 'Live · slower',
    positions: 'Open positions',
    flat: 'No open positions',
    trades: 'Latest trades',
    noTrades: 'No trades yet',
    side: '{side, select, long {Long} other {Short}}',
    // What a trade did: it opened a position, closed one, or turned it over.
    open: '{side, select, long {Open long} other {Open short}}',
    close: '{side, select, long {Close long} other {Close short}}',
    flip: '{side, select, long {Long to short} other {Short to long}}',
    ladder: '{symbol} ladder',
    entry: 'Entry',
    buy: 'Buy',
    sell: 'Sell',
    above: '{count, plural, one {# order above} other {# orders above}}',
    below: '{count, plural, one {# order below} other {# orders below}}',
    entryAbove: 'Entry above',
    entryBelow: 'Entry below',
    partner: 'Trade with my link',
    // Under the percent of a position: before fees, on the margin.
    basis: 'Return on margin, before fees',
  },
};

export default stream;
