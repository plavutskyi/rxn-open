/**
 * Levels on the terminal's chart: where the price turned back before, the day's high and low, trend lines and
 * the big orders in the book — on the chart's bar as «Levels», each kind on or off, and a card that names them with
 * their distance from the price. Plain words: a level is what the price did, never a forecast or a call to buy or sell.
 * «Hyperliquid» and «UTC» are names; «1h», «4h», «1d» are candle lengths as the chart writes them.
 */
const levels = {
  label: 'Levels',
  show: 'Levels on the chart',
  head: 'Where the price turned back before, the day’s range, trend lines and big orders in the book. What the price did, not a forecast.',
  kinds: {
    levels: 'Levels',
    day: 'Day high and low',
    lines: 'Trend lines',
    big: 'Big orders',
  },
  hints: {
    levels: 'Prices where it turned back at least twice, on 1h, 4h and 1d candles: the nearest two above and below.',
    day: 'Today since 00:00 UTC, as Hyperliquid counts the day.',
    lines: 'A sloped line through three turns. The chart shows where it is now.',
    big: 'A level of the book many times bigger than the rest, within {pct} of the price.',
  },
  line: {
    level: 'Level · {n, plural, one {# touch} other {# touches}}',
    dayHigh: 'Day high',
    dayLow: 'Day low',
    support: 'Trend support {arrow}',
    resistance: 'Trend resistance {arrow}',
    bid: 'Big buy order {usd} · {pct} · {age}',
    ask: 'Big sell order {usd} · {pct} · {age}',
    bidCard: 'Big buy order {usd}',
    askCard: 'Big sell order {usd}',
  },
  age: {
    under: '<1 min',
    m: '{m} min',
    hm: '{h} h {m} min',
  },
  touches: '{n, plural, one {# touch} other {# touches}}',
  stands: 'stands {age}',
  eats: '≈{age} of usual trading',
  now: 'On the chart now',
  pick: 'What to show',
  states: {
    off: 'Turn on to see this market’s levels.',
    reading: 'Reading candles…',
    waiting: 'Trading first: levels in a moment.',
    thin: 'Too few trades on this market for levels.',
    few: 'Too little history on this market for levels yet.',
    failed: 'Hyperliquid did not answer. Trying again.',
    none: 'No levels near the price.',
    noBig: 'No big order near the price right now.',
    noBook: 'Open this market’s order book to see big orders.',
  },
  frames: {
    h1: '1h',
    h4: '4h',
    d1: '1d',
  },
};

export default levels;
