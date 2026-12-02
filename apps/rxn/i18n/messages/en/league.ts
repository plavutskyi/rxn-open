/**
 * rxn.gg/rewards/league: leagues and the free RXN Challenge. Every word the page says of its own. Honest words
 * only: the score is the week's return over its deepest drawdown and never volume or the number of trades; a quiet week
 * keeps a place, it is never pushed to trade; the Challenge is free and has no paid entry, ever; a prize is named only on
 * a day one is set for, in the setting's own words. Losses are said as plainly as gains. The Practice league plays on the Demo account (the header's Live / Demo
 * switch: `practice.ts`). «RXN Challenge», «Bronze», «Silver», «Gold», «Diamond» and «Hyper» are names and stay as written.
 */
const league = {
  kicker: 'Leagues',
  title: 'A week against 29 others',
  // The page's preview and search words.
  description: 'Weekly leagues on RXN: groups of 30, ranked by the week’s return over its deepest drawdown — never by volume or the number of trades. Start free on Demo: the Practice league and the RXN Challenge.',
  lead: 'Groups of 30 each week, ranked by the week’s return over its deepest drawdown. Volume and the number of trades never count. Start free on Demo.',
  // The two leagues.
  practiceTab: 'Practice league',
  liveTab: 'Live league',
  tiers: { bronze: 'Bronze', silver: 'Silver', gold: 'Gold', diamond: 'Diamond', hyper: 'Hyper' },
  // {tier}: «Bronze»; {n}: the group's number.
  group: '{tier} · group {n}',
  // {date}: when the week ends.
  weekEnds: 'The week ends {date} UTC',
  drawing: 'This week’s groups are drawn once last week’s trades are all checked. Look again later.',
  // Practice: joining.
  practiceTitle: 'Start in the Practice league',
  practiceLine: 'Played on your Demo account: no wallet, no real money. The orders you place on Demo in this browser go to RXN, which fills them itself from Hyperliquid’s prices.',
  practiceJoin: 'Join the Practice league',
  practiceOpen: 'Open Demo',
  practiceBack: 'Join again',
  practiceOut: 'You left the Practice league. Your Challenge stays.',
  // {name}: «Trader 4F2A».
  youAre: 'You are {name}',
  // The person's own week.
  yourWeek: 'Your week',
  return: 'Return',
  drawdown: 'Deepest drawdown',
  // {n}: active days so far; {need}: days needed.
  days: '{n} of {need} active days',
  daysMore: '{n}+ active days',
  // The days a week needs are met: how many, without «of».
  daysEnough: '{n, plural, one {# active day} other {# active days}}',
  score: 'Score',
  scoreLine: 'Return ÷ deepest drawdown (at least 1%). A loss with a deep fall ranks lowest.',
  // The gates, as a row and the person's week say them.
  status: {
    in: 'In the game',
    quiet: 'Fewer than {need} active days: keeps its tier',
    deep: 'Drawdown over {pct}: out of the game this week',
    unread: 'Not counted yet',
    farm: 'Trades mirrored another account: out this week',
  },
  notYet: 'Not counted yet: the first numbers come with the next count in the background.',
  // {need}: days a week needs.
  emptyWeek: 'No trades this week yet. A week counts with trades on {need} days.',
  groupQuiet: 'No one in this group has traded this week yet.',
  // {date}: when the numbers were counted.
  counted: 'Counted {date} UTC',
  // The table.
  rank: '#',
  name: 'Player',
  you: 'You',
  // {n}: how many go up or down.
  upLine: 'Top {n} move up',
  downLine: 'Bottom {n} move down',
  noUp: 'Hyper is the top tier',
  noDown: 'Bronze is the first tier',
  // {n}: how many may move each way in the group this week.
  zoneNow: 'This week up to {n} move each way: up with a gain, down with a loss',
  zoneNone: 'No one moves until two players have traded',
  // A prize set for today, in the setting's own words; {date}: the day.
  prizeTitle: 'Today’s prize',
  prizeDay: '{date} UTC',
  // Last week's result.
  // {tier}: the tier it played; {rank}: its place; {of}: those ranked.
  lastRank: 'Last week: {rank} of {of} in {tier}',
  lastQuiet: 'Last week: not ranked in {tier}',
  lastFarm: 'Last week: not counted in {tier} — trades mirrored another account',
  lastUp: 'Moved up to {tier}',
  lastDown: 'Moved down to {tier}',
  lastStay: 'Stays in {tier}',
  leave: 'Leave the league',
  leaving: 'Leaving…',
  // The live league.
  liveTitle: 'The live league',
  liveLine: 'Your real Hyperliquid account, read from public data each week. Open to accounts in use for {days} days or more, or with a passed RXN Challenge.',
  liveJoin: 'Join with your wallet',
  checkWallet: 'Check your wallet…',
  // {name}: the wallet's name.
  connectWith: 'Connect {name}',
  noWallet: 'No wallet found in this browser. Install one, or open this page in your wallet’s browser.',
  signFine: 'A signature only: no transaction, no approval, no gas, no entry fee.',
  // {wallet}: «0x7777…7777».
  liveAs: 'In the live league as {wallet}',
  // {n}: the missions level.
  level: 'Missions level {n}',
  levelLine: 'Shown beside your place. It never changes your score.',
  // The RXN Challenge.
  challengeTitle: 'RXN Challenge',
  challengeFree: 'Free, on your Demo account. There is never a paid entry.',
  // {target}: «+8%» and «$800»; {limit}: «−5%» and «$500»; {days}; {share}: «40%».
  challengeRules: 'Reach {target} ({targetUsd}) on the $10,000 Demo account with every trade closed, no day below {limit} ({limitUsd}) counting open trades, trades on at least {days} days, no single trade over {share} of the profit.',
  challengeStart: 'Start the Challenge',
  challengeAgain: 'Start again',
  challengeProfit: 'Profit',
  challengeDays: 'Trading days',
  challengeWorst: 'Worst day',
  challengeTop: 'Best trade’s share',
  // {n}: lines whose price is not checked yet.
  challengeChecking: '{n, plural, one {# line} other {# lines}} waiting for the price check',
  challengeEmpty: 'Started. Your Demo trades count from now.',
  missing: {
    target: 'The target is not reached yet.',
    days: 'Not enough trading days yet.',
    top: 'One trade is over {share} of the profit: keep trading to spread it.',
    open: 'The profit is there: close your open trades to pass.',
  },
  passed: 'Passed',
  passedLine: 'Your mark is kept. Take your place in the live league with your wallet.',
  failed: 'Ended',
  failedLine: 'A day fell past {limit}. Start again whenever you like — it is free.',
  failedFarm: 'Ended: its trades mirrored another Demo account on your network. Start again on one account — it is free.',
  synced: 'This browser tells RXN the orders you place and cancel on Demo. RXN fills them from Hyperliquid’s prices: Demo may show a fill the league does not count.',
  serverTitle: 'Your league account',
  serverValue: 'Worth {value}',
  serverFlat: 'no open position',
  serverResting: '{n, plural, one {# order resting} other {# orders resting}}',
  refusedTitle: '{n, plural, one {# order not taken} other {# orders not taken}}',
  serverNote: 'What the table counts: RXN’s fills from Hyperliquid’s prices, not Demo’s.',
  refused: {
    margin: 'more than the account can hold',
    side: 'trigger on the wrong side of the price',
    full: 'too many orders',
    busy: 'too many in one minute',
    market: 'not a market the league counts',
    position: 'nothing to close',
    entry: 'its order is not there',
  },
  // The rules behind «i».
  rules: 'How the league counts',
  rule1: 'Each week (Monday to Monday, UTC) you play in a group of up to {size}. The score is the week’s return over its deepest drawdown.',
  rule2: 'Volume and the number of trades are never counted. One trade and a thousand weigh the same.',
  rule3: 'A week counts with at least {days} days with a trade. Fewer, and you keep your tier: no one is pushed to trade.',
  rule4: 'A drawdown over {pct} in the week is out of the game and goes to the bottom.',
  rule5: 'Each week a sixth of those ranked move, at least one and at most {up}: the best with a gain go up a tier, the worst with a loss or out by depth go down — Bronze, Silver, Gold, Diamond, Hyper. A week sat out keeps its tier. You can leave at any moment.',
  rule6: 'The live league reads only public Hyperliquid data. The Practice league counts Demo trades from the prices and sizes your browser sent, checked against Hyperliquid’s candles; open positions count at Hyperliquid’s hourly prices. A trade never counts at a better price than the market had when it reached RXN; RXN counts funding itself at Hyperliquid’s hourly rate; an order RXN saw resting fills where Hyperliquid’s prices first reached it — a limit, as in Demo, only once they went through its price. Without the market’s price, a trade counts at the worst of its minute; a fill of an order counts at its price or worse, and cancelling it after the prices reached it changes nothing.',
  rule7: 'Accounts that trade against each other — one long, one short, at the same moment and size — are out of that week, and a Challenge passed that way ends.',
  rule8: 'Resetting Demo does not reset the league: positions open at the reset close at that hour’s worst price. A trade larger than the account can hold at the market’s maximum leverage is not counted.',
  errors: {
    off: 'Leagues are not open yet.',
    bad: 'That did not work. Reload the page and try again.',
    busy: 'Too many requests. Try again in a few minutes.',
    nobody: 'Join first.',
    stale: 'The signature is too old. Sign again.',
    signer: 'The signature is not from this wallet.',
    unsigned: 'The wallet did not sign.',
    full: 'The league is full right now. Try again later.',
    young: 'This account is new on Hyperliquid. Pass the RXN Challenge on Demo first — it is free.',
    venue: 'Hyperliquid did not answer. Try again in a minute.',
    passed: 'Your Challenge is already passed.',
    declined: 'You declined in your wallet.',
    noAnswer: 'RXN did not answer. Check your connection.',
  },
};

export default league;
