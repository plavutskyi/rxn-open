/**
 * Words of chart: English, the source. The words around the chart — its interval picker, its settings menu, the
 * menu of a right click on the candles, the tick line and the big trades. The chart's own words inside (the toolbar, the
 * states, the indicators) are the chart core's. Indicator names (RSI, MACD, EMA, VWAP, OHLC) and TP/SL stay as traders
 * write them everywhere.
 */
const chart = {
  // The chart's name for screen readers ({market}: `BTC-USD`).
  label: '{market} chart',
  tickLine: '{market} tick line',

  // The one choice of interval on the chart's bar.
  intervals: {
    // The groups of every interval, in the pop-up.
    seconds: 'Seconds',
    minutes: 'Minutes',
    hours: 'Hours',
    days: 'Days and longer',
    trades: 'By trade count',
    // The tick line's chip: the finest interval, the market's every trade. Chip: one short word.
    tick: 'Tick',
    tickLabel: 'Tick line',
    all: 'All intervals',
    // The star beside an interval ({interval}: `5 minutes`).
    pin: 'Pin {interval}',
    unpin: 'Unpin {interval}',
  },

  // The chart's one quiet menu.
  settings: {
    label: 'Chart settings',
    volume: 'Volume',
    funding: 'Funding',
    interest: 'Open interest',
    grid: 'Grid',
    spot: 'Spot level',
    candles: 'Candles',
    scale: 'Scale',
    colours: 'Colours',
    zone: 'Time zone',
    // The time zone of the device the chart is open on.
    device: 'This device',
    // How the candles are drawn; one short word each.
    styles: {
      candles: 'Candles',
      hollow: 'Hollow',
      bars: 'Bars',
      line: 'Line',
    },
    // The price scale: linear, logarithmic, in percent. Buttons, ≤ 4 chars.
    scales: {
      linear: 'Lin',
      log: 'Log',
      percent: '%',
    },
    // The candles' colours, up and down.
    colors: {
      mint: 'Mint and flare',
      classic: 'Teal and rose',
      contrast: 'Blue and amber',
      mono: 'White and slate',
    },
    // The time zones offered, by the city whose market hours a trader keeps.
    zones: {
      utc: 'UTC',
      newYork: 'New York',
      chicago: 'Chicago',
      london: 'London',
      kyiv: 'Kyiv',
      dubai: 'Dubai',
      singapore: 'Singapore',
      hongKong: 'Hong Kong',
      tokyo: 'Tokyo',
      sydney: 'Sydney',
    },
  },

  // The chart's eye: the account's lines over the candles, each shown or hidden. {n}: how many are hidden.
  layers: {
    label: 'Lines on the chart',
    labelHidden: 'Lines on the chart: {n} hidden',
    head: 'What of your account stands over the candles. Hidden here, it stays in Positions and Orders.',
    kinds: {
      position: 'Position and PnL',
      orders: 'Orders, TP and SL',
      liquidation: 'Liquidation',
      guard: 'Guard',
    },
    fills: 'My buys and sells',
    tags: 'Labels',
    // The lines' labels: small beside the price axis, or whole. Buttons, one short word each.
    tagStyles: { compact: 'Compact', full: 'Full' },
    showAll: 'Show all',
    hideAll: 'Hide all',
  },

  // The menu of a right click on the candles, at a price ({price}: `76,834`).
  menu: {
    label: 'Chart menu',
    order: 'Order at {price}',
    notLive: 'The chart’s data is not live.',
    alert: 'Alert at {price}',
    removeAlert: 'Remove alert at {price}',
    blocked: 'Notifications are blocked in this browser.',
    reading: 'Reading the market…',
    copy: 'Copy {price}',
    // Said for a moment after the price is copied.
    copied: 'Copied',
    reset: 'Reset view',
  },

  // A price alert across the candles: the price is above or below it now.
  alertAbove: 'Above',
  alertBelow: 'Below',

  // The tick line.
  tick: {
    lastPrice: '{market} last price',
    lastPriceAt: '{market} last price, {price}',
    // The position's levels on the line; short, ≤ 5 chars.
    entry: 'Entry',
    tp: 'TP',
    sl: 'SL',
    liquidation: 'Liq',
  },

  // The market's big trades beside the tick line ({threshold}: `$250K`).
  bigTrades: {
    label: 'Big trades, {threshold} and more',
    title: 'Big trades',
    from: '{threshold}+',
    // How long ago, in the fewest characters: `4s`, `2m`, `1h`.
    seconds: '{n}s',
    minutes: '{n}m',
    hours: '{n}h',
  },
  // A line of a ticket's draft on the chart, by its side: a grid's or a scale's rung (its title; the line has no label).
  // shown, hide: the phone's ticket laid aside — a chip over the chart says its lines stand there, and puts them away.
  draft: { buy: 'Buy', sell: 'Sell', shown: 'Ticket draft', hide: 'Hide', guard: 'Guard if sent' },
};

export default chart;
