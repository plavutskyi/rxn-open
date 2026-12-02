/**
 * Words of «one sentence → a bot»: English, the source. rxn.gg/autopilot opens on one field; a model sorts the
 * person's words into a template, RXN's engine checks every number, and the card says what was understood before
 * anything starts. Never a promise: the test on history is «Simulation, not results», a loss as plain as a gain.
 * `{amount}`, `{budget}`, `{loss}`, `{net}`, `{fees}`, `{drawdown}`, `{worst}`, `{limit}`, `{need}`, `{holds}`, `{risk}`,
 * `{total}`, `{account}`, `{min}` are dollars already written («$50.00»); `{price}`, `{stop}`, `{lower}`, `{upper}` are
 * prices already written; `{coin}`, `{market}` — a market's ticker; `{template}` — `dca`, `trend` or `grid`; `{every}` —
 * hours between a DCA's buys (1, 4, 8, 24, 168); `{code}`, `{ask}` — codes; `{fields}` — a list already joined in the
 * page's language; the rest — numbers.
 */
const sentence = {
  /** rxn.gg/autopilot's line under its title where this is the page's only part. */
  pageSub: 'Say it in one sentence. RXN makes the bot, tests it on the last 30 days and starts it in Demo, with no money.',
  title: 'Say what your bot should do',
  placeholder: 'Buy BTC for $50 every day until it falls 10%',
  build: 'Make the bot',
  reading: 'Reading…',
  /** Three sentences to tap; the grid's two prices come from the price now. */
  examples: 'Try',
  example: {
    dca: 'Buy BTC for $50 every day until it falls 10%',
    trend: 'Follow the trend on SOL, risk $5 a trade',
    grid: 'Keep a grid on ETH between {lower} and {upper}',
  },
  note: 'An AI model from Anthropic reads your sentence. It gets the sentence only, never your wallet. RXN does not keep it. RXN’s engine checks every number, and nothing starts until you press a button.',
  /** Under the note: the way to the Privacy Policy's row on who reads the sentence. */
  privacy: 'How your sentence is handled',
  /** The card. */
  understood: 'Here is what I understood',
  bot: '{template, select, dca {DCA on {coin}} trend {Trend on {coin}} other {Grid on {coin}}}',
  about: '{template, select, dca {Buys a set amount on a schedule and sells everything at its stop price.} trend {Opens a trade when the price breaks out and closes it at its stop.} other {Buys low and sells high on lines between two prices.}}',
  rows: {
    buys: 'Buys',
    buysValue: '{amount} of {coin} {every, select, 1 {every hour} 4 {every 4 hours} 8 {every 8 hours} 24 {every day} other {every week}}, {buys, plural, one {# time} other {# times}}: {budget} in all',
    stop: 'Stops at',
    stopValue: '{price}. It sells everything there.',
    cap: 'No buy above',
    trades: 'Trades',
    tradesValue: '{sides, select, long {Long only} short {Short only} other {Long and short}}, {frame} candles, {signal, select, cross {on a cross of two averages} other {on a breakout of the last 20 candles}}',
    perTrade: 'Risk a trade',
    leverage: 'Leverage',
    leverageValue: '{leverage}×, isolated',
    range: 'Range',
    rangeValue: '{lower} to {upper}, {lines} lines',
    order: 'Each order',
    orderValue: '{amount}. {side, select, short {It sells first.} other {It buys first.}}',
    gridStop: 'Stops at',
    gridStopValue: '{price}. It closes everything there.',
    loss: 'Most it can lose',
    lossValue: '{loss}. More in a gap or outage.',
  },
  assumed: 'You did not say {fields}. The template set {count, plural, one {it} other {them}}.',
  field: {
    amount: 'the amount',
    every: 'how often',
    buys: 'how many buys',
    cap: 'the price cap',
    stop: 'the stop price',
    maxLoss: 'the loss limit',
    range: 'the range',
    lines: 'the number of lines',
    leverage: 'the leverage',
    side: 'the direction',
    perTrade: 'the risk a trade',
    frame: 'the candle size',
    signal: 'the signal',
  },
  /** A number the person wrote in words was not taken. */
  digits: 'Write numbers in digits: “$30”, not “thirty dollars”.',
  test: {
    reading: 'Testing it on the last 30 days…',
    line: 'Last {days} days: {net} after {fees} in fees. Deepest drop: {drawdown}.',
    badge: 'Simulation, not results',
    limit: 'It would have hit its loss limit on {date} and stopped there.',
    anchored: 'The test sets its prices as far from the price 30 days ago as they are from the price now.',
    idle: 'No trade in these 30 days.',
    failed: 'The test on history could not be read.',
    again: 'Test again',
  },
  startDemo: 'Start in Demo',
  demoNote: 'Demo trades on paper at live prices. No money.',
  change: 'Change',
  goLive: 'Go live: five steps and your signature',
  /** One question back to the person. */
  ask: '{ask, select, MARKET {Which market? Name one, like BTC or ETH.} TEMPLATE {What should it do: buy on a schedule, follow the trend, or keep a grid between two prices?} other {I did not get that. Say what to trade, on which market and for how much.}}',
  error: '{code, select, limit {Too many tries. Try again in {minutes, plural, one {# minute} other {# minutes}}.} unavailable {Reading sentences is not available right now. Try again later.} markets {Hyperliquid’s markets could not be read. Try again in a moment.} other {That did not work. Try again.}}',
  /** The engine's refusals, one a line. */
  refused: 'RXN can’t make this bot',
  refusal:
    '{code, select, MARKET_UNKNOWN {{market} is not a market on Hyperliquid that bots can trade.} MARKET_DEX {{market} is not one of Hyperliquid’s own perps. These bots trade only those.} MARKET_THIN {{market} is too thin for a bot: too little trading and open interest.} NO_PRICE {The price of {market} could not be read. Try again in a moment.} LEVERAGE {{asked}× is above the limit. {bot, select, dca {A DCA bot runs at {max}×.} trend {A trend bot runs at up to {max}× on this market.} other {A grid runs at up to {max}× on this market.}}} BELOW_MINIMUM {{asked} is under Hyperliquid’s minimum of {min} an order.} BUYS {A DCA bot makes from 1 to {max} buys.} TOTAL {{total} does not pay for one buy of {amount}.} HORIZON {That is {asked} days of buying. A bot runs for {days} days at most.} CAP {The price cap must be a price above zero.} STOP_LINE {The stop price ({stop}) must be below the price now ({price}) and below the price cap.} STOP_DROP {A fall of {asked}% is not a stop. It must be under 100%.} PER_TRADE {The risk a trade ({risk}) is above the loss limit ({limit}).} LOSS_SMALL {A loss limit of {limit} is too small to place one order. Use at least {min}.} RANGE {A grid needs two prices: the bottom and the top of its range.} OUTSIDE {The price now ({price}) is outside {lower} to {upper}. A grid starts with the price inside its range.} LINES {A grid has from {min} to {max} lines. You asked for {asked}.} TOO_DENSE {These lines are closer than the market’s price step. Use fewer lines or a wider range.} FEES {Each step would earn less than its fees. Use fewer lines or a wider range.} WORST_CASE {Its worst case is {worst}, above your loss limit of {limit}. Raise the limit or make the bot smaller.} HOLDS {It would hold {holds}. A bot holds at most 20 times its loss limit, so {limit} is too low. Use at least {need}.} ACCOUNT {It could lose {limit}, more than the account holds ({account}).} MARKET_TAKEN {Another bot already runs on {market}. One market, one bot.} other {The engine refused it ({code}).}}',
  /** In the terminal, when «Start in Demo» could not start it there. */
  demoRefused:
    '{code, select, NOT_FLAT {Demo holds a position or an order on {coin}. Close it, then start the bot in Algo.} RUNNING {A bot already runs on {coin} in Demo. Stop it first.} ELSEWHERE {Demo is open in another tab. Start the bot there.} LOST {Part of the bot did not arrive: {fields}. Nothing started. Set it in Algo.} LATE {That bot waited too long and did not start. Make it again, or set it in Algo.} TIMEOUT {Demo did not open {coin} in time. Start the bot in Algo.} other {The bot did not start in Demo. Set it in Algo.}}',
};

export default sentence;
