/** rxn.gg/leaderboard: every word the page says of its own. */
const leaderboard = {
  title: 'Leaderboard',
  // Under the tables, beside the note on points, and on every card: a PnL is the past.
  past: 'Past results, not a promise.',
  // A traders' card and its post. {metric}: volume or pnl; {period}: week, month or season; {figure} like «$12,345».
  card: {
    kicker: 'SEASON {season} · {metric, select, volume {VOLUME} other {PNL}} · {period, select, week {THIS WEEK} month {LAST 4 WEEKS} other {SEASON}}',
  },
  post: '{metric, select, volume {{figure} traded} other {{figure} PnL}} on RXN {period, select, week {in week {week}} month {over the last 4 weeks} other {in Season {season} so far}}: rank #{rank} of {of}.',
  sub: 'Season {n} · RXN traders',
  volume: 'Volume',
  pnl: 'PnL',
  week: 'Week',
  month: 'Month',
  season: 'Season',
  table: 'Table',
  period: 'Period',
  search: 'Search a wallet 0x…',
  searchLabel: 'Search a wallet',
  you: 'You',
  notOn: 'Not on this table yet',
  share: 'Share',
  rank: 'Rank',
  trader: 'Trader',
  showMore: 'Show more',
  noMatch: 'No wallet on this table matches.',
  noOne: 'No one on this table yet.',
  ranked: '{n} ranked',
  top: 'Top {shown} of {of}',
  how: 'How it’s counted',
  rule1: 'Volume is what you traded through RXN. A week in which the points rules flagged a tenth or more of your own fills counts nothing.',
  rule2: 'PnL is the dollars of each week that stands on the weekly PnL table: $1,000 in the account, $25,000 traded on RXN, 5 closing fills on 2 days, leverage never over 20×.',
  rule3: 'Month is the last four weeks of the season; Season is every week so far. Updated once a week, after the week is scored.',
  rule4: 'Counted from Hyperliquid’s public data on RXN’s fills.',
  notYetLine: 'Trade on RXN this week to be on the first tables: volume and PnL.',
  openTerminal: 'Open the terminal',
};

export default leaderboard;
