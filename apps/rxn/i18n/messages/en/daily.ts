/**
 * rxn.gg/daily: Daily Call — one question a day for everyone, a streak, two who keep one together. Every word
 * the page says of its own. Honest words only: no trade is ever needed, nothing is paid or promised, a wrong answer is
 * said as plainly as a right one. «Daily Call» is the feature's name and stays as written.
 */
const daily = {
  kicker: 'Daily Call',
  title: 'One question a day',
  // The page's preview and search words.
  description: 'One question a day for everyone on RXN: will BTC be higher or lower at 00:00 UTC than now? Answer in a tap, keep your streak. No trade needed.',
  // {coin}: «BTC». The question a price day asks.
  price: 'Will {coin} be higher or lower at 00:00 UTC than now?',
  outcomeLine: 'A live outcome market on Hyperliquid. Your answer is compared with its chance when you answer.',
  higher: 'Higher',
  lower: 'Lower',
  // {coin}, {price}: «BTC», «$91,234.50».
  now: '{coin} now: {price}',
  noTrade: 'No trade needed. Nothing to deposit.',
  // {time}: «23:00 UTC»; {left}: «4 h 12 min».
  closes: 'Answers close at {time} · {left} left',
  closed: 'Today’s question is closed. The next one opens at 00:00 UTC.',
  count: '{n, plural, one {# answer so far today} other {# answers so far today}}',
  // {pick}: «Higher»; {price}: what the price was when they answered.
  yours: 'You said {pick} at {price}.',
  yoursOutcome: 'You said {pick} at a {chance} chance.',
  settles: 'Settled at 00:00 UTC by Hyperliquid’s BTC price — the one the terminal shows.',
  settlesOutcome: 'Settled by the market’s own result.',
  answering: 'Sending…',
  // The streak card.
  streak: 'Your streak',
  days: '{n, plural, one {# day} other {# days}}',
  best: 'Best: {n, plural, one {# day} other {# days}}',
  freezes: '{n, plural, one {# freeze} other {# freezes}}',
  freezeLine: 'A freeze covers one missed day. You get one for every 7 days in a row, up to 2.',
  atRisk: 'Answer today to keep your streak.',
  covering: '{n, plural, one {A freeze covers the day you missed.} other {Freezes cover the # days you missed.}}',
  // {n}: the next milestone in days.
  next: 'Next milestone: {n} days',
  start: 'Answer today to start a streak.',
  m3: '3 days in a row. Nice start.',
  m7: 'A full week in a row.',
  m30: '30 days in a row.',
  earned: 'You got a freeze for 7 days in a row.',
  spent: '{n, plural, one {A freeze covered the day you missed.} other {Freezes covered # days you missed.}}',
  broke: 'Your streak started again. Every day counts from here.',
  // The last seven days.
  answered: 'Answered',
  frozen: 'Frozen',
  missed: 'Missed',
  today: 'Today',
  // Yesterday, for the reader.
  yesterday: 'Yesterday',
  hit: 'You were right.',
  miss: 'You were wrong.',
  flat: 'Flat: neither right nor wrong.',
  pending: 'Not settled yet.',
  // Yesterday's crowd: the data the «crowd vs market» card will use.
  crowd: 'Yesterday’s crowd',
  // {share}: «62%».
  saidHigher: '{share} said higher',
  saidYes: '{share} said yes',
  right: '{share} were right',
  people: '{n, plural, one {# answer} other {# answers}}',
  // {price}: the BTC price at 00:00 UTC. Also where today's count stands while it is under its floor: the day's opening price.
  settledAt: 'BTC at 00:00 UTC: {price}',
  settledOutcome: 'Result: {side}',
  voided: 'The market did not settle in time. Nobody was right or wrong.',
  signedOnly: 'Wallets and Telegram only: {right}',
  // While Daily Call has no Telegram bot: the same line without it.
  signedWallets: 'Wallets only: {right}',
  // The board of streaks.
  board: 'Longest streaks',
  boardLine: 'Wallets that signed in, shortened. Guests stay off the board.',
  // Who plays.
  guest: 'Playing as a guest',
  guestLine: 'Your streak lives on this device only. Sign with a wallet to keep it anywhere.',
  keep: 'Keep it with a wallet',
  connectWith: 'Connect {name}',
  noWallet: 'No wallet in this browser. Your streak stays on this device.',
  checkWallet: 'Check your wallet…',
  // {wallet}: an address shortened.
  playing: 'Playing as {wallet}',
  fine: 'You sign a short message once. No transaction, no approval, no gas.',
  // Two together.
  pair: 'Streak together',
  pairLine: 'Invite one friend. A day counts when you both answer.',
  invite: 'Invite a friend',
  copy: 'Copy link',
  copied: 'Copied',
  // {until}: a day like «Nov 25».
  inviteLine: 'Send this link. It works once, until {until}.',
  // {name}: «0x1234…abcd», «Guest» or «Telegram».
  with: 'With {name}',
  together: '{n, plural, one {# day together} other {# days together}}',
  unpair: 'End it',
  accept: 'Play together',
  acceptLine: 'A friend invited you to keep a streak together.',
  firstAnswer: 'Answer today’s question first, then you can play together.',
  guestName: 'Guest',
  // How it works, behind «i».
  rules: 'How it works',
  rule1: 'One question a day for everyone. Answers open at 00:00 UTC and close at 23:00 UTC.',
  rule2: 'Your answer is compared with the price when you answered, so answering late gives no edge.',
  rule3: 'The day settles at 00:00 UTC from Hyperliquid’s one-minute BTC candle. Exactly the same price is flat.',
  rule4: 'Your streak counts days you answered, right or wrong. A freeze covers a missed day.',
  rule5: 'No trade, no deposit and no money. It is a game of guessing, not advice.',
  telegram: 'Also in RXN’s Telegram bot: /daily',
  errors: {
    off: 'Daily Call is not open yet.',
    bad: 'That did not work. Reload the page and try again.',
    busy: 'Too many requests. Try again in a few minutes.',
    shut: 'Today’s question is closed. The next one opens at 00:00 UTC.',
    answered: 'You already answered today.',
    venue: 'Hyperliquid did not answer. Try again in a minute.',
    nobody: 'Answer today’s question first.',
    stale: 'The signature is too old. Sign again.',
    signer: 'The signature is not from this wallet.',
    unsigned: 'The wallet did not sign.',
    code: 'That invitation is not valid any more.',
    self: 'That is your own invitation.',
    paired: 'One of you already keeps a streak with someone.',
    declined: 'You declined in the wallet.',
    noAnswer: 'No answer from RXN. Check your connection.',
  },
  // rxn.gg/daily/league: the forecasters’ league. Honest words: a score, a status, never money; a market counts
  // only once the venue settles it; a wrong forecast is said as plainly as a right one.
  league: {
    kicker: 'Daily Call',
    title: 'Forecasters’ league',
    description: 'Name the chance of a live Hyperliquid market and see how close you were once it settles. Brier score: 0 is perfect, 0.25 is a coin flip. No trade needed.',
    lead: 'Name the chance of a live market. When Hyperliquid settles it, your Brier score says how close you were: 0 is perfect, 0.25 is a coin flip.',
    // Under the lead, from the first day: forecasts are taken now; the tables come once markets settle.
    openNow: 'Forecasts are open now. The tables fill in later, as markets settle: you appear in one from 10 settled markets of yours over at least 3 weeks.',
    // Only when a prize of the day is set. {prize}: its label as set, like «50 USDC». «Terms» links where its terms are.
    prize: 'Prize of the day: {prize}',
    prizeTerms: 'Terms',
    back: 'Daily Call',
    // The link on rxn.gg/daily.
    open: 'Forecasters’ league',
    openLine: 'Name a chance on live markets. Scored when they settle.',
    // Naming a chance.
    name: 'Name a chance',
    nameLine: 'One chance per market. It cannot be changed after.',
    // {time}: «Nov 19, 06:00 UTC».
    due: 'Due {time}',
    // {chance}: «43%».
    marketNow: 'Market now: {chance}',
    // {side}: «Yes» or a name like «Eagles».
    yourChance: 'Your chance of {side}',
    send: 'Name {chance}',
    sending: 'Sending…',
    // {chance}, {market}: «60%», «43%».
    named: 'You named {chance} · the market was at {market}',
    noMarkets: 'No live market takes forecasts right now.',
    noVenue: 'Hyperliquid did not answer. The markets will be back in a minute.',
    signIn: 'Sign in with a wallet on Daily Call to take part. Guests play Daily Call, not the league.',
    toDaily: 'Go to Daily Call',
    closed: 'The league is not available in your country.',
    // The reader's own.
    you: 'Your score',
    // {score}: «0.182».
    brier: 'Brier {score}',
    // Under the reader's own figure, «+0.090»: the market’s Brier minus theirs, on the same markets.
    beat: 'Against the market',
    // {edge}: «+0.062» — the money league’s mean edge a market.
    edge: 'Edge {edge} a share',
    marketSame: 'The market on the same markets: {score}',
    settledN: '{n, plural, one {# settled market} other {# settled markets}}',
    // {n} of {goal}: «3», «10» — the reader's settled markets against the 10 the table needs.
    progress: 'Settled: {n} of {goal}',
    pendingN: '{n, plural, one {# waiting for the venue} other {# waiting for the venue}}',
    needMarkets: '{n, plural, one {# more settled market} other {# more settled markets}}',
    needDays: '{n, plural, one {# more day of forecasts} other {# more days of forecasts}}',
    // {what}: «3 more settled markets · 5 more days of forecasts».
    toGo: 'To stand in the league: {what}.',
    place: 'Place {n} in the free league',
    placeMoney: 'Place {n} in the money league',
    // {hits}, {judged}, {share}: «12», «19», «63%».
    dailyAcc: 'Daily Call: right {hits} of {judged} days ({share})',
    dailyNone: 'Daily Call: no settled answer in the last 13 weeks.',
    dailyApart: 'Counted apart: a higher-or-lower answer names no chance, so it has no Brier score.',
    mine: 'Your forecasts',
    // {side}, {chance}, {market}: «Yes», «60%», «43%».
    mineRow: '{side} {chance} · market {market}',
    waiting: 'Waiting for the venue',
    // {side}: the side that won.
    outcome: 'Settled: {side}',
    void: 'Void · not counted',
    // The money league.
    money: 'Money league',
    moneyLine: 'Your real HIP-4 buys, read from Hyperliquid by your address. Each settled market scores its edge: what your side paid minus what you paid, a share.',
    moneyFine: 'A status only, never money. Nothing is traded here.',
    join: 'Join the money league',
    leave: 'Leave',
    joined: 'You are in the money league',
    moneyReading: 'Your fills are read from Hyperliquid within a few minutes.',
    moneyNone: 'No settled market with a counted buy in the last 13 weeks yet.',
    // {status}: one of the three below.
    statusIs: 'Status: {status}',
    statusSharp: 'Sharp',
    statusSound: 'Steady',
    statusFair: 'Ahead of the market',
    // The tables.
    free: 'Free league',
    freeLine: 'Named chances, ranked against the market: its Brier minus yours on the same markets at the same moments, averaged. Your raw Brier and the market’s stand beside it.',
    moneyTable: 'Money league',
    moneyTableLine: 'Real HIP-4 buys, ranked by the mean edge a market: what the side paid minus the price paid, a share. A status, never money.',
    colWallet: 'Wallet',
    colBeat: 'vs market',
    colEdge: 'Edge',
    colBrier: 'Brier',
    colMarket: 'Market',
    colMarkets: 'Markets',
    colStatus: 'Status',
    noTable: 'No one is in the table yet: it fills in from 10 settled markets over 3 weeks. Forecasts are open now.',
    players: '{n, plural, one {# forecaster} other {# forecasters}}',
    members: '{n, plural, one {# wallet} other {# wallets}}',
    // The crowd against the market.
    crowd: 'RXN’s crowd against the market',
    crowdLine: 'The mean chance of RXN’s people beside the market’s own at the same moments, and what Hyperliquid settled.',
    crowdN: '{n, plural, one {# forecast} other {# forecasts}}',
    // {chance}, {side}: «68%», «Yes».
    crowdP: 'RXN’s crowd: {chance} {side}',
    marketP: 'Market: {chance}',
    // {crowd}, {market}: «0.102», «0.203».
    crowdScore: 'Brier: crowd {crowd} · market {market}',
    crowdOnly: 'Brier: crowd {crowd}',
    closerCrowd: 'The crowd came closer.',
    closerMarket: 'The market came closer.',
    closerEven: 'Even.',
    crowdSum: 'Over {n, plural, one {# settled market} other {# settled markets}}: the crowd came closer {crowd} times, the market {market}.',
    noCrowd: 'No market with 10 forecasts has settled yet.',
    pendingAll: '{n, plural, one {# market waits} other {# markets wait}} for Hyperliquid’s settlement.',
    // How it works, behind «i».
    rules: 'How it works',
    rule1: 'Name a whole-percent chance from 1% to 99% for the first side of a live Hyperliquid market. One per market; it cannot be changed.',
    rule2: 'The market’s own chance is stamped beside yours at that moment. Forecasts close an hour before a market is due.',
    rule3: 'A market counts only once Hyperliquid settles it: the result is the venue’s own settlement, never a price that looks decided.',
    rule4: 'The Brier score is the square of the distance between your chance and the result, averaged: 0 is perfect, 0.25 is always saying 50%. The table ranks against the market: its Brier minus yours on the same markets, averaged. 0 is copying the market; above 0, you came closer than it. A market all but decided leaves almost nothing to win.',
    rule5: 'You stand in the league from 10 settled markets over at least 3 weeks, counted over the last 13 weeks.',
    rule6: 'The money league reads your real HIP-4 buys and scores each settled market by its edge: what the side paid minus the price paid, a share. Only buys made while the chance was between 5% and 95%, at least an hour before the market was due, from 5 dollars a market. It gives a status, never money.',
    rule7: 'Not open where RXN’s derivatives are not offered. Daily Call is counted apart, as accuracy.',
    rule8: 'A market the venue settles at a fraction, or does not settle within 2 days of its due time, is void and counts for nothing. A crowd card shows a market from 10 forecasts.',
    errors: {
      off: 'The forecasters’ league is not open yet.',
      bad: 'That did not work. Reload the page and try again.',
      busy: 'Too many requests. Try again in a few minutes.',
      wallet: 'Sign in with a wallet on Daily Call first.',
      closed: 'The league is not available in your country.',
      shut: 'This market no longer takes forecasts.',
      named: 'You already named a chance on this market.',
      venue: 'Hyperliquid did not answer. Try again in a minute.',
      chance: 'The market’s chance could not be read just now, so your forecast was not taken. Try again in a minute.',
      full: 'The money league is full for now.',
      noAnswer: 'No answer from RXN. Check your connection.',
    },
  },
};

export default daily;
