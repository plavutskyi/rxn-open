/**
 * Words of a playbook: English, the source. The card a HIP-3 position gets before an event that can jump its
 * price past a stop — a report, a US release, oil's own, the US exchange shut for a weekend or a holiday — what it means
 * in this position's numbers, three actions that only make the position smaller or its stop nearer, and the fact after
 * it. It never promises: in a gap a stop and the Guard can fill far from their level or not at all, and the card says
 * so (their limit stands 10 % past the trigger). Market symbols («NVDA»),
 * prices and sizes are data; `{move}`, `{guardMove}`, `{stopMove}` are percents already written («9.4%»); `{value}`,
 * `{margin}`, `{fee}`, `{result}` are dollars already written («$540.00», «−$50.68»); `{from}`, `{until}`, `{when}` are
 * times already written in the reader's own time zone.
 */
const playbook = {
  /** The card's name before its first line, and its «i». */
  name: 'Playbook',
  about: 'About this playbook',
  /** What comes, in the calendar's words ({event}, «NVDA earnings after the close Tue 17 Nov · in 5h 20m»). */
  head: '{event}',
  // The numbers of this position at the mark now.
  liquidates: 'At {leverage}× a {move} move against you liquidates it',
  noLiquidation: 'No liquidation price on this margin',
  guard: 'Guard {price} · {move} away',
  guardOff: 'Guard off',
  stop: 'Stop {price} · {move} away',
  // Said on every card, plainly: neither protects from a gap.
  gap: 'A stop and the Guard don’t protect from a gap: if the price jumps past them, they can fill far from where they stood, or not fill at all.',
  // XYZ at the weekend: who sets the price while the stock exchange is shut.
  internal: '{from} – {until}: the stock’s own price is frozen, so on XYZ {coin} moves only with trades on Hyperliquid — and can jump when it returns.',
  // Leverage at or under RXN's advice; and over it once reduced for this event, where closing more cannot lower it.
  within: 'Its value is {leverage}× its margin — within RXN’s ≤{cap}× for this.',
  reduced: 'Reduced for this. It still reads {leverage}×: the margin came down with the value, so closing more won’t lower it.',
  /** The actions: each a ticket shown for Review; none adds to the position. */
  reduce: 'Reduce to {cap}×',
  moveStop: 'Move stop',
  addStop: 'Set a stop',
  keep: 'Leave as is',
  kept: 'Kept as is.',
  change: 'Change',
  // Behind the «i»: the advice and where the date comes from.
  advice: 'RXN’s advice, not a forecast: at most {cap}× through this. The card never acts by itself: each action is an order you review first, and none adds to the position.',
  // <sources></sources>: the sources, links by their own names.
  sources: 'From: <sources></sources>. Times in your time zone.',
  /** «Reduce to N×», reviewed before it goes. */
  reduceReview: {
    title: 'Reduce {coin} to {cap}×?',
    what: 'Closes {size} {coin} at the market. Reduce-only: it can only make the position smaller.',
    left: 'Left: {size} {coin}, worth {value} — {leverage}× today’s margin of {margin}. Fee about {fee}.',
    whole: 'That is the whole position: less than one lot would stay. Fee about {fee}.',
    act: 'Reduce',
  },
  /** «Move stop», reviewed before it goes. */
  stopReview: {
    title: 'Move the stop on {coin}',
    field: 'Stop price',
    fires: 'Fires on a {move} move. Filled there: {result} after the fee.',
    // Why the price typed is not taken; the card only brings a stop nearer.
    problem: {
      NO_PRICE: 'Type a price.',
      SIDE: 'That is on the other side of the price: it would fire at once.',
      LOOSER: 'Further than your stop now ({at}): here a stop only comes nearer.',
      PAST_LIQUIDATION: 'Past the liquidation price ({at}).',
    },
    note: 'In a gap it can fill far from the stop, or not fill at all.',
    act: 'Move stop',
  },
  /** After the event: the fact. */
  after: '{kind, select, earnings {After the report} closed {After the reopen} other {After {title}}}',
  afterOf: '{coin} · {kind, select, earnings {after the report} closed {after the reopen} other {after {title}}}',
  // {move}: signed, «−6.1%»; {from} and {to}: prices; {span}: «report» — from the close before a report to five minutes after the open, else the five minutes after a moment.
  jump: '{gap, select, yes {Gap} other {No gap}}: {move} {span, select, report {across the report} other {within 5 minutes}} ({from} → {to}).',
  jumpUnknown: 'The price around that moment can’t be read now.',
  // What closed the position, and where the Guard or the stop stood as the card saw it ({trigger}: yes or no).
  fired: {
    guard: 'Guard closed {size} {coin} at {price}{trigger, select, yes { — it stood at {at}} other {}}.',
    stop: 'Your stop closed {size} {coin} at {price}{trigger, select, yes { — it stood at {at}} other {}}.',
    liquidation: 'Liquidated: {size} {coin} at {price}.',
    close: 'Closed {size} {coin} at {price}.',
    none: 'Nothing closed the position.',
  },
  dismiss: 'Close',
  dismissOf: 'Close the playbook for {coin}',
};

export default playbook;
