/**
 * Words of the odds radar: English, the source. The same event on two venues at different odds — the gap, the
 * money behind each side, what is left after fees — a Hyperliquid price event against its perp's model, the look-alikes
 * RXN does not compare, and a watch that tells when a gap passes a line. It never promises: a gap is not a free profit,
 * and the radar says why (`risk`). Venue names (Hyperliquid, Polymarket, Kalshi, AGG), prices and AGG's own words are data.
 * `{points}` is a number of points of chance already written («4.5»); `{amount}` dollars already written; `{when}` a time
 * already written; `{terms}` the terms' own words joined.
 */
const radar = {
  /** The board's name beside Events and Fast. */
  board: 'Radar',
  title: 'Odds radar',
  lead: 'The same event on two venues at different odds: the gap, the money behind each side, and what is left after fees.',
  agg: {
    reading: 'Reading AGG…',
    off: 'AGG is off on this site: only Hyperliquid’s venues are compared.',
    down: 'AGG did not answer: Hyperliquid’s venues only, for now.',
    // `{time}` is a time of day already written («14:03:21»).
    stale: 'AGG as of {time}: not fresh, so its gaps are not counted or watched.',
  },
  same: {
    head: 'Same event, different odds',
    none: 'No event trades on two venues under the same rules right now.',
    gap: 'Gap',
    depth: 'Money within 2¢',
    net: 'After fees',
    // `{when}` is a time-to-go in the tab's words («in 2h 14m») or a day («Nov 4»).
    closes: 'Ends {when}',
    open: 'Open',
    openOn: 'Open {title}',
    cheaper: 'Cheaper on {venue}',
    sites: 'Both venues read the result from {sites}; AGG words their sources differently.',
  },
  figure: {
    points: '{points} pts',
    inLine: 'In line',
    thin: 'Thin market',
    thinOn: 'Thin market on {venue}: no gap counted.',
    net: '+{points} pts',
    netNone: 'Nothing left',
    netNoneLong: 'Fees take the whole gap.',
    unstated: 'In its quote',
    unstatedLong: '{venue} states its fees only in a quote, so there is no figure after fees.',
    depth: 'Yes {yes} · No {no}',
    notRead: 'Not read',
    stale: 'Stale',
    staleOn: 'The price on {venue} is not fresh: no gap counted.',
    asOf: 'as of {time}',
  },
  perp: {
    head: 'Event against its perp',
    lead: 'A Hyperliquid price event against the chance its perp’s price and volatility imply. A model, not a market.',
    event: 'Event',
    model: 'Perp model',
    now: '{perp} {price}',
    vol: 'volatility {vol} a year',
  },
  similar: {
    head: 'Similar, not compared',
    lead: 'They look alike, but RXN can’t show they settle the same way, so no gap is shown.',
    differ: 'Differs: {terms}',
    unknown: 'Not stated: {terms}',
    agg: 'AGG: {text}',
  },
  terms: {
    question: 'question',
    outcome: 'outcome',
    time: 'time',
    source: 'source',
    rules: 'rules',
  },
  fold: {
    // A phone shows a part's first rows; `{n}` is how many the part holds.
    all: 'Show all {n}',
    less: 'Show fewer',
  },
  risk: {
    head: 'There is risk',
    body: 'Each venue settles by its own rules and on its own day. Prices move before a second order fills, the money sits on two venues until both settle, and a venue can void a market.',
  },
  info: {
    label: 'How the radar reads',
    match: 'Two markets are one event only when the question, the outcome, the time, the source and the rules are all known and the same.',
    chance: 'The chance is the middle of each book when its spread is at most 10 points; wider is a thin market, and no gap is counted.',
    net: 'After fees: Yes bought where it is cheaper and No where it is dearer, less both sides’ fees. Shown only when both venues state their fees.',
    depth: 'Money within 2¢: what each side’s book holds within 2 points of its best price.',
    model: 'The perp model: the chance the perp ends above the level by that time, from its price now and its volatility over the last two days, with no drift. A model of its moves, not a forecast.',
  },
  watch: {
    cta: 'Alert me',
    field: 'Gap over, in points',
    save: 'Alert over {points} pts',
    on: 'Alerts over {points} pts',
    change: 'Change',
    off: 'Turn off',
    cancel: 'Cancel',
    scope: 'Only events on an asset’s price: crypto and markets. Checked while RXN is open.',
    blocked: 'Notifications are blocked in this browser’s settings.',
    range: 'From 1 to 50 points.',
    model: 'Also an event against its perp’s model',
  },
  /** A notification: its title and its one line. */
  note: {
    title: '{points}-pt gap · {title}',
    titleModel: '{points}-pt gap to the perp model · {title}',
    pair: '{a} {ca} · {b} {cb}',
    perp: 'Event {ca} · perp model {cb}',
    many: '{count, plural, one {# gap} other {# gaps}} over {points} pts',
  },
};

export default radar;
