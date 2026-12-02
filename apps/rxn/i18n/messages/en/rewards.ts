/**
 * rxn.gg/rewards: the public register of RXN's two fee refunds — every word the page says of its own. Honest
 * words only: counted, not paid yet; a refund returns RXN's own fee and never covers a trading loss; no promise.
 * The server's alone (`i18n/messages/index.ts` `browserMessages`): the page is drawn whole on the server.
 */
const rewards = {
  // The page's title and its preview and search words.
  title: 'Rewards register',
  description: 'RXN’s two fee refunds — after a stop and after a liquidation — counted week by week from Hyperliquid’s public fills. Counted, not paid yet.',
  heading: 'Two refunds of RXN’s fee, counted every week',
  notPaid: 'Counted, not paid yet',
  lead: 'Each week RXN counts what its two rewards would give back on real trades, from Hyperliquid’s public fills. Nothing is paid until RXN switches payouts on and says so in the docs.',
  rules: 'Read the rules',
  stop: 'Stop — our fee is yours',
  liquidation: 'Liquidation — without our fee',
  // The totals over the page.
  counted: 'Counted to date',
  rewarded: 'Rewarded trades',
  weeks: 'Weeks counted',
  // A week. {from}, {to}: days like «Nov 9».
  week: '{from} – {to}, UTC',
  pending: 'Still being counted',
  gaps: 'Final with gaps: a source was never read whole',
  held: 'Not counted yet: the partners’ shares of these fees are checked first',
  // {share}: like «87%».
  cut: 'The week’s cap cut each line to {share}',
  hiddenNote: '{n, plural, one {# wallet left out at its owner’s request} other {# wallets left out at their owners’ request}}',
  // The week's table.
  trader: 'Trader',
  trades: 'Trades',
  amount: 'Counted',
  status: 'Status',
  notPaidRow: 'Not paid yet',
  heldRow: 'Not counted yet',
  // {min}: like «$1».
  waits: 'Under {min}: waits for the next week',
  // {amount}: like «$0.62».
  carried: '{amount} carried in',
  // The list of the week's rewarded trades.
  list: '{n, plural, one {The trade} other {The # trades}}',
  long: 'Long',
  short: 'Short',
  // {date}: like «Nov 10, 14:00».
  closed: 'Closed {date} UTC',
  feeBack: 'Fee back',
  fills: 'Hyperliquid trade ids',
  empty: 'No week counted yet.',
  emptyLine: 'The first week appears here after RXN’s first full week of trades is counted.',
  // The dozen weeks show each one's head; the whole week a page at a time. {shown}, {total}, {n}: numbers.
  whole: 'See the whole week',
  shown: 'The first {shown} of {total} wallets',
  shownTrades: 'The first {shown} of {total} trades',
  allWeeks: 'All weeks',
  prev: 'Previous page',
  next: 'Next page',
  page: 'Page {n} of {total}',
  how: {
    title: 'How it is counted',
    // {way}: like «50%».
    stop: 'Stop: a losing trade whose stop stood from open to close, on the whole position, no further than {way} of the way to liquidation, gets RXN’s fee on it back.',
    liquidation: 'Liquidation: a trade the venue liquidated gets RXN’s fee on it back.',
    shared: 'When a partner or an agent’s creator already earns a share of that fee, the refund is the rest of it: one fee is never paid out twice.',
    // {min}: like «$1».
    week: 'A week runs Monday to Monday, UTC. It never gives back more than RXN’s builder revenue that week; a total under {min} waits for the next week.',
    held: 'A week is counted once the partners’ shares of its fees are known; until then its refunds are not counted.',
    // {dust}: like «$100».
    none: 'Trades under {dust}, trades against your own or linked wallets, spot and outcome markets earn nothing.',
  },
  check: 'Check a row: open your wallet’s fills on Hyperliquid and find its trade ids.',
  shortened: 'Addresses show shortened.',
  past: 'A record of past trades, not a promise: a refund returns RXN’s own fee and never covers a trading loss.',
  // {time}: like «04:31».
  updated: 'Updated {time} UTC',
  // The Rewards page: everything RXN gives back on one page, each from the page it leads to.
  hub: {
    title: 'Rewards',
    description: 'Everything RXN gives back, on one page: cashback on every trade and your referral link.',
    heading: 'Rewards',
    lead: 'Everything RXN gives back, on one page.',
    // The first row: what works today, each with one line and one button.
    // Cashback on trades through RXN, first where it is on. {share}: like «10%»; {min}: like «$10».
    cashback: 'Cashback',
    cashbackLine: '{share} of Hyperliquid’s fee back on every trade through RXN. Claim from {min}.',
    cashbackGo: 'See my cashback',
    missions: 'Missions',
    missionsLine: 'XP for lessons, Daily Call and protected trades.',
    missionsGo: 'Start missions',
    daily: 'Daily Call',
    dailyLine: 'One market call a day. Keep your streak going.',
    dailyGo: 'Make today’s call',
    forecast: 'Forecasters’ league',
    forecastLine: 'Name the chance of live markets. Scored against the market once they settle.',
    forecastGo: 'Name a chance',
    score: 'Trader score',
    scoreLine: 'How any Hyperliquid trader handles risk, from public data.',
    scoreGo: 'Check a trader',
    league: 'Leagues',
    leagueLine: 'Weekly groups of 30, ranked by return over drawdown.',
    leagueGo: 'Join a league',
    referrals: 'Referrals',
    // {share}: like «25%»; {months}: a number.
    referralsLine: 'Your link earns {share} of the RXN fee your traders pay, for {months} months.',
    referralsGo: 'Get your link',
    // The Community Cup, only while one is on.
    communityCup: 'Community Cup',
    communityCupLine: 'Trading communities as teams on one table: the best trading wins, not the biggest wallet.',
    communityCupGo: 'Open the cup',
    // Under the first row.
    partners: 'Partner program',
    // {max}: like «40%».
    partnersLine: 'For communities, creators and KOLs: a bigger share by agreement, up to {max}.',
    partnersGo: 'Talk to us',
    // The season’s two pages, cards under the first row once it opens; until then not on the page.
    points: 'Season points',
    // {n}: the season's number; {weeks}: its length in weeks.
    pointsOn: 'Season {n} is on: {weeks} weeks of points for trading on RXN.',
    pointsGo: 'Your points',
    leaderboard: 'Leaderboard',
    leaderboardLine: 'The season’s top traders: points, PnL and quality.',
    leaderboardGo: 'Open the leaderboard',
    fine: 'Rewards come from RXN’s own fee. Nothing here is a promise of profit.',
  },
};

export default rewards;
