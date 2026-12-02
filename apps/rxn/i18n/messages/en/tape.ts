/**
 * The desk's trade windows: the tape — every trade as a circle on time and price, with the classic list beside
 * it — and the clusters, candles with the volume at every price inside them (a footprint). English, the source.
 * `{market}` is a market's name as the window's head writes it («BTC-USD»); `{n}` a count; `{usd}` a sum in dollars
 * as the window writes it («$12.4K»); `{time}` a moment on the device's clock («14:05:09»); `{price}` a price; `{ms}`
 * milliseconds; `{o}`, `{h}`, `{l}`, `{c}` a candle's open, high, low and close.
 */
const tape = {
  title: 'Tape',
  label: '{market}: trades as circles on time and price',
  listLabel: '{market}: latest trades',
  // The stream's state, on the window's head.
  state: {
    waiting: 'Waiting',
    live: 'Live',
    down: 'Reconnecting',
  },
  // The pointer over the tape holds it still; the trades that came meanwhile are counted.
  paused: 'Paused',
  pausedNew: 'Paused · {n} new',
  waiting: 'Waiting for the first trades. A quiet market fills in as it trades.',
  down: 'The connection dropped. It comes back by itself.',
  noMarket: 'This market has no trades to show.',
  back: 'Back to live',
  how: 'Wheel: time · Shift+wheel: price · Drag: move · Double-click: back to live · Pointer over the tape: pause',
  filter: 'Smallest trade shown',
  filterAll: 'All trades',
  settings: 'Settings',
  settingsTitle: 'Tape settings',
  reset: 'Reset',
  close: 'Close',
  buy: 'Buy',
  sell: 'Sell',
  // A row of the list, for a screen reader.
  rowBuy: '{time}: bought {usd} at {price}',
  rowSell: '{time}: sold {usd} at {price}',
  cols: {
    time: 'Time',
    price: 'Price',
    size: 'Size',
    usd: 'Sum',
  },
  ms: '{ms} ms',
  // The settings behind the gear.
  s: {
    minUsd: 'Hide trades under',
    bigUsd: 'Big trade from',
    auto: 'Auto: {usd}',
    join: 'Join prints',
    joinBy: {
      none: 'Each print',
      order: 'One order',
      burst: 'Burst',
    },
    joinMs: 'Burst within',
    bubble: 'Circles',
    size: {
      s: 'Small',
      m: 'Medium',
      l: 'Large',
    },
    trace: 'Price line',
    list: 'Trade list',
    units: 'Sizes in',
    usd: 'Dollars',
    coin: 'Coins',
    colors: 'Colours',
  },
  // A candle's length on the clusters' bar: 15 seconds, 5 minutes, 1 hour.
  frame: {
    s: '{n}s',
    m: '{n}m',
    h: '{n}h',
  },
  clusters: {
    title: 'Clusters',
    label: '{market}: clusters, the volume at every price inside each candle',
    frame: 'Timeframe',
    group: 'Price grouping',
    groupAuto: 'Auto ×{n}',
    show: 'Show',
    // What a cell says: sellers × buyers, their difference, their sum.
    mode: {
      bidask: 'Bid×Ask',
      delta: 'Delta',
      volume: 'Volume',
    },
    vol: 'Vol',
    delta: 'Δ',
    partial: 'Partial',
    ohlc: 'O {o} H {h} L {l} C {c}',
    historyNote: 'The venue’s own candle: no prices inside it',
    none: 'No trades in this candle',
    since: 'Clusters since {time}. Earlier candles have no prices inside them.',
    how: 'Wheel: candle width · Shift+wheel: row height · Drag: move · Double-click: back to live',
    settingsTitle: 'Cluster settings',
    ratio: 'Imbalance ratio',
    ratioHint: 'Buyers at a price against sellers one step lower, and the other way round',
    minImbalance: 'Imbalance from size',
    profile: 'Volume profile',
    history: 'Candles before opening',
    historyNone: 'None under a minute',
  },
};

export default tape;
