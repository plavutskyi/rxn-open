/**
 * Words of the ladder bot's live run on predictions (`RXN_PREDICT_BOTS_LIVE`): English, the source. The bot buys
 * one side of an AGG event in steps as its price comes down, within three limits the person sets before the start — the
 * total, the highest price, the end. Facts only: the worst case said as a number before the start, a loss as plainly as
 * a gain, never a promise. `{side}` is a side's own name («Yes», «No», a team); money and prices come written («$50», «58¢»).
 * In an event of many markets the person picks one by name and a side, and what the run buys is said as both («No on
 * Josh Shapiro»): before the start, at the top of the run and in every rung.
 */
const predictBots = {
  // What a run buys in an event of many markets: «No on Josh Shapiro». A lone market says its side alone.
  pick: '{side} on {market}',
  // The switch above the board: the paper run and the real one.
  mode: {
    label: 'Run',
    demo: 'Demo',
    live: 'Live',
  },
  setup: {
    lead: 'Buys one side of an event in steps as its price comes down to yours. Stops at your limits.',
    event: 'Event',
    reading: 'Reading events…',
    none: 'No event to buy right now.',
    market: 'Market',
    marketsReading: 'Reading its markets…',
    marketsError: 'Could not read this event’s markets. Pick it again in a moment.',
    side: 'Side',
    // The side of the market picked: «Side · Josh Shapiro».
    sideOf: 'Side · {market}',
    // Above the plan: «Buys No on Josh Shapiro», «Buys Yes».
    buys: 'Buys {pick}',
    // The same line with the event it is on: «Buys No on Josh Shapiro · Who wins the nomination?».
    confirm: 'Buys {pick} · {event}',
    // The event picked dropped out of the list (its last minutes, a re-sort): the form stands on nothing.
    gone: 'The event you picked left the list. Pick another.',
    budget: 'Total, fees in',
    maxPrice: 'Highest price',
    maxHint: 'Never pays more for a share, fees in.',
    ends: 'Stops after',
    // The end, in hours or days from now.
    hours: '{n} h',
    days: '{n} d',
    // «5 buys from 58¢ to 50¢, $10.00 each.»
    plan: '{count} buys from {top} to {low}, {each} each.',
    worst: 'Worst case',
    // «−$50.00 if Yes loses»
    worstValue: '−{usd} if {side} loses',
    fee: 'RXN fee, at most',
    open: 'Runs only while this page is open.',
    start: 'Start live · up to {usd}',
    // The button where the money is not real or not known to be: no «live» on it.
    startPlain: 'Start · up to {usd}',
    signIn: 'Sign in to Predictions in an event’s ticket first.',
    soon: 'Live runs open soon.',
    noLocks: 'This browser cannot keep two tabs apart. Use a current browser for live runs.',
    // Why Start stays off, in one line each.
    paper: 'AGG is in paper trading, not real money. Live runs stay off until it trades for real.',
    modeUnknown: 'AGG does not say it trades real money right now, so live runs stay off.',
    balanceReading: 'Reading your Predictions balance…',
    balanceError: 'Could not read your Predictions balance. Try again in a moment.',
    // «Your Predictions balance is $12.00, under the $50.00 this run may spend.»
    balanceShort: 'Your Predictions balance is {have}, under the {need} this run may spend.',
  },
  problems: {
    BUDGET: 'From $1.',
    PRICE: 'Highest price from 2¢ to 99¢.',
    CAP: 'Too many buys at {cap} an order. Lower the total.',
    ENDS: 'Pick an end at least five minutes away, before the event ends.',
    NO_EVENT: 'Pick an event.',
    NO_MARKET: 'Pick a market.',
    NO_SIDE: 'Pick a side.',
    BUSY: 'A live run is already on in another tab.',
    OFF: 'Live runs are off on this site now.',
  },
  phase: {
    watching: 'Waiting for {price} or lower',
    buying: 'Buying',
    stopped: 'Stopped',
    done: 'Done: the total is spent',
    checking: 'Checking an order’s result',
  },
  why: {
    person: 'You stopped it.',
    deadline: 'Its time is up.',
    settled: 'The market closed.',
    price: 'The price could not be read, so it stopped.',
    budget: 'The total is spent.',
    signedOut: 'Signed out of Predictions, or trading closed.',
    // The session and AGG's mode could not be read for several looks in a row.
    unread: 'Predictions could not be reached to check the session, so it stopped.',
    notSent: 'Nothing was bought: {reason}. It stopped.',
    refusedBare: 'An order was refused.',
    noPrice: 'The event shows no price for this side, so it stopped.',
    switchOff: 'Live runs were turned off on this site, so it stopped.',
    paper: 'AGG switched to paper trading, so it stopped.',
    modeUnknown: 'AGG stopped saying it trades real money, so it stopped.',
    overPrice: 'A buy filled above your highest price, fees in, so it stopped.',
    mismatch: 'A quote came for another outcome. Nothing was sent, and it stopped.',
  },
  run: {
    live: 'Live',
    bought: 'Bought',
    // «17.36 Yes»; «up to 26.26 Yes» when an order filled in part.
    shares: '{shares} {side}',
    sharesUpTo: 'up to {shares} {side}',
    spent: 'Spent',
    left: 'Left',
    avg: 'Average price',
    ifWins: 'If {side} wins',
    ask: 'Price now',
    stopsIn: 'Stops in',
    out: 'An order is out. It cannot be called back; its result shows here.',
    // An order whose answer was a server error or a timeout: it may have filled.
    unknownNote: 'An order’s result is not known yet. It counts as spent until AGG says.',
    // No quote for a rung: why, and when it asks again. «Not bought at 58¢: your Predictions balance is short. Trying again in 40s.»
    holdShort: 'Not bought at {price}: your Predictions balance is short. Trying again in {wait}.',
    holdWhy: 'Not bought at {price}: {reason}. Trying again in {wait}.',
    holdBare: 'Not bought at {price}: no quote came. Trying again in {wait}.',
    // A run that was on when the page opened: «Carried on when this page opened at 14:05.»
    resumed: 'Carried on when this page opened at {time}.',
    overPrice: 'The last quote was over your highest price, so it was not sent.',
    stop: 'Stop',
    stopHint: 'Takes off every buy not made. Shares stay.',
    again: 'New run',
    // Puts a run away where live runs are off now: back to Demo.
    close: 'Close',
    rungs: 'Buys',
    // One rung: «58¢ · $10.00» and its state.
    rung: '{price} · {usd}',
    state: {
      waiting: 'Waiting',
      sending: 'Buying',
      bought: 'Bought',
      partly: 'Part filled',
      failed: 'Not filled',
      unknown: 'Result unknown',
      checking: 'Unknown, checking',
      held: 'Trying again',
      off: 'Off',
    },
  },
  // The ladder bot live on Hyperliquid (`RXN_PREDICT_BOTS_HL`): resting buys of both sides of one market, from the
  // account's spot USDC, through the ticket's own order and RXN's key. `{side}` — a side's own name; money comes written.
  hl: {
    lead: 'Rests small buys of Yes and No on Hyperliquid while the price moves, and holds what it buys to the result.',
    reading: 'Reading Hyperliquid’s markets…',
    none: 'No Hyperliquid market has enough time left right now.',
    budget: 'Budget, fees in',
    step: 'Each order',
    // «Hyperliquid’s least order is $10, in whole shares: one order takes up to $10.89.»
    stepHint: 'Hyperliquid’s least order is $10, in whole shares: one order takes up to {max}.',
    ordersNow: 'Orders now',
    // «6 · 3 Yes · 3 No»
    ordersValue: '{count} · {yes} {yesSide} · {no} {noSide}',
    most: 'Most it can spend',
    rxnFee: 'RXN fee, at most',
    venueFee: 'Hyperliquid fee',
    // «None on buys · 0.14% of a win»
    venueFeeValue: 'None on buys · {rate} of a win',
    risk: 'Shares bought can lose all their value: each pays $1 if its side wins and nothing if it loses. There is no promise of profit.',
    start: 'Start live · up to {usd}',
    details: 'Details',
    key: 'Turn on trading in an event’s ticket first: the bot sends its orders with RXN’s key for your wallet.',
    balanceReading: 'Reading your spot USDC…',
    balanceError: 'Could not read your spot USDC. Try again in a moment.',
    // «Your spot USDC is $40.00, under the $100.00 budget. The bot moves no money: add USDC to spot first.»
    balanceShort: 'Your spot USDC is {have}, under the {need} budget. The bot moves no money: add USDC to spot first.',
    problems: {
      // «From $21.78 with $10 orders: an order on each side.»
      BUDGET: 'From {min} with {step} orders: an order on each side.',
      TOO_MUCH: 'Up to {max} a run.',
      BELOW_MINIMUM: 'Each order from $10.',
      ONE_SIDED: 'One side trades at 99¢ or more, so the other has no room. Pick another market.',
      NO_PRICE: 'No price on this market yet.',
      NO_MARKET: 'This market has too little time left. Pick another.',
      BALANCE: 'Your spot USDC is under the {need} budget.',
      BUSY: 'A run is already kept in this browser.',
      OFF: 'Live runs are off on this site now.',
      KEY: 'Turn on trading in an event’s ticket first.',
      LOCKS: 'This browser cannot keep two tabs apart. Use a current browser for live runs.',
      OTHER: 'This run cannot start as set.',
    },
    how: {
      orders: 'Each order is a post-only limit buy on Hyperliquid — the same order an event’s ticket sends, signed by RXN’s key in this browser. It rests on the book and never takes.',
      money: 'It pays from your spot USDC. The bot moves nothing between balances and sends nothing anywhere.',
      step: 'Orders sit a cent apart from each side’s best bid down, both sides about even in dollars. Shares are whole, so one order takes up to {max}. What is bought and what rests never passes the budget.',
      end: 'A minute before the market ends every order comes off. Shares bought stay until the result: $1 each if their side wins, nothing if it loses.',
      page: 'Orders rest on Hyperliquid with this page shut too, and nothing takes them off then. Keep it open, or open it again before the end: the bot finds its orders and carries on.',
      fees: 'RXN’s fee on each buy is {fee}, the same as the ticket’s. Hyperliquid charges nothing on a buy and {settle} of a winning payout.',
    },
    run: {
      phase: {
        quoting: 'Working',
        waiting: 'Waiting for a price',
        oneSided: 'Waiting: one side at 99¢',
        held: 'Paused a minute: {reason}',
        closing: 'Taking orders off before the end',
        stopping: 'Taking orders off',
        stopped: 'Stopped',
        ended: 'Done · held to the result',
        paused: 'Paused',
      },
      held: {
        balance: 'spot USDC short',
        venue: 'Hyperliquid turned an order away',
      },
      bought: 'Bought {usd}',
      left: 'Left {usd}',
      offIn: 'Orders off in',
      // «Yes shares»
      sideShares: '{side} shares',
      orders: 'Orders',
      // «3 on the book · 2 bought · $30.12 resting»
      ordersCount: '{resting} on the book · {bought} bought · {usd} resting',
      noOrders: 'No order yet.',
      // A row's shares: «21 sh», «5/21 sh» when part bought.
      shares: '{shares} sh',
      state: {
        resting: 'On the book',
        bought: 'Bought',
        part: 'Part bought',
        off: 'Off',
        sending: 'Sending',
        checking: 'Checking',
      },
      stop: 'Stop · take all orders off',
      stopHint: 'Shares bought stay until the result.',
      paused: 'Paused: turn on trading for this wallet so the bot can work and take its orders off.',
      why: {
        person: 'You stopped it. Every order is off; shares bought stay.',
        closing: 'A minute before the end every order came off. Shares bought wait for the result.',
        closed: 'The market ended. Hyperliquid settles the shares bought.',
        switchOff: 'Live runs were turned off on this site, so it stopped and took its orders off.',
        outside: 'An order was taken off outside the bot ({word}), so it stopped and took the rest off.',
        budget: 'Hyperliquid’s request budget for this address reached the reserve kept for the Guard and Panic, so it stopped.',
        refused: 'An order was refused ({reason}), so it stopped and took the rest off.',
      },
      detailsCounts: 'Orders sent {placed} · taken off {cancelled}.',
      detailsFee: 'Budget {budget}, each order {step}, RXN’s fee on each buy {rate}.',
      detailsIds: 'Its order ids start with {prefix}.',
    },
  },
  info: {
    label: 'How the live run works',
    how: 'Each buy is an ordinary order through AGG, the same as the ticket’s, from your Predictions balance, for the wallet you signed in with.',
    price: 'The dearest buy sits under your highest price by 2%, the most a route may fill past its quote, and by RXN’s fee: a share never costs more, fees in.',
    cap: 'One order spends at most {cap} here; the total is split to fit.',
    risk: 'Shares pay $1 each if the side wins and nothing if it loses. You can lose the whole total.',
    page: 'Nothing runs with this page shut. Opened again before the end, it carries on.',
  },
};

export default predictBots;
