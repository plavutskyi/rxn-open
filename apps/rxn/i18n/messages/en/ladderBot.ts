/**
 * Words of the ladder bot's board in Predictions (`RXN_PREDICTIONS_BOTS`), Demo only: English, the source. The bot rests
 * buys on both sides of one of Hyperliquid's short price questions; here it runs on paper. Facts of the run only — never
 * a promise, never a «profit»: a loss reads as plainly as a gain, and every result says «Simulation, not results».
 * `{side}` is a side's own name as the venue writes it («Yes», «No»); money and prices come written («$200», «43¢»).
 */
const ladderBot = {
  // The board's tab beside Events and Fast — the same word as the terminal's Bots (`phone.tabs.bots`): one name for what
  // trades by itself — and its heading.
  board: 'Bots',
  title: 'Ladder bot',
  demo: 'Demo',
  badge: 'Simulation, not results',
  lead: 'Buys Yes and No in small steps while the price moves, then holds what it bought to the result.',
  sketch: {
    label: 'How the ladder works: buys under and over the price, orders off a minute before the end, shares held to the result',
    yes: 'Yes bought as the price falls',
    no: 'No bought as it rises',
    stop: 'Orders off a minute before the end',
    hold: 'Shares held to the result',
  },
  setup: {
    market: 'Market',
    reading: 'Reading Hyperliquid’s markets…',
    none: 'No short price question has enough time left right now.',
    // One line of the list: «Bitcoin above $110,000 · ends in 2:04:11».
    option: '{title} · ends in {clock}',
    budget: 'Budget',
    budgetHint: 'For this market and for today. From {min}.',
    // Under the sum, what would stand: «Orders: 10 Yes · 9 No — $194.21 in all. …». Then both ways the first orders can end, in dollars.
    plan: 'Orders: {yes} {yesSide} · {no} {noSide} — {total} in all. Each buys whole shares, so it costs {order} or a little more.',
    // Before the start, a small table: what the first orders come to whichever side wins — the first of each side, and the dearer alone.
    ifFilled: 'If these fill',
    both: 'First order of each side',
    alone: 'Only {side} at {price}',
    wins: '{side} wins',
    planWaiting: 'Waiting for this market’s price…',
    noQuote: 'No one quotes this market yet. Pick another, or start: the bot waits for a price.',
    daySpent: 'Earlier runs took {spent} of today’s budget.',
    start: 'Start in Demo',
  },
  problems: {
    BUDGET: 'From {min}: one order on each side.',
    DAY_SPENT: 'Today’s runs already took {spent} of this sum. Raise it, or come back tomorrow.',
    ONE_SIDED: 'One side is at {price} or more: there is no room for an order on the other. Pick another market.',
    NO_MARKET: 'This question is too close to its end. Pick another.',
    OTHER: 'This ladder cannot start.',
  },
  phase: {
    quoting: 'Orders resting',
    waiting: 'Waiting for a price',
    oneSided: 'Waiting: one side is at {price} or more',
    closing: 'Last minute: orders off',
    stopped: 'Stopped: waiting for the result',
    settling: 'Ended: reading the result',
    settled: 'Settled',
  },
  run: {
    endsIn: 'Ends in',
    resting: 'Resting',
    restingValue: '{count, plural, one {# order} other {# orders}} · {usd}',
    bought: 'Bought',
    // «49 Yes · 20 No».
    boughtValue: '{yes} {yesSide} · {no} {noSide}',
    paid: 'Paid',
    left: 'Budget left',
    ifWins: 'If {side} wins',
    // Orders a live run would have sent so far.
    sent: 'Sent on paper',
    sentValue: '{placed} placed · {cancelled} cancelled',
    // Orders stand while nobody looks, as live ones would: on the way back the run says what filled, at what prices, for how much.
    away: 'RXN could not see the market for {minutes, plural, one {# minute} other {# minutes}}. Orders stayed in the book. Filled: {count}, at {prices}, for {spent}.',
    awayNone: 'RXN could not see the market for {minutes, plural, one {# minute} other {# minutes}}. Orders stayed in the book; at the price on return none had filled.',
    awayEnd: 'RXN could not see the market when it ended, so nothing took the orders off. Filled: {count}, at {prices}, for {spent}.',
    awayEndNone: 'RXN could not see the market when it ended, so nothing took the orders off. Demo cannot tell which of them filled.',
    stop: 'Stop',
    stopHint: 'Takes every order off. Shares stay until the result.',
    discard: 'Discard run',
    rungs: 'The ladder',
    rungResting: '{price} · {shares} resting',
    rungBought: '{price} · {shares} bought',
    more: '+{count} more',
  },
  result: {
    won: '{side} won',
    unknown: 'Result not read',
    unknownHint: 'The price at the end was at the level, or could not be read. Both outcomes are shown.',
    // «Bitcoin at the end: $111,400 · level $110,000».
    price: '{market} at the end: {price} · level {target}',
    paid: 'Paid for shares',
    payout: 'Paid out',
    feeRxn: 'RXN fee, as live',
    feeVenue: 'Hyperliquid fee, as live',
    net: 'Net',
    again: 'New run',
  },
  last: {
    title: 'Last run in Demo',
    ended: 'Ended {date}',
  },
  info: {
    label: 'How Demo counts',
    fills: 'A paper order fills only when the market offers its price or lower. A live order can also fill while it waits in the queue, so a live ladder may buy more.',
    fees: 'Fees are those a live run would pay: RXN {rxn} on each buy; Hyperliquid nothing on a buy and {venue} of a winning payout.',
    result: 'The result is read from the {market} price at the end. Hyperliquid settles on its own price: at the level the two can differ, so there no result is said.',
    risk: 'If only one side fills and it loses, those shares pay nothing. The most a run can lose is its budget. Orders are equal in dollars, not in shares: even with both sides filled, one result can lose.',
    local: 'The run is kept in this browser and moves while RXN’s Trade page is open. While it is not, orders stay in the book and can fill, as live orders would. On return Demo buys only those at or above the price it finds then: a price that went and came back is not seen, so a live run may buy more.',
  },
};

export default ladderBot;
