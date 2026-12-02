/**
 * The new desk's navigation windows: the quotes of every market, the screener's signals, the alerts, the
 * ticker field that opens a coin's books and charts in a link group, the coin switch in a window's head and the lock of
 * a window's market type. English, the source. `{coin}` is a ticker as people call it («BTC»); `{price}` — a price as the
 * venue writes it; `{usd}` — dollars, compact («$1.2M»); `{pct}` — a signed percent («+2.4%»); `{x}` — a multiple
 * («4.2»); `{m}` — minutes, a number; `{n}` — a count; `{ago}` — a time ago as the browser says it («2 days ago»);
 * `{kind}` — a market type word; `{color}` — a link colour's name.
 */
const quotes = {
  // The windows' names, as their heads and the desk's menu say them.
  windows: {
    quotes: 'Quotes',
    screener: 'Screener',
    alerts: 'Alerts',
    book: 'Book',
    chart: 'Chart',
  },
  // The quotes' tabs, and the market types a row's tag and the filter name.
  tabs: {
    perps: 'Perps',
    spot: 'Spot',
    hip3: 'HIP-3',
    favorites: 'Favorites',
  },
  kinds: {
    perp: 'Perp',
    spot: 'Spot',
    hip3: 'HIP-3',
  },
  search: 'Search',
  searchLabel: 'Search markets',
  // The columns, each turned on or off in the settings and widened by its edge.
  cols: {
    star: 'Favorite',
    coin: 'Market',
    price: 'Price',
    change: 'Change',
    volume: 'Vol 24h',
    funding: 'Funding',
    openInterest: 'OI',
    maxLeverage: 'Lev',
  },
  // The change column's head: the window it reads, «24h %».
  changeHead: '{window} %',
  fundingAbout: 'Funding per hour; plus — longs pay shorts.',
  resize: 'Drag to widen',
  sortBy: 'Sort by {col}',
  // Which change the list reads.
  window: 'Change over',
  h1: '1h',
  h24: '24h',
  // The filter.
  filter: 'Filter',
  filters: '{n, plural, one {# filter} other {# filters}}',
  minVolume: 'Min volume',
  any: 'Any',
  types: 'Market type',
  changeRange: 'Change, %',
  from: 'From',
  to: 'To',
  reset: 'Reset',
  // The gear.
  settings: 'Settings',
  columns: 'Columns',
  // A row.
  star: 'Add to favorites',
  unstar: 'Remove from favorites',
  mine: 'You hold a position',
  rowHint: 'Click: show in linked windows · Double-click: open book and chart',
  leverage: '{n}×',
  count: '{n, plural, one {# market} other {# markets}}',
  loading: 'Reading markets…',
  empty: 'No market matches.',
  emptyFavorites: 'Star a market to keep it here.',
  // The ticker field on the desk: type a coin, its perp and spot open in the group.
  ticker: {
    placeholder: 'Ticker',
    label: 'Open a coin in the linked windows',
    hint: 'Type anywhere to start',
    none: 'Hyperliquid lists no such market',
    both: 'Perp + spot',
    perpOnly: 'Perp only',
    spotOnly: 'Spot only',
  },
  // The coin switch in a book's or a chart's head.
  coinSwitch: {
    label: 'Switch market: {coin}',
    search: 'Search a market',
  },
  // The lock of a window's market type.
  lock: {
    on: 'Market type locked: this window stays {kind} when its group changes coin',
    off: 'Lock market type: keep this window {kind} when its group changes coin',
  },
  // The link colours.
  link: {
    label: 'Link group',
    none: 'Not linked',
    colors: {
      violet: 'Violet',
      sky: 'Sky',
      pink: 'Pink',
      orange: 'Orange',
      snow: 'White',
      steel: 'Steel',
    },
  },
  screener: {
    // The rules, each a chip that turns it on or off.
    rules: {
      volume: 'Volume burst',
      move: 'Price move',
      funding: 'Funding',
      listing: 'New listings',
      trade: 'Big prints',
    },
    chips: {
      volume: 'Vol ×{x}',
      move: '{pct} · {m}m',
      funding: '{pct}/yr',
      listing: 'New · {n}d',
      trade: '≥ {usd}',
    },
    // A signal's line.
    signal: {
      volume: 'Volume {x}× usual · {m}m',
      move: '{pct} in {m}m',
      fundingLongs: 'Funding {pct} a year · longs pay',
      fundingShorts: 'Funding {pct} a year · shorts pay',
      listing: 'Listed {ago}',
      sold: 'Sell {usd}',
      bought: 'Buy {usd}',
    },
    // The view under the list: every signal, or one kind, with how many each holds.
    view: 'Show signals',
    all: 'All',
    views: {
      volume: 'Volume',
      move: 'Moves',
      funding: 'Funding',
      listing: 'New',
      trade: 'Prints',
    },
    estimate: 'Estimated from the rolling day’s volume',
    sound: 'Sound on new signals',
    flash: 'Light up new signals',
    clear: 'Clear',
    empty: 'Watching every market. Signals show here as they come.',
    warming: 'Volume bursts need a few minutes of watching.',
    // The gear's settings.
    burst: 'Burst at least',
    burstWindows: 'Windows',
    minDay: 'Markets trading at least, a day',
    movePct: 'Move at least, %',
    moveMinutes: 'Over',
    fundingYear: 'Funding at least, % a year',
    listingDays: 'Listed within, days',
    tradeUsd: 'Print at least',
    watch: 'Prints of the busiest markets',
    minutes: '{n}m',
  },
  alerts: {
    tabs: {
      triggered: 'Triggered',
      active: 'Active',
      levels: 'Levels',
      clear: 'Clear',
    },
    kinds: {
      price: 'Price',
      density: 'Wall',
      signal: 'Signal',
    },
    add: 'Add',
    level: 'Level',
    minUsd: 'Wall at least, $',
    on: {
      appear: 'Appears',
      vanish: 'Goes',
      both: 'Either',
    },
    anySignal: 'Any signal',
    anyMarket: 'Any market',
    thisMarket: 'This market',
    // An active rule.
    rule: {
      above: '{coin} rises to {price}',
      below: '{coin} falls to {price}',
      density: '{coin} · wall of {usd}+ · {on}',
      densityAny: 'Any market · wall of {usd}+ · {on}',
      signal: '{coin} · {signal}',
      signalAny: 'Any market · {signal}',
    },
    // A firing.
    fired: {
      above: '{coin} rose to {price}',
      below: '{coin} fell to {price}',
      appearBid: 'Bid wall {usd} at {price}',
      appearAsk: 'Ask wall {usd} at {price}',
      vanishBid: 'Bid wall {usd} at {price} is gone',
      vanishAsk: 'Ask wall {usd} at {price} is gone',
    },
    sound: 'Sound',
    notify: 'Browser notifications',
    notifyBlocked: 'This browser blocks notifications for rxn.gg',
    notifyTitle: 'RXN alert · {coin}',
    remove: 'Remove alert',
    emptyTriggered: 'Nothing has fired yet.',
    emptyActive: 'No alerts yet. Add one above.',
    levelWrong: 'Type a price above zero',
    levelNote: 'Note',
    levelPush: 'Push notification on phone',
    levelEdit: 'Edit level',
    emptyLevels: 'No signal levels yet — press Z on any DOM row or add one above.',
  },
  // The page that stands the windows up behind the desk's switch.
  stand: {
    title: 'Desk windows',
    note: 'Book and chart here are simple stand-ins: the desk’s own come with the workspace. ETH is marked as held to show the colour of your own position.',
    close: 'Close window',
  },
};

export default quotes;
