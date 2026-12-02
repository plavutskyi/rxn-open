/**
 * Words of practice: English, the source. Practice is paper trading on Hyperliquid's live prices with its rules
 * and no money: the account, the ticket, the chart's replay of yesterday — the header's Live / Demo switch has its own
 * words (`demo.ts`). Market symbols («BTC») and prices are data. `{amount}`, `{equity}`, `{pnl}` are dollars, already
 * written («$10,240.12», «+$31.05»).
 */
const practice = {
  /** The phone's strip, the way in under a waiting ticket, another tab. */
  pill: {
    word: 'Demo',
    replay: 'Replay',
    elsewhereLine: 'Demo is open in another tab of this browser.',
    here: 'Demo here',
    stripLabel: '{open, select, yes {Demo account: {equity}, open P/L {pnl}. No real money. Open} other {Demo account: {equity}. No real money. Open}}',
    noMoney: 'no real money',
    // The way in, under a ticket that waits for trading.
    with: 'Demo with {amount}',
  },
  /** The practice sign, beside the account. */
  sign: {
    money: 'Demo · no real money',
    replay: 'Demo · Replay',
  },
  /** The account: its head, its tabs and its rows. */
  account: {
    // A tab with how many it holds: «Positions 2»; none — the word alone.
    positions: '{n, plural, =0 {Positions} other {Positions #}}',
    orders: '{n, plural, =0 {Orders} other {Orders #}}',
    history: 'History',
    league: 'League',
    label: 'Demo account',
    replayAccount: 'Replay account',
    openPnl: 'Open P/L',
    sinceStart: 'Since start',
    available: 'Available',
    margin: 'Margin',
    feesPaid: 'Fees paid',
    backToLive: 'Back to live',
    replayYesterday: 'Replay yesterday',
    reset: 'Reset',
    // Asked once in place; `{amount}` is the start: «$10,000».
    resetAsk: 'Start over with {amount}?',
    keep: 'Keep',
    liveWaits: '{n, plural, one {Your live demo account keeps # position as it was.} other {Your live demo account keeps # positions as they were.}}',
  },
  /** A position's row. `<b>` marks the figure. */
  position: {
    openChart: 'Open the {coin} chart',
    long: 'Long',
    short: 'Short',
    afterFeesTitle: 'If closed at the mark now: less the fee paid to open and the fee to close, at the taker’s rate. Funding not counted.',
    afterFees: '{amount} after fees',
    size: 'Size <b>{size}</b>',
    entry: 'Entry <b>{price}</b>',
    liq: 'Liq <b>{price}</b>',
    tpsl: 'TP / SL <b>{tp}</b> / <b>{sl}</b>',
    tp: 'TP',
    sl: 'SL',
    set: 'Set',
    cancel: 'Cancel',
    close: 'Close',
    closeHalf: 'Close ½',
    tpslButton: 'TP / SL',
    share: 'Share the Demo {coin} position',
    empty: 'No demo positions. Open one from the ticket or the chart.',
  },
  /** The position's Guard: it closes the position a little before its liquidation. */
  guard: {
    off: 'Guard <b>off</b>',
    at: 'Guard <b>{price}</b>',
    turnOnLabel: 'Turn the Guard on for {coin}',
    turnOffLabel: 'Turn the Guard off for {coin}',
    turnOn: 'Turn on',
    turnOff: 'Turn off',
    about: 'About the Guard',
    line: 'The Guard closes the position at the market a little before its liquidation price — 80% of the way from the entry to it — as it does with real money. On by default.',
    // The Guard's line on the chart.
    level: 'Guard',
  },
  /** Resting orders. */
  orders: {
    empty: 'No demo orders.',
    buy: 'Buy',
    sell: 'Sell',
    // `{role}` is the order's kind (Limit, Stop…), or «order» when it has none.
    cancel: 'Cancel {role} {coin}',
    order: 'order',
    trigger: 'Trigger <b>{price}</b>',
    price: 'Price <b>{price}</b>',
    placing: 'Placing…',
  },
  /** An order's kind, as a row says it. */
  role: {
    limit: 'Limit',
    stop: 'Stop',
    take_profit: 'Take profit',
    stop_loss: 'Stop loss',
  },
  /** The journal. */
  history: {
    empty: 'Your demo trades appear here.',
    trade: 'Trade',
    result: 'Result after fees',
    columns: 'Time · price · size · fee',
    resultLabel: 'Result after fees {result}',
    none: 'none',
    share: 'Share the Demo {coin} trade',
    at: 'at <b>{price}</b>',
    fee: 'Fee <b>{amount}</b>',
    what: {
      market: 'Market',
      limit: 'Limit',
      stop: 'Stop',
      stop_limit: 'Stop limit',
      take_profit: 'Take profit',
      stop_loss: 'Stop loss',
      close: 'Close',
      liquidation: 'Liquidation',
      funding: 'Funding',
      rejected: 'Rejected',
    },
  },
  /** The league — the person's own figures as a week of it will count them. No rivals, no prizes. */
  league: {
    title: 'Demo league',
    about: 'About the league',
    // `{start}` is «$10,000».
    rules: 'Weekly, by quality, not volume: return, the deepest drawdown and Sortino, at least {trades} trades, leverage up to {leverage}×, everyone from {start}. Your figures below are counted from your demo journal in this browser.',
    return: 'Return',
    drawdown: 'Drawdown',
    sortino: 'Sortino',
    trades: 'Trades',
    topLeverage: 'Top leverage',
    counts: 'Counts',
    yes: 'Yes',
    notYet: 'Not yet',
    // With leagues on: the real Practice league in place of the figures above, and its page.
    realTitle: 'Weekly league',
    realLine: 'Weekly groups of 30, ranked by return over drawdown. Volume and the number of trades never count. It counts the Demo trades you make here.',
    realGo: 'Open the league',
  },
  /** The practice ticket. */
  ticket: {
    // The amount three ways, as the live ticket's (`trade.ts` ticket.amount): the margin, a size in coins, the loss at the SL.
    amountIn: 'Amount in',
    unit: { margin: 'Margin', coins: 'Size', risk: 'Risk' },
    size: 'Size',
    canLose: 'Can lose',
    lossAtStop: 'Loss at the stop',
    reduceOnly: 'Reduce-only',
    // Demo's paper account reduces at the market only: a limit or a stop opens or adds.
    reduceAtMarket: 'In Demo, Reduce-only goes at the market',
    // The Guard's row before a position is held: it guards the next one.
    guardNext: 'with your next position',
    reading: 'Reading the market…',
    orderType: 'Order type',
    market: 'Market',
    limit: 'Limit',
    stop: 'Stop',
    marginMode: 'Margin mode',
    isolated: 'Isolated',
    cross: 'Cross',
    // The position's own terms: «5× Cross».
    held: '{leverage}× {mode, select, cross {Cross} other {Isolated}}',
    adds: 'adds to your position',
    flips: 'closes your position, then opens the other way',
    reduces: 'reduces your position',
    price: 'Price',
    mid: 'Mid',
    trigger: 'Trigger',
    // A stop's trigger price: the mark, or a replay's last price.
    mark: 'mark',
    last: 'last',
    atLimit: 'At a limit',
    limitField: 'Limit',
    margin: 'Margin',
    max: 'Max',
    free: 'Free {amount}',
    tpsl: 'TP / SL',
    tp: 'TP',
    sl: 'SL',
    flip: 'Turns your {from, select, short {short} other {long}} into a {to, select, long {long} other {short}} of {size} {coin}.',
    enterTrigger: 'Enter a trigger.',
    consent: 'I understand: at {leverage}× liquidation {known, select, yes {at {price}, } other {}}a {move} move',
    catching: 'Catching up…',
    pressPlay: 'Press play first',
    moment: 'One moment…',
    enterAmount: 'Enter amount',
    act: '{side, select, long {Long} other {Short}} {coin}{kind, select, limit { · Limit} stop { · Stop} other {}}',
    // {act} is the button's own words, «Long BTC · Limit»: the second press sends.
    confirm: 'Confirm · {act}',
    closed: 'Demo on {coin} opens soon. Live prices, the chart and the book stay here.',
    closedWhy: 'Why Demo on {coin} waits',
    closedLine: 'This market’s fees are set by the company that lists it on Hyperliquid, not by Hyperliquid’s own table. Demo counts Hyperliquid’s fees, so it waits until it can count these exactly.',
    problems: {
      NO_AMOUNT: 'Enter an amount.',
      NO_PRICE: 'Enter a price.',
      // `{min}` is the least order: «$10».
      BELOW_MINIMUM: 'At least {min} an order, as on Hyperliquid.',
      NOT_ENOUGH: 'Not enough in the demo account.',
      BAD_TPSL: 'TP above and SL below the entry for a long; the other way for a short.',
      RISK_NEEDS_STOP: 'Set a stop-loss to size by risk.',
      NO_POSITION: 'No position to reduce.',
      SAME_SIDE: 'Reduce-only works against your position.',
    },
  },
  /** The two lines before the button, and the order's details behind «i». */
  honest: {
    // The line before the button: «0.0065 BTC ($499) · Liq 38,953 · Cost $0.32». «\u00a0» is a space no line breaks at.
    liq: 'Liq\u00a0{price}',
    liqNone: 'none\u00a0yet',
    cost: 'Cost\u00a0{amount}',
    lineLose: 'Lose\u00a0{amount}\u00a0at\u00a0SL',
    loseAtSl: 'Lose {amount} at SL',
    atRiskAccount: 'At risk: the account',
    atRisk: 'At risk {amount}',
    // Basis points: «4.7 bps».
    bps: '{n} bps',
    allIn: 'All-in ≈ {bps} · {amount}',
    details: 'Order details',
    size: 'Size',
    value: 'Value',
    margin: 'Margin',
    liquidation: 'Liquidation',
    // `{distance}` is a percent: «12.4%».
    away: '{price} · {distance} away',
    // The bill as the live ticket lays it out: the same words as its details (`trade.ts` ticket.details).
    avgFill: 'Avg fill',
    slippage: 'Slippage',
    hyperliquidFee: 'Hyperliquid fee',
    rxnFee: 'RXN fee',
    rests: 'rests on the book',
    risk: 'Risk',
    atTp: 'At take-profit',
    how: 'How it fills',
    replay: 'The replay fills on the past’s prices by Hyperliquid’s rules: the same fees, leverage, margin and liquidation; no funding is counted.',
    // `{taker}` and `{maker}` are percents without «%»: «0.045».
    live: 'Demo fills on Hyperliquid’s live prices by its rules: the same fees (taker {taker}%, maker {maker}%, RXN’s included), leverage, margin, funding and liquidation. A market order fills past the price by what the book shows for its size. Cross margin: one market at a time.',
  },
  /** The replay of yesterday over the chart. */
  replay: {
    button: 'Replay',
    buttonLabel: 'Replay yesterday',
    buttonTitle: 'Replay yesterday — from ×1 to ×60, on a demo account of its own',
    // `{moment}` is the day and time being replayed: «Sun 2 Nov, 14:05».
    line: 'Replay · {moment}',
    over: 'The day is over: pick another date or go back to live.',
    own: 'Trades here go to a replay account of their own.',
    about: 'About the replay',
    rules: 'The market as it was, a minute at a time, at the speed you choose. Demo fills on these past prices by Hyperliquid’s rules; stops wake on the last price — the record has no mark. No funding is counted. Your live demo account and its positions wait as they were.',
  },
  /** Why the chart takes no order yet. */
  chart: {
    closed: 'Demo opens on this market with its trading.',
    catching: 'Bringing your demo account up to now…',
    starting: 'Starting Demo…',
  },
  /** One line said to the person at the foot of the page. */
  said: {
    loadFailed: 'Demo did not load. Check the connection and try again.',
    cannotBack: 'Demo: the account cannot back your {coin} position as it stands.',
    liquidated: '{replay, select, yes {Replay} other {Demo}}: your {coin} position was liquidated.',
    // `{min}` is the least order: «$10».
    minimum: 'At least {min} an order, as on Hyperliquid.',
    consent: 'Above 20×, say in the ticket that you understand liquidation first.',
    crossElsewhere: 'Demo: cross margin on one market at a time — {coin} holds it.',
    unfilled: 'Demo: the market moved past 2% before your order filled. Cancelled, as on Hyperliquid.',
    dropped: 'Demo: the account could not keep {count, plural, one {an order} other {# orders}} on {coin}.',
    notBack: 'Demo: your {coin} position could not be brought back; it was closed at its last price.',
    guardClosed: 'Guard closed your {coin} {side, select, long {long} other {short}} while you were away — before liquidation.',
    guardClosing: 'Guard is closing your {coin} {side, select, long {long} other {short}} at the market — before liquidation.',
    stays: 'Your demo positions stay in Demo.',
    // Demo entered from a market it does not trade (a HIP-3 one): it opened on Bitcoin. «{from}» is that market: «NVDA».
    movedTo: 'Demo trades Hyperliquid’s own markets for now, so it opened on {coin}, not {from}.',
    // `{result}` is the replay account's result: «+$12.40».
    replayEnded: 'Replay ended: {result} on the replay’s account.',
    // A phone's ticket closes and says what went: «Long 0.01 BTC · limit placed».
    placed: '{side, select, long {Long} other {Short}} {size} {coin}{kind, select, limit { · limit placed} stop { · stop placed} other {}}',
    // A practice grid holds its market's orders.
    gridRuns: 'A grid trades {coin}: stop the grid to place or change orders there by hand.',
    gridStarted: 'Demo grid on {coin}: its orders are resting.',
    gridGuardOn: 'Guard turned on for {coin}: a grid runs with it.',
    gridStopped: '{why, select, HAND {Demo grid on {coin} stopped. Its orders are cancelled.} CLOSED {Demo grid on {coin} stopped: the position was closed outside it.} LIQUIDATED {Demo grid on {coin} stopped: the position was liquidated.} BELOW {Demo grid on {coin} stopped: the price left the range below. Its orders are cancelled; the position stays.} ABOVE {Demo grid on {coin} stopped: the price left the range above. Its orders are cancelled.} LOSS {Demo grid on {coin} stopped at the loss you set. Its orders are cancelled; the position stays.} MARGIN {Demo grid on {coin} stopped: free margin fell under the floor. Its orders are cancelled; the position stays.} other {Demo grid on {coin} stopped. Its orders are cancelled; the position stays.}}',
    // A practice DCA or trend bot holds its market's orders.
    botRuns: 'A bot trades {coin}: stop it to place orders there by hand.',
    // Practice's Chase or TWAP holds its market's orders.
    algoRuns: 'A Chase or TWAP trades {coin}: stop it to place orders there by hand.',
    botStarted: '{bot, select, dca {Demo DCA on {coin}: its first buy is resting.} other {Demo trend bot on {coin}: it waits for a signal on closed candles.}}',
    botStopped: '{bot, select, dca {Demo DCA on {coin}} other {Demo trend bot on {coin}}}: {why, select, EXPIRED {its limits ran out (30 days at most).} HAND {stopped by you. The position stays, with its stop.} DONE {its buys are done. The position stays, with its stop line.} STOP_LINE {the stop line was reached, everything is closed.} MANDATE {stopped at its loss limit. The position stays, with its stop.} CLOSED {stopped, the position was closed outside it.} LIQUIDATED {stopped, the position was liquidated.} GUARD_OFF {stopped, the Guard was turned off.} other {stopped, an order was refused.}}',
  },
};

export default practice;
