/**
 * Words of rxn.gg/markets: the list of every market and each market's own page, written whole by the server
 * (lib/markets/pages.ts). Class names come from `desk.markets.classes` / `classOne`; figures are the venue's.
 */
const markets = {
  skip: 'Skip to content',
  details: 'Details',
  // A market with no class of its own, as the kicker above its name says it.
  perp: 'Perp',
  // The page's title and description in a search result. {company}: a company before its IPO; {pair}: «BTC-USD»;
  // {venue}: the exchange on Hyperliquid that lists it; {named}: the name with the pair, «NVIDIA (NVDA-USD)».
  title: {
    company: '{company} pre-IPO perp on {venue} | RXN',
    dex: '{pair} on {venue}: price, funding and OI | RXN',
    plain: '{pair} perp: price, funding and open interest | RXN',
  },
  description: {
    dex: 'Live {named} perpetual on {venue}, a HIP-3 market on Hyperliquid: price, 24h change, volume, open interest, funding and max leverage. Open it in the RXN terminal.',
    plain: 'Live {named} perpetual on Hyperliquid: price, 24h change, volume, open interest, funding and max leverage. Open it in the RXN terminal.',
  },
  // The 30-day line under the price: its words for a screen reader, and its caption.
  line: {
    aria: 'Daily closes over the last {days} days, {dir, select, up {up} other {down}} {move}',
    days: '{n, plural, one {# day} other {# days}}',
  },
  facts: {
    funding: 'Funding, 1h',
    fundingYear: '{rate} a year at this rate',
    openInterest: 'Open interest',
    volume: 'Volume, 24h',
    maxLeverage: 'Max leverage',
    byVenue: 'set by the venue',
    byVenueIsolated: 'set by the venue, isolated only',
    mark: 'Mark price',
    // Under the mark and the oracle in Details: what each price is, in plain words.
    markNote: 'PnL, margin and liquidation follow it',
    oracle: 'Oracle price',
    oracleNote: 'The outside reference price; funding pulls the perp toward it',
    venue: 'Venue',
    weekendIndex: 'RXN Weekend Index',
    weekendIndexNote: 'a weekend day vs a weekday',
  },
  // The chip of a market that follows a US stock. {time}: «16:00»; {day}: the weekday it opens, when not today.
  chip: {
    open: 'US market open · closes {time} ET',
    closed: 'US market closed · opens {time} ET',
    closedOn: 'US market closed · opens {day} {time} ET',
    day: '{d, select, 0 {Sun} 1 {Mon} 2 {Tue} 3 {Wed} 4 {Thu} 5 {Fri} other {Sat}}',
  },
  // Beside the price: the move is over the last 24 hours.
  day: '24h',
  // The orange button. {name}: the market's name.
  trade: 'Trade {name}',
  preipoFull: '{pair} · pre-IPO perp',
  // What a figure of an unusual market is in.
  unit: {
    total2: 'Crypto market cap without BTC, in $ billions',
    others: 'Altcoin market cap index, in $ billions',
    btcd: 'Bitcoin’s share of crypto market cap, in %',
    rates: 'Yield, in %',
    indices: 'Index points',
    preipo: '{venue}’s own contract unit',
  },
  notes: {
    read: 'Read from Hyperliquid’s public API at {time}. The price updates while this page is open.',
    weekend: 'RXN Weekend Index: the volume of an average Saturday or Sunday as a percent of an average weekday, over the last {days} whole UTC days. Estimated from daily candles.',
    weekendPrices: 'Weekend prices come from the order book until the underlying market opens.',
    risk: 'Perpetual futures carry risk of loss. Not investment advice.',
  },
  // Links to others of the market's class. {cls}: the class, «stocks»; {venue}: the exchange.
  more: {
    title: 'More {cls}',
    titleAny: 'More markets',
    all: 'All markets',
  },
  // The preview picture's words for those who can't see it. {change}: «+1.2%».
  imageAlt: '{name} on RXN: {price}, {change} in 24 hours. {venue}.',
  listImageAlt: 'RXN Markets — every Hyperliquid perp, live: price, funding and open interest. Built on Hyperliquid.',
  // The list's column heads.
  head: {
    market: 'Market',
    price: 'Price',
    day: '24h',
    volume: 'Volume 24h',
    funding: 'Funding 1h',
    openInterest: 'Open interest',
    trend: '14d',
  },
  // The group of markets the venue files under no class.
  other: 'Other',
  // The list's «i» beside its count, and the «i» beside a market's open interest: a trader's words in plain
  // ones. The list's «i» puts the column heads (`head.funding`, `head.openInterest`) and «2 venues» before these.
  terms: {
    label: 'About these figures',
    aboutOpenInterest: 'About open interest',
    openInterest: 'The value of all positions open in this market right now, each contract counted once.',
    venues: 'A market listed by more than one venue is one line, linked to its busiest venue. Its page lists the others.',
  },
  classNotes: {
    preipo: 'A pre-IPO perp is not a share. Its venue sets the price with its own oracle before the company lists, in a contract unit of its own, so the same company trades at different prices on different venues. Funding can run very high, the order book is thin, and the venue can close the market or move it elsewhere.',
    indices: 'TOTAL2 is the crypto market cap without BTC and OTHERS an altcoin market cap index, both in $ billions. BTCD is Bitcoin’s share in %. The others are index points.',
  },
  // The RXN Weekend Index under the list. {range}: «5 Oct 2026 – 1 Nov 2026».
  index: {
    title: 'RXN Weekend Index',
    line: 'An average weekend day on stocks, gold and oil perps, as a percent of an average weekday. Last four weeks.',
    big: 'weekend vs weekday',
    share: 'HIP-3’s share of the volume read: <b>{weekend}%</b> on a weekend day, <b>{weekday}%</b> on a weekday.',
    range: '{range}, whole UTC days. Estimated from Hyperliquid’s daily candles of the {hip3} largest HIP-3 markets ({hip3Share}% of the last day’s HIP-3 volume) and the {crypto} largest of Hyperliquid’s own perps ({cryptoShare}% of theirs).',
    prices: 'Weekend prices on HIP-3 come from the order book until the underlying market opens.',
  },
  list: {
    title: 'Markets',
    sub: 'Every Hyperliquid perp. {n, plural, one {# market} other {# markets}}.',
    // Beside the count: «Live» while the list is under a minute old, else how long ago Hyperliquid answered. {n}: seconds, minutes.
    live: 'Live',
    ago: 'Updated {n} s ago',
    agoMin: 'Updated {n} min ago',
    all: 'All',
    search: 'Search markets',
    placeholder: 'Search: NVDA, gold, Anthropic…',
    classes: 'Classes',
    allN: 'All {n}',
    about: 'About {cls}',
    none: 'No market matches. Try a ticker or a company.',
  },
  pulse: {
    "label": "Market overview",
    "volume": "Volume 24h",
    "openInterest": "Open interest",
    "beyond": "Beyond crypto",
    "beyondSub": "24/7 stocks, gold, oil & pre-IPO",
    "mover": "Top gainer 24h",
    "marketsCount": "{n, plural, one {# live market} other {# live markets}}"
  },
  opps: {
    label: 'Market signals',
    breadth: 'Market breadth',
    breadthSub: '↑{up} · ↓{down}',
    funding: 'Top funding APR',
    fundingSub: '{rate} / h · {side}',
    pullback: 'Top pullback 24h',
    stocks: 'US stocks 24/7',
    stocksClosed: 'Order book live 24/7',
  },
  sort: {
    "label": "Sort markets",
    "volume": "By volume",
    "gainers": "Top gainers",
    "losers": "Top losers",
    "funding": "Top funding",
    "oi": "Top OI"
  },
  venuesSection: "HIP-3 venues on Hyperliquid",
  actions: {
    "screener": "Screener",
    "grid": "Grid bot",
    "dca": "DCA bot"
  },
  lost: {
    title: 'Not found | RXN Markets',
    description: 'This market is not live on Hyperliquid right now.',
    heading: 'Not trading',
    line: 'No market is live on Hyperliquid at this address.',
    all: 'All markets',
    home: 'Home',
  },
  down: {
    title: 'Unavailable | RXN Markets',
    description: 'Market data is not available right now.',
    heading: 'Back soon',
    line: 'Hyperliquid didn’t answer. Try again in a minute.',
    terminal: 'Open the terminal',
  },
};

export default markets;
