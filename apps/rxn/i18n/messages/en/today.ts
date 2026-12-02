/**
 * Today, rxn.gg/today: the morning read of the market and the day's list. Plain words a newcomer reads at a
 * glance — never a trader's acronym (no «FVG», no «sweep») — and every figure the engine's (`engine/today.ts`), the words
 * only name it. Never a signal to buy or sell, never a promise: a quiet market is said to be one.
 */
const today = {
  metaTitle: 'Today: what to watch on the market',
  metaDescription: 'The market in one line, today’s and tomorrow’s events and markets worth a look. Pick one to three for your day.',
  title: 'Today',
  lead: 'The market in one line, the day’s events and markets worth a look. Pick one to three for your day.',
  // {time}: «09:14».
  readAt: 'Read at {time}',
  readAgain: 'Read again',
  reading: 'Reading the market…',
  offline: 'No connection to Hyperliquid: the figures will come back with it.',
  fullScreener: 'Full screener',
  mood: {
    label: 'The market',
    up: 'Most markets are rising',
    down: 'Most markets are falling',
    mixed: 'No common direction',
    selective: 'be selective today',
    // {pct}: «62%».
    breadth: '{pct} of markets up',
    // {market}: «FARTCOIN»; {rate}: «0.031%».
    fundingLongs: 'Most bets on a rise: {market}, longs pay {rate} an hour',
    fundingShorts: 'Most bets on a fall: {market}, shorts pay {rate} an hour',
  },
  events: {
    label: 'Events',
    none: 'No scheduled releases or reports today or tomorrow',
    failed: 'Couldn’t read the day’s events.',
    retry: 'Try again',
    cpi: 'US inflation (CPI)',
    jobs: 'US jobs report',
    fomc: 'Fed rate decision',
    eia: 'US crude stocks',
    opec: 'OPEC meeting',
    // {market}: «NVDA».
    earnings: '{market} earnings',
    // {n}: «2».
    more: '+{n} more',
  },
  // When an event is, in the person's own calendar. A time only where the calendar has one; a company's report is said
  // as before the US open or after its close — the calendar knows no more.
  when: {
    today: 'today',
    tomorrow: 'tomorrow',
    // {time}: «16:30».
    todayAt: 'today at {time}',
    tomorrowAt: 'tomorrow at {time}',
    pre: 'before the US open',
    post: 'after the US close',
    todayPre: 'today before the US open',
    todayPost: 'today after the US close',
    tomorrowPre: 'tomorrow before the US open',
    tomorrowPost: 'tomorrow after the US close',
  },
  picks: {
    title: 'Worth a look today',
    note: 'Ranked by activity: volume, move, funding and levels. Not a signal to buy or sell.',
    empty: 'The market is quiet: nothing stands out right now. Being selective is a plan too.',
    why: {
      // {when}: «today after the US close».
      earnings: 'Reports earnings {when}',
      // {kind}: «US crude stocks»; {when}: «today at 16:30».
      eventMarket: '{kind} {when}',
      // {pct}: «0.4%»; {n}: «3» — two at least.
      levelBelow: 'Trading {pct} above a level touched {n, plural, one {# time} other {# times}}',
      levelAbove: 'Trading {pct} below a level touched {n, plural, one {# time} other {# times}}',
      levelAt: 'Trading right at a level touched {n, plural, one {# time} other {# times}}',
      // {rate}: «0.031%».
      crowdedShort: 'Many bet on a fall: shorts pay {rate} an hour',
      crowdedLong: 'Many bet on a rise: longs pay {rate} an hour',
      // {pct}: «8.4%»; {volume}: «$120M».
      moveUp: 'Up {pct} in 24 hours on {volume} traded',
      moveDown: 'Down {pct} in 24 hours on {volume} traded',
      // {pct}: «5.2%».
      ownUp: 'Moves on its own: {pct} ahead of BTC today',
      ownDown: 'Moves on its own: {pct} behind BTC today',
      // {x}: «3.1».
      burst: 'Volume at {x} times its usual pace right now',
      // {volume}: «$310M».
      busy: 'One of the busiest markets today: {volume} traded',
    },
    // Where the situation the reason names is over — a fact of the chart, never «where to buy or sell». {price}: «$178.10».
    edge: {
      rise: 'The rise breaks below {price}',
      fall: 'The fall breaks above {price}',
      support: 'The level gives way below {price}',
      resistance: 'The level gives way above {price}',
      // {low}: «$176.20»; {high}: «$184.90».
      range: 'Last 4 hours: {low} – {high}',
    },
    edgeWhy: {
      rise: 'the lowest price of the last 4 hours',
      fall: 'the highest price of the last 4 hours',
      support: 'the bottom of the level',
      resistance: 'the top of the level',
    },
    edgeWait: 'Reading the candles…',
    edgeNone: 'No clear boundary yet',
    add: 'Add to today',
    added: 'In today’s list',
    // {max}: «3».
    full: 'List is full ({max})',
    details: 'Details',
    figures: {
      volume: 'Volume 24h',
      funding: 'Funding an hour',
      oi: 'Open interest',
      activity: 'Activity score',
      range: 'Day’s range',
    },
    open: 'Open in terminal',
    // {market}: «NVDA».
    chart: '{market}: price over the last 24 hours',
  },
  list: {
    title: 'Today’s list',
    // {n}: «2»; {max}: «3».
    count: '{n} of {max}',
    empty: 'Add one to three markets from the read. On this device they stay pinned with ★ in the terminal and on the desk.',
    pinned: 'Pinned with ★ in the terminal and on the desk, on this device.',
    // {n}: «5».
    many: 'Your list holds {n}: a day goes better with one to three.',
    // {market}: «NVDA».
    remove: 'Remove {market}',
    start: 'Start in the terminal',
    desk: 'Open the desk',
  },
  rules: {
    title: 'My rules today',
    connect: 'Connect a wallet to see your rules: they are kept for each wallet on this device.',
  },
  disclaimer: 'Figures are Hyperliquid’s live data, counted by RXN’s engine. Not advice to buy or sell; no result is promised.',
};

export default today;
