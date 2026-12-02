/**
 * Words of the autopilot on the person's computer: English, the source. rxn.gg/autopilot — the five steps that
 * start a bot under a mandate the person signs, the bots running, their journal, «Stop all». Never a «profit»: a result is
 * after every fee and funding, a test on history is «a simulation, not results», and the loss limit says that a gap or an
 * outage can lose more. RXN's fee is named: it is earned on every fill, win or lose.
 * `{loss}`, `{held}`, `{used}`, `{limit}`, `{net}`, `{fees}`, `{funding}` are dollars already written («$50.00»);
 * `{coin}` is a market's symbol; `{until}` a date already written; `{n}`, `{days}`, the counts — numbers; `{have}` and
 * `{need}` — what a market holds and what the bots' list asks, dollars already written short («$1.2M»).
 */
const pilot = {
  metaTitle: 'Autopilot — your bots on your computer | RXN',
  metaDescription: 'Run DCA and Trend on your Hyperliquid account from your computer, within a loss limit you sign. One button stops them all.',
  title: 'Autopilot',
  sub: 'Your bots trade your account from your computer, within the limits you sign. One button stops them all.',
  /** Who drives the bots. */
  hereDesktop: 'This RXN app runs your bots while your computer is on.',
  hereTab: "This tab runs your DCA and Trend bots while RXN stays open; every stop stays on Hyperliquid.",
  elsewhere: 'Another tab or window runs your bots. Stop works from here.',
  noWallet: 'Connect your wallet and turn trading on to start a bot.',
  /** The red button. */
  stopAll: 'Stop all',
  stopAllNote: 'Stops every bot now and cancels its orders on Hyperliquid. Stops on open positions stay until you close them.',
  stopAllClose: 'Stop all and close bot positions',
  stopping: 'Stopping…',
  stopDone: 'Stopped. {cancelled, plural, =0 {} one {# order cancelled. } other {# orders cancelled. }}{closed, plural, =0 {} one {# position closed. } other {# positions closed. }}{kept, plural, =0 {No bot orders or stops are left on Hyperliquid.} one {# stop stays on Hyperliquid with its position.} other {# stops stay on Hyperliquid with their positions.}}',
  // «Stop all» without the close, with copies' closes left resting on the book: {books} — how many.
  stopDoneBook: 'Stopped. {cancelled, plural, =0 {} one {# order cancelled. } other {# orders cancelled. }}{closed, plural, =0 {} one {# position closed. } other {# positions closed. }}{books, plural, one {A copy’s close stays on the book: a reduce-only limit, its way out, until it fills.} other {# closes of copies stay on the book: reduce-only limits, their way out, until they fill.}}{kept, plural, =0 {} one { # stop stays on Hyperliquid with its position.} other { # stops stay on Hyperliquid with their positions.}}',
  // A red plate under it, when «…and close» left a position open: the markets («Still open: ETH, BTC»), Hyperliquid's own reason in a line, and two buttons — again, and to the terminal.
  stopUnclosed: 'Still open: {coins}',
  stopUnclosedWhy: '{why, select, ORACLE {Hyperliquid refused the close: the price is too far from its oracle.} ON_BOOK {Hyperliquid refused the close at the market (the price is too far from its oracle), so a reduce-only limit waits on the book until it fills.} BAND {Hyperliquid refused the close at the market (the price is too far from its oracle), and no limit was left on the book: its best price there is more than 1 % from the mark. Try again when the book comes back near the mark.} BOOK_UNREAD {Hyperliquid refused the close at the market (the price is too far from its oracle), and the book or the mark was not read, so no limit was left on the book.} BOOK_STUCK {Hyperliquid refused the close at the market (the price is too far from its oracle), and the limit left on the book before could not be taken off, so no new one went beside it.} BOOK {The close did not fill in the order book.} UNREAD {The market was not read, so no close was sent.} other {The close did not go through.}}',
  stopRetry: 'Try again',
  stopUnclosedOpen: 'Open {coin} in the terminal',
  stopFailed: 'Hyperliquid did not answer every cancel. Press Stop all again.',
  otherDevices: 'Bots running on another computer?',
  replaceKey: 'Replace the RXN key',
  replaceKeyNote: 'Your wallet approves a new RXN key. The old one stops signing on every device, and the bots there end. Their stops stay on Hyperliquid.',
  keyDone: 'The RXN key is replaced: bots on your other devices stop.',
  keyFailed: 'The key was not replaced. Try again in your wallet.',
  earlier: 'earlier',
  /** The runs. */
  runs: 'Your bots',
  empty: 'No bots yet. Test one in Demo first, then start it here.',
  emptyPractice: 'Try Grid in Demo',
  state: '{state, select, running {Running} paused {Paused to the next UTC day} stopping {Closing} other {Stopped}}',
  net: 'Result after fees and funding',
  lossUsed: 'Loss limit used',
  lossUsedValue: '{used} of {limit}',
  // Under the meter, two small figures: the deepest fall of what the run realised, and its way from the price now to its stop.
  statLost: 'Deepest loss',
  statRisk: 'At risk to the stop',
  journal: 'Journal',
  // One press deeper in the journal: every line as the executor recorded it, with its codes.
  journalRaw: 'As recorded · {n}',
  journalWhole: 'Each line is chained to the one before it.',
  journalBroken: 'The journal’s chain is broken on this device.',
  stop: 'Stop',
  dismiss: 'Remove',
  ended: '{why, select, DONE {Finished its buys. The position stays with its stop.} STOP_LINE {Reached its stop line.} MANDATE {Reached its mandate’s limit.} EXPIRED {Its mandate ended.} HAND {You stopped it.} STOP_ALL {Stopped by «Stop all».} OUTSIDE {Its market changed outside the bot.} ELSEWHERE {Its order was cancelled outside this window.} CLOSED {Its position was closed outside the bot.} REFUSED {The engine refused an order it should never ask for.} SWITCH {The autopilot is off.} PANIC {Panic.} KEY {Its RXN key was replaced.} GUARD {A fill was left without its stop and none could be placed: the position was closed.} other {Stopped.}}',
  // A chip on the card of a stopped bot whose position is still on Hyperliquid. `{size}` — coins already written («0.0061»).
  stillOpen: 'Position open · {side, select, long {Long} other {Short}} {size} {coin}',
  /** The five steps. */
  launch: 'Start a bot',
  step: '{step, select, bot {Bot} params {Parameters} test {Test} mandate {Mandate} other {Sign}}',
  next: 'Next',
  back: 'Back',
  dcaAbout: 'Buys a set amount on a schedule. Long only, 1×.',
  trendAbout: 'Opens on a breakout or a cross, its stop on the exchange.',
  hostDesktop: 'Runs in the RXN desktop app',
  // Where real money does not run — a browser tab: the signature and «Go live» are the desktop app's. The bot choice keeps «Runs in the RXN desktop app».
  liveDesktop: 'Go live in the RXN desktop app',
  market: 'Market',
  // The picker offers only the markets whose day passes the bots' list; and why a market is off it, by the engine's code.
  marketsListed: '{n, plural, =0 {No market is big enough for bots right now.} one {Only # market is big enough for bots right now.} other {The list shows the # markets big enough for bots.}}',
  offList: '{code, select, OPEN_INTEREST {{coin} is too small for bots: {have} in open positions, they need {need}.} VOLUME {{coin} trades too little for bots: {have} in 24 hours, they need {need}.} DEPTH {The {coin} order book is too thin for bots: {have} near the price, they need {need}.} DEX {Bots don’t trade this venue’s markets yet. Pick one of Hyperliquid’s own.} DEPLOYER {This venue changed hands, so bots stay off it for now.} STAKE {This venue’s stake on Hyperliquid is below what bots ask for.} AGE {This venue is too new for bots.} ORACLE {This market’s price is too far from the same asset on other venues right now. Try again later.} UNREAD {Still reading this market. Try again in a moment.} other {Bots can’t trade this market. Pick another one.}}',
  testRun: 'Test on the last 30 days',
  testAgain: 'The parameters changed: test them again.',
  mandateWords: 'At most {loss} lost — more in a gap or outage. {held} held at most, {leverage}×, {coin}, until {until}.',
  // The mandate step: the limits as rows, one warning, and the rest behind «How it works».
  limitsHead: 'Your limits',
  limitDay: 'Pauses for the day after losing',
  limitUntil: 'Valid until',
  limitGap: 'A gap or an outage can lose more than the loss limit.',
  more: 'How it works',
  dayLoss: 'A day’s loss of {loss} pauses it to the next UTC day.',
  actionDays: 'Hyperliquid’s request budget lasts about {days} days at its pace.',
  closedPage: 'Orders stay on Hyperliquid while RXN is closed. Your stops stay too. The bot doesn’t move them until RXN opens again.',
  safety: 'A malicious browser extension or a compromised site could trade this account within Hyperliquid’s limits. Keep the loss limit small.',
  read: 'I have read these limits',
  sign: 'Sign and start',
  signing: 'Sign in your wallet…',
  started: 'Started. Its card and journal are above.',
  refused: '{code, select, DECLINED {You declined the signature.} ACCOUNT {The wallet signs as another account.} WALLET {The wallet did not answer.} HOST {DCA and Trend run in the RXN desktop app.} EXECUTOR {Another tab or window runs your bots: start it there.} PERSON {You hold a position or an order on this market: a bot’s market is its own.} KEY {Turn trading on first: the RXN key signs the bot’s orders.} other {The engine refused it: {code}.}}',
  /** The journal for a reader: what the executor's own lines read as (`lib/pilot/journal-words.ts`); the rest are the bots' own (`bots.lines`). `{result}`, `{fees}` — dollars already written. */
  lines: {
    leverage: 'Leverage set to {leverage}×, isolated',
    closed: 'Trade closed: {result}',
    closing: 'Closing the position',
    closeGuard: 'Closing the position: its stop could not be placed',
    guard: 'Stop added for a fill left without one',
    guardFailed: 'Hyperliquid did not take the stop',
    stopsOff: 'Stops removed: nothing left to guard',
    stopKept: 'Stop left where it stands',
    offList: 'Market off the bots’ list for now: nothing opened',
    refused: 'An order was held back',
    hold: 'On hold for {minutes} min',
    skipSize: 'Skipped: too small for an order',
    venue: 'Hyperliquid refused an order',
    settled: 'Result counted: {result}, fees {fees}',
  },
};

export default pilot;
