/**
 * Words of the second wave of bots: English, the source. Earnings Guard only makes a position on a stock's
 * HIP-3 perp smaller or safer before its company reports, by a date from RXN's calendar with its source — without one it
 * does nothing. Two legs hold a long and a short of the same dollars, open and close together; a second leg not filled
 * unwinds the first. Never a «profit»: the result is said whole, a test on history is «a simulation, not results».
 * Market symbols («NVDA»), prices and sizes are data; `{loss}`, `{held}`, `{usd}` are dollars already written («$20.00»);
 * `{rate}`, `{share}`, `{stop}`, `{move}` are percents already written; `{date}`, `{from}`, `{until}`, `{to}` are dates.
 */
const botsNext = {
  /** The ticket's «Algo» choice. */
  earnings: 'Earnings Guard',
  legs: 'Two legs',
  /** Why it does not start, by a code of the panel, the bot or the limits. */
  why: '{code, select, MARKET {Demo runs this bot on its own markets: Earnings Guard on a stock’s perp of trade[XYZ], two legs on Hyperliquid’s own perps.} REPLAY {Bots run on the live demo account: go back to live first.} NO_BOOK {Reading the market…} SETTLING {One moment: the account is catching up.} RUNNING {A bot or a grid already holds one of these markets.} NOT_FLAT {Both markets must hold nothing of yours.} NO_PRICE {No live price for this market yet.} NO_DATE {RXN’s calendar has no report date for this stock: the guard would do nothing, so it does not start.} AMOUNT {At least {min} a leg, and a position of at least {min}.} ACTION {Pick what it does before the report.} CAP {Down to 1×, 2× or 3×.} STOP_SHARE {A stop from 0.5 % to 10 % away.} LEAD {Pick when it acts.} SAME {Pick a second market.} FUNDING_ASSET {Funding needs the same coin on two exchanges.} LEVERAGE {At most 2× a leg.} SLIPPAGE {The second leg’s cap is 0.02 % to 0.5 %.} SPREAD_STOP {The spread stop is 0.2 % to 20 %.} HORIZON {The horizon is 1 to 720 hours.} RISK {The worst case is above the loss limit: raise the limit or put in less.} NOTIONAL {It could hold more than 20 × the loss limit.} KEY_LOSS {All bots together could lose more than the account holds.} MARKET_TAKEN {Another bot holds one of these markets.} MONEY {Dollars above zero, at most two decimals.} TIME {The limits last 30 days at most.} other {The limits refuse it.}}',
  /** The limits a live run would sign. */
  mandate: 'Limits',
  mandateNote: 'What a live run would sign in your wallet, checked by the engine before every order. In Demo nothing is signed.',
  // «At most $11.00 spent on its own closes. It only closes — never opens or adds. NVDA. Until 18 Nov.»
  guardLimits: 'At most {loss} spent on its own closes. It only closes — never opens or adds. {coin}. Until {until}.',
  // «At most $40.00 lost — more in a gap or outage. $200.00 held, 1× a leg. BTC and ETH. Until 12 Nov.»
  legsLimits: 'At most {loss} lost — more in a gap or outage. {held} held, {leverage}× a leg. {a} and {b}. Until {until}.',
  /** Earnings Guard's form. */
  guardLead: 'Earnings Guard: before a company reports, it only makes your position on that stock smaller or safer.',
  guardAbout: 'How Earnings Guard works',
  guardAboutText:
    'It reads the report’s date from RXN’s calendar, with its source. In the hours you pick before the report’s risk starts, it does one thing: cuts the position down to the leverage you set, closes it, or puts a stop nearer than the one it has. It never opens, adds or turns a position. Without a fresh date it does nothing. After the report’s risk has started it does nothing either: a cut after the news locks the loss in.',
  action: 'Before the report',
  actionValue: '{action, select, reduce {Cut} close {Close} other {Stop}}',
  cap: 'Down to',
  stopShare: 'Stop away',
  lead: 'Acts',
  leadValue: '{hours, select, 24 {24 h before} 6 {6 h before} other {2 h before}}',
  rehearsal: 'Demo position',
  rehearsalNote: 'Demo has no stock markets of its own, so the guard looks after a practice position, opened at the live price. It is not on your Demo account.',
  side: 'Side',
  sideValue: '{side, select, long {Long} other {Short}}',
  size: 'Size',
  leverage: 'Leverage',
  maxLoss: 'Loss limit',
  report: 'Report',
  // «NVDA · 17 Nov, 21:00».
  reportValue: '{symbol} · {date}',
  source: 'Source',
  sourceValue: 'Nasdaq’s calendar, read {date}',
  acts: 'Acts',
  windowValue: 'from {from} to {until}',
  dateWhy: '{why, select, NO_DATE {No date in RXN’s calendar: it does nothing.} NO_SOURCE {The date has no source: it does nothing.} STALE {The calendar was read over 30 days ago: it does nothing until it is read again.} other {The report’s risk has begun: it does nothing for this one.}}',
  does: 'It will',
  doesReduce: 'close ≈ {size} {coin}, down to {cap}×',
  doesClose: 'close all {size} {coin}',
  doesStop: 'put a stop at {price}',
  within: 'nothing: at {cap}× or under already',
  worst: 'Worst case',
  worstValue: '{loss}: the fee and slippage of closing it all',
  fees: 'Fees',
  feesValue: '{rate} a close: Hyperliquid’s on this market and RXN’s',
  gapNote: 'A stop and the Guard don’t protect against a gap: after a report the price can open far past them.',
  guardLive: 'Not live yet. Live, it will run only in the RXN desktop app, on the stock markets bots may trade (trade[XYZ]). Its key will only close: it will never open and never move money.',
  /** Before the start: the one line in sight; the limits and the rest behind «Details». */
  guardLine: 'Demo · no real money · before a report it only cuts, closes or adds a stop.',
  start: '{bot, select, earnings {Start Earnings Guard in Demo} other {Start two legs in Demo}}',
  test: 'Test on the last 30 days',
  testing: 'Testing…',
  testFailed: 'Hyperliquid’s history did not come: try again.',
  testHead: 'Simulation, not results · {from}–{to}',
  testNights: 'Nights',
  testHeldWorst: 'Held through, worst night',
  testGuardedWorst: 'With the guard, worst night',
  testHeldTotal: 'Held through, all nights',
  testGuardedTotal: 'With the guard, all nights',
  testCost: 'Its closes cost',
  testNote: 'No past report dates are kept: each US close of the last 30 days stands in for one. A report’s own jump is often larger. Fees and slippage paid.',
  /** Earnings Guard that runs, or ran. */
  // «NVDA · Earnings Guard · down to 2×».
  guardHead: '{coin} · Earnings Guard · {action, select, reduce {down to {cap}×} close {close} other {stop {share} away}}',
  status: 'Now',
  statusValue: '{status, select, waiting {waiting for the report} acting {acting} done {done for this report} passed {did nothing: its time passed} other {the position is gone}}',
  // «Long 1.02 NVDA from 196.20 · now 197.10».
  positionValue: '{side, select, long {Long} other {Short}} {size} {coin} from {entry} · now {mark}',
  stopAt: 'Its stop',
  ended: '{why, select, DONE {Done: it did what it was set to before the report.} PASSED {Over: its time passed with nothing to do.} GONE {Over: the position was gone.} HAND {Stopped by you.} EXPIRED {Its limits ran out.} MANDATE {Stopped at its loss limit.} HORIZON {Its horizon ended: both legs closed.} SPREAD {The spread reached its stop: both legs closed.} MARGIN {A leg’s margin ran low: both legs closed.} EVENT {A report or a closure was ahead: both legs closed.} FUNDING {The funding turned: both legs closed.} UNWOUND {The second leg did not fill twice: both unwound, the bot is over.} CLOSED {A leg was closed outside it: both closed.} LIQUIDATED {A leg was liquidated: both closed.} other {Stopped: an order was refused.}}',
  stop: '{bot, select, earnings {Stop Earnings Guard} other {Stop two legs}}',
  dismiss: 'Dismiss',
  /** Two legs' form. */
  legsLead: 'Two legs: a long on one market and a short on another, the same dollars, opened and closed together.',
  legsAbout: 'How two legs work',
  legsAboutText:
    'The thinner leg goes first, post-only. Once it fills, the other goes at the market, at most your cap past the price. If the second leg does not fill, the first is closed at once: you never hold one leg alone. Both close together at your spread stop, when a leg’s margin runs low, before a report or at the horizon. It makes what the spread makes, less fees and funding.',
  other: 'Second leg',
  sideA: 'Pair',
  // «Long BTC · short ETH».
  pairValue: '{side, select, long {Long {a} · short {b}} other {Short {a} · long {b}}}',
  each: 'Each leg',
  first: 'First, post-only',
  spreadStop: 'Spread stop',
  slip: 'Second leg’s cap',
  hours: 'Horizon',
  hoursUnit: 'h',
  // «Long BTC · short ETH · $100.00 each».
  legsValue: '{side, select, long {Long {a} · short {b}} other {Short {a} · long {b}}} · {usd} each',
  trip: 'In and out, both legs',
  held: 'Holds',
  worstLegs: '{loss}: the spread to {stop}, a gap of one leg, every fee',
  legsRule: 'Both legs go in one action when they share an exchange and a fee; otherwise they go as two orders.',
  legsPractice: 'Demo opens a pair on Hyperliquid’s own markets. Funding between two exchanges is in the test on history only. Demo does not read how deep the order book is.',
  legsLive: 'Not live yet. Live, it will run only in the RXN desktop app. Each exchange keeps its own margin, and the bot’s key moves no money: you top it up yourself.',
  legsLine: 'Demo · no real money · both legs open and close together.',
  legsTestHead: 'Simulation, not results · {from}–{to}',
  testUnits: 'Pairs opened · unwound',
  legsTestNote: 'Hourly candles: the second leg fills at the hour’s close or not at all, and then both unwind. Funding, fees and slippage paid; the book’s depth not known.',
  /** Two legs that run, or ran. */
  // «BTC / ETH · two legs · long BTC · stop 3.0%».
  legsHead: '{a} / {b} · two legs · {side, select, long {long {a}} other {short {a}}} · stop {stop}',
  phaseValue: '{phase, select, idle {waiting to open} first {first leg resting} second {second leg on its way} open {open} unwinding {unwinding: the second leg did not fill} closing {closing both legs} other {done}}',
  // «Long 0.001 from 100,000».
  legValue: '{side, select, long {Long} other {Short}} {size} from {entry}',
  spread: 'Spread since entry',
  spreadValue: '{move} · stop at −{stop}',
  units: 'Pairs · unwound',
  /** The journal: one line a decision. */
  line: '{what, select, start {Started} idle {Nothing to do: {why}} wait {Waiting} within {Nothing to cut: within its limit} passed {Its time passed: nothing done} guard_stop {Stop put at {price}} fill {{coin}: filled {side} {size} at {price}} place {{coin}: {side} {size} resting at {price}} enter {{coin}: {side} {size} at the market} exit {{coin}: closing} cancel {Rest cancelled} unwind {Second leg not filled: unwinding} close {Closing both: {why}} mandate {The limits refused: {why}} resume {A new day: running again} rejected {{coin}: an order was refused} stopped {Stopped: {why}} other {—}}',
};

export default botsNext;
