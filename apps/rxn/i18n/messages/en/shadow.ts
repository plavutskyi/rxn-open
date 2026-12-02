/**
 * Words of shadow: English, the source. rxn.gg/autopilot — a bot started in shadow runs the same bot and limits
 * on live prices, its orders filled on paper beside the person's account, nothing signed and nothing sent to Hyperliquid;
 * after its days, «Go live» with the same mandate, signed by the person. Wherever a shadow's result shows, it says
 * «Simulation, not results». Never a «profit»: the paper result is after every fee and funding, a loss as plain as a gain.
 * `{net}` is dollars already written («$12.40»); `{code}`, `{fields}` are codes; `{held}`, `{need}`, `{days}`, `{n}`,
 * `{seconds}` — numbers; `{bot}` — `dca` or `trend`; `{course}` — how a ready shadow ran its course: `plan` (a DCA that made all its
 * buys), `mandate` (its mandate run to its end), `days`.
 */
const shadow = {
  /** The page's line under its title in a build with shadow alone: nothing trades there. */
  pageSub: 'Your bots on live prices without money: the same limits as live, orders filled on paper beside your account.',
  /** The launch's last step: shadow beside the signature. */
  choose: 'Run it in shadow first: the same bot and limits on live prices, filled on paper.',
  start: 'Start in shadow',
  startNote: 'Nothing is signed and nothing is sent to Hyperliquid. Orders fill on paper beside your account.',
  starting: 'Starting…',
  started: 'Shadow started: it runs with your bots in shadow.',
  liveClosed: 'Real money opens after the autopilot’s testnet run. Until then, run it in shadow.',
  refused: '{code, select, SWITCH {Shadow is off in this build.} WALLET {Connect your wallet: a shadow runs beside your account.} HOST {This bot runs in the RXN desktop app, in shadow too.} EXECUTOR {Another tab or window runs your shadows: start it there.} MARKET {The list of markets is not read yet. Try again in a moment.} ACCOUNT {These limits name another account than your wallet’s. Read them again for this wallet.} MARKET_TAKEN {Another shadow already runs on this market.} PAPER {The paper book did not open. Try again in a moment.} other {The engine refused it: {code}.}}',
  /** The shadows. */
  runs: 'In shadow',
  runsNote: 'What your bots would do on the live market. Orders fill on paper; nothing reaches Hyperliquid.',
  empty: 'No bot in shadow yet. Start one below; it can go live after {days} days.',
  badge: 'Simulation, not results',
  /** Beside the badge, for a shadow in a browser tab: it runs while the tab is open — closed, it opens nothing new, and its stops catch up on the minute candles when the tab is back. */
  tabNote: 'Runs while this tab is open',
  net: 'Paper result after fees and funding',
  progress: 'Days in shadow',
  days: '{held} of {need}',
  ready: '{course, select, plan {It made all its buys without a breach.} mandate {It ran its whole mandate without a breach.} other {It ran its days without a breach.}} It can go live with the same limits.',
  /** Ready in a build without the autopilot: nothing to go live with yet, so no «Go live» — only why. */
  readyClosed: '{course, select, plan {It made all its buys without a breach.} mandate {It ran its whole mandate without a breach.} other {It ran its days without a breach.}} Real money opens after the autopilot’s testnet run; until then it stays in shadow.',
  waiting: '{bot, select, dca {Go live opens after {need, plural, one {# day} other {# days}} in shadow without a breach, or once it has made all its buys.} other {Go live opens after {need, plural, one {# day} other {# days}} in shadow without a breach.}}',
  /** A shadow whose time away (the page just opened, its stream broken) is not brought to its paper book yet: no «Go live» meanwhile. */
  catchingUp: 'Catching up on the time it missed. Until its paper book has played that time back, it does not count and Go live stays shut.',
  /** A shadow whose gaps leave its mandate too short for its days: it can never go live — never promised it will. */
  short: 'Without the time it missed, its mandate is too short for {need, plural, one {# day} other {# days}} in shadow, so it cannot go live. To go live, run it in shadow again.',
  /** A shadow stopped before its course was run — by hand, its stop line, its loss limit, a gap, a lost book: it does not go live. */
  endedEarly: 'It stopped before its days were up, so it cannot go live. To go live, run it in shadow again.',
  /** A DCA that made all its buys with time it missed on the way: its plan not followed whole, under its days — it does not go live. */
  doneGap: 'It missed time while making its buys and ran under {need, plural, one {# day} other {# days}} in shadow: it cannot go live. Run it in shadow again.',
  /** A DCA in shadow that made all its buys: on paper what it held is closed; live, the position would stay. */
  endedDone: 'It made all its buys. What it held on paper was closed at the market; live, the position stays with its stop.',
  /** Away longer than the paper book can catch up — the tab or the app closed, the computer asleep, or offline — holding something: what its orders did then is not known. Whether it may go live is the gate's line below: its days before the gap, without a breach. */
  endedAway: 'It missed {days, plural, one {# day} other {# days}} of the market (RXN closed or offline), more than its paper book can catch up: it ended where it last stood.',
  /** Away no longer than it can catch up, holding something, but the minute candles of that time not read whole: the same end, for another reason. */
  endedUncovered: 'The minute candles of the time it missed could not be read whole, so what its orders did then is not known: it ended where it last stood.',
  /** Its paper book could not be made again on what the account holds now. */
  endedLost: 'Its paper book could not be opened again on what your account holds now: the shadow ended where it last stood.',
  /** Time away holding nothing, longer than the paper book can catch up: not counted toward «Go live». One line on the card; why — under it (`awayWhy`). */
  awayNote: 'Not counted: {days, plural, one {# day} other {# days}} it missed',
  /** Under the line above, opened by the person: why that time is not counted. */
  awayWhy: 'RXN was closed or offline for longer than its paper book can catch up, so that time does not count toward Go live.',
  /** In its journal's disclosure, for a shadow that ended — stopped, or its mandate over — while the page was catching up, still holding something: the
   *  seconds before its end that no closed minute candle covers were not played back; what it held was closed at the last close before them. */
  endCut: 'Not played back: its last {seconds, plural, one {# second} other {# seconds}}. What it held was closed at the price before them.',
  breached: '{n, plural, one {# breach of its mandate} other {# breaches of its mandate}}: it cannot go live. Change the parameters and start a new shadow.',
  /** The last check that held an order of a shadow back, in the page's words: its layer, its code. */
  refusedLast: '{layer, select, MARKET {The market is off the bots’ list now ({code}): it opens nothing until it is back.} MANDATE {Its mandate held an order back ({code}).} other {The engine held an order back ({code}).}}',
  journal: 'Shadow journal',
  /** «Stop all» of the live bots, in a build with shadow too: it stops no shadow. */
  stopAllNote: 'Stops every live bot now and cancels its orders on Hyperliquid. Stops on open positions stay until you close them. Bots in shadow go on: stop each on its own card.',
  goLive: 'Go live',
  stop: 'Stop shadow',
  dismiss: 'Remove',
  /** Go live: the same mandate, signed by the person. */
  goLiveTitle: 'Go live with the same mandate',
  goLiveNote: 'The same bot, parameters and limits as its shadow, as a new run from today. Nothing starts until you sign it in your wallet.',
  goLiveResult: 'Its shadow: {net} after fees and funding over {days} days. Live fills, fees and slippage will differ.',
  goLiveClosed: 'The autopilot is not open in this build yet: real money waits for its testnet run.',
  goLiveKey: 'Turn trading on first: the RXN key signs the bot’s orders.',
  different: 'This is not the shadow’s mandate ({fields}): nothing started.',
  /** «Go live» asked its shadow's gate again right before the signature, or right after it: not ready now. */
  notReady: 'Its shadow cannot go live right now, so nothing started. Its card says why.',
  cancel: 'Not now',
};

export default shadow;
