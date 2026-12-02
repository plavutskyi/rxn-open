/**
 * Words of trade: English, the source — the terminal's ticket, positions, orders, the Guard, the keys, and every
 * line the trading code says after a step. Trader's words follow the site's glossary (Long/Short, TP/SL, Reduce-only,
 * Post-only, leverage, cross/isolated, liquidation, PnL, funding): each stands on its own key so a language can use its
 * exchanges' term. Values in braces are figures already formatted (prices, sizes, dollars), a coin or market symbol
 * (never translated), or Hyperliquid's own words ({detail}), which stay as Hyperliquid sent them.
 */
const trade = {
  /** A wallet's or Hyperliquid's refusal of a step (the key, the fee, a transfer). */
  refusal: {
    declined: 'You declined in your wallet.',
    account: 'Your wallet switched accounts. Connect again.',
    contractSigner: 'This wallet signs as a contract. Hyperliquid needs a plain wallet.',
    vault: 'This browser cannot keep the key sealed. Try a regular window.',
    silent: 'Hyperliquid did not answer. Check before trying again.',
    pendingRemoval: 'Hyperliquid is still settling the last key change. Try again in a moment.',
    // {detail}: Hyperliquid's own words, as it sent them (English).
    refusedWith: 'Hyperliquid refused: {detail}',
    refused: 'Hyperliquid refused.',
    noAnswer: 'Your wallet did not answer.',
  },
  /** Why an order cannot go: shown under the ticket's button and as a note after a step. Keys are the codes of the trade tools. */
  problem: {
    NO_AMOUNT: 'Enter an amount.',
    NO_PRICE: 'No price yet.',
    BELOW_MINIMUM: 'Below Hyperliquid’s $10 minimum.',
    ABOVE_CEILING: 'Above this market’s leverage for this size. Lower the leverage or the size.',
    NOT_ENOUGH: 'Not enough free margin.',
    POST_ONLY_CROSSES: 'Post-only at this price would fill now. Move it away from the book.',
    STOP_SIDE: 'The trigger is on the wrong side of the price.',
    TP_SIDE: 'The take-profit is on the wrong side.',
    SL_SIDE: 'The stop-loss is on the wrong side.',
    SL_PAST_LIQUIDATION: 'The stop-loss is past the liquidation price.',
    LIQUIDATION: 'That price is past where the position would be liquidated.',
    RISK_NEEDS_STOP: 'Set a stop-loss to size by risk.',
    NO_POSITION: 'No position to reduce.',
    SAME_SIDE: 'Reduce-only works against your position.',
    NO_TRAIL: 'Set a trailing distance.',
    COST_TOO_HIGH: 'Fees and a day of funding would take over a tenth of the margin. Lower the leverage.',
    COST_UNKNOWN: 'The book can’t price this size yet.',
    ISOLATED_ONLY: 'This market trades isolated only.',
    MARGIN_MODE: 'Your position here is on the other margin mode.',
    NO_MARKET: 'This market does not trade here yet.',
    TICK: 'That price is off the market’s step.',
    LOT: 'That size is off the market’s lot.',
    STALE: 'The price is stale. Try again.',
    BUDGET: 'Hyperliquid’s rate for your address is spent. Wait a few seconds.',
    GUARD_RATE: 'Over 30 new orders a minute. Wait a moment.',
    GUARD_SIZE: 'Over your position limit.',
    // «Panic»: the button that closes every position and cancels every order at once.
    HALTED: 'Panic is closing everything. Wait for it to finish.',
    DUPLICATE: 'This order was sent already. Check your orders.',
    BUILDER: 'Approve RXN’s fee again.',
    EMPTY: 'Nothing to send.',
    NO_ORDER: 'That order is gone.',
    NOT_MOVABLE: 'This order does not move in place. Cancel it and place a new one.',
    CROSSES: 'A limit there would fill now.',
    FIRES: 'A trigger there would fire now.',
    SHARE: 'Choose how much to close.',
    SIZE: 'Too small to close.',
    MINUTES: 'A TWAP runs from 5 minutes to 7 days.',
    TWAP_MINIMUM: 'A TWAP is at least $100 in all.',
    LEVERAGE: 'Hyperliquid refused the leverage.',
    HELD_TERMS: 'Your position here keeps its own leverage. Change it from the position.',
    // «I understand»: the checkbox in the ticket that confirms the liquidation price (ticket.consent.*).
    CONSENT: 'Above 20×, tick «I understand» in the ticket first.',
    // The Guard: RXN's own stop that closes a position just before liquidation (a name: untranslated in every language).
    GUARD_ORDER: 'The Guard moves itself with the liquidation price — your own stop can stand beside it. Its switch turns it off.',
    NOT_SENT: 'Nothing was sent. Try again.',
    INSIDE: 'The price is already inside the Guard’s room. Add margin or close.',
    NO_LIQUIDATION: 'No liquidation price on this position — nothing to guard.',
    NOT_ISOLATED: 'Margin moves on an isolated position only.',
    MARGIN_LEFT: 'That would take all of the margin. Close the position instead.',
    NOT_IN_PROFIT: 'Not past breakeven yet: a stop there would fire now.',
    ACTIVATION_SIDE: 'The activation price is behind the price now.',
    RANGE: 'Set both prices of the ladder.',
    LADDER_SHARE: 'The parts must add up to the whole position.',
    BUDGET_RESERVE: 'Your address’s requests are down to the reserve kept for the Guard and Panic.',
    BUDGET_UNREAD: 'Hyperliquid did not say how many requests your address has left. Try again.',
    CHASE_RUNNING: 'A chase already runs on this market.',
    fallback: 'Check the order.',
  },
  /** An outcome (prediction) trade's own refusals: shares are paid in full from the spot balance. */
  outcomeProblem: {
    NOT_ENOUGH: 'Not enough USDC in your spot balance.',
    NO_SHARES: 'You hold fewer shares than that.',
    DEPTH: 'The book holds fewer shares than that now. Lower the amount.',
    PRICE_RANGE: 'Pick a price between 0¢ and 100¢.',
    NOT_ENABLED: 'Predictions do not trade here yet.',
    NO_PRICE: 'No one is quoting this side now.',
    BELOW_MINIMUM: 'Below Hyperliquid’s 10 USDC minimum.',
  },
  /** What a step became, said once it is answered. */
  outcome: {
    silent: 'Hyperliquid did not answer. Check your orders before trying again.',
    expired: 'Hyperliquid did not take it in time. Nothing was placed.',
    // An outcome (prediction) trade: «Bought 84 Yes at 58.5¢». {label}: the outcome's own name; {price}: in cents.
    tradedAt: '{action, select, buy {Bought} other {Sold}} {size} {label} at {price}.',
    traded: '{action, select, buy {Bought} other {Sold}} {size} {label}.',
    placed: 'Order placed.',
    sent: 'Order sent.',
    priceMoved: 'The price moved. Try again.',
    keyRefused: 'Hyperliquid refused the RXN key. Turn trading on again.',
    feeRefused: 'Hyperliquid refused RXN’s fee. Approve it again.',
    postOnlyFilled: 'Post-only would have filled now. Hyperliquid cancelled it.',
    filled: 'Filled {size} {coin}',
    filledAt: 'Filled {size} {coin} at {price}',
    closed: 'Closed {size} {coin}',
    closedAt: 'Closed {size} {coin} at {price}',
    // The start of outcome.exitsRefused when the order rests rather than fills.
    placedClause: 'Order placed',
    // {went}: outcome.filled / filledAt / closed / closedAt / placedClause; {detail}: Hyperliquid's own words.
    exitsRefused: '{went} — but Hyperliquid refused its TP/SL ({detail}). Set them on the position.',
    exitUnseen: 'Hyperliquid did not answer, and part of this TP/SL is not on your orders: the old one of that kind stays.{left, select, yes { Another old one is still there too.} other {}} Check Orders.',
    exitPartOldLeft: 'Hyperliquid refused part of this TP/SL ({detail}), and an old one is still there. Check Orders.',
    exitOldLeft: 'TP/SL set — but the old one is still there. Cancel it in Orders.',
    exitPart: 'Part of this TP/SL is set; Hyperliquid refused the rest ({detail}). Check Orders.',
    // {why}: a refusal in the page's words, or Hyperliquid's.
    scalePart: '{placed} of {total} orders placed; Hyperliquid refused the rest ({why}).',
    cancelled: 'Order cancelled.',
    moved: 'Order moved.',
    tpsl: 'TP/SL set.',
    twap: 'TWAP started on Hyperliquid.',
    twapStopped: 'TWAP stopped.',
    leverage: 'Leverage set.',
    guardOn: 'Guard on {coin}.',
    guardOff: 'Guard off {coin}.',
    margin: 'Margin moved.',
    scale: 'Scale placed: {count, plural, other {# orders}}.',
    trailing: 'Trailing stop placed.',
    ladder: 'TP/SL ladder set.',
    breakeven: 'Stop moved to breakeven.',
    cancelledMarket: 'Orders cancelled.',
    closeNotFilled: 'The close did not fill.',
    // A close refused at the market for the oracle, sent again as a reduce-only limit on the book. {coin}: symbol;
    // {price}: the limit; {left}, {size}: coins.
    onBook: 'Hyperliquid would not close {coin} at the market: its book is too far from the oracle price; a reduce-only limit at {price} now waits on the book, and {left} {coin} stays open until it fills.',
    onBookFilled: 'Hyperliquid would not close {coin} at the market (its book is too far from the oracle price), so it closed {size} {coin} as a reduce-only limit at {price}.',
    onBookFailed: 'Hyperliquid would not close {coin} at the market (its book is too far from the oracle price), and the reduce-only limit on the book did not go either: {coin} is still open.',
    onBookPartial: 'Hyperliquid would not close {coin} at the market (its book is too far from the oracle price): as a reduce-only limit at {price} it closed {now} {coin} now, and the rest, {left} {coin}, waits on the book and stays open until it fills.',
    onBookBand: 'Hyperliquid would not close {coin} at the market (its book is too far from the oracle price), and RXN left no limit on the book: its best price there, {price}, is more than {band} % from the mark, {mark}. {coin} is still open: try again when the book comes back near the mark.',
    onBookReplaced: 'The reduce-only limit left on the book before came off first.',
    onBookKept: 'The limit left on the book before asked more, so it stays at {size} {coin}, not the {asked} {coin} asked now.',
    onBookWaiting: 'Hyperliquid would not close {coin} at the market (its book is too far from the oracle price), and a reduce-only close of {coin} from another tab or window already waits on the book, so no second one went. {coin} stays open until it fills.',
    onBookUnchecked: 'Your orders were not read again right before it went, so it went all the same: if a reduce-only close of {coin} from another tab or window waits there too, together they never close more than you hold.',
    stopPlaced: 'Stop placed.',
  },
  /** Notes of the trading account itself: the key, a transfer, a step that waits. */
  store: {
    paused: 'Trading is paused. You can still close a position and turn the key off.',
    // The Guard's line on a market while Hyperliquid does not answer.
    guardSilent: 'Hyperliquid did not answer — trying again',
    silent: 'Hyperliquid did not answer. Check your positions before trying again.',
    waitOrder: 'Wait for the last order to settle.',
    finishWallet: 'Finish with your wallet first.',
    // The page is open in a second window (another monitor): only the main one signs.
    mainWindow: 'Trade from the main window.',
    on: 'Trading is on.',
    off: 'Trading is off. The RXN key is gone.',
    renewed: 'RXN key renewed for {count, plural, one {# day} other {# days}}.',
    moveNotSent: 'The move was not sent. Nothing moved.',
    // {usd}: «$12.50». Perps → spot is a transfer between the person's own Hyperliquid balances.
    moveShort: 'Your perps no longer have {usd} free. Nothing moved.',
    moved: 'Moved {usd} to spot.',
    movedTo: 'Moved {usd} to {to}.',
    moveShortFrom: '{from} no longer has {usd} free. Nothing moved.',
    oneBalance: 'One balance is on: your USDC works on every USDC market.',
  },
  /** What «Panic» (close everything) did, in one line. {markets}: symbols, comma-separated. */
  panic: {
    flat: 'Flat. {closed, select, none {No position} other {{markets} closed}}, no order left{twaps, plural, =0 {} other {, # TWAP stopped}}.',
    // {dexes}: dex names, or panic.ownPerps for Hyperliquid's main perps.
    silent: 'Hyperliquid did not answer for {dexes}. Check your positions there and try again.{twaps, select, yes { Check your TWAPs on Hyperliquid too.} other {}}',
    ownPerps: 'its own perps',
    open: 'Still open: {markets}. Their TP and SL stay. Try again or close each one.',
    // {twaps}: «TWAP BTC, TWAP ETH», or panic.twapsUnread.
    twapsLeft: '{twaps} may still run: stop it on Hyperliquid.',
    twapsUnread: 'TWAPs (not read)',
    noPrice: 'No price for {markets}. Close it from its row.',
    onBook: 'Still open: {markets}. Hyperliquid would not close them at the market (the book is too far from the oracle price): reduce-only limits wait on the book, and their TP and SL stay.',
    // {words}: the line above; outcome (prediction) orders are a separate step.
    outcomesLeft: '{words} Outcome orders may still be open{where, select, predictions { — check Predictions} other { on Hyperliquid}}.',
  },
  /** An algorithm's request budget on Hyperliquid (requests per address). */
  budget: {
    unread: 'Hyperliquid did not say how many requests your address has left. Nothing more was sent.',
    reserve: 'Stopped: {left} requests left on your address, kept for the Guard and Panic. Each $1 traded adds one.',
  },
  /**
   * The chase (an algorithm): a post-only order kept at the best price while the page is open. Its words stand on the
   * ticket's chase line and as a note. {done} of {total} {coin}: sizes in coins («0.002 of 0.005 BTC»); {price}: a price.
   */
  chase: {
    // A paused chase's words on another market: «BTC chase: …».
    pausedOn: '{coin} chase: {words}',
    stoppedPanic: 'Stopped by Panic. {done} of {total} {coin} filled.',
    waitingRate: 'Waiting: 30 new orders this minute already. Nothing rests until the next goes.',
    refusedTimes: 'Chase stopped: post-only was refused {times} times in a row — the book moves faster than it can follow. {done} of {total} {coin} filled.',
    budgetSpent: 'Stopped: Hyperliquid’s requests for your address are spent. {done} of {total} {coin} filled.',
    silentPaused: 'Hyperliquid did not answer: the chase paused. Check Orders. {done} of {total} {coin} filled.',
    // {why}: a refusal in the page's words (ends with its own full stop).
    stoppedWhy: 'Chase stopped: {why} {done} of {total} {coin} filled.',
    pausedOffRests: 'Paused: trading is off here. The order rests at {price}.',
    pausedOff: 'Paused: trading is off here.',
    asking: 'Asking Hyperliquid where its order stands…',
    neverReached: 'The chase did not begin: its first order never reached Hyperliquid.',
    neverReachedBefore: 'A chase did not begin: its first order never reached Hyperliquid.',
    notOnVenue: 'The chase’s order is not on Hyperliquid. {done} of {total} {coin} filled.',
    cancelledVenue: 'The chase’s order was cancelled on Hyperliquid. {done} of {total} {coin} filled.',
    blind: 'Chase stopped: no live book for half a minute. {rests, select, yes {Its order rests at {price}. } other {}}{done} of {total} {coin} filled.',
    filled: 'Chase filled: {total} {coin}.',
    // {rest}: the size left, in coins.
    shortRests: 'Chase done: {done} of {total} {coin} filled. The last {rest} {coin} rests at {price}: under Hyperliquid’s $10 a new order cannot carry it.',
    shortNone: 'Chase done: {done} of {total} {coin} filled. The last {rest} {coin} is under Hyperliquid’s $10: no order can carry it.',
    moveUnderMinimum: 'Chase done: {done} of {total} {coin} filled. The last {rest} rests at {price}: under Hyperliquid’s $10 a new order cannot carry it.',
    maxMoves: 'Chase stopped after {moves} moves. {rests, select, yes {Its order rests at {price}. } other {}}{done} of {total} {coin} filled.',
    serverSilent: 'Waiting: RXN’s server did not answer.',
    pausedRxn: 'Paused: trading is paused on RXN. {rests, select, yes {The order rests at {price}.} other {No order rests.}}',
    waitingMinuteRests: 'Waiting: 20 orders this minute. Its order rests.',
    waitingMinute: 'Waiting: 20 orders this minute. Nothing rests until the next goes.',
    // {budget}: budget.unread or budget.reserve.
    budget: '{budget} {rests, select, yes {The order rests at {price}. } other {}}{done} of {total} {coin} filled.',
    pastLimit: 'The rest was not taken: the price is past your limit. {rests, select, yes {Its order rests at {price}. } other {}}{done} of {total} {coin} filled.',
    unknownOrder: 'Could not learn what the chase’s order did. Check Orders. {done} of {total} {coin} filled.',
    noPriceRest: 'No price to take the rest at. {done} of {total} {coin} filled.',
    pausedRxnOrSilent: 'Paused: trading is paused on RXN, or its server did not answer. Nothing rests.',
    restSilent: 'Hyperliquid did not answer for the rest taken at the market. Check Positions. {done} of {total} {coin} filled before it.',
    // {why}: a refusal in the page's words, or chase.nothingSent.
    restNotSent: 'The rest was not sent: {why}. {done} of {total} {coin} filled.',
    nothingSent: 'nothing was sent',
    restRefused: 'Hyperliquid refused the rest: {detail}. {done} of {total} {coin} filled.',
    restTaken: 'Chase done: the rest taken at the market. {total} {coin} filled.',
    restPart: '{took, select, some {Part of the rest taken} other {The rest was not taken}}: the price is past your limit. {done} of {total} {coin} filled.',
    failed: 'Something failed on this side: the chase stopped. Check Orders. {done} of {total} {coin} filled.',
    closedBetween: 'Paused: the page was closed between two orders. Nothing rests.',
    didNotBegin: 'A chase did not begin.',
    closedRests: 'Paused: the page was closed. Its order rests at {price}.',
    closedUnknown: 'Paused: the page was closed. Hyperliquid did not say where its order stands yet.',
    endedClosed: 'A chase ended while the page was closed. {done} of {total} {coin} filled.',
    // {coins}: symbols, comma-separated. «Chase» is the ticket's tab (ticket.algo.chase).
    pausedBefore: 'A chase from before is paused on {coins}: open its ticket’s Chase to go on or cancel.',
    runsElsewhere: 'Runs in another tab.',
    pausedElsewhere: 'Paused in another tab: go on or cancel it there.',
    stopping: 'Stopping…',
    offCannotCancel: 'Trading is off here: the chase could not cancel its order.',
    cannotCancel: 'Could not cancel the chase’s order. Check Orders.',
    stopped: 'Chase stopped. {done} of {total} {coin} filled.',
    stoppedBefore: 'Chase stopped before it began.',
    keyChangedRests: 'Paused: the trading key changed. The order rests at {price}.',
    keyChanged: 'Paused: the trading key changed.',
    panicRecent: 'A Panic ran a moment ago: wait a few seconds before a chase.',
    atMost: 'At most {max} chases at once.',
    cancelledBefore: 'Chase cancelled before it began.',
    otherTab: 'Chases run in another tab of this browser: start one there.',
    firstSilent: 'Paused: Hyperliquid did not answer its first order. Check Orders, then go on or cancel.',
    filledAtOnce: 'Filled {size} {coin} at once.',
    firstTakenOff: 'Chase stopped before it began: its first order was taken off.',
    firstMayRest: 'The chase did not begin, and its first order may still rest at {price}. Check Orders.',
    firstMayRestTold: 'The chase did not begin; its first order may still rest at {price}. Check Orders.',
    chasing: 'Chasing {coin} at {price}.',
    drivenElsewhere: 'This chase is driven by another tab: go on there.',
    turnOn: 'Turn trading on here to go on.',
    panicRecentResume: 'A Panic ran a moment ago: wait a few seconds before going on.',
    takeSoon: 'The rest goes at the market in 30 s.',
    // After «Flatten» (close the market's position and cancel its orders).
    flat: '{coin} flat: no position, no order of yours there.',
    notFlat: '{coin} not flat: {left} still open. Its TP and SL stay; close it from its row.',
    flatUnknown: 'Hyperliquid did not say whether {coin} is flat. Check its row; its TP and SL stay.',
  },
  /** The ticket's button while a field is empty: the next field to fill (button, short). */
  missing: {
    total: 'Enter the total',
    distance: 'Enter a distance',
    bothPrices: 'Enter both prices',
    price: 'Enter a price',
    trigger: 'Enter a trigger',
    limit: 'Enter a limit',
    risk: 'Enter what you can lose',
    size: 'Enter a size',
    amount: 'Enter amount',
    stopLoss: 'Enter a stop-loss',
  },
  /**
   * An order drafted on the chart, in the Review dialog before it goes — or why the chart cannot place it. {coins}: a size in
   * coins; {coin}: the market's symbol; {price}, {trigger}: prices.
   */
  chartAction: {
    practice: 'A demo order never goes to Hyperliquid.',
    otherMarket: 'That chart shows another market.',
    noMovePrice: 'No price to move it to.',
    move: 'Move the {role, select, limit {limit} stop {stop} take_profit {take-profit} other {stop-loss}} to {price}',
    perpOnly: 'RXN places perpetual orders only.',
    noPosition: 'No position to close.',
    closeAll: 'Close the {coin} position at the market',
    closePart: 'Close {percent}% of the {coin} position at the market',
    noExit: 'No exit to set.',
    tpsl: '{which, select, both {TP {tp} · SL {sl}} tp {TP {tp}} other {SL {sl}}} on the whole position',
    noSize: 'Set a size in the ticket first.',
    market: '{side, select, long {Buy} other {Sell}} {coins} {coin} at the market',
    stop: '{side, select, long {Buy} other {Sell}} {coins} {coin} · stop at {trigger}',
    stopLimit: '{side, select, long {Buy} other {Sell}} {coins} {coin} · stop {trigger}, limit {price}',
    limit: '{side, select, long {Buy} other {Sell}} {coins} {coin} · {postOnly, select, yes {post-only } other {}}limit at {price}{exits, select, yes { with TP/SL} other {}}',
    notTaken: 'RXN does not take that order from the chart.',
  },
  /** The order ticket of the terminal. Buttons and tabs are short: a narrow column. */
  ticket: {
    readingMarket: 'Reading the market…',
    fromLink: 'Filled from a link. Check every field: the first order asks you to confirm.',
    fromLinkFirst: 'Filled from a link: send its first order with the ticket’s button — it asks you to confirm.',
    rulesReading: 'Your rules are still loading: try again in a moment.',
    oneMoment: 'One moment…',
    starting: 'Starting…',
    sending: 'Sending…',
    orderType: 'Order type',
    // The ticket's tabs (≤ 8 chars each).
    kind: { market: 'Market', limit: 'Limit', stop: 'Stop', algo: 'Algo' },
    algorithm: 'Algorithm',
    // On a phone, beside the order types: the ticket sheet goes, its lines stay on the chart.
    peek: 'See on chart',
    // Under «Algo»: chase, scale (a ladder of limits), Hyperliquid's trailing stop, TWAP (a name: untranslated in every language).
    algo: { chase: 'Chase', scale: 'Scale', trailing: 'Trail', twap: 'TWAP' },
    // Time in force of a limit: good-till-cancelled, immediate-or-cancel (GTC/IOC stay as they are), post-only.
    tif: { Gtc: 'GTC', Ioc: 'IOC', Alo: 'Post-only' },
    timeInForce: 'Time in force',
    // Short durations on chips: «30s», «2m», «1h».
    seconds: '{n}s',
    minutes: '{n}m',
    hours: '{n}h',
    marginMode: 'Margin mode',
    isolated: 'Isolated',
    cross: 'Cross',
    price: 'Price',
    // Sets the limit price to the mid price.
    mid: 'Mid',
    trigger: 'Trigger',
    // After the trigger field: the trigger is on the mark price.
    markUnit: 'mark',
    fills: 'Fills',
    stopFills: 'Stop fills',
    atMarket: 'At market',
    atLimit: 'At limit',
    limit: 'Limit',
    reduceOnly: 'Reduce-only',
    tpsl: 'TP / SL',
    tp: 'TP',
    sl: 'SL',
    riskNeedsStop: 'A size by risk needs its stop-loss',
    amount: {
      in: 'Amount in',
      // What the amount is typed as: the margin put up, a size in coins, or the loss at the stop-loss.
      unit: { margin: 'Margin', coins: 'Size', risk: 'Risk' },
      canLose: 'Can lose',
      size: 'Size',
      margin: 'Margin',
      // {usd}: the free margin, «$1,204.50».
      free: 'Free {usd}',
      lossAtStop: 'Loss at the stop',
      // The quick size: all of what is free.
      max: 'Max',
    },
    chaseField: {
      upTo: 'Up to',
      worstPrice: 'Worst price',
      // «Then» what is left of a chase goes at the market: never («Rest»), or after a while.
      then: 'Then',
      afterAWhile: 'After a while',
      rest: 'Rest',
    },
    scale: {
      from: 'From',
      to: 'To',
      orders: 'Orders',
      ordersInLadder: 'Orders in the ladder',
      sizes: 'Sizes',
      even: 'Even',
      // More size at the «To» end of the ladder.
      rising: 'More at To',
    },
    twap: {
      total: 'Total',
      min: 'Min {min}',
      over: 'Over',
      duration: 'TWAP duration',
      randomize: 'Randomize',
      short: 'Not enough free margin for all of it: Hyperliquid stops the slices once it runs out.',
      every: '{usd} every 30 s',
      slice: 'A slice every 30 s',
      about: 'About TWAP',
      aboutText: 'Hyperliquid’s own TWAP: the total in a slice every 30 seconds, each at the market within 3%. It runs on Hyperliquid — with this page closed too. Hyperliquid takes its taker fee on each slice; RXN takes nothing on a TWAP. At least ${min} in all. The line above counts the whole of it done at the price now.',
    },
    trail: {
      position: '{side, select, long {Long} other {Short}} {size} {coin}',
      follows: 'follows it to close all of it',
      distance: 'Distance',
      // The price the trailing stop starts following from; «Now» when empty.
      from: 'From',
      now: 'Now',
      onHyperliquid: 'On Hyperliquid',
      about: 'About the trailing stop',
      aboutText: 'Hyperliquid’s own trailing stop: it stays on Hyperliquid with this page closed, follows the best price by the distance and closes the whole position at the market once the price comes back that far. With «From» it starts following only once the price reaches it. It carries no builder: RXN takes nothing on it.',
    },
    /** The send button: the side and the coin. {way}: long, short, or reduce (Reduce-only). */
    button: {
      order: '{way, select, reduce {Reduce} long {Long} other {Short}} {coin}{kind, select, market {} limit { · Limit} other { · Stop}}',
      twap: 'TWAP {way, select, reduce {reduce} long {long} other {short}} {coin}',
      chase: 'Chase {way, select, reduce {reduce} long {long} other {short}} {coin}',
      scale: 'Scale {way, select, reduce {reduce} long {long} other {short}} {coin} · {count}',
      trail: 'Trail {coin} {side, select, long {long} other {short}}',
      noPosition: 'No position',
    },
    /** What the order does to the position already held, beside its fixed leverage. */
    held: {
      closes: 'closes your position',
      reduces: 'reduces your position',
      otherSide: 'reduce-only takes the other side',
      adds: 'adds to your position',
      flips: 'closes your position, then opens the other way',
    },
    flip: 'Turns your {held, select, long {long} other {short}} into a {side, select, long {long} other {short}} of {size} {coin}.',
    /** The checkbox above 20× leverage: the person's word on the liquidation price. {move}: «4.8%». */
    consent: {
      at: 'I understand: at {leverage}× liquidation at {price}, a {move} move',
      covered: 'I understand: at {leverage}× — the account covers this size, so no liquidation price yet; a larger position or a loss elsewhere brings one',
      reading: 'Reading the liquidation price…',
      about: 'About liquidation',
      aboutText: 'At {leverage}× a move of that size against the position can liquidate it, and the margin is lost. The Guard, on by default, closes the position a little before. Above {above}× RXN asks once for this word.',
    },
    /** Two lines before the button: the order, its liquidation and cost; then its all-in price on the live book. */
    honest: {
      //  : a non-breaking space — the line never breaks between the word and its figure.
      liq: 'Liq {price}',
      liqNone: 'none yet',
      cost: 'Cost {fee}',
      // Shown with non-breaking spaces between its words.
      loseAtSl: 'Lose {risk} at SL',
      // {sign}: ≈, or ≤ for a chase (at its worst price); {bps}: basis points, «4.7 bps».
      allIn: 'All-in {sign} {bps} · {usd}',
      allInReading: 'All-in · reading the book…',
      thin: 'Book too thin for this size',
      allInCrosses: 'All-in · a price is past the market',
      allInIncomplete: 'All-in · once the order is complete',
      details: 'Order details',
    },
    /** The order's details behind its «i»: a label, then a figure. */
    details: {
      size: 'Size',
      value: 'Value',
      entry: 'Entry',
      margin: 'Margin',
      marginAt: '{margin} at {leverage}×',
      liquidation: 'Liquidation',
      estimate: '{price} (estimate)',
      worstPrice: 'Worst price',
      avgFill: 'Avg fill',
      slippage: 'Slippage',
      restsOnBook: '0 · rests on the book',
      hyperliquidFee: 'Hyperliquid fee',
      feeSide: '{usd} · {bps} · {side, select, maker {maker} both {taker + maker} other {taker}}',
      // Basis points beside a cost in the ticket's details. {n}: «4.7», «−0.2».
      bps: '{n} bps',
      feeUpTo: '{usd} · up to {rate}',
      rxnFee: 'RXN fee',
      allIn: 'All-in',
      allInFired: 'All-in if it fired now',
      allInWorst: 'All-in at your worst price',
      bookThin: 'book too thin',
      atTakeProfit: 'At take-profit',
      atStopLoss: 'At stop-loss',
      fundingNow: 'Funding now',
      // Per hour: the position pays or gets funding.
      funding: '{way, select, pays {pays} other {gets}} {usd} / h',
      roundTrip: 'Round trip',
      roundTripValue: '{share} of margin · limit {limit}',
      atMarketNow: 'At the market, book now',
      howItFills: 'How it fills',
      howItFillsText: 'RXN takes 0.02% on orders that may take liquidity, 0.005% on HIP-3 markets in growth mode and nothing on post-only you place; a chase or a scale pays 0.01% on its post-only orders (0.005% on growth-mode markets). On a HIP-3 market Hyperliquid’s fee is the market’s own: its deployer’s share on top, a tenth of it in growth mode. Round trip: both fees, the book’s price impact both ways and a day of funding.',
    },
    /** RXN's fee on this order, one line before the button. */
    rate: {
      zero: 'RXN fee 0',
      algo: 'RXN fee {rate} · {algo, select, chase {chase} other {scale}}{growth, select, yes { · growth-mode market} other {}}',
      postOnly: 'RXN fee 0 · post-only',
      plain: 'RXN fee {rate}{growth, select, yes { · growth-mode market} other {}}',
      about: 'About RXN’s rate',
      aboutText: 'RXN takes 0.02% on an order that may take liquidity. On a HIP-3 market in growth mode Hyperliquid takes a tenth of its usual fee, and RXN takes 0.005% there. Post-only you place: nothing — the order still names RXN as its builder. A chase or a scale pays 0.01% on the post-only orders it rests (0.005% on a growth-mode market); what a chase takes at the market pays an order’s rate.{off, select, yes { RXN’s builder is not active for this account now: no RXN fee on any order.} other {}}',
    },
    /** The chase of this market, one line above the button. */
    chase: {
      runsOpen: 'Runs while this page is open',
      about: 'About the chase',
      // {reserve}: requests kept back; {left}: requests the address has left now.
      aboutText: 'A post-only order at the best bid (or ask), moved there each time the book goes past it — up to your price, never past it. With «Then» what is left goes at the market after that long, within the same price. Close the page and the order stays on Hyperliquid where it last stood; open the page again to go on or cancel it. Each move is a request of your address, and the chase stops on its own before it would touch the last {reserve} — kept for the Guard and Panic.{known, select, yes { Your address has {left} left now.} other {}}',
      elsewhere: 'Chase runs in another tab',
      chasingAt: 'Chasing at {price}',
      chasing: 'Chasing…',
      paused: 'Chase paused',
      stop: 'Stop',
      resume: 'Resume',
      cancel: 'Cancel',
    },
    /** Where the money is, on any market whose own balance is empty. {dex}, {to}, {from}: a balance's name; {usd}: an amount; link words between the tags. */
    dex: {
      unified: 'No {token} in your Hyperliquid account: {dex} margins in {own}. <get>Get {it} on Hyperliquid</get>',
      marginToken: 'margin token',
      ownToken: 'its own token',
      it: 'it',
      elsewhere: 'Your {token} is on another balance',
      heldHead: 'Your {token} is held as margin',
      main: 'Main account',
      spot: 'Spot',
      about: 'Why balances are separate',
      aboutText: 'Your Hyperliquid account keeps a separate balance for each venue and for spot, and {dex} trades only on its own. A move stays inside your account: your wallet signs it, and RXN takes no fee.',
      from: 'Move from',
      amount: 'Amount',
      move: 'Move {usd} to {to}',
      typeAmount: 'Type an amount to move',
      tooMuch: '{from}: only {usd} free',
      held: '{from}: open positions use this money. Moving it brings their liquidation closer.',
      wallet: 'Confirm in your wallet…',
      reading: 'Reading your balance after the move…',
      unsure: 'Check your balance: the move may not have gone through.',
      none: 'No USDC on your account yet',
      oneOffer: 'Use one balance for all markets',
      oneNote: 'Recommended by Hyperliquid. Up to {limit} actions a day.',
      oneAbout: 'What one balance changes',
      moveOffer: 'Or move money to {to} only',
      oneTitle: 'Use one balance for all markets?',
      oneGood: 'Hyperliquid recommends this for most people. Your USDC then works on every USDC market and in spot, with nothing to move.',
      oneRisk: 'Your cross positions share that balance: a loss on one can use the money behind another.',
      oneLimit: 'Hyperliquid limits this mode to {limit} actions a day. Stay on standard if you run high-volume bots or this address earns builder fees.',
      oneAct: 'Switch in wallet',
    },
  },
  /** The band under the chart: positions, orders, TWAPs, history and «Panic». Buttons are short. */
  positions: {
    // Before a wallet: the block keeps its table — its tabs, its columns, one calm line and Connect.
    guest: {
      label: 'Positions, open orders, fills and funding',
      tabs: { positions: 'Positions', orders: 'Open orders', fills: 'Fills', funding: 'Funding' },
      cols: { market: 'Market', size: 'Size', entry: 'Entry', mark: 'Mark', pnl: 'PnL', liq: 'Liq. price', side: 'Side', price: 'Price', type: 'Type', time: 'Time', fee: 'Fee', rate: 'Rate', payment: 'Payment' },
      empty: { positions: 'No open positions', orders: 'No open orders', fills: 'No fills yet', funding: 'No funding yet' },
      connect: 'Connect',
    },
    tab: { positions: 'Positions', orders: 'Orders', twap: 'TWAP', bots: "Bots", history: 'History' },
    tabsLabel: 'Positions, orders, TWAP and history',
    // The table's column heads: short, as on every desk. «Liq.»: the liquidation price; «Mark»: the mark price.
    cols: {
      market: 'Market',
      size: 'Size',
      value: 'Value',
      entry: 'Entry',
      mark: 'Mark',
      pnl: 'PnL (ROE)',
      liq: 'Liq. price',
      margin: 'Margin',
      tpsl: 'TP/SL',
      actions: 'Actions',
      type: 'Type',
      side: 'Side',
      price: 'Price',
      time: 'Time',
      fee: 'Fee',
      rxnFee: 'RXN fee',
      closedPnl: 'Closed PnL',
      filled: 'Filled',
      duration: 'Duration',
      status: 'Status',
    },
    // Under «⋯» on a position's row: the figures the table has no column for.
    afterFeesLabel: 'After fees',
    toLiquidation: 'To liquidation',
    funding: 'Funding',
    // The row's Guard chip: its state in a word — the name «Guard», then what it does.
    guardChip: {
      on: 'Guard',
      moving: 'Guard moving',
      placing: 'Guard placing',
      turningOff: 'Guard turning off',
      off: 'Guard off',
      paused: 'Guard paused',
      notKept: 'Guard not kept',
      inside: 'Guard too close',
      past: 'Guard past liq.',
      waiting: 'Guard waiting',
      blocked: 'Guard can’t stand',
      idle: 'Guard idle',
      said: 'Guard: see ⋯',
    },
    connectHead: 'Connect wallet',
    empty: 'Your positions, orders and fills appear here.',
    readingAccount: 'Reading your account…',
    none: 'No open positions.',
    // «Long 0.5»: the side and the size in coins.
    side: '{side, select, long {Long} other {Short}} {size}',
    leverage: '{leverage}× {mode, select, isolated {isolated} other {cross}}',
    // A position's row: the side as a chip, then the size, its value, the margin, PnL with ROE.
    sideWord: '{side, select, long {Long} other {Short}}',
    size: 'Size',
    value: 'Value',
    valueTitle: 'Position value: the size times the mark price now.',
    margin: 'Margin',
    marginTitle: 'The margin that holds the position now: an isolated position’s own, its PnL in it; a cross position’s value over its leverage.',
    pnlRoe: 'PnL (ROE)',
    roeTitle: 'Unrealised PnL at the mark, before fees. ROE: that PnL as a percent of the margin at the entry.',
    away: '{percent}% away',
    moreFor: 'More for the {coin} position',
    openChart: 'Open the {coin} chart',
    more: 'More',
    less: 'Less',
    closeOf: 'Close {coin} position',
    // The gear's «Confirm before a close»: the dialog that asks once. {percent}: «25».
    closeAsk: { all: 'Close {coin}?', share: 'Close {percent}% of {coin}?', note: 'At the market price.' },
    close: 'Close',
    closing: 'Closing…',
    done: 'Done',
    entryMark: 'Entry · Mark',
    pnl: 'PnL',
    afterFeesTitle: 'If closed at the mark now: less the fee paid to open and the fee to close, at the taker\'s rate. Funding not counted.',
    afterFees: '{usd} after fees',
    liquidation: 'Liquidation',
    share: 'Share the {coin} position',
    buy: 'Buy',
    sell: 'Sell',
    chaseStoppingClose: 'The chase there is still stopping: close once it has.',
    chaseStoppingFlip: 'The chase there is still stopping: flip once it has.',
    /** A position's TP and SL: the first to fire, typed in place, or in parts (each part closes its share). */
    exits: {
      line: 'TP {tp} · SL {sl}',
      moreBeside: 'More stand beside it: see Orders.',
      replace: 'Replace TP/SL',
      add: 'Add TP/SL',
      // The row's TP/SL button for a screen reader, and the small window it opens.
      addOf: 'Add TP/SL to {coin}',
      replaceOf: 'Change TP/SL of {coin}: TP {tp}, SL {sl}',
      title: 'TP/SL · {coin} {side, select, long {long} other {short}}',
      tpAndSl: 'TP and SL',
      whole: 'Whole',
      inParts: 'In parts',
      which: 'Which exit',
      tp: 'TP',
      sl: 'SL',
      tpOf: '{coin} take-profit',
      slOf: '{coin} stop-loss',
      // A part's label: «TP 1», «SL 2».
      part: '{kind, select, tp {TP} other {SL}} {n}',
      partPrice: '{coin} {kind, select, tp {take-profit} other {stop-loss}} {n} price',
      partShare: '{coin} part {n}, percent of the position',
      remove: 'Remove part {n}',
      addPart: 'Add a part',
      wholeShare: 'The parts add up to 100%.',
      setting: 'Setting…',
      set: 'Set',
    },
    /** A position's own tools under «More». */
    tools: {
      closeShare: 'Close {percent}% of the {coin} position',
      breakeven: 'Breakeven',
      flip: 'Flip',
      flatten: 'Flatten',
      flipTitle: 'Flip {coin} {side, select, long {long to short} other {short to long}}?',
      flipText: 'One order at the market for {size} {coin}: it closes this position and opens the same size the other way, at {leverage}×.',
      flipNote: 'The TP and SL of this position go when it closes. Fees are those of an order at the market.',
    },
    readingOrders: 'Reading your orders…',
    noOrders: 'No open orders.',
    order: {
      type: {
        limit: 'Limit',
        market: 'Market',
        stopMarket: 'Stop',
        stopLimit: 'Stop limit',
        takeProfitMarket: 'Take-profit',
        takeProfitLimit: 'Take-profit limit',
        trailing: 'Trailing stop',
        unknown: 'Order',
      },
      // RXN's Guard order (a name: untranslated in every language).
      guard: 'Guard',
      reduce: 'reduce',
      postOnly: 'post-only',
      move: 'Move',
      moving: 'Moving…',
      // {name}: the order's type (positions.order.type.*).
      moveOf: 'Move {coin} {name}',
      cancelOf: 'Cancel {coin} {name}',
      guardOff: 'Turn off the Guard on {coin}',
      newPrice: 'New price',
      newPriceFor: 'New price for {coin}',
    },
    readingTwaps: 'Reading your TWAPs…',
    noTwaps: 'No TWAPs yet. Start one from the ticket.',
    noBots: "No active bots yet. Start one from Algo or the Bots page.",
    twap: {
      line: 'TWAP · {minutes} min',
      minutes: '{minutes} min',
      running: 'running',
      stop: 'Stop',
      stopOf: 'Stop {coin} TWAP',
    },
    readingHistory: 'Reading your history…',
    noTrades: 'No trades yet.',
    history: {
      closedByGuard: 'Closed by Guard',
      liquidated: 'Liquidated',
      // A close by the Guard or a liquidation: «BTC long · 0.5 at 101,200».
      marked: '{coin} {side, select, long {long} other {short}} · {size} at {price}',
      fill: '{size} {coin} at {price}',
      avgOf: 'avg of {count, plural, other {# fills}}',
      partAt: '{size} at {price}',
      fees: 'Fee {fee} · RXN {rxn}',
      share: 'Share the {coin} {side, select, long {long} other {short}} trade',
    },
    /** «Panic»: closes every position, cancels every order, stops every TWAP — after one confirmation. */
    panic: {
      button: 'Panic',
      holdTitle: 'Hold to close everything',
      // While the press is held, before the second it takes.
      holding: 'Hold…',
      title: 'Close everything?',
      act: 'Close everything',
      // {actions}: the parts below, comma-separated.
      will: 'This will {actions}.',
      close: '{count, plural, one {close # position at the market} other {close # positions at the market}}',
      cancel: '{count, plural, one {cancel # order} other {cancel # orders}}',
      stop: '{count, plural, one {stop # TWAP} other {stop # TWAPs}}',
      flat: 'This will do nothing — you are flat.',
      note: 'A position’s TP and SL are cancelled only once it is closed. Nothing new opens until it is done.',
    },
  },
  /** A phone with no wallet: Demo first, the wallet second. */
  noWallet: {
    demo: 'Try in Demo',
    demoNote: 'No wallet needed',
    connect: 'Connect wallet',
  },
  /** The steps before the ticket trades: connect, fund, turn trading on (the RXN key and RXN's fee). */
  panel: {
    connect: 'Connect wallet',
    replaced: 'Trading was turned on in another browser.',
    // The RXN key: a trading key this browser keeps; it can trade, never withdraw.
    key: 'The RXN key can place orders. It can never withdraw.',
    keyAbout: 'About the RXN key',
    keyAboutText: 'The key is made in this browser and sealed here; it never leaves it. Your wallet approves it on Hyperliquid as «RXN» for the days you choose. It signs orders, cancels and leverage — Hyperliquid refuses any withdrawal or transfer it signs. Turn it off any time from your account.',
    keyLasts: 'Key lasts',
    days: '{count, plural, one {# day} other {# days}}',
    fee: 'RXN fee: 0.02% on market orders, 0.005% on HIP-3 markets in growth mode, 0 on post-only; 0.01% on a chase’s or a scale’s post-only (0.005% in growth mode).',
    feeAbout: 'About RXN’s fee',
    // {ceiling}: «0.05%»; {address}: RXN's builder address, shortened.
    feeAboutText: 'Your wallet approves a ceiling of {ceiling} for RXN’s builder address {address}. An order that may take liquidity carries 0.02% — 0.005% on a HIP-3 market in growth mode, where Hyperliquid takes a tenth of its usual fee — a post-only order nothing, and a post-only order of a chase or a scale 0.01%; Hyperliquid never takes more than you approved.',
    confirmStep: 'Confirm {at} of {of} in your wallet…',
    confirm: 'Confirm in your wallet…',
    enable: 'Enable trading',
    // Under the ticket: «RXN key · 6 d 23 h left» ({left}: account.left.*).
    keyLeft: 'RXN key{ends, select, yes { · {left} left} other {}}',
    // Under the ticket in the key's last day: «Key expires in 23 h · Renew» ({left}: account.left.*; <renew> — the button that approves a new key).
    keyRenew: 'Key expires in {left} · <renew>Renew</renew>',
    oneClick: 'One-click trading',
    oneClickAbout: 'About one-click trading',
    // {network}: Mainnet or Testnet (names); {key}: panel.keyLeft.
    oneClickAboutText: 'A click on the chart or the book, or a key, sends the order at once, without a review. Off again when you reload. {network} · {key}.',
    vaultError: 'This browser did not read the RXN key. Reload the page.',
    listed: 'This address cannot trade on RXN.',
    // The line under «Add money», the step an account with no money is on: where money comes from (any
    // network only where a way in takes it: {any} — yes or no) and where it goes. Plain words, no promise.
    unfunded: '{any, select, yes {From any network, in about a minute. It stays in your own Hyperliquid account.} other {It goes to your own Hyperliquid account and stays there.}}',
    /** The way to a first trade, where the ticket stands while the account has no money yet. */
    steps: {
      // The list's name for a screen reader.
      label: 'Steps to your first trade',
      // For a screen reader before each step: «Step 2 of 4».
      step: 'Step {n} of {total}',
      // Read after a step the person has passed.
      done: 'done',
      // The four steps, one short name each.
      connect: 'Connect',
      fund: 'Add money',
      enable: 'Turn on trading',
      trade: 'Trade',
    },
    deposit: 'Deposit',
    withdraw: 'Withdraw',
    testUsdc: 'Get test USDC',
    depositOnHyperliquid: 'Deposit on Hyperliquid',
    // Under «Enable trading» on a standard account: one balance offered before any market reads $0; its own press.
    oneEarly: 'Optional, one signature: your USDC then works on every USDC market.',
  },
  /** The connected account: its value, the RXN key, and the ways out. Also the wallets of the browser. */
  account: {
    value: 'Account value',
    // {dex}: a HIP-3 dex's name.
    onDex: 'On {dex}',
    key: 'RXN key',
    keyOn: 'On · {left} left',
    keyOff: 'Off',
    turningOff: 'Turning off…',
    turnOff: 'Turn off trading',
    openOnHyperliquid: 'Open on Hyperliquid',
    telegram: 'Connect Telegram',
    disconnect: 'Disconnect',
    // What is left of the RXN key: «6 d 23 h», «23 h», «45 min».
    left: {
      daysHours: '{d} d {h} h',
      days: '{d} d',
      hours: '{h} h',
      minutes: '{m} min',
    },
    inApp: 'Wallets don’t connect inside the app yet. Demo needs none; to trade or deposit SOL, open RXN in your wallet’s browser. <open>Open in MetaMask</open>',
  },
  /**
   * The Guard (RXN's own stop that closes a position a little before liquidation; a name, untranslated): its line beside
   * the switch — «Guard · 2,106.30 · liq 2,069.75» — and the words behind its «i». {at}, {trigger}, {liquidation}: prices.
   */
  guard: {
    switch: 'Guard on {coin}',
    about: {
      label: 'About the Guard',
      labelOn: 'About the Guard on {coin}',
      // {way}: «75%»; {room}: «0.5%».
      what: 'A stop of Hyperliquid’s own that closes the position at the market {way} of the way from your entry to the liquidation price — never nearer to it than {room} — so what is left of the margin stays yours.',
      how: 'It stays on Hyperliquid and fires with this page closed. It moves when you add or take margin, change the leverage or the size — while RXN is on screen in this browser with trading on; changed elsewhere or meanwhile, it moves the next time it is. A gap past both at once — a stock opening after a weekend or earnings — can reach the liquidation first: the calendar marks those hours. RXN’s fee on its fill is the one on a close. Off for a market is one tap.',
    },
    place: {
      // «liq»: short for the liquidation price.
      line: '{trigger} · liq {liquidation}',
      pastLine: '{trigger} · past liq — add margin or close',
      // {before}: «4.8%».
      now: 'Now at {trigger}: it fires {before} before the liquidation price {liquidation}.',
      pastNow: 'Now at {trigger}: past the liquidation price {liquidation}, it protects nothing.',
    },
    line: {
      notKept: '{at} · not kept — trading is off',
      offUntil: 'off until trading is on',
      off: 'off',
      turningOff: 'turning off…',
      inside: '{at} · price inside its room',
      moving: '{at} · moving…',
      placing: 'placing…',
    },
    problem: {
      NO_POSITION: 'with your next position',
      NO_MARKET: 'not on this market yet',
      NO_LIQUIDATION: 'no liquidation price — nothing to guard',
      NO_PRICE: 'waiting for a price',
      INSIDE: 'price inside its room — add margin or close',
    },
    /** Margin in or out of an isolated position. */
    margin: {
      button: 'Margin',
      // {amount}: free USDC, «12.50».
      free: 'Free {amount}',
      label: '{coin} margin to move',
      add: 'Add',
      remove: 'Remove',
    },
  },
  /** The line that stays after the Guard closed a position. {pnl}: «+$12.40». */
  guardFired: {
    line: '<head>Guard closed your {coin} {side, select, long {long} other {short}}</head> · {size} {coin} at {price} · <pnl>{pnl}</pnl>',
    note: 'It closed before liquidation. The trade is in History.',
    close: 'Close',
  },
  /**
   * The market's calendar (earnings, US macro, the hours the exchange is shut) and RXN's leverage advice through it. An
   * event's own name ({title}) comes from the calendar as it is.
   */
  events: {
    now: 'now',
    in: 'in {span}',
    span: { m: '{m}m', h: '{h}h', hm: '{h}h {m}m', d: '{d}d', dh: '{d}d {h}h' },
    // Why the US exchange is shut; a holiday says its own name.
    why: { weekend: 'weekend', overnight: 'overnight', closed: 'closed' },
    closedNow: 'US closed · {why} · {left} left',
    // {in}: events.in or events.now.
    closesIn: 'US closes {in} · {why}',
    // {day}: «Tue 4 Nov»; {when}: after the close, before the open, or on that day.
    earnings: '{title} {when, select, post {after the close} pre {before the open} other {on}} {day}{soon, select, yes { · {in}} other {}}',
    event: '{title} · {when}',
    // RXN's advice when the leverage is over it: «CPI · in 5h · ≤5× advised».
    advised: '{event} · ≤{cap}× advised',
    calendarFor: 'Calendar for {coin}',
    none: 'No events ahead for {coin}. The calendar covers stocks, indices, FX, rates and commodities.',
    comingFor: 'Coming for {coin}',
    details: {
      now: 'Now',
      until: '{title} · until {when}',
      advice: 'RXN’s advice, not a forecast: at most {earnings}× through earnings, {macro}× through CPI, the jobs report and the Fed, {closed}× while the exchange is shut — a price can open past your stop.{move, select, yes { At {leverage}× a {distance} move against you liquidates.} other {}}',
      // <sources></sources>: the list of the calendar's sources, links by their own names.
      dates: 'Dates: <sources></sources>. Times in your time zone.',
      nasdaqRead: ', read {date} — a date the company has not announced may move',
    },
  },
  /** The terminal's keys (hotkeys) and their dialog. */
  hotkeys: {
    title: 'Keys',
    titleHelp: 'Keys (?)',
    on: 'Keys on',
    help: 'A key acts on the market on screen and sends only with one-click on. Click a key to change it; Delete clears it.',
    // {action}: hotkeys.action.*; {key}: the key as printed, «B».
    change: '{action}: {key}. Change',
    press: 'Press a key',
    theseKeys: 'These keys',
    scalpDesk: 'On the Scalp desk',
    defaults: 'Defaults',
    done: 'Done',
    action: {
      chaseBuy: 'Chase buy',
      chaseSell: 'Chase sell',
      stopChase: 'Stop the chase',
      flatten: 'Flatten the market',
      flip: 'Flip the position',
      breakeven: 'Stop to breakeven',
      reduceHalf: 'Close half',
      cancelMarket: 'Cancel the market’s orders',
      bidBuy: 'Buy at best bid (post-only)',
      askSell: 'Sell at best ask (post-only)',
    },
    needsOneClick: '{action}: keys trade with one-click on. Turn it on under the ticket.',
    flipNeedsOneClick: 'Flip: keys trade with one-click on.',
    halfNeedsOneClick: 'Close half: keys trade with one-click on.',
    noPosition: 'No {coin} position.',
    chaseRisk: 'Chase from a key: set the ticket’s amount in USDC or coins.',
    bestRisk: 'Limit from a key: set the ticket’s amount in USDC or coins.',
    noAmount: 'Enter an amount in the ticket first.',
    capFar: 'Chase from a key: the ticket’s «Up to» is far from the price. Check it.',
    scalpOneClick: 'Quick trading from keys is one-click: turn it on in the ticket.',
  },
  /** A dialog before an action that cannot be taken back. */
  confirm: {
    back: 'Back',
  },
  /** Confirmation step for an order drafted on the chart, before it goes. */
  review: {
    place: 'Place this order?',
    close: 'Close?',
    change: 'Change this?',
    closeAct: 'Close',
    confirm: 'Confirm',
    // The gear's «Confirm before an order»: the order's button, pressed once more, sends it.
    send: 'Send',
    sendOrder: 'Send the order',
    // {liquidation}: how far the liquidation is, «19.2%»; {risk}: one of the three below.
    line: 'Fee {fee} · Liq {liquidation} · {risk}',
    riskAccount: 'At risk: the account',
    risk: 'At risk {risk}',
    turnOn: 'Turn trading on in the ticket to trade from the chart.',
    panic: 'Panic is closing everything.',
  },
  /**
   * The new ticket (`RXN_TICKET2`): Long or Short, Market, Limit or More, the amount per trade in dollars, coins
   * or a share of the balance, and switches that start off. {coin} — a market's name («BTC»), {usd} and {price} —
   * figures already written («$250», «63,662.1»), {pct} — a percent already written («4%»).
   */
  ticket2: {
    side: 'Long or short',
    long: 'Long',
    short: 'Short',
    marginMode: 'Margin mode: {mode, select, cross {Cross} other {Isolated}}. Switch',
    isolated: 'Isolated',
    cross: 'Cross',
    guard: 'Guard',
    guardSwitch: 'Guard on {coin}: {on, select, yes {on} other {off}}. Switch',
    orderType: 'Order type',
    kind: { market: 'Market', limit: 'Limit', more: 'More', scale: 'Scale', twap: 'TWAP', chase: 'Chase', stop: 'Stop', trailing: 'Trailing stop' },
    // Under «More»: one line on what each kind does.
    moreAbout: { scale: 'Many limit orders across a range', twap: 'One big order, split over time', chase: 'Keeps your order at the best price', stop: 'Enters once the price reaches your trigger', trailing: 'Follows the price on your open position' },
    // The amount: the person's own money by default (the margin), or the position's size in dollars or in the coin.
    amountLabel: { money: 'Your money', usd: 'Position size', coin: 'Position size' },
    available: 'Available {usd}',
    // The unit button at the field's end and its list.
    unit: 'Amount: {unit}. Change',
    unitWord: { money: 'your money in dollars', usd: 'position size in dollars', coin: 'position size in {coin}' },
    unitList: 'Type the amount as',
    unitPick: { money: 'My money', usd: 'Position size', coin: 'Coins' },
    unitAbout: { money: 'What you put in, in USDC', usd: 'Your money × leverage', coin: 'Position size in {coin}' },
    // Under the field, in its frame, the other figure of the same order: «10× → position $1,000 · 0.01714 BTC».
    makes: { position: '{lev}× → position', money: 'Your money at {lev}×', reduce: 'Closes' },
    positionShort: 'position {usd}',
    // Behind the «i» beside «Your money»: what the amount is; `label` names the «i» itself — an explanation, not the field.
    moneyTip: { text: 'the amount is your own money. Position = amount × leverage', label: 'What this amount means' },
    shares: 'Share of your balance',
    // The switches, each off until turned on.
    switch: { tp: 'Take profit', sl: 'Stop loss', breakeven: 'Move stop to breakeven', trailing: 'Trailing stop', dca: 'DCA orders', reduceOnly: 'Reduce only' },
    about: {
      tp: 'Closes this trade at this price or this percent from your entry. Several targets each close an equal part of what this order fills, set beside your other exits once it fills: none of your own exits is taken off.',
      sl: 'Closes the position if the price goes this far against you. A stop fills at the market: in a fast move it can fill worse than its price.',
      breakeven: 'When this trade’s profit reaches this percent, its stop moves to its entry plus both fees. It needs a stop loss. This page moves it: it works while the page is open.',
      trailing: 'Hyperliquid’s trailing stop on what this order fills: it follows the price at this distance and only ever moves in your favour. It is set once your order fills.',
      dca: 'Limit orders below your entry for a long, above it for a short: each one step further and larger by the multiplier. Each fill adds to the position and moves its liquidation. They rest on Hyperliquid until filled or cancelled. Each carries your take profit and stop, sized to it; with a stop on, the stop must stand past the last order.',
      reduceOnly: 'The order can only make your position smaller, never open or add to it.',
    },
    tpPrice: 'Take profit price',
    slPrice: 'Stop loss price',
    fromEntry: 'Percent from entry',
    // «Profit ≈ +$10.00»: after both fees, at the take profit — the engine's figure.
    profit: 'Profit ≈ {usd}',
    loss: 'Loss ≈ {usd}',
    addTarget: '+ Add target',
    // «Target 2 · closes 33%».
    target: 'Target {n}',
    closes: 'closes {pct}',
    removeTarget: 'Remove target {n}',
    breakevenWhen: 'When profit reaches',
    breakevenThen: 'the stop moves to your entry.',
    breakevenField: 'Profit that moves the stop, percent',
    trailingWhen: 'Follow the price at',
    trailingThen: 'The stop only moves in your favour.',
    trailingField: 'Trailing distance, percent',
    dcaAdd: 'Add',
    dcaEvery: 'orders every',
    dcaTimes: 'each ×',
    dcaCount: 'Number of DCA orders',
    dcaStep: 'Step between DCA orders, percent',
    dcaMultiplier: 'Each order times the one before',
    // «If all fill: $1,830 at ≈ 61,050.2».
    dcaAll: 'If all fill: {usd} at ≈ {price}',
    dcaLast: 'Last DCA order at {price}',
    pageOpen: 'Works while this page is open',
    // The one line before the button, then the rest.
    margin: 'Margin',
    liq: 'Liq.',
    fee: 'Fee',
    details: 'Details',
    hide: 'Hide',
    mostLoss: 'Most you can lose',
    mostLossAccount: 'the account (cross)',
    // The big button: «Long BTC · $100 (position $1,000)» — the person's own money and the position it opens (`goMoney`).
    go: '{side, select, long {Long} short {Short} other {Reduce}} {coin} · {usd}',
    goKind: '{kind, select, scale {Scale} twap {TWAP} stop {Stop} other {Chase}} {side, select, long {long} short {short} other {reduce}} {coin} · {usd}',
    goMoney: '{money} (position {position})',
    // Under Hyperliquid's least order: how much of the person's own money opens one at the leverage.
    minimum: 'The least position on Hyperliquid is {min}: at {lev}×, put in at least {money}',
    playMoney: 'New here? Try it with $10,000 of play money',
    // The one row that opens the order type and the switches; what is on is said beside it, the hint while nothing is.
    options: 'More options',
    optionsHint: 'Limit, TP/SL, DCA',
    on: { tp: 'TP', sl: 'SL', breakeven: 'Breakeven', trailing: 'Trailing', dca: 'DCA', reduceOnly: 'Reduce only' },
    // Beside Margin · Liq. · Fee while DCA orders are on: those figures are the whole trade's, every DCA order filled.
    withDca: 'with DCA',
    // A price picked on the book or the chart while the ticket carries what only its own button sends.
    oneClick: 'Targets, breakeven, trailing and DCA go from the ticket’s button: the price is in the ticket',
    // A market whose spot trades on its own page: one quiet line to it.
    spot: 'Spot {pair}',
    problem: {
      TP_SIDE: 'Each target must stand above your entry for a long, below it for a short',
      TP_ORDER: 'Put targets from nearest to furthest',
      TRAIL: 'A trailing stop needs a distance above 0% and at most 50%',
      BREAKEVEN: 'Type the profit that moves the stop',
      DCA_RANGE: 'DCA: 2 to 10 orders, a step up to 20%, each ×1 to ×3',
      DCA_MINIMUM: 'Each DCA order must be $10 or more: a larger amount or fewer orders',
      TP_EMPTY: 'Type the take profit price, or turn Take profit off',
      SL_EMPTY: 'Type the stop loss price, or turn Stop loss off',
      BREAKEVEN_SL: 'Breakeven moves your stop: turn on Stop loss',
      DCA_STOP: 'With DCA orders the stop must stand past the last one, beyond {price}',
      DCA_ALONE: 'With DCA orders: one take profit and a stop. Several targets, breakeven and trailing go on an order without DCA',
      DCA_MARGIN: 'Not enough free margin for the entry and every DCA order: a smaller amount or fewer orders',
    },
    // After the order: what the switches did, in a line.
    after: {
      waiting: 'Your order rests. Once it fills, this page sets the rest of your switches on {coin} while it is open.',
      targets: 'Take profit in {n} targets set on {coin}',
      trailing: 'Trailing stop of {pct} set on {coin}',
      breakevenWatch: 'Watching {coin}: the stop moves to your entry at +{pct}',
      breakeven: 'Stop on {coin} moved to your entry',
      dca: '{n} DCA orders placed on {coin}',
      failed: 'Could not set it on {coin}: {why}',
      covered: 'Your order on {coin} was taken off after a part filled: its stop and take profit are set again on that part',
      dcaOff: 'The DCA orders of your trade on {coin} are taken off',
      unread: 'Could not read your order’s fill on {coin}: nothing more is set on it',
    },
  },
  /** The live grid, as the page tells it. */
  gridSaid: {
    stopped: 'Grid on {coin} stopped{why, select, BELOW {: the price left the range below} ABOVE {: the price left the range above} LOSS {: it reached the loss you set} MARGIN {: free margin fell under the floor} ELSEWHERE {: its orders were cancelled outside it} OUTSIDE {: the position changed outside it} GUARD {: the position was closed outside it} LIQUIDATED {: the position was liquidated} GUARD_OFF {: the Guard was turned off} BUDGET {: Hyperliquid’s request budget is near its reserve} PANIC {: Panic} REFUSED {: an order was refused} other {}}. Its orders are cancelled.',
    started: 'Grid on {coin}: its orders are going to Hyperliquid.',
  },
};

export default trade;
