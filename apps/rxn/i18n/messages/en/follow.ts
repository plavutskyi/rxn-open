/**
 * «Follow»: English, the source. A person copies an agent's runner or a trader — their own budget, their own
 * account, their own limits. Plain words only: no promise of profit, losses said as plainly as gains, the money stays on
 * the person's account; nothing a trader has to look up (no «bps», no «mandate», no «turns»). `{budget}`, `{loss}`,
 * `{pct}`, `{day}` come already written («$1,000», «1.09%», «18 Nov»).
 */
const follow = {
  // The button on an agent's page and in the arena's table.
  button: 'Follow',
  // The card on an agent's page.
  title: 'Follow this agent',
  lead: 'Copy the trades of an account that runs it — your budget, your account, your limits.',
  loading: 'Reading who lets others follow…',
  failed: 'The leaders could not be read. Try again in a moment.',
  none: 'No one running this agent lets others follow yet.',
  leaderSince: 'Copyable since {day}',
  open: 'Follow',
  // The window: who, the budget, the loss limit, one button. The rest is one tap away.
  windowTitle: 'Follow {who}',
  eyebrow: 'Follow',
  runsAgent: 'runs this agent',
  trader: 'trader',
  close: 'Close',
  reading: 'Reading the leader’s last 30 days…',
  unread: 'The leader’s account could not be read. Try again in a moment.',
  budget: 'Budget',
  maxLoss: 'Loss limit',
  // One sentence of what will happen, in the person's own numbers — and the truth beside it.
  sum: 'The leader’s trades are copied in proportion to {budget}. The copy stops for good once it falls {loss} below its best result.',
  sumRisk: 'A gap or an outage can lose more. Losses are copied too.',
  // Behind the «i» by that sentence.
  about: 'How following works',
  stops: 'Every copied trade gets its own stop on Hyperliquid the moment it fills.',
  money: 'Your money stays on your Hyperliquid account. A copy never withdraws or moves it.',
  losses: 'A copy can fill at a worse price than the leader, or skip a trade.',
  holds: 'It holds up to {notional} at a time and ends on {day}.',
  shareNone: 'The leader earns nothing from your copy.',
  shareSome: 'The leader earns {pct} of RXN’s fee — only while your copy is above its best result.',
  // The fees, before the signature: one line; what it is made of — behind its «i».
  drag: 'A month of fees eats ≈ {pct} of your budget',
  dragUnread: 'Fees not counted yet: the leader’s month was not read.',
  dragNone: 'Fees not counted: the leader made no trades in 30 days to go by.',
  dragAbout: 'What the fees are made of',
  dragNote: 'About {exchange} to Hyperliquid and {rxn} to RXN a month, if the leader trades as in the last 30 days.',
  rate: 'RXN’s fee is {pct} of every copied order.',
  // «Details»: the leader's numbers and the settings, each with a default.
  details: 'Details',
  capital: 'Leader’s capital',
  trades: 'Trades in 30 days',
  volume: 'Volume in 30 days',
  leverage: 'Leverage',
  days: 'Days',
  daysN: '{n} days',
  markets: 'Markets',
  marketsNone: 'In 30 days the leader traded no market a copy can trade.',
  sign: 'Sign and follow',
  signing: 'Signing…',
  started: 'Following. The copy runs in this app while it is open.',
  desktop: 'A copy runs in the RXN desktop app, with the autopilot.',
  connect: 'Connect your wallet and turn trading on to follow.',
  // Why these numbers cannot be signed, by the engine's code.
  problem: {
    BUDGET: 'A budget of $100 at least.',
    LOSS: 'The loss limit can’t be more than the budget.',
    NOTIONAL: 'The loss limit is too small for this budget and leverage.',
    STOP: 'The loss limit is too small for a stop: raise it, or lower the leverage.',
    MARKETS: 'Pick 1 to 10 markets.',
    LEVERAGE: 'Leverage 1× to 3×.',
    MONEY: 'Amounts are dollars and cents, above zero.',
    KEY: 'Your RXN key ends sooner: pick fewer days, or turn trading on again for a new key.',
    other: 'These numbers can’t be signed. Change one and try again.',
  },
  // Why a start was refused.
  refused: 'Not started: {words}',
  // The portfolio's card of the person's copies.
  runsTitle: 'Following',
  runsNone: 'You follow no one.',
  status: { running: 'Copying', stopped: 'Stopped' },
  net: 'Result after fees',
  lost: 'Loss limit used',
  lostOf: '{used} of {max}',
  copied: '{n, plural, one {# trade copied} other {# trades copied}}',
  skipped: '{n, plural, one {# skipped} other {# skipped}}',
  holding: 'Holds {what}',
  mixed: '{coins}: you traded it by hand — the copy opens nothing more there.',
  // A close the leader’s exit asks of the copy, until it fills — and, stopped, what it left.
  exitOwed: 'Closing {what} after the leader — tried {n, plural, one {# time} other {# times}}.',
  exitLeft: 'Not closed after the leader when it stopped: {what}. It stays with its stop — close it yourself.',
  // When a close that did not fill goes again: `{when}` comes written («in 4 minutes», «now»).
  nextTry: 'Next try {when}.',
  exitWhy: {
    BOOK: 'Not filled: no one to trade with at the price.',
    ORACLE: 'Not filled: too far from Hyperliquid’s price.',
    VENUE: 'Not filled: Hyperliquid refused it.',
    SIGNER: 'Not sent: outside a limit you signed.',
    DUST: 'Under $10 beside your own coins, Hyperliquid takes no such order — close it by hand.',
  },
  rxnFees: 'RXN’s fees {usd}',
  until: 'Until {day}',
  stop: 'Stop',
  dismiss: 'Remove',
  // Why a copy ended.
  ends: {
    LOSS: 'Reached its loss limit and closed what it held.',
    EXPIRED: 'Its days ended. What it holds stays, with its stops.',
    HAND: 'Stopped by you. What it holds stays, with its stops.',
    STOP_ALL: 'Stopped by «Stop all».',
    KEY: 'The RXN key changed: the copy stopped.',
    PANIC: 'Stopped by «Panic».',
    REFUSED: 'An order outside its limits was refused: the copy stopped.',
    ELSEWHERE: 'Another window drives it.',
    SPENT: 'It used up its orders and closed what it held.',
  },
  // …and while it is still closing what it holds.
  closing: {
    LOSS: 'Reached its loss limit: closing what it holds.',
    SPENT: 'It used up its orders: closing what it holds.',
  },
  // Why a trade of the leader was not copied, by its code.
  skips: {
    STOPPED: 'the copy reached its loss limit',
    MARKET: 'not one of your markets',
    DAY_LOSS: 'the day’s loss reached',
    NO_CAPITAL: 'the leader’s capital not read',
    LEADER_CLOSED: 'the leader closed first',
    PRICE_MOVED: 'the price moved too far from the leader’s',
    BELOW_LOT: 'too small for the market’s lot',
    BELOW_MINIMUM: 'under Hyperliquid’s $10',
    POSITION: 'above your largest position',
    LEVERAGE: 'above your leverage',
    NO_POSITION: 'nothing to close',
    MIXED: 'you trade this market by hand',
    NOT_COPYABLE: 'the leader stopped letting others copy',
    NO_STOP: 'no stop could stand',
    UNREAD: 'not read in time',
    OFF: 'the autopilot was off',
    SIGNER: 'a limit you signed',
    DUST: 'under $10 beside your own coins',
    CLOSE_FIRST: 'the copy’s own close there did not fill first',
  },
  // A leader's own word on the portfolio.
  leaderTitle: 'Let others copy you',
  leaderLead: 'Sign once with your wallet: others may then copy your trades with their own money. You see none of their accounts and earn only what RXN’s rules say.',
  leaderOn: 'Copyable until {day}',
  leaderOff: 'Not copyable',
  leaderSign: 'Make me copyable',
  leaderWithdraw: 'Stop being copyable',
  // On an agent’s page: the person who runs it lists themselves as its leader.
  leaderTitleAgent: 'Let others copy you on {name}',
  leaderLeadAgent: 'You run {name}. Sign once with your wallet: others may then copy its trades with their own money. You see none of their accounts.',
  leaderSignAgent: 'Make me copyable on {name}',
  leaderOnAgent: 'Copyable as agent {n} until {day}',
  // Why a leader’s word was not saved, by the wallet’s or RXN’s answer.
  leaderFailed: {
    DECLINED: 'Not saved: you declined in your wallet.',
    ACCOUNT: 'Not saved: your wallet is on another account. Switch to this one and try again.',
    WALLET: 'Not saved: your wallet did not sign. Try again.',
    NETWORK: 'Not saved: RXN could not be reached, or your wallet is on another network. Try again.',
    NO_RUN: 'Not saved: you don’t run this agent. Run it first, then sign.',
    STALE: 'Not saved: the signature took too long. Sign again.',
    busy: 'Not saved: too many tries. Wait a minute.',
    other: 'Not saved: RXN did not take it. Try again later.',
  },
};

export default follow;
