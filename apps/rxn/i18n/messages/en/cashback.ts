/**
 * Cashback on trades through RXN: rxn.gg/rewards/cashback. Honest words only: the cashback is a part of
 * Hyperliquid's own fee on fills of orders placed through RXN, paid by RXN from its own fee; it is counted two days
 * after the trade; a claim is paid in USDC to the same wallet on Hyperliquid; nothing is a promise of profit. «RXN»,
 * «Hyperliquid» and «USDC» are names and stay as written.
 */
const cashback = {
  title: 'Cashback',
  // {share}: like «10%».
  metaTitle: 'Cashback: {share} of the trading fee back',
  // {share}: like «10%»; {min}: like «$10».
  description: 'Trade on RXN and get {share} of Hyperliquid’s fee back in USDC on every trade. Claim from {min}.',
  h1: 'Cashback',
  // {share}: like «10%»; {min}: like «$10».
  sub: 'Every trade through RXN returns {share} of Hyperliquid’s fee to you in USDC. Claim it any time from {min}.',
  // The three terms over the page: the figure is drawn large, the line under it.
  terms: {
    share: 'of Hyperliquid’s fee back on every trade',
    min: 'the least you can claim, in USDC',
    timeFigure: '48 h',
    time: 'each trade is counted within two days',
  },
  // While the programme has no store on this deployment.
  closedTitle: 'Cashback opens soon',
  closedLine: 'Your trades on RXN will count from the day it opens.',
  connectTitle: 'Your cashback',
  connectLine: 'Connect the wallet you trade with on RXN to see what you have earned.',
  // {name}: the wallet's name, like «MetaMask».
  connectWith: 'Connect {name}',
  connectTerminal: 'Use the wallet from the terminal',
  fine: 'Read only: nothing is signed, nothing is sent.',
  reading: 'Counting your trades…',
  wallet: 'Wallet',
  available: 'Available to claim',
  // {amount}: like «$14.40».
  claim: 'Claim {amount}',
  claiming: 'Sending…',
  // {amount}: like «$14.40»; {day}: a date.
  asked: 'Claim of {amount} sent on {day}. It is paid in USDC to this wallet on Hyperliquid.',
  // {left}: like «$3.20»; {min}: like «$10.00».
  toMin: '{left} more and you can claim: the least is {min}.',
  nothing: 'Nothing yet. Trade on RXN and your cashback starts counting.',
  lookup: 'Connect this wallet to claim.',
  earned: 'Earned',
  paidTotal: 'Paid out',
  trades: 'Trades counted',
  // {day}: a date.
  through: 'Trades counted up to {day}.',
  history: 'Claims',
  pending: 'Being paid',
  paid: 'Paid',
  again: 'Try again',
  errors: {
    busy: 'Too many tries. Wait a minute and try again.',
    hyperliquid: 'Hyperliquid did not answer. Try again in a minute.',
    closed: 'Cashback is not open yet.',
    open: 'Your last claim is still being paid.',
    // {min}: like «$10.00».
    'below-min': 'Less than {min} to claim.',
    other: 'Something went wrong. Try again.',
  },
  // {discount}: like «4%». Only where RXN's referral code on Hyperliquid is on.
  discount: 'On top of it: {discount} off Hyperliquid’s fees with RXN’s referral code. The terminal offers it before your first trade.',
  how: {
    title: 'How it works',
    one: 'Trade on RXN as usual: the terminal, the scalper’s desk, bots.',
    // {share}: like «10%».
    two: 'On each trade, {share} of Hyperliquid’s own fee comes back to you. RXN’s fee stays as it is.',
    three: 'A trade is counted within two days, once Hyperliquid publishes the day.',
    // {min}: like «$10».
    four: 'Press Claim from {min}: USDC is sent to this same wallet on Hyperliquid.',
  },
  foot: 'Cashback comes out of RXN’s own fee. It is not a promise of profit; trading carries risk of loss.',
  cupPaused: 'Joined the RXN Cup? Until its season ends, your perp trades through RXN fill its prize pool instead of cashback; spot trades earn cashback as ever.',
};

export default cashback;
