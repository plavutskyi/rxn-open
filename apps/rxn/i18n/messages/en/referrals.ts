/** rxn.gg/referrals: every word the page says — the partner programme under its one name. */
const referrals = {
  title: 'Referrals',
  sub: 'Earn {share} of the RXN fee your traders pay — for {months} months, paid every Monday.',
  termShare: 'of the RXN fee your traders pay',
  termMonths: '{months} months',
  termMonthsLine: 'from each trader’s first trade',
  termMondays: 'Mondays',
  termMondaysLine: 'paid in USDC, from {min}',
  tiles: { joins: 'Traders referred', active: 'active traders', volume: 'Their volume', earned: 'Earned', owed: 'To be paid' },
  // The weekly statement's count of active traders: {n} the figure in the language, {count} the number.
  activeOf: '{n} {count, plural, one {active trader} other {active traders}}',

  connectTitle: 'Your referral link',
  connectLine: 'Connect the wallet you’ll be paid to. It holds your link.',
  connectWith: 'Connect {name}',
  connectTerminal: 'Connect in the terminal',
  addWallet: 'Add a wallet to this browser, then come back: your link opens with its signature.',
  otherApp: 'Opens this page in the wallet app’s own browser. Another wallet app: open rxn.gg/referrals in its browser.',
  fine: 'A signature only. No transaction, no gas.',

  signTitle: 'Your referral link',
  signLine: 'Sign in with your wallet to see your link and its figures. Only you can see them.',
  signIn: 'Sign in',
  checkWallet: 'Check your wallet…',
  noAnswer: 'RXN did not answer. Try again.',
  // Why a signature did not go through, when the page knows (`lib/partners/client.ts` `SendError`).
  declined: 'You declined in your wallet.',
  unsigned: 'Your wallet did not sign.',
  notTaken: 'RXN did not take it. Try again.',

  claimTitle: 'Pick your link',
  claim: 'Claim link',
  claimHint: '3–20 letters, digits or hyphens. Your link can’t be changed later.',
  claimBad: 'Use 3–20 of a–z, 0–9 and hyphens — not an address, a phone or RXN’s own words.',
  taken: 'Taken. Try another word.',
  free: 'Free.',
  payoutsTo: 'Payouts go to this wallet.',
  wordLabel: 'Your link’s word',

  link: 'Your link',
  code: 'Code',
  copy: 'Copy',
  copied: 'Copied',
  copyLink: 'Copy your link',
  copyCode: 'Copy your code',
  shareX: 'Share on X',
  postX: 'I trade perps on RXN, a fast terminal on Hyperliquid. Your money stays in your own account.',
  postLi: 'RXN is the perps terminal I use on Hyperliquid: fast, a protective stop with every position, and the money stays in your own account.',
  copyPost: 'Copy post',
  copyPostLabel: 'Copy a post for LinkedIn',
  revoked: 'RXN took this link back: it no longer brings anyone. Write to RXN on X.',

  payouts: 'Payouts',
  nextPayout: 'Next Monday',
  // «Claim»: paid now instead of on Monday, in USDC to the same wallet. {amount}: like «$24.10»; {day}: a date.
  payClaim: 'Claim {amount} now',
  payBusy: 'Sending…',
  payAsked: 'Claim of {amount} sent on {day}. It is paid in USDC to this wallet.',
  payFailed: 'The claim did not go through. Try again in a minute.',
  noPayouts: 'Your first payout comes on the Monday after you’re owed {min} or more.',
  paidOn: 'Paid',
  through: 'Figures to the weekly statement of {day}',
  clicks: '{n} clicks',
  noStatement: 'Money and volume appear after your first weekly statement. Clicks and joins are live.',

  shareTg: 'Telegram',

  // The partner's board once signed in: every figure from the weekly statements and the link's live counts.
  board: {
    total: {
      title: 'All time',
      referrals: 'Referrals',
      referralsLine: 'joined by your link · live',
      trading: 'Trading',
      tradingLine: 'referrals with a counted trade',
      volume: 'Their volume',
      earned: 'You earned',
      moneyLine: 'to the statement of {day}',
      moneyWaiting: 'after your first weekly statement',
    },
    period: 'Period',
    periods: { d7: '7D', d30: '30D', d90: '90D', all: 'All' },
    referrals: 'Referrals',
    // {n} the figure in the language, {count} the number; then the period's words.
    active: '{n} active',
    inAll: 'all time',
    // {days} the period in days.
    inDays: 'last {days} days',
    volume: 'Their volume',
    fees: 'RXN fees from them',
    earned: 'Your earnings',
    paid: 'Paid to you',
    owed: 'To be paid',
    next: 'Next payout',
    // {day} the Monday.
    nextDue: 'Monday {day}',
    // {min} the least payout.
    nextDueLine: 'Paid on Mondays (UTC) by hand in USDC to this wallet, once the latest statement says you’re owed {min} or more',
    // {short} what is still missing, {min} the least payout.
    nextShort: '{short} more to reach {min}',
    nextShortLine: 'Less than {min} rolls into the next week',
    // Under «to be paid»: {day} the statement's last day; or {other} what an agent's creator's share added.
    asOf: 'as of the statement of {day}',
    withAgents: 'includes {other} from your agents',
    through: 'Figures to the weekly statement of {day}',
    lag: 'updated weekly, about two days after each week ends',
    // {day} the first day counted one by one.
    since: 'Day-by-day figures and each referral’s totals start {day}; earlier weeks are in the totals and the weekly chart.',
    partial: 'This period begins before {day}: only the days from then on are in it.',
    soon: 'Each referral and the chart by day show from your next weekly statement; the weekly chart has every week so far.',

    chart: 'Volume and earnings',
    show: { volume: 'Volume', earned: 'Earnings' },
    by: { day: 'Days', week: 'Weeks' },
    noChart: 'Nothing to chart in this period yet.',
    // Under a bar's figure: {n} the referrals that traded that day or week.
    traded: '{n, plural, one {# referral traded} other {# referrals traded}}',
    csv: 'CSV',
    csvChart: 'Download the chart as CSV',
    csvTable: 'Download your referrals as CSV',
    csvSources: 'Download the sources as CSV',

    sources: 'Where they come from',
    cols: { source: 'Source', clicks: 'Clicks', joins: 'Joins signed', trading: 'Trading', rate: 'Click → join', rateTrade: 'Join → trading' },
    source: { direct: 'Direct link', x: 'X', tg: 'Telegram', li: 'LinkedIn', card: 'Trade card', embed: 'Widget', before: 'Before sources were counted', unknown: 'Not known' },
    sourcesNote: 'Clicks and joins are live, every click counted. Some joins never count: your own wallets, wallets that traded on RXN before joining; others wait for the next statement. Trading: referrals with a counted trade in a weekly statement.',

    table: 'Your referrals',
    search: 'Search address or source',
    activeOnly: 'Active in period',
    // {day} the first day the referrals are counted one by one.
    tableNote: 'Each referral’s totals since {day}; «Active in period» follows the period above. Counted: trades in Hyperliquid’s daily file of RXN’s fees, within each trader’s 12 months. A referral shows here once they join or trade from that day on.',
    head: { who: 'Address', at: 'Joined', source: 'Source', volume: 'Volume', fees: 'RXN fees', earned: 'Your earnings', until: 'Earning until', last: 'Last counted trade' },
    sort: 'Sort',
    sortBy: 'Sort by {what}',
    out: 'No longer counted',
    never: 'No trade yet',
    // One line for the referrals who joined before the words: {n} how many.
    earlier: '{n, plural, one {# referral who joined earlier} other {# referrals who joined earlier}}',
    earlierWhy: 'Joined before RXN told traders that partners see a shortened address: shown together, never one by one',
    none: 'No referrals yet. Share your link: each trader who joins shows here after the weekly statement.',
    noMatch: 'No referral matches.',
    more: 'Show all {n}',
    privacy: 'Addresses are shortened and days are whole days, as the traders were told when they joined.',
    waiting: 'Your referrals, the chart and the sources show after your first weekly statement. Clicks and joins are live.',
  },

  closedTitle: 'Referral links open soon',
  closedLine: 'The terms are set. When links open, you’ll pick yours here and follow every trader and payout.',

  details: 'Details',
  rules: 'How it works',
  rule1: 'You earn {share} of the RXN fee paid by traders who join with your link, for {months} months from each trader’s first trade on RXN.',
  rule2: 'A trader joins by opening your link and confirming once in their wallet — a signature, no transaction. The first link they came with counts for {days} days, and it never changes after their first trade.',
  rule3: 'Only new traders count: a wallet that traded on RXN before it joined brings no share.',
  rule4: 'Your own wallets don’t count: not your link’s wallet, not wallets that trade with each other or send each other money on Hyperliquid, not wallets that invite each other.',
  rule5: 'Your traders pay the same fees as everyone.',
  rule6: 'Paid every Monday in USDC to the wallet that holds your link, once you’re owed {min} or more; less rolls into the next week. Each payment is sent by hand with a statement worked out from Hyperliquid’s daily record of RXN’s fees.',
  rule7: 'Only fees in that record count. Hyperliquid’s daily file of RXN’s fees stops around 12:10 UTC, so fees from trades later in the day are not counted. Only you see your figures: your page opens with a signature. Rules may change.',
  stepStart: '{share} to start',
  stepFrom: '{share} from {n} active',
  rule8: 'Your share grows with your active traders, not with volume: {steps}. The step is counted every {recount} days and holds until the next count.',
  rule9: 'An active trader has brought {usd} or more onto their account from an exchange or a bridge — money sent from another wallet, yours or anyone’s, never counts, and withdrawals are taken off — and traded on RXN on {days} different days in the last {window} days.',
  rule10: 'A reward that gives a trader RXN’s fee back returns RXN’s own part only: your share of that fee stays yours. A payout may wait for a check when many of your recent joins turn out to be one person’s wallets or your active traders jump at once; it stays owed to you.',
};

export default referrals;
