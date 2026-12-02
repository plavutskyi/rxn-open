/**
 * Words of predictions: English, the source. The Predictions tab — Hyperliquid's outcome markets (HIP-4) and AGG's
 * events — its grid, an event's page, the practice ticket and the live one. Event titles, outcome names and market
 * questions come from the venues' data and are never here; `{outcome}`, `{side}`, `{title}` and `{market}` are such names.
 * `{price}` is a price in cents as the venue quotes it («45.0¢»); `{amount}`, `{payout}`, `{total}` are dollars, already
 * written («$12.40»).
 */
const predictions = {
  /** Aria labels and headings of the tab itself. */
  tab: {
    name: 'Predictions',
    event: 'Event',
    allEvents: 'All events',
    ticket: 'Ticket',
    close: 'Close',
    // The phone's ticket sheet: its title while practice is on, else while it trades.
    sheetPractice: 'Demo',
    sheetTrade: 'Trade',
    tradingSoon: 'Trading opens soon',
    // On a build whose tab only reads: under the Yes and No prices.
    readSoon: 'Each share pays 1 USDC if it happens. Built on Hyperliquid.',
    down: 'Hyperliquid did not answer. Trying again.',
    goneTitle: 'This event is no longer open',
    goneLine: 'It settled or is no longer listed. Here is what trades now.',
  },
  /**
   * The boards over the grid. The first is every event as cards: never «Markets», the terminal's tab of every perp.
   * `ladder` — the ladder bot's board: never «Bots», the word the site's header already has.
   */
  boards: {
    markets: 'Events',
    fast: 'Fast',
    ladder: 'Ladder',
  },
  /** The orders of the list (one control), and the person's own lists beside the boards. */
  views: {
    label: 'Views',
    trending: 'Trending',
    // By the day's biggest move.
    movers: 'Movers',
    live: 'Live',
    // An order of the list while contests are in play: «Live · 3».
    liveCount: 'Live · {n}',
    ending: 'Ending soon',
    new: 'New',
    saved: 'Saved',
    mine: 'Mine',
  },
  /** The section's own page, rxn.gg/predictions: its title and words for a search and a link's preview. */
  page: {
    heading: 'Predictions',
    title: 'Predictions on Hyperliquid',
    description: 'Trade Yes or No on sports, crypto and the economy from the same balance as your perps. Live chances, order books and every fee before you click. Built on Hyperliquid.',
    pictureAlt: 'RXN Predictions — Yes or No on sports, crypto and the economy, from one balance with your perps. Built on Hyperliquid.',
  },
  /** An AGG event a link opens while the section lists Hyperliquid's own alone. */
  shelf: {
    closed: 'This event trades through another venue. New buys there are paused; shares you already hold stay in Mine, to sell or withdraw.',
    toMine: 'Open Mine',
  },
  /** The orders of the grid, in a select. */
  sorts: {
    label: 'Order',
    volume: 'Volume 24h',
    move: 'Biggest move 24h',
    ending: 'Ending soon',
    new: 'New',
  },
  /** An event's class, as a chip and over its title. */
  classes: {
    label: 'Classes',
    all: 'All',
    crypto: 'Crypto',
    economics: 'Economics',
    sports: 'Sports',
    politics: 'Politics',
    culture: 'Culture',
    // Stocks, indices and commodities.
    markets: 'Stocks & commodities',
    technology: 'Tech',
    other: 'Other',
  },
  /** The sports under «Sports» (leagues keep their own short names). */
  sports: {
    soccer: 'Football',
    'american-football': 'NFL',
    basketball: 'NBA',
    baseball: 'MLB',
    esports: 'Esports',
    sports: 'Other sports',
  },
  /** The grid of events. */
  browse: {
    search: 'Search events',
    events: 'Events',
    // The busiest event, large, over the grid.
    topEvent: 'Top event',
    openTitle: 'Open {title}',
    open: 'Open',
    // Followed by how many more cards there are.
    showMore: 'Show more',
    empty: 'No events here.',
    emptySaved: 'Nothing saved yet. Tap the star on an event to keep it here.',
    down: 'The markets did not answer. Trying again.',
    save: 'Save {title}',
    unsave: 'Remove {title} from Saved',
  },
  /** A card's foot and a related event's line. */
  card: {
    // The day's volume, written compactly: «$1.2M vol».
    volume: '{volume} vol',
    new: 'New',
    // How many outcomes more a question has than the card shows.
    more: '+{n} more',
    noTrades: 'No trades yet',
    // No one offers either side of the card's outcomes.
    noPrice: 'No offers yet',
    // Under a lone outcome's big percent.
    chance: 'chance',
  },
  /** When an event's next moment is, in a few words; a card's and an event page's. */
  time: {
    settling: 'Settling',
    started: 'Started',
    live: 'Live',
    inMinutes: 'in {m}m',
    inHours: 'in {h}h {m}m',
    inDays: 'in {d}d',
    // `{when}` is a time today («20:00») or a day («Nov 4»).
    starts: 'Starts {when}',
    // `{until}` is a time-to-go («in 2h 14m») or a day («Nov 4»).
    ends: 'Ends {until}',
  },
  /** How long ago, in a few words. */
  ago: {
    now: 'just now',
    minutes: '{n} min ago',
    hours: '{n} h ago',
    days: '{n} d ago',
  },
  /** A side to buy, and a chance as one rule reads it. */
  side: {
    yes: 'Yes',
    no: 'No',
    // A question's Yes or No on one of its outcomes.
    yesOn: 'Yes on {outcome}',
    noOn: 'No on {outcome}',
    // A side button for a screen reader: its name, the price it is bought at and what a dollar pays («1.61x»).
    label: '{name}{priced, select, yes {, {price}, pays {times}} other {}}{thin, select, yes {, thin market} other {}}',
    thinTitle: 'Thin market: few orders on either side',
    // A side offered only at 97¢ or more on a thin book: «Thin» stands in place of its price.
    farTitle: 'Thin market: offered only at 97¢ or more. The event’s book shows every order',
    // A side no one offers: in place of its price, said quietly.
    noPrice: 'No offers',
    // A chance shown as the last trade, because no one is quoting now.
    last: 'Last {price}',
    thin: 'Thin',
    thinMarket: 'Thin market',
    aboutChance: 'About this chance',
    // The side a question's No wins on: «not Barcelona».
    not: 'not {outcome}',
    // An outcome a venue titles as a level («↑ 120,000», «↓ 70,000»): `{price}` is the level in dollars, «$120,000».
    above: 'Above {price}',
    below: 'Below {price}',
    // A level of a question that asks what a price will touch («What price will Bitcoin hit?»): `{price}` as above.
    reaches: 'Reaches {price}',
    dips: 'Dips to {price}',
  },
  /** What the «i» beside a chance says: the rule as it applied. Never a forecast. */
  note: {
    pays: 'One {outcome} share pays $1 if it happens and nothing if not, so its price reads as the market’s chance.',
    model: 'This is a reading of the market’s price — not RXN’s forecast and not advice.',
    mid: '{chance} is the middle of the {outcome} book: bid {bid}, ask {ask}.',
    thinBoth: 'Bid {bid} and ask {ask} are {points} points apart: any single number would be a guess, so none is shown.',
    thinBuyers: 'Only buyers are in the book, at {bid}: any single number would be a guess, so none is shown.',
    thinSellers: 'Only sellers are in the book, at {ask}: any single number would be a guess, so none is shown.',
    lastTrade: 'The last trade was at {price}.',
    last: 'No one is quoting {outcome} now. The last trade was at {price}.',
    // `{ago}` is «5 min ago».
    lastAgo: 'No one is quoting {outcome} now. The last trade was at {price}, {ago}.',
    day: '{chance} is the middle of the {outcome} book as Hyperliquid listed it up to a minute ago; the live book is being read.',
    none: 'No quotes and no trades yet — no chance to read.',
  },
  /** An event's own page. */
  event: {
    back: 'Predictions',
    likeliest: 'Likeliest · {outcome}',
    chance: 'Chance',
    chanceOf: 'Chance · {outcome}',
    volume: 'Volume',
    volumeDay: '24h volume',
    starts: 'Starts',
    settlesBy: 'Settles by',
    settles: 'Settles',
    details: 'Details',
    rules: 'Rules',
    book: 'Order book',
    bookOf: 'Order book · {outcome}',
    related: 'Related events',
    // `{when}` is a day and a time in UTC: «Nov 2, 06:00».
    rulesSettlesBy: 'Settles by {when} UTC.',
    rulesPaysAgg: 'A winning share pays 1 {quote} on the venue it fills on.',
    rulesPays: 'A winning share pays 1 {quote}, automatically.',
    fullRules: 'Full rules',
    rulesAgg: 'A share costs its price and pays 1 {quote} if its side wins, 0 if it loses. It trades through AGG on the venue it fills on ({venues}), which settles it by its own rules.',
    rulesHip: 'A share costs its price and pays 1 {quote} if its side wins, 0 if it loses, less Hyperliquid’s fee — nothing to claim. You can sell it back at the book any time before.',
    // In place of the venues' names when none is known.
    itsVenue: 'its venue',
    settlesOn: 'Settles on {venues} · via AGG',
    settledBy: 'Settled by {source}',
    asVenue: 'As the venue settles it.',
    asDeployer: 'As the market’s deployer settles it on Hyperliquid.',
    resultDue: 'Result due by {when} UTC.',
  },
  /** One side's order book. */
  book: {
    label: 'Book',
    buyAt: 'Buy {price}',
    price: 'Price',
    shares: 'Shares',
    total: 'Total',
    spread: 'Spread',
    noQuotes: 'No quotes',
  },
  /** What the ticket buys, in a line: «Buy Yes · Barcelona». */
  ticket: {
    buy: 'Buy {side}',
    sellSide: 'Sell {side}',
    side: 'Side',
    amount: 'Amount',
    shares: 'Shares',
    // A field's unit while selling.
    sharesUnit: 'shares',
    buyOrSell: 'Buy or sell',
    buyWord: 'Buy',
    sellWord: 'Sell',
    // The shares a sum buys and their average price: «22 at 45.0¢».
    sharesAt: '{shares} at {price}',
    winIf: 'Win if {outcome}',
    youGet: 'You get',
    fee: 'Fee',
    fees: 'Fees',
    // The button once a sum buys shares: what it wins if the side wins.
    buyWin: 'Buy {side} → Win {payout}',
  },
  /** RXN's fee and the total on the live ticket: before anything is signed, in dollars. `{rate}` like «0.05». */
  fee: {
    rxn: 'RXN fee',
    hyperliquid: 'Hyperliquid fee',
    cost: 'Total cost',
    net: '{gain} net',
    about: 'RXN takes {rate}% of the order. The total cost and what a win pays are after every fee.',
  },
  /** Practice on an outcome: no wallet, nothing sent. */
  paper: {
    bought: 'Demo: {shares} {side} at {price}.',
    sold: 'Demo: sold {shares} {side} for {total}.',
    aboutFees: 'About demo fees',
    feesLine: 'The live ticket’s: on a buy, RXN {rxnBuy}%; on a sale, RXN {rxnSale}% and Hyperliquid {rate}%; on a win’s payout, Hyperliquid {rate}%. Each winning share pays 1 {quote} less that fee; a losing one pays nothing.',
    buyWin: 'Demo buy {side} → Win {payout}',
    buy: 'Demo buy {side}',
    // `{shares}` may be empty while nothing is typed.
    sell: 'Demo sell {shares} {side}',
    held: 'You hold {shares} {side} · cost {cost}',
    now: 'Now {value}',
    problems: {
      NO_AMOUNT: 'Type an amount.',
      NO_PRICE: 'No one is selling now. Try again in a moment.',
      BELOW_MINIMUM: 'Hyperliquid’s least order is $10.',
      DEPTH: 'The book holds less than that now.',
      NO_SHARES: 'You hold fewer shares.',
    },
  },
  /** Fast: the short price questions, one strip a market. */
  fast: {
    // `{when}` is «06:00» today or «Nov 6 08:00» later.
    settles: 'Settles {when} UTC',
    settlesNone: 'Settles —',
    endsIn: 'Ends in',
    toBeat: 'Price to beat',
    now: 'Now',
    difference: 'Difference',
    chance: 'Chance',
    up: 'Up',
    down: 'Down',
    // `{price}` is the level to beat in dollars, without its «$».
    upLabel: 'Up: {market} above ${price}',
    downLabel: 'Down: {market} not above ${price}',
    perp: 'Same view on the perp →',
    perpSide: '{side, select, long {Long} other {Short}} {market}',
    questions: '{market} questions',
    none: 'No short price questions on Hyperliquid right now.',
    // A countdown from a day on: «2d 4h».
    clockDays: '{d}d {h}h',
    // On the chart: the perp's line against the level.
    reading: 'Reading the perp…',
    beat: 'To beat ${price}',
    chartLabel: 'The perp’s last two hours against the level to beat',
  },
  /** The river of chances. */
  river: {
    thin: 'Thin market',
    thinShort: 'Thin',
    noTrades: 'No trades yet',
    // Over the point where the person entered; drawn in capitals.
    you: 'You',
  },
  /** An AGG event's ticket and order. */
  agg: {
    noPrice: 'No price right now. Try again in a moment.',
    noFill: 'This amount does not fill at the venues now.',
    aboutFees: 'About the fees',
    // A fee's line behind «i»: «Venue fees: $0.12».
    feeLine: '{label}: {amount}',
    notStated: 'not stated',
    notStatedCap: 'Not stated',
    // In place of the venues' names when the quote names none.
    theVenues: 'the venues AGG routes to',
    fillsOn: 'Fills on {venues}, through AGG. Each winning share pays 1 USDC; a losing one pays nothing.',
    preview: 'A preview: the price on signing may differ.',
    before: 'RXN’s fee and the venue’s, stated with the price. Fills on {venues}, through AGG.',
    fromOne: 'From $1.',
    /** The line before Confirm, and the fees behind «i», as AGG quotes them. */
    quote: {
      avg: 'Avg {price}',
      pays: 'Pays {amount} if it wins',
      youGet: 'You get {amount}',
      fees: 'Fees {amount}',
      feesPartly: 'Fees {amount} + not stated',
      feesNone: 'Fees not stated',
      feesNoGas: 'Fees {amount} + gas not stated',
    },
    fee: {
      contracts: 'Shares',
      contractsSold: 'Shares sold for',
      venue: 'Venue fees',
      gas: 'Network gas',
      bridge: 'Bridging',
      setup: 'One-time setup',
      referral: 'Referral',
      // `{rate}` is a percent: «0.5%».
      rxn: 'RXN fee {rate}',
      rxnNone: 'RXN fee not charged',
      rxnSell: 'RXN fee on a sell',
    },
    split: {
      gas: 'network',
      bridge: 'bridge',
      setup: 'one-time setup',
      referral: 'referral',
    },
    /** Signing in and the order itself. */
    balance: 'Predictions balance {amount}',
    sendTo: 'Send USDC on {chains} to {address}',
    copied: 'Address copied',
    deposit: 'Deposit USDC · {chains}',
    // A live quote the balance does not cover: the deposit comes first.
    short: 'Your predictions balance is below this order. Deposit USDC first.',
    connect: 'Connect a wallet to trade predictions.',
    noAnswer: 'RXN did not answer. Try again.',
    notStarted: 'The sign-in did not start.',
    declined: 'You declined in your wallet.',
    notSigned: 'Your wallet did not sign.',
    notTaken: 'AGG did not take the signature.',
    checkClosed: 'The check was closed before it finished.',
    noLive: 'No live price now.',
    noLiveAgain: 'No live price now. Try again in a moment.',
    orderNotTaken: 'The order was not taken.',
    orderUnknown: 'RXN did not answer: the order may or may not be in. Check your balance before you try again.',
    filled: 'Filled on {venues}.',
    theVenue: 'the venue',
    partly: 'Filled in part; the rest did not fill.',
    // `{error}` is the venue's own word.
    notFilledWhy: 'Not filled: {error}',
    notFilled: 'Not filled.',
    quickCheck: 'Quick check',
    signing: 'Sign in your wallet…',
    signIn: 'Sign in with wallet',
    confirm: 'Confirm · {total}',
    back: 'Back',
    reading: 'Reading the price…',
    checkFirst: 'Many people are signing in: AGG asks for a quick check first.',
  },
  /** The live ticket of an outcome market, on a build that trades. */
  live: {
    orderType: 'Order type',
    market: 'Market',
    limit: 'Limit',
    price: 'Price',
    max: 'Max',
    postOnly: 'Post-only — no RXN fee',
    // The line before the button. «\u00a0» is a space no line breaks at: keep a figure with its words.
    line: '{shares}\u00a0{side}\u00a0at\u00a0{price}\u00a0· ',
    win: 'Win\u00a0{payout}\u00a0if\u00a0{outcome}',
    get: 'You\u00a0get\u00a0{total}',
    fee: 'Fee\u00a0{fee}',
    feeUpTo: 'Fee\u00a0up\u00a0to\u00a0{fee}',
    noFee: 'No\u00a0fee',
    about: 'About this trade',
    aboutBuy: 'Each share pays 1 {quote} if {outcome}, less Hyperliquid’s fee at settlement, and nothing if not — paid by itself. Most it takes: {total}, at a price no worse than {price}. If {outcome}: {gain}.',
    aboutSell: 'Sold at the book’s bids, no worse than {price} a share. Fees {fees}: Hyperliquid {hl}%{most, select, yes { at most} other {}} on a sale, RXN {rate}%.',
    mainWindow: 'Trade from the main window.',
    connectFirst: 'Connect a wallet to place it — you review it before it is sent.',
    noKey: 'This browser did not read the RXN key. Reload the page.',
    readingAccount: 'Reading your account…',
    listed: 'This address cannot trade on RXN.',
    unfunded: 'Hyperliquid takes approvals only from an account that holds money.',
    deposit: 'Deposit',
    testUsdc: 'Get test USDC',
    depositHl: 'Deposit on Hyperliquid',
    // `{amount}` is dollars without its «$».
    spotNeeded: 'Shares are paid from spot: ${amount} more is needed there.',
    spotPerps: 'Your open perps keep ${amount} less margin.',
    aboutSpot: 'About moving to spot',
    spotWhy: 'Hyperliquid pays for outcome shares from your spot balance. Your wallet signs one move of ${amount} from your perps to spot — the RXN key cannot transfer funds. The money stays in your Hyperliquid account, and you can move it back on Hyperliquid any time.',
    spotWhyPerps: 'Your open perp positions keep that much less margin, and their liquidation prices move closer.',
    afterMove: 'Reading your balance after the move…',
    moveUnsure: 'Check your balance: the move may not have gone through.',
    paused: 'Trading is paused. You can still sell shares you hold.',
    confirmWallet: 'Confirm in your wallet…',
    move: 'Move ${amount} to spot',
    sending: 'Sending…',
    action: '{action, select, buy {Buy} other {Sell}} {side}',
    inSpot: '{amount} in spot',
    freeOnPerps: '{amount} free on perps',
    youHold: 'You hold {shares} {side}',
    inOrders: '{shares} in orders',
    orders: 'Your orders',
    order: '{action, select, buy {Buy} other {Sell}} {size} {side} · {price}',
    cancel: 'Cancel',
    cancelLabel: '{action, select, buy {Cancel buy {size} at {price}} other {Cancel sell {size} at {price}}}',
    act: '{action, select, buy {Buy} other {Sell}} {shares} {side}',
    reviewBuy: '{shares} shares at no worse than {price} · up to {total}',
    reviewSell: '{shares} shares at no worse than {price} · about {total}',
  },
  /**
   * The clean tab (`RXN_PREDICTIONS2`): where a market trades as one mark, the quick sums and the least that
   * goes, one line of a trade and its Details. «\u00a0» is a space no line breaks at: keep a figure with its words.
   */
  v2: {
    // The mark of where an event trades, said in full on hover and to a screen reader.
    venueHl: 'Hyperliquid’s own market — no go-between',
    venueAgg: 'Through AGG on {venues}',
    shares: '{shares}\u00a0{side}',
    aggShares: '{shares}\u00a0shares',
    win: 'Win\u00a0{payout}',
    get: 'You\u00a0get\u00a0{total}',
    fee: 'Fee\u00a0{fee}',
    feeUpTo: 'Fee\u00a0up\u00a0to\u00a0{fee}',
    feesAll: 'Fees\u00a0{amount}',
    noFee: 'No\u00a0fee',
    details: 'Details',
    average: 'Average price',
    noWorseBuy: 'No worse than',
    noWorseSell: 'No lower than',
    mostItTakes: 'Most it takes',
    youGet: 'You get about',
    ifWins: 'If {outcome}',
    fees: 'Fees',
    feesSell: 'RXN {rxn}% · Hyperliquid {hl}%{most, select, yes { at most} other {}}',
    pays: 'A winning share pays 1 {quote}, less Hyperliquid’s fee at settlement; a losing one pays nothing.',
    // A sum under the least that goes, and the button that sets the least.
    least: 'Too small for this market',
    useLeast: 'Use {amount}',
    max: 'Max {amount}',
  },
  /** AGG from the person’s own wallet (`RXN_AGG_SELF_CUSTODY`): where a trade is paid from and each signing step. */
  self: {
    saleNotHeld: 'Your wallet doesn\'t hold these shares as AGG reads them now. Nothing was signed.',
    saleMarkets: 'Could not check which market this sale sells. Nothing was signed; try again in a minute.',
    saleUnconfirmed: 'Polymarket did not confirm this market just now. Nothing was signed; try again in a minute.',
    saleRoute: 'AGG priced this sale on another market than the one you hold. Nothing was signed; try again in a minute.',
    saleElsewhere: 'This sale would fill on {venues}; from your own wallet we sell on Polymarket only for now.',
    bought: 'Bought {shares} {side}',
    boughtAverage: 'avg {price}',
    toPosition: 'See position',
    from: 'Paid from your Hyperliquid account or wallet — no AGG balance',
    feeWaived: 'no RXN fee on this trade',
    agent: 'Approve AGG’s Hyperliquid key in your wallet…',
    agentAsk: 'First, one signature: AGG gets a key that can place orders on your whole Hyperliquid account, perps too, for 90 days. It can never withdraw. The key stays sealed in this browser; turn it off any time.',
    waiting: 'Waiting for the venue…',
    step: {
      order: 'Sign the order in your wallet…',
      fee: 'Sign the trade’s fee in your wallet…',
      referral: 'Optional: sign the Hyperliquid referral…',
      funding: 'Sign moving funds for this trade…',
      approval: 'Send the token approval from your wallet (network fee)…',
      builder: 'Sign AGG’s Hyperliquid builder fee, once…',
      safe: 'Sign the Safe transaction in your wallet…',
      setup: 'Sign the venue’s setup in your wallet…',
    },
    declined: 'A signature was declined before anything went: nothing was sent.',
    declinedOnChain: 'A signature was declined: no trade was made. An approval your wallet already sent stays on its network.',
    agentNot: 'Hyperliquid did not take the trading approval. Try again.',
    cannot: 'Your wallet cannot sign this step. Nothing was sent.',
    refused: 'This step asks for more than this trade, or for something it does not need. Nothing was signed or sent.',
    region: 'This market is not open to buyers in your country: the venue does not take orders from there. Nothing was signed or sent.',
    fundsMoved: 'Money moved for this trade stays yours: look in your wallet on the venue’s network, or in your Polymarket wallet.',
    addChain: 'Add the network your wallet is asked for, then try again.',
    expired: 'A step ran out of time. Quote again.',
    unknownEnd: 'AGG has not said how this ended yet. Check your positions before buying again.',
    short: 'Not enough in your Hyperliquid account or wallet for this. Add funds or spend less.',
    fit: 'Your Polymarket wallet holds {have}. Buy for {fit} instead?',
    fitBuy: 'Buy for {fit}',
    fitNone: 'Your Polymarket wallet holds {have}, not enough for this buy. Add funds or lower the sum.',
    elsewhere: 'This buy would fill on {venues}; from your own wallet we buy on Polymarket only for now.',
    unchecked: 'Could not check which market this buy names. Nothing was signed; try again in a moment.',
    cannotFill: 'This cannot be filled right now. AGG says: {why}',
    blocked: 'This cannot be filled from your wallet. AGG says: {why}',
    agentOn: 'AGG can place Hyperliquid orders for this account',
    turnOff: 'Turn off',
    turnedOff: 'Turned off: AGG can no longer place orders for you.',
    notTurnedOff: 'Not turned off — the key still works. Try again.',
  },
  /** «Mine» (the clean tab) and the position over an event's ticket. */
  position: {
    title: 'Your position',
    shares: 'Shares',
    average: 'Average',
    now: 'Now',
    value: 'Value',
    result: 'Result',
    cashOut: 'Cash out',
    hold: 'Hold to result',
  },
  mine: {
    connect: 'Connect a wallet to see what you hold.',
    unread: 'Your positions could not be read just now. Try again in a moment.',
    none: 'Nothing held yet. Buy Yes or No on any event.',
    held: '{shares} {side}',
    sell: 'Sell',
  },
  held: {
    line: 'You hold {shares} {side} · {value}',
    sellAll: 'Sell all',
    moved: 'The bid moved. Press Sell all again.',
    sellPart: 'Sell {shares} now',
    belowLeast: 'Below Hyperliquid’s $10 least order even at the bid. Hold to the result, or sell with a limit at {price} or higher.',
    thin: 'The book is too thin to sell these now. Hold, or sell with a limit at {price} or higher.',
    noBid: 'No one bids for these now. Hold to the result, or set a limit.',
    holdOnly: 'Below Hyperliquid’s $10 least order even at the bid, and too few shares for any limit to reach it. Hold them to the result.',
  },
};

export default predictions;
