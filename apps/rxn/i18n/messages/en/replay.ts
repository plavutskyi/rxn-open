/**
 * Words of replay: English, the source. A trade's replay — one closed trade on Hyperliquid played on its chart
 * at its own link, rxn.gg/replay/<id>: the portfolio's «Share replay» window (`share`) and the page (`page`). `{symbol}`
 * is a market's name («BTC»), `{ticker}` the same as a $ticker; `{pct}`, `{usd}`, `{price}` and `{day}` are figures already
 * written («+3.27%», «+$3,891.45», «59,500», «10 Nov 2026»). Honest words only: no promise of money, no «degen».
 */
const replay = {
  /** The portfolio's button on a fill that closed a trade, and the window that makes the link. */
  share: {
    button: 'Replay',
    // For a reader who cannot see the row: which trade.
    buttonLabel: 'Share a replay of this {symbol} {side, select, long {long} other {short}}',
    title: 'Share replay',
    lead: 'A page where anyone can watch this trade play out on its chart — entry, stop, exit, fees and funding, read from Hyperliquid.',
    usd: 'Show dollars',
    usdHint: 'Off — the result in percent only.',
    address: 'Show my wallet',
    // Honest: the page names no wallet, but the fills it draws are public — their prices and times lead to it.
    addressHint: 'Off — the page does not name your wallet. But Hyperliquid’s fills are public: anyone can find the wallet from this trade’s prices and times.',
    // The account's own wallet signs that the trade is theirs (words only) before RXN's server reads it.
    make: 'Sign and create link',
    making: 'Reading the trade from Hyperliquid…',
    signs: 'Your wallet signs that this trade is yours — words only: no transaction, no approval, no gas.',
    signing: 'Sign in your wallet…',
    // A choice of the browser's wallets, when it has several: `{name}` is the wallet's own («Rabby»).
    with: 'Sign with {name}',
    ready: 'Your replay is ready',
    copy: 'Copy link',
    copied: 'Copied',
    open: 'Open',
    x: 'Post on X',
    telegram: 'Telegram',
    // The post's words, in the person's language: it is their own post. No leverage, no hashtag.
    post: 'Replay of my {ticker} {side, select, long {long} other {short}}: {pct} after fees and funding.',
    failed: 'The link could not be made. Try again in a minute.',
    busy: 'Too many links. Try again in a few minutes.',
    missing: 'Hyperliquid no longer shows this trade whole.',
    long: 'This trade has more fills or funding payments than one replay reads.',
    spent: 'RXN’s reads of Hyperliquid are full for this minute. Try again in a minute.',
    // The refusals of the signature: none, another wallet's, too old or used once; the wallet's own no, its silence.
    unsigned: 'Only this account’s wallet can make a replay of its trade. Sign to create the link.',
    signature: 'The signature is not this account’s wallet’s. Nothing was made.',
    stale: 'That signature is too old or already used. Sign again.',
    declined: 'The wallet did not sign. Nothing was made.',
    silent: 'The wallet gave no signature. Try again.',
    // `{address}` — the account, shortened («0x5157…ffee»).
    nowallet: 'Sign with this account’s wallet, {address}: open it in this browser, or switch to it in your wallet.',
    close: 'Close',
  },
  /** The page rxn.gg/replay/<id>, and what X and Telegram show of it. */
  page: {
    // The page's title, as X writes it over the card: at most 70 characters.
    title: '{symbol} {side, select, long {long} other {short}} {pct} · Trade replay · RXN',
    description: 'Watch a real {symbol} {side, select, long {long} other {short}} on Hyperliquid play out: {pct} after fees and funding, {end}. {day}.',
    // For a reader who cannot see the picture.
    alt: 'RXN trade replay: {symbol} {side, select, long {long} other {short}}, {pct} after fees and funding, {end}.',
    skip: 'Skip to content',
    kicker: 'Trade replay',
    name: '{symbol} {side, select, long {long} other {short}}',
    // The one line under the result: `{result}` is «+3.27%» or «+$3,891.45 (+3.27%)».
    summary: '{result} after fees and funding · {end} · held {held}',
    end: '{end, select, stop {closed by its stop} tp {closed at its take-profit} liquidation {liquidated} other {closed}}',
    play: 'Play',
    pause: 'Pause',
    again: 'Replay',
    scrub: 'Move through the trade',
    now: 'Net so far',
    chart: '{symbol} candles, {interval}, with the trade’s entry, stop and exit',
    entry: 'Entry',
    stop: 'Stop',
    target: 'Take-profit',
    exit: 'Exit',
    fees: 'Fees',
    funding: 'Funding',
    held: 'Held',
    none: 'None',
    // A trade older than the 2,000 orders Hyperliquid keeps: its stop and take-profit cannot be read, and the page says so.
    unknown: 'Not known',
    levelsUnknown: 'Hyperliquid keeps an account’s last 2,000 orders. This trade is older, so its stop and take-profit are not known.',
    // Tags on the chart, drawn in capitals.
    tagEntry: 'Entry',
    tagAdd: 'Add',
    tagReduce: 'Part close',
    tagExit: 'Exit',
    tagStop: 'Stop',
    tagTarget: 'TP',
    tagLiquidation: 'Liquidation',
    // On the card under the result, and its play mark's words.
    after: 'after fees and funding',
    watch: 'Watch it play',
    basis: 'Percent of the largest position at its entry price.',
    source: 'Read from Hyperliquid’s fills, funding and orders when the link was made. {interval} candles, UTC.',
    hidden: 'The wallet is not shown.',
    wallet: 'Wallet',
    proof: 'See the fills on Hyperliquid',
    trade: 'Trade {symbol} on RXN',
    note: 'A past trade, not advice. Perpetual futures carry risk of loss.',
    // A Demo trade of the weekly Versus: paper, never a trade on Hyperliquid — said on the page and the card.
    demoKicker: 'Demo replay',
    demoTitle: '{symbol} {side, select, long {long} other {short}} {pct} · Demo replay · RXN',
    demoDescription: 'A Demo {symbol} {side, select, long {long} other {short}} from RXN’s weekly Versus, on paper: {pct} after fees and funding, {end}. {day}.',
    demoAlt: 'RXN Demo replay: {symbol} {side, select, long {long} other {short}}, {pct} after fees and funding, {end}. Paper, not a trade on Hyperliquid.',
    demoPerson: 'Paper fills at Hyperliquid’s live prices in RXN’s weekly Versus, not a trade on Hyperliquid. {interval} candles, UTC.',
    demoAgent: 'One of RXN’s agents, replayed by its own rules on Hyperliquid’s candles in the weekly Versus, not a trade on Hyperliquid. {interval} candles, UTC.',
    demoNote: 'Paper, not advice. Perpetual futures carry risk of loss.',
    // Durations: how long the trade was held.
    minutes: '{m} min',
    hours: '{h} h {m} min',
    days: '{d} d {h} h',
    under: 'under an hour',
    about: 'about {h} h',
    aboutDays: 'about {d} d',
    drop: 'Delete this link',
    dropAsk: 'Delete this replay? The link stops working for everyone.',
    dropped: 'Replay deleted',
    droppedLine: 'This link no longer shows anything.',
    dropFailed: 'Could not delete. Try again.',
    lostPageTitle: 'Replay not found · RXN',
    lostDescription: 'This trade replay is not here.',
    lostTitle: 'This replay is not here',
    lostLine: 'It was deleted, or the link is wrong.',
    lostGo: 'Open the terminal',
  },
};

export default replay;
