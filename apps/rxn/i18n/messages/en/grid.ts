/**
 * Words of the grid: English, the source. A grid is a set of resting orders between two prices: a long grid buys
 * at a line and sells what it bought one line up; a short grid sells and buys back one line down. Each closed pair
 * makes one step less two fees; a trend through the range leaves it holding a position at a loss. The panel says both,
 * and the result always whole: closed pairs, the open position at the mark, funding, every fee — never a «profit» alone.
 * Market symbols («BTC»), prices and sizes are data; `{amount}`, `{net}`, `{fees}`, `{value}`, `{margin}`, `{loss}`,
 * `{floor}` are dollars already written («$20.60», «+$0.04», «−$3.20»); `{rate}`, `{venue}`, `{rxn}`, `{step}` are
 * percents already written («0.025%»).
 */
const grid = {
  /** The ticket's tab. */
  tab: 'Grid',
  /** The panel's head: which grid, by the side chosen over the ticket; how it trades, the first line behind its «i». */
  sideShort: '{side, select, long {Long grid} other {Short grid}}',
  sideHint: '{side, select, long {buys below · sells above} other {sells above · buys below}}',
  aroundLabel: 'Range around the price',
  // The quick ranges: `{n}` percent either way of the price now («±2%»).
  aroundBy: '±{n}%',
  /** Three tiles under the form, one figure each: what goes into the orders, what a closed pair makes after its fees, the most it can lose out of the range. */
  inOrders: 'In orders',
  perPair: 'Per pair',
  beforeFees: 'before fees',
  worst: 'Out of range',
  // Behind «Details»: the worst holds while the grid's stops can run — while RXN is open.
  stopsOpen: 'Stops run while RXN is open',
  // One short line under the tiles, only when the position is liquidated before the grid's stop — at what price
  // (written): of the ways the price can run through the range, the one that loses the most. Its orders are behind «Details».
  liquidatedFirst: 'Liquidated at {liquidation}, before the stop',
  /** A grid that leads its range — the range moves with the price, with the same orders and loss limit. */
  // Behind «Details»: what the grid does when the price leaves the range. `{pause}` — minutes, `{perDay}` — moves.
  follow: 'Out of range',
  followValue: 'the range moves after {pause} min outside · at most {perDay} a day',
  // Behind «Details»: the stop a step past the range. «74,800 closes the position, then a new range from the loss left».
  stopLine: 'Stop',
  stopLineValue: '{price} closes the position, then a new range from the loss left',
  // «Grid stops» of a grid that leads its range: only at the loss and the margin floor. «at −$50 · free margin under $900».
  limitsValue: 'at {loss} · free margin under {floor}',
  // On the chart: the far end, where the range moves instead of stopping.
  chartMove: 'Range moves',
  // The last move in one sentence. `{time}` «14:05»; `{lower}`–`{upper}` the new range; `{left}` dollars («$30.00»); `{n}` of `{of}` orders.
  moved: '{stopped, select, yes {{cut, select, yes {At {time} the stop closed the position; the new range {lower}–{upper} holds {n} of {of} orders to fit the {left} of loss left.} other {At {time} the stop closed the position; the new range {lower}–{upper} risks only the {left} of loss left.}}} other {At {time} the price left the range {way, select, up {above} other {below}}, and the range moved to {lower}–{upper}.}}',
  // What the grid waits for now, in one sentence. `{time}` «14:20».
  waits: '{why, select, OUT {The price is {way, select, up {above} other {below}} the range: the range moves at {time} if it stays there.} AFTER {The stop closed the position: a new range at {time}.} DAY {The day’s limit of range moves is reached: the next one at {time}.} STOP {The price reached the stop: closing the position…} LOSS {The loss limit is reached: closing the position…} CLEAR {Taking the orders off to move the range…} other {}}',
  // The journal of moves behind «Details», and its rows: «14:05 · up · 2,280–2,520».
  moves: '{n, plural, =0 {No range moves yet} one {# range move} other {# range moves}}',
  moveRow: '{time} · {way, select, up {up} other {down}}{stopped, select, yes {, after the stop} other {}} · {lower}–{upper}',
  followAbout:
    'When the price leaves the range, the grid lays the range again around the new price, with the same orders and the same loss limit. Past the far end it first waits {pause} minutes, in case the price comes back. At the stop it closes the position first; a new range then risks only what is left of the loss limit, or the grid ends. At most {perDay} moves in 24 hours.',
  // Demo only, the page's line when a grid that led its range ends with its position closed. `{coin}`: «BTC».
  said: '{why, select, LOSS {Demo grid on {coin} stopped: the stop used up the loss you set. Nothing is left open.} SPENT {Demo grid on {coin} stopped: too little of the loss you set is left for a new range. Nothing is left open.} other {Demo grid on {coin} stopped: no new range fits around the price. Nothing is left open.}}',
  // The rest of the figures and the stops' fields, one tap away.
  details: 'Details',
  netSub: 'all in',
  /** On the chart before the start: where the grid stops; where its position is liquidated as the price runs through the range, after `{n}` orders. */
  chartStop: 'Grid stops',
  chartLiquidation: 'Liq. after {n, plural, one {# order} other {# orders}}',
  /** The one step that clears the way to a grid, in the start's place, and its question. `{coin}`: «BTC». */
  fix: '{what, select, position {Close {coin} position} other {Cancel {coin} orders}}',
  fixAsk: '{what, select, position {Close your {coin} position?} other {Cancel your {coin} orders?}}',
  fixAct: '{what, select, position {Close at market} other {Cancel orders}}',
  fixText: '{what, select, position {A grid starts on a flat market. This closes the whole {coin} position at the market.} other {This cancels only the {coin} orders below.}}',
  about: 'How the grid works',
  aboutText:
    'Lines between two prices, one order of the same size at each. A long grid buys at a line and sells what it bought one line up; a short grid sells at a line and buys it back one line down. Each closed pair makes one step, less two fees. If the price trends through the range, the grid ends up holding the whole position at a loss — the panel shows how much before you start. Every order is post-only and inside your range.',
  /** The form. */
  lower: 'Lower',
  upper: 'Upper',
  lines: 'Lines',
  fewer: 'Fewer lines',
  more: 'More lines',
  spacing: 'Spacing',
  arithmetic: 'Equal $',
  geometric: 'Equal %',
  perOrder: 'Per order',
  // The quick amounts under «Per order» (their group's name, read aloud). No cap of RXN's; the venue's $10 is said
  // only as the field's error, when the amount is under it (`problems.BELOW_MINIMUM`).
  perOrderQuick: 'Quick amounts per order',
  leverage: 'Leverage',
  isolated: 'Isolated',
  // The section of what stops the grid — not stop orders: the grid stops and cancels its orders, the position stays.
  stops: 'When the grid stops',
  // Not a stop-loss: at this loss the grid stops and cancels its orders; the position stays, with its Guard.
  maxLoss: 'Stop grid at loss',
  floor: 'Free margin floor',
  cap: 'Max position',
  // A placeholder: no cap of the person's own — what every line together holds.
  capAll: 'All lines',
  /** Before the button: what it holds, pays and risks. */
  orders: 'Orders',
  // «10 × 0.00027 BTC · $20.61 each».
  ordersValue: '{n} × {size} {coin} · {amount} each',
  step: 'Step',
  pair: 'Each closed pair',
  // «+$0.04 after $0.01 in fees».
  pairValue: '{net} after {fees} in fees',
  largest: 'Largest position',
  // «0.0027 BTC · $208.20 · margin $104.10».
  largestValue: '{size} {coin} · {value} · margin {margin}',
  atStop: 'If the price runs through the range',
  // «−$3.20 at 75,800, before the fee to close».
  atStopValue: '{loss} at {price}, before the fee to close',
  // Behind «Details», in place of the loss at the stop when liquidation comes first: «−$3.12: liquidated at 75,900 after 6 orders, before the stop».
  atLiquidationValue: '{loss}: liquidated at {price} after {n, plural, one {# order} other {# orders}}, before the stop',
  // Behind «Details»: where the position is liquidated as the price runs through the range. «75,900, after 6 orders».
  liquidation: 'Liquidation',
  liquidationValue: '{price}, after {n, plural, one {# order} other {# orders}}',
  never: 'none',
  stopsAt: 'Grid stops',
  // «Grid stops below 75,800 · above 78,200 · at −$52 · free margin under $900».
  stopsValue: 'below {below} · above {above} · at {loss} · free margin under {floor}',
  // Behind «Details»: the loss limit the liquidation comes before. «liquidated −$1.60 down, before the grid stops at −$3.00».
  lossFirst: 'Before the loss limit',
  lossFirstValue: 'liquidated {loss} down, before the grid stops at {limit}',
  fees: 'Fees',
  // «0.025% a fill: Hyperliquid 0.015% + RXN 0.01%, post-only».
  feesValue: '{rate} a fill: Hyperliquid {venue} + RXN {rxn}, post-only',
  /** One line before the button. */
  honest: 'Each closed pair makes one step less two fees. A trend through the range leaves a position at a loss; the panel counts it.',
  practiceNote: 'Demo · no real money. Its orders rest on your demo account and fill on live prices.',
  liveNote: 'Runs while this page is open. When it closes, the grid’s orders stay on Hyperliquid — post-only, inside your range — with the Guard on its position if it can be liquidated. Opened again, the page checks them against your account first.',
  start: '{practice, select, yes {Start demo grid} other {Start grid}}',
  // Why the grid cannot start as typed. `{min}` is «$10».
  problems: {
    RANGE: 'Set a lower price below the upper one.',
    LINES: 'From 3 to 41 lines.',
    TOO_DENSE: 'The lines are closer than the market’s tick: fewer lines or a wider range.',
    NO_AMOUNT: 'Enter an amount per order.',
    BELOW_MINIMUM: 'At least {min} per order, as on Hyperliquid.',
    CAP: 'The max position is smaller than one order.',
    NO_PRICE: 'Waiting for the price…',
    OUTSIDE: 'The price is outside the range: set a range around it.',
    FEES: 'Each pair would pay more in fees than its step makes: fewer lines or a wider range.',
    NOT_FLAT: 'A grid starts on a market with no position and no orders of yours.',
    RUNNING: 'A grid already runs on this market.',
    NO_BOOK: 'Reading the market…',
    SETTLING: 'One moment: the account is catching up.',
    REPLAY: 'A grid runs on the live demo account: go back to live first.',
    MARKET: 'Grids run on Hyperliquid’s own perps for now.',
    MAX_GRIDS: 'At most {max} grids at once.',
    BUDGET: 'Hyperliquid’s request budget is too low for this grid: fewer lines.',
    NO_KEY: 'Turn trading on first.',
    OTHER_TAB: 'Another tab of this browser runs your grids: start it there.',
    MARGIN: 'Not enough free margin for the largest position this grid can build.',
    REFUSED: 'Hyperliquid refused the grid’s leverage: try again.',
    FLOOR: 'Free margin, {free}, is under the floor of {floor}: the grid would stop at once. Lower the floor in Details, or add margin.',
    DAY_LEVERAGE: 'Your daily limit allows less leverage than this: lower the leverage to start the grid.',
    // A loss limit under the least a grid takes: «{least}» is «$1.00».
    LOSS_MIN: 'Stop the grid at a loss of {least} or more: a smaller limit would stop it at its first fees.',
  },
  /** A grid that runs, or ran. */
  running: 'Running',
  pausedChip: 'Paused',
  pausedHere: 'Paused on the Bots page: its orders are off, and what it holds keeps its stops. Resume places them again.',
  resume: 'Resume',
  stopping: 'Stopping…',
  stopped: 'Stopped',
  // «Long grid · 11 lines · 76,000–78,000 · 2× isolated».
  head: '{side, select, long {Long grid} other {Short grid}} · {lines, plural, one {# line} other {# lines}} · {lower}–{upper} · {leverage}× isolated',
  pairs: '{n, plural, =0 {Closed pairs} one {# closed pair} other {# closed pairs}}',
  // What left the account outside the grid, by what took it: the liquidation, the Guard, anything else.
  outside: '{by, select, LIQUIDATED {Lost to the liquidation} GUARD {Closed by the Guard} other {Closed outside the grid}}',
  inventory: 'Open position at mark',
  // «0.00081 BTC at 76,950».
  inventoryAt: '{size} {coin} at {mark}',
  funding: 'Funding',
  feesPaid: 'Fees paid',
  net: 'Result',
  netAbout: 'The result: closed pairs, the open position at the mark, funding and every fee, together. Not a forecast.',
  // «6 resting · 4 waiting».
  ordersNow: '{resting} resting · {waiting} waiting',
  waitingAbout: 'An order waits while the price is past its line (it cannot rest post-only there) or while the max position is reached.',
  stop: 'Stop grid',
  dismiss: 'Dismiss',
  // Why it ended.
  ended: '{why, select, HAND {Stopped by you} BELOW {Stopped: the price left the range below} ABOVE {Stopped: the price left the range above} LOSS {Stopped at the loss you set} MARGIN {Stopped: free margin fell under the floor} CLOSED {Stopped: the position was closed outside the grid} LIQUIDATED {Ended: the position was liquidated. The grid’s orders and its Guard are off} GUARD_OFF {Stopped: the Guard was turned off} REFUSED {Stopped: an order was refused} REJECTED {Stopped: an order was turned away at its price} BUDGET {Stopped: Hyperliquid’s request budget is near its reserve} ELSEWHERE {Stopped: its orders were cancelled outside the grid} OUTSIDE {Stopped: the position changed outside the grid} GUARD {Stopped: the Guard closed the position before its liquidation. The grid’s orders are off} PANIC {Stopped by Panic} KEY {Paused: trading is off on this device} SPENT {Stopped: too little of the loss limit is left for a new range} NO_RANGE {Stopped: no new range fits around the price} other {Stopped}}',
  // After a stop with something still held.
  positionStays: 'Your position stays: {size} {coin}, with its Guard if it can be liquidated. Close it from Positions.',
  // While it runs, at the result: what it is.
  atMark: 'at mark {mark}',
  /** The live grid only. */
  otherTab: 'Runs in another tab of this browser. Stop it from here, or there.',
  // The request budget: `{left}` requests Hyperliquid lets the address send now; `{reserve}` kept for the Guard and Panic.
  budget: 'Requests left: {left}, {reserve} of them kept for the Guard and Panic.',
  /**
   * rxn.gg/bots/new/grid: a new grid on one screen. `{share}`, `{amount}`, `{price}` are figures already written;
   * `{coin}` a market's symbol.
   */
  new: {
    metaTitle: 'Grid bot on Hyperliquid | RXN',
    metaDescription: 'A grid bot on one screen: ready grids read from the price’s history, the grid on the chart with its liquidation price, and how each did over its period. Try it in Demo first.',
    back: 'Bots',
    title: 'Grid bot',
    market: 'Market',
    change: 'Change',
    about: 'About: {what}',
    side: 'Direction',
    long: 'Long',
    short: 'Short',
    sideAbout: 'Long buys at each line the price falls to and sells it one line up. Short sells at each line the price rises to and buys it back one line down. Both earn while the price swings inside the range.',
    ready: 'Ready grids',
    readyAbout: 'Each range stands around the price, as wide as the price moved over its period. Each grid takes the side — Long or Short — that did better against its worst drop over that period, with every fee and the funding. Pick a side above to set it yourself. A simulation, not a promise.',
    preset: {
      week: 'Week, sideways',
      month: 'Month of swings',
      quarter: 'Wide, 3 months',
      custom: 'Your grid',
    },
    grids: '{count, plural, one {# grid} other {# grids}}',
    perGridShort: '{share} per grid',
    days: '{count, plural, one {# day} other {# days}}',
    worst: 'worst {share}',
    stopped: 'stopped',
    testing: 'Testing…',
    noTest: 'No test',
    customize: 'Customize',
    range: 'Price range',
    auto: 'Auto',
    autoAbout: 'Auto puts back the range and grids of the ready grid you picked last.',
    low: 'Low',
    high: 'High',
    gridCount: 'Grids',
    fewer: 'Fewer grids',
    more: 'More grids',
    spacing: 'Spacing',
    arithmetic: 'Arithmetic',
    geometric: 'Geometric',
    spacingAbout: 'Arithmetic: every grid the same in dollars. Geometric: every grid the same in percent.',
    amount: 'Amount',
    available: 'Available {amount}',
    shareOfFree: 'Share of what is available',
    leverage: 'Leverage',
    leverageAbout: 'Isolated: this grid can lose at most the margin it puts up. Higher leverage brings the liquidation price closer.',
    numbers: 'Before you start',
    perGrid: 'Profit per grid',
    afterFees: 'after fees',
    perGridAbout: 'What one buy and its sell one grid up make after both fees ({fee} a side), as a share of the buy: the thinnest grid and the widest.',
    thin: 'Under twice the fees per grid: widen the range or use fewer grids.',
    perOrder: 'Per order',
    inPositions: 'In positions, at most',
    inPositionsAbout: 'Margin × leverage: the largest position this grid’s orders can build.',
    atLeverage: 'at {leverage}',
    liquidation: 'Liquidation',
    liquidationAbout: 'Where the position would be liquidated if the price ran through the whole range against it, counted fill by fill. Isolated: only this grid’s margin goes.',
    noLiquidation: 'Won’t liquidate',
    minimum: 'Minimum',
    minimumAbout: 'The least amount at this leverage whose every order is at least Hyperliquid’s $10.',
    advanced: 'Advanced',
    follow: 'Move the range with the price',
    followAbout: 'When the price leaves the range on the far side and stays out for 15 minutes, the grid lays the same range around it again. Off: it stops a step past either end.',
    stopLoss: 'Stop loss',
    stopLossAbout: 'The grid closes everything at this loss. Off, it stops at its own limit: {amount}.',
    stopAt: 'Stop at a loss of',
    noStorage: 'This browser keeps nothing for this tab, so the grid cannot be handed to the terminal. Open the terminal and set it there.',
    tryDemo: 'Try in Demo',
    start: 'Start grid',
    starting: 'Starting…',
    inDemo: 'Starts on Demo’s paper money.',
    liveHow: 'With real money it runs while RXN is open on this computer.',
    // On a phone, in place of «liveHow»: a phone's terminal starts no grid with real money.
    livePhone: 'With real money, a grid starts on a computer: it runs while RXN is open there.',
    liveOff: 'Grids with real money are not in this build yet.',
    // The live grid's start window on the new grid's screen.
    live: {
      title: 'Start a grid on {coin}',
      connect: 'Connect a wallet: the grid trades on your Hyperliquid account.',
      reading: 'Reading your Hyperliquid account…',
      listed: 'This account can’t trade on RXN.',
      unfunded: 'Your Hyperliquid account has no USDC yet.',
      deposit: 'Deposit',
      enable: 'Turn trading on: one or two signatures in your wallet.',
      paused: 'Trading on RXN is paused right now. Try again in a little while.',
      mainWindow: 'Start it from RXN’s main window.',
      stops: 'Stops',
      stopsValue: 'at a loss of {loss}',
      runs: 'Runs while RXN is open on this computer. Its orders stay on Hyperliquid either way.',
      go: 'Confirm and start',
      started: 'Grid started. Placing its orders…',
      toBots: 'My bots',
      cancel: 'Cancel',
      close: 'Close',
      follows: 'moves with the price',
      buy: 'Buy',
      sell: 'Sell',
    },
    taken: 'A bot already runs on {coin}. Hyperliquid holds one position per coin: a second bot here needs its own sub-account, open from $100,000 traded, up to 10.',
    takenLink: 'Hyperliquid sub-accounts',
    problem: {
      RANGE: 'Set a low price under the high one.',
      LINES: 'Use 2 to 40 grids.',
      TOO_DENSE: 'Too many grids for this range: use fewer.',
      NO_AMOUNT: 'Enter an amount.',
      BELOW_MINIMUM: 'Each order must be at least $10: add to the amount or use fewer grids.',
      CAP: 'Add to the amount for one order.',
      NO_PRICE: 'Waiting for the price…',
      OUTSIDE: 'The price must be inside the range.',
      FEES: 'A grid pays more in fees than it makes: widen the range or use fewer grids.',
      LOSS: 'Enter a loss of $1 or more to stop at.',
      HISTORY: 'Reading the price’s history…',
    },
    refused: '{code, select, NOT_FLAT {Close your Demo position and orders on {coin} first.} RUNNING {A bot already runs on {coin} in Demo.} TIMEOUT {Demo is still getting {coin}’s prices. Try again in a moment.} ELSEWHERE {Demo is open in another tab: start it there or open Demo here.} OTHER_DEX {Demo trades Hyperliquid’s own markets: pick another market to try it.} other {Demo is still getting {coin}’s prices. Try again in a moment.}}',
    /**
     * «24/7 on RXN»: the grid on RXN's server with a key that only trades. `{days}` — 7 or 30;
     * `{markets}` — the market names already joined; `{amount}`, `{loss}` — dollars already written; `{coin}` — a market.
     */
    server: {
      where: 'Where it runs',
      whereAbout: 'In this tab: the grid runs while RXN stays open here. 24/7 on RXN: RXN’s server runs it every minute, with this page closed and your computer off.',
      tab: 'In this tab',
      server: '24/7 on RXN',
      line: 'The key «RXN 24/7» trades this account for {days} days and cannot withdraw. RXN never moves your money with it; if the key were stolen, it could lose money in trades or move it into someone else’s vault.',
      lineAbout: 'RXN’s server makes the key and keeps it sealed; your wallet approves it on Hyperliquid for the days you pick. It places and cancels orders only: Hyperliquid refuses a withdrawal or a transfer it signs. Before each signature the server checks the order against this grid: its market, its range, its size, 2× isolated, its stop. Whoever took over the server could still trade this account as far as Hyperliquid lets a key, so keep small sums here. Turn it off on the Bots page, or in Hyperliquid’s own app.',
      days: 'Key for',
      daysValue: '{days} days',
      worst: 'Worst case',
      worstAbout: 'What the grid could lose if the price ran through every line to its stop, with a reserve for a gap past it. 24/7 starts only under $100.',
      limits: 'On RXN’s server: BTC, ETH, SOL and HYPE, up to 2×, a loss of $100 at most.',
      noFollow: 'On RXN’s server the range does not move yet: the grid stops a step past either end.',
      problem: {
        MARKET: '24/7 runs on {markets} only. Pick one:',
        LEVERAGE: '24/7 trades at up to 2×.',
        LOSS: 'A 24/7 grid stops at a loss of $100 at most.',
        WORST: 'At its stop this grid could lose more than its limit of {amount}: use a smaller amount, fewer grids or a narrower range.',
        NOTIONAL: 'Too large for its loss limit: use a smaller amount.',
        ACCOUNT_BOTS: 'This account already runs 2 bots on RXN’s server.',
        TOTAL: 'RXN’s server holds as much as it may now. Try again later.',
        GRID: 'Set the grid first.',
      },
      start: 'Start 24/7',
      save: 'Save changes',
      foot: 'Runs on RXN’s server every minute, with this page closed.',
      editFoot: 'Changes this 24/7 bot. It must hold no position.',
      steps: {
        title: 'Run 24/7 on RXN',
        editTitle: 'Change the 24/7 bot',
        lead: '{coin}, {leverage}× isolated, loss limit {loss}. Each step asks your wallet once.',
        key: 'RXN makes the key',
        keyNote: 'Your wallet signs the request. Only the key’s address comes back.',
        approve: 'Approve «RXN 24/7» in your wallet',
        approveNote: 'On Hyperliquid, for {days} days. It trades, never withdraws.',
        start: 'Sign the grid and start',
        change: 'Sign the new grid',
        skip: 'Already done',
        doing: 'Confirm in your wallet…',
        approving: 'Confirm in your wallet, then Hyperliquid lists it…',
        done: 'Done',
        failed: 'Stopped here',
        go: 'Sign and start',
        goChange: 'Sign the change',
        retry: 'Try again',
        running: 'Running on RXN’s server. It goes on with this page closed.',
        toBots: 'Open Bots',
        close: 'Close',
      },
    },
    head: { range: 'Range', grids: 'Grids', perGrid: 'Per grid' },
    chart: {
      label: 'The grid on the price chart',
      buys: 'Buy orders',
      sells: 'Sell orders',
      range: 'Range',
      liquidation: 'Liquidation',
      liq: 'Liq ≈ {price} ({share})',
    },
  },
};

export default grid;
