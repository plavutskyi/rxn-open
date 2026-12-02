/**
 * Words of desk: English, the source. The terminal's desk around the trading form — the layout menu, the market
 * search, the seven blocks, the phone's page, the screener (Markets), the order book and trades, the spot beside a perp.
 * Tickers, market names, prices, sizes and `bps` are never in here: the page puts them in as values.
 */
const desk = {
  // The three views of the desk's layout (layout menu); short, one word each.
  views: {
    trade: 'Trade',
    scalp: 'Scalp',
    research: 'Research',
    simple: "Simple",
    multichart: "Multi-chart",
    screener: "Screener",
  },

  // Each block's name, in its head and in the layout menu.
  blocks: {
    chart: 'Chart',
    book: 'Order book',
    trade: 'Trade',
    positions: 'Positions',
    markets: 'Markets',
    funding: 'Funding',
    journal: 'Alerts & journal',
  },

  // A block's head that names the market it shows ({market}: `BTC-USD`).
  titles: {
    chart: 'Chart · {market}',
    funding: 'Funding · {market}',
    ladder: 'Ladder · {market}',
  },

  // The layout menu: one button in the header.
  layout: {
    // The button's name for screen readers ({view}: a view's name above).
    label: 'Layout: {view} view',
    labelLocked: 'Layout: {view} view, locked',
    // The button's tooltip.
    title: 'Layout · {view}',
    menu: 'Layout',
    view: 'View',
    blocks: 'Blocks',
    snap: 'Snap together',
    reset: 'Reset view',
    lock: 'Lock layout',
    saveCurrent: "Save current",
    savePlaceholder: "Layout name…",
    save: "Save",
    deleteSaved: "Delete {name}",
    addChart: "Add chart",
  },

  // The market search, opened from the market's name in the header.
  // The market row's figures: the oracle's price, with whose it is on hover; «—» where the venue gives none.
  head: {
    oracle: 'Oracle',
    // Its hover: whose oracle it is — Hyperliquid's for its own perps, the deployer's on a HIP-3 venue.
    oracleHyperliquid: 'Hyperliquid’s oracle: a median of major exchanges. The mark price and funding follow it.',
    oracleDeployer: 'The deployer’s oracle: the HIP-3 venue that lists this market sets it. The mark price and funding follow it.',
    vol1h: "1H Vol",
    vol1hHint: "1-hour realized volatility from 5m candles (1h high–low range: {range}).",
  },
  search: {
    dialog: 'Markets',
    placeholder: 'Search markets',
    label: 'Search markets',
    cancel: 'Cancel',
    list: 'Markets',
    none: 'No market by that name',
    // The list's column heads.
    heads: {
      market: 'Market',
      price: 'Price',
      change: '24h',
      volume: 'Volume',
      funding: 'Funding',
      // Market cap, short.
      cap: 'MCap',
    },
    // The picker as a screener: tabs, quick filters, the columns kept.
    tabsLabel: 'Market groups',
    memes: 'Memes',
    quickLabel: 'Quick filters',
    quick: { gainers: 'Gainers', losers: 'Losers', new: 'New' },
    reset: 'Reset',
    columns: 'Columns',
    columnNames: { volume: 'Volume 24h', openInterest: 'Open interest', funding: 'Funding / h', cap: 'Market cap' },
    capNote: 'Market cap: crypto from CoinGecko, US stocks from SEC filings. A dash where no source states the supply.',
    // The «i» beside the market cap's head: what the figure is and where each kind of market's comes from.
    capInfo: {
      label: 'Where market cap comes from',
      what: 'Market cap is the live price times the supply in circulation.',
      crypto: 'Crypto: coins in circulation from CoinGecko, or CoinPaprika where CoinGecko has none.',
      stocks: 'US stocks: shares outstanding, every class together, from the company’s latest 10-Q or 10-K at SEC EDGAR.',
      hyperliquid: 'HYPE and PURR where neither has them: Hyperliquid’s own ledger.',
      none: 'Indices, commodities, FX, rates, ETFs and companies outside the US: a dash. No source, no figure.',
    },
    // A market cap's hint in a row: the source of its supply; {date} — the day the company filed (YYYY-MM-DD).
    capSource: { hyperliquid: 'Supply: Hyperliquid’s ledger', coingecko: 'Supply: CoinGecko', coinpaprika: 'Supply: CoinPaprika', sec: 'Shares: SEC filing of {date}' },
    // The window's right edge and foot, drawn to resize it.
    resize: { width: 'Window width', height: 'Window height', title: 'Drag to resize. Double-click: back to the usual size.' },
  },

  // Price or market cap in the market row. Buttons: one short word each.
  measure: {
    label: 'Price or market cap',
    price: 'Price',
    cap: 'MCap',
    priceTitle: 'Show the price',
    // The MCap button's hint, by where the supply was read; {token} — the coin or the company's ticker.
    capTitle: {
      hyperliquid: 'Show the market cap: the price times the {token} in circulation, as Hyperliquid counts it',
      coingecko: 'Show the market cap: the price times the {token} in circulation, by CoinGecko',
      coinpaprika: 'Show the market cap: the price times the {token} in circulation, by CoinPaprika',
      sec: 'Show the market cap: the price times {token}’s shares outstanding, from its SEC filing of {date}',
    },
    none: 'No market cap for {coin}: no public source states its supply — an index, a commodity, a currency or a fund has none. A guess would be worse than nothing.',
    reading: 'Reading the supply…',
  },

  // Inside the blocks.
  block: {
    // What waits for trading, over one line that says what will stand there.
    soon: 'Trading opens soon',
    ticketSoon: 'Non-custodial. Built on Hyperliquid.',
    positionsSoon: 'Your positions, orders and fills appear here.',
    positionsSoonDesk: 'Your positions, orders and fills appear here when trading opens.',
    // The order book block's tabs.
    bookTabs: 'Book and trades',
    book: 'Book',
    trades: 'Trades',
    spot: 'Spot',
    // The book block on Scalp, for a perp with a spot.
    perpTabs: 'Perp and spot',
    perp: 'Perp',
    // The alerts and journal block's tabs.
    journalTabs: 'Alerts and journal',
    alerts: 'Alerts',
    journal: 'Journal',
    journalEmpty: 'Your trades appear here',
    alertsEmpty: 'No alerts yet',
    // The ticket's side.
    side: 'Side',
    long: 'Long',
    short: 'Short',
    // The facts of the market under the ticket's side.
    facts: {
      mark: 'Mark price',
      oracle: 'Oracle price',
      maxLeverage: 'Max leverage',
      margin: 'Margin',
      isolated: 'Isolated',
      crossIsolated: 'Cross · Isolated',
    },
  },

  // The funding block, and the phone's funding figure.
  funding: {
    // After the hourly rate: per hour.
    perHour: '/ h',
    about: 'About funding',
    note: 'Paid every hour between longs and shorts. Positive: longs pay shorts.',
    longsPay: 'Longs pay shorts',
    shortsPay: 'Shorts pay longs',
    hours8: '8 hours',
    year: 'Year',
    next: 'Next payment in',
  },

  // The phone's page.
  phone: {
    // The market's name at the top is a button that opens the search.
    market: 'Market: {market}. Change',
    // The day's figures under the price; short.
    volume: 'Vol',
    openInterest: 'OI',
    funding: 'Funding',
    chart: 'Chart · {market}',
    tabs: 'Book, trades and positions',
    book: 'Book',
    trades: 'Trades',
    spot: 'Spot',
    positions: 'Positions',
    long: 'Long',
    short: 'Short',
    // The places at the foot: one short word each.
    places: 'Places',
    markets: 'Markets',
    trade: 'Trade',
    predictions: 'Predictions',
    account: 'Account',
    more: 'More',
  },

  // The screener: the Markets block, the phone's Markets sheet and the Markets page.
  markets: {
    label: 'Markets',
    search: 'Search',
    searchLabel: 'Search markets',
    // The star of a row ({symbol}: `BTC`).
    favouriteAdd: 'Add {symbol} to favourites',
    favouriteRemove: 'Remove {symbol} from favourites',
    classesLabel: 'Classes',
    all: 'All',
    // The chip of the markets the venue files under no class, so the chips add up to All.
    other: 'Other',
    favourites: 'Favourites',
    // The classes as chips (many markets) and as a row's pill (one market).
    classes: {
      crypto: 'Crypto',
      stocks: 'Stocks',
      indices: 'Indices',
      preipo: 'Pre-IPO',
      commodities: 'Commodities',
      fx: 'FX',
      rates: 'Rates',
    },
    classOne: {
      crypto: 'Crypto',
      stocks: 'Stock',
      indices: 'Index',
      preipo: 'Pre-IPO',
      commodities: 'Commodity',
      fx: 'FX',
      rates: 'Rate',
    },
    // Said to screen readers after a column head that orders the list.
    sortAbs: ', by size either way',
    sortAsc: ', ascending',
    sortDesc: ', descending',
    // A badge beside a market listed in the last 30 days; one short word.
    fresh: 'New',
    // How many venues list one market, under its name in a list.
    venues: '{n, plural, one {# venue} other {# venues}}',
    // A list line's hint: {name} the market, {n} venues, {venue} the one it opens on.
    venuesHint: '{name} on {n} venues — opens on {venue}; switch venues beside the market’s name',
    marketHint: '{name} — {coin} on {venue}',
    market: 'Market',
    // What an empty list says.
    empty: {
      query: 'No market by that name',
      favourites: 'Star a market to keep it here',
      floors: 'No market passes these filters',
      reset: 'Reset',
      resetFilters: 'Reset filters',
      checking: 'Checking listings',
      noNew: 'No new markets in 30 days',
      readingOi: 'Reading open interest',
      nothing: 'Nothing here right now',
    },
    // The quick views; short, on chips and tabs.
    viewsLabel: 'Views',
    views: {
      volume: 'Volume',
      movers: 'Movers',
      funding: 'Funding',
      oi: 'OI up',
      new: 'New',
      equities: 'Stocks 24/7',
    },
    // The screener's «i»: what each view and figure means. <b> marks the name; {liquid}: a sum such as `$1M`.
    info: {
      label: 'About the screener',
      movers: '<b>Movers</b> the day\'s biggest moves, {liquid}+ traded.',
      funding: '<b>Funding</b> the strongest either way, {liquid}+ open. Per year — this hour\'s rate, held.',
      oi: '<b>OI up</b> open interest growing fastest.',
      hour: '<b>1h</b> the move over the last hour.',
      oiHour: '<b>OI 1h</b> the change of open interest this device has read — over an hour, or the minutes its column names.',
      new: '<b>New</b> listed in the last 30 days: the first daily candle, or — dimmed — the first time this device saw it in the venue\'s list.',
      equities: '<b>Stocks 24/7</b> stocks and indices, open while exchanges are closed.',
      venues: '<b>One name, several venues</b> a market listed on more than one venue is one line: it shows and opens the busiest venue, or the one open now; the switch beside the market’s name shows the others.',
      // The columns' trader words in plain ones.
      fundingRate: '<b>Funding / h</b> paid every hour between longs and shorts; positive means longs pay shorts.',
      openInterest: '<b>Open interest</b> the value of all positions open in the market now.',
    },
    // The filters: the least volume, open interest and leverage a market needs to stand in the list.
    filters: 'Filters',
    filtersOn: 'Filters, {count} on',
    floors: {
      volume: 'Volume 24h',
      openInterest: 'Open interest',
      leverage: 'Leverage',
      // A floor that lets every market in.
      any: 'Any',
      reset: 'Reset',
    },
    // The columns' heads: the full one on the page, the short one in the compact list.
    columns: {
      cls: 'Class',
      price: 'Price',
      listed: 'Listed',
      change1h: '1h',
      change: '24h',
      volume: 'Volume 24h',
      volumeShort: 'Volume',
      openInterest: 'Open interest',
      openInterestShort: 'OI',
      // The change of open interest over {span}: `1h`, or minutes such as `12m`.
      oiChange: 'OI {span}',
      oiChangeFull: 'OI change, {span}',
      oiChangeShort: 'OI change',
      funding: 'Funding / h',
      fundingShort: 'Funding',
      fundingYear: 'Funding / yr',
      fundingYearShort: '/ yr',
      maxLeverage: 'Max',
    },
    // The span the change of open interest covers, in the column's head; as short as it can be.
    spanHour: '1h',
    spanMinutes: '{n}m',
    // The day a market was listed, when it is today.
    today: 'Today',
    // Said to screen readers after a listing day the device saw itself, not the venue's candles.
    firstSeen: ', first seen',
    reading: 'Reading market history',
    // The Markets page's four figures.
    tiles: {
      markets: 'Markets',
      volume: '24h volume',
      openInterest: 'Open interest',
      beyond: 'Beyond crypto',
      beyondAbout: 'About markets beyond crypto',
      beyondNote: 'Stocks, indices, pre-IPO, commodities, FX and rates — open around the clock, weekends too.',
      // Beside the count of markets beyond crypto: open around the clock.
      always: '24/7',
    },
    // A row's button on the Markets page; short.
    trade: 'Trade',
    tradeLabel: 'Trade {symbol}',
    tradeLabelDex: 'Trade {symbol} on {dex}',
  },

  // The order book and the trades.
  book: {
    label: 'Order book',
    trades: 'Trades',
    // The book's price step, a button that opens the steps ({step}: `0.5`).
    stepLabel: 'Price step {step}. Change',
    step: 'Price step',
    // A row of the book that hands its price to the ticket.
    pickSell: 'Sell limit at {price}',
    pickBuy: 'Buy limit at {price}',
    // The spread between the best prices: in price, then as a share of the price ({share}: `0.012`).
    spread: 'Spread {spread} · {share}%',
    price: 'Price',
    size: 'Size',
    total: 'Total',
    time: 'Time',
    // The sizes' unit of the book and the tape, a button ({unit}: `BTC`, `USD`).
    unitLabel: 'Sizes in {unit}. Switch',
    // The bids' and asks' shares of the depth shown, under the book; the two letters on its ends.
    pressure: 'Bids {buy}% · asks {sell}% of the depth shown',
    buyLetter: 'B',
    sellLetter: 'S',
  },

  // The spot beside a perp, and the basis between them ({pair}: `UBTC/USDC`, {bps}: `+4.3 bps`).
  spot: {
    basis: 'Basis',
    about: 'About the basis',
    noteWhat: 'Perp price minus spot price. Above zero, the perp trades over spot.',
    notePair: 'Spot: {pair} on Hyperliquid.',
    notePairStrip: 'Spot: {pair} on Hyperliquid. The line is the last 24 hours; the band, its usual range.',
    // {n}: a number of basis points.
    noteAlert: 'Alert when it moves {n} bps from its usual level of the last 24 hours.',
    strip: 'Basis over the last 24 hours, now {now}',
    unknown: 'unknown',
    pane: 'Spot · {pair}',
    chip: 'Basis {bps}',
    alertLabel: 'Basis alert',
    // {coin}: `BTC`.
    alertTitle: '{coin} basis {bps}',
    // {n}: how many basis points the basis stands from its usual level.
    alertAbove: '{n} bps above usual · {pair}',
    alertBelow: '{n} bps below usual · {pair}',
    // The spot's level on the perp's chart.
    level: 'Spot',
    levelWithBasis: 'Spot {bps}',
  },
  // The leverage picker of the ticket and of the practice ticket.
  lever: {
    label: 'Leverage',
    now: 'Leverage {value}×',
    field: 'Leverage, 1 to {max}',
    upTo: 'Up to {max}×',
    about: 'About the leverage',
    aboutText: '{max}× is this market’s maximum on Hyperliquid. The higher the leverage, the nearer the liquidation price.',
  },
  // The venue switch beside a market's name, where several HIP-3 venues list one market, and its «i».
  venues: {
    on: 'on',
    button: 'Venue: {venue}. {n} venues list {name}',
    head: '{name} on {n} venues',
    why: 'Why prices differ between venues',
    note: '{name} is listed by more than one HIP-3 venue on Hyperliquid. Each runs its own market — its own order book, price source, funding and contract size — so prices can differ, sometimes a lot where a contract counts a different unit. The busiest venue usually has the tightest spread. A position on one venue is not a position on another.',
    menu: 'Venues for {name}',
    // Beside a venue whose contract counts a unit of its own: a pre-IPO contract in a line of a listed company's stocks.
    ownUnit: 'venue’s own unit',
  },
  // A pre-IPO contract: one line beside the order and the price, and behind its «i» one paragraph — the same on
  // the market's page, in the Pro ticket and in the simple one. {venue}: the venue that lists it; {company}: the company;
  // {rate}: its funding a year at the rate now. `whatListed` where the company trades on an exchange already.
  preipo: {
    line: 'Pre-IPO contract · not a share',
    about: 'About this pre-IPO contract',
    what: 'This is not a share. {venue} sets its price with its own oracle before {company} lists, in a contract unit of its own.',
    whatListed: 'This is not a share. {company} now trades on an exchange, but this contract is still {venue}’s own: its oracle sets the price, in a contract unit of its own.',
    funding: 'Funding can run very high: {rate} a year at the current rate.',
    fundingAny: 'Funding can run very high.',
    risk: 'The order book is thin, and the venue can close the market or move it elsewhere.',
  },
  // A market its venue delisted while the page was open: its mark in place of the figures, its words, the ticket's line.
  delisted: {
    mark: 'Delisted',
    last: 'Delisted — last price',
    note: 'Its venue delisted this market: it no longer trades, and its last figures are not live.',
    ticket: 'Delisted by its venue: {name} no longer trades, so no order can be placed.',
  },
  // «Spot & basis» in the layout menu: off until turned on.
  spotSwitch: {
    name: 'Spot & basis',
    note: 'The spot price beside the perp, and the gap between them',
  },
  theme: {"label":"Terminal theme","name":{"obsidian":"Obsidian","pure-black":"Pure black","teal":"Deep teal","gold":"Carbon gold","ochre":"Slate ochre","bronze":"Dark bronze"},"default":"Default"},
  favBar: {"label":"Favorite pairs","toggle":"Favorite pairs bar","star":"Add {coin} to favorites","unstar":"Remove {coin} from favorites"},
  multiChart: {"selectCoin":"Chart {slot} market","tradeCoin":"Trade"},
  botsTab: {"tab":"Bots","empty":"No active bots or algos running.","launch":"Launch bot","startInTicket":"Open Algo","activeCount":"{count} running","colKind":"Type","colMarket":"Market","colSide":"Side","colProgress":"Progress","colAction":"Action","stop":"Stop","kind":{"grid":"Grid","dca":"DCA","trend":"Trend","earnings":"Earnings Guard","legs":"Two legs","chase":"Chase","twap":"TWAP","trail":"Trailing stop"},"state":{"running":"Running","paused":"Paused","stopping":"Stopping"},"side":{"long":"Long","short":"Short","both":"Both"},"filled":"{pct} filled"},
};

export default desk;
