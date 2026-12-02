/**
 * Words of landing: English, the source. rxn.gg's front page (`components/landing/`) — «the landing 3», top to
 * bottom. Honest words only: no promise of gain and no count of markets written by hand (`lib/landing.test.mjs` holds
 * them to it). Market names, «RXN», «Hyperliquid», «Guard», «MCP» and «USDC» stay as they are in every language.
 */
const landing = {
  nav: {
    // aria-label of the page's main navigation.
    label: 'Main',
    // aria-label of the RXN logo, a link to the top of the page.
    brand: 'RXN, top of the page',
    // aria-label of the X (Twitter) icon link.
    x: 'RXN on X',
    // aria-label of the burger button that opens the menu on a phone.
    menu: 'Menu',
    leaderboard: 'Leaderboard',
  },
  cta: {
    // The orange button, ≤ 16 chars.
    open: 'Open terminal',
    // The hero's and the final screen's orange button while trading is open, ≤ 20 chars.
    start: 'Start trading',
    // The second button: Demo — practice money on live prices, no wallet.
    demo: 'Try Demo',
    // Screen-reader name of the hero's desk, itself a link to the terminal.
    openFull: 'Open the terminal',
    // Practice = paper trading on live prices, no money.
    practice: 'Demo on live prices',
    // On a phone, under a long section's first lines: the rest of it.
    more: 'Show more',
  },
  // A partner's link (rxn.gg/r/<code>), above the hero's buttons: {code} is the partner's word as in their link, e.g. «kiyo».
  // Demo needs no wallet and opens on Bitcoin, never on the hero's market: Demo trades Hyperliquid's own perps only.
  invite: {
    line: 'Invited by {code}. Try Demo first: Bitcoin at live prices, no wallet needed.',
  },
  hero: {
    // The H1, two lines. {market} is a market's name that changes every few seconds (NVDA, Gold, Tesla, Oil, S&P 500) —
    // keep it at the start if the grammar allows; <line>…</line> is one line on a wide screen. The second line says RXN's
    // markets never close: short, a fragment like the first. {when} is the day in New York as the reader opens the page:
    // «sat» and «sun» on a weekend, «other» on a weekday and wherever the day is not known yet — always true.
    title: '<line>{market} {when, select, sat {on a Saturday} sun {on a Sunday} other {around the clock}}.</line> <line>No days off.</line>',
    // The same H1 as plain text, for search and screen readers: its «other» day, true on any day.
    titlePlain: 'NVDA around the clock. No days off.',
    // The markets {market} takes in turn, split by « · ». Translate Gold and Oil; tickers stay.
    rotate: 'NVDA · Gold · Tesla · Oil · S&P 500',
    // Under the H1: what RXN adds to the markets it shows. «Guard» stays as it is (the stop RXN places before
    // liquidation); «the ticket» is the order form.
    sub: 'Every Hyperliquid market in one terminal. Guard before liquidation, the whole cost before you click.',
  },
  status: {
    // The hero's chip: the US stock exchange's state. {state} is status.state.
    nyse: 'NYSE <b>{state}</b>',
    state: '{state, select, open {open} other {closed}}',
    // After the chip: the time in New York now, {time} like «Sun 3:12 AM».
    newYork: 'New York {time}',
    // Shown (hidden) before the browser reads its clock; same form as {time} above.
    timeFallback: 'Mon 9:30 AM',
    // The chip's last word: RXN trades whatever the exchange's state.
    rxn: 'RXN open',
  },
  ticker: {
    // aria-label of the moving strip of markets under the hero.
    label: 'Markets, live from Hyperliquid',
  },
  safety: {
    // Two lines: the line break stays.
    title: 'A terminal.\nNot a custodian.',
    link: 'How the trading key works',
    // The three boxes, left to right; «tag» is a short capitals label above each title.
    wallet: { tag: 'Your wallet', title: 'You sign everything', line: 'Deposits and withdrawals happen only on Hyperliquid, signed by you. One signature turns on a trading key.' },
    // {min}, {max}: how many days the RXN key lives (1 to 7).
    terminal: { tag: 'RXN terminal', title: 'Trades, never withdraws', line: 'Charts, book, ticket and Guard. It holds a trade-only key that lives {min} to {max} days, then you sign again.' },
    account: { tag: 'Hyperliquid account', title: 'Your money stays here', line: 'Your margin and positions sit in your own Hyperliquid account, in your name. Matching and settlement happen there.' },
    // The arrows between the boxes: what passes from one to the next.
    signs: 'Signs the key',
    sends: 'Sends orders',
    // Under what the key can and can never do, always: trading carries risk, and Guard can fill worse (risk line, on view).
    fine: 'Trading carries risk: in a fast market Guard can fill at a worse price.',
    can: {
      title: 'The RXN key can',
      orders: 'Place and cancel your orders',
      guard: 'Set a Guard stop',
      close: 'Close positions',
    },
    never: {
      title: 'It can never',
      withdraw: 'Withdraw funds',
      transfer: 'Transfer funds',
      // {max}: the longest the key lives, in days.
      outlive: 'Outlive {max, plural, one {# day} other {# days}}',
    },
  },
  markets: {
    title: 'Every market.\nOne screener.',
    // Under the live counts, always: stocks and indices here are perps, not shares (risk line, on view).
    shares: 'Stocks and indices here are perps that track the price, not shares.',
    seeAll: 'See every market',
    // The table's last line: the figures are Hyperliquid's, now.
    live: 'Live from Hyperliquid',
  },
  screener: {
    // Under four live counts of markets; the last three add up to the first.
    counts: {
      all: '{n, plural, one {market} other {markets}}',
      stocks: 'US {n, plural, one {stock} other {stocks}}, 24/7',
      crypto: 'crypto {n, plural, one {perp} other {perps}}',
      other: '{n, plural, other {indices, commodities, FX and more}}',
    },
    // aria-label of the live table.
    label: 'Markets, live from Hyperliquid',
    // aria-label of the row of kinds above the table.
    kinds: 'Kind of market',
    tabs: { all: 'All', crypto: 'Crypto', stocks: 'Stocks', indices: 'Indices', commodities: 'Commodities', fx: 'FX' },
    // One market's kind, under its name in the table: «BTC · Crypto».
    kind: { crypto: 'Crypto', stocks: 'Stock', indices: 'Index', commodities: 'Commodity', fx: 'FX', preipo: 'Pre-IPO', rates: 'Rate' },
    // Column heads of the table.
    market: 'Market',
    price: 'Price',
    change: '24h',
    volume: 'Volume',
    funding: 'Funding / h',
    // While the feed is read.
    loading: 'Reading the markets…',
    // The screener's markets by the names a reader of this language knows them.
    names: { btc: 'Bitcoin', nvda: 'NVIDIA', gold: 'Gold', sp500: 'S&P 500', eth: 'Ether', oil: 'Crude oil (WTI)', tsla: 'Tesla', eur: 'EUR/USD' },
  },
  weekend: {
    // Two lines: the line break stays.
    title: 'Open all\nweekend.',
    // Beside the big «65½»: the hours from Friday's close to Monday's bell.
    hours: "hours from Friday's close to Monday's bell. Stocks, gold and oil keep trading.",
  },
  clock: {
    // Short day names on the weekend's line, ≤ 4 chars. {day}: fri, sat, sun or mon.
    dayShort: '{day, select, fri {Fri} sat {Sat} sun {Sun} other {Mon}}',
    // A moment's hour: {day} is clock.dayShort, {time} like «16:00».
    when: '{day} {time}',
  },
  moments: {
    // Each moment's «tag» follows its hour in capitals: «FRI 16:00 · 24/7».
    closed: {
      tag: '24/7',
      title: "Wall Street closes. RXN doesn't.",
      line: 'Stocks, gold and oil keep trading through the night and the weekend. The ticket tells you when the US session opens again.',
    },
    scalp: {
      tag: 'Scalp',
      title: 'One-second candles at 3 a.m.',
      line: 'Tick and one-second charts, the book and the tape — live while the city sleeps.',
    },
    guard: {
      tag: 'Guard',
      title: 'Your stop stands watch.',
      line: 'Wherever a position can be liquidated, Guard rides between your entry and liquidation. On by default.',
    },
    practice: {
      tag: 'Demo',
      title: 'Rehearse with Demo money.',
      line: "Hyperliquid's own perps at live prices, with the terminal's ticket and its fees, before your money is in.",
    },
    bell: {
      tag: 'Your account',
      title: "The bell rings. You're already in.",
      line: 'The same chart, the same book, the same account, from Friday’s close to Monday’s open.',
    },
  },
  figure: {
    // A multiple, like «20×».
    times: '{n}×',
    // «Up to» a multiple, like «up to 60×».
    upTo: 'up to {n}×',
    days: '{n, plural, one {# day} other {# days}}',
    // A short count of days, like «30d», for a big figure.
    daysShort: '{n}d',
  },
  tools: {
    title: 'Built for\nthe next tick.',
    scalp: {
      tag: 'Scalp view',
      title: 'One-second candles. Trades at every price.',
      // Alt text of the real shot of the Scalp view's order book.
      alt: "RXN's Scalp view: the order book on the exchange's own step, with the trades at each price",
    },
    risk: {
      tag: 'Size from risk',
      title: 'Pick your risk. The ticket sizes the order.',
      // {size} like «0.0118 BTC», {stop} like «74,950».
      result: '= {size}',
      stop: 'stop {stop}',
    },
    guard: {
      tag: 'Guard',
      // {share} like «80%».
      title: 'A stop {share} of the way to liquidation.',
      line: 'Placed on Hyperliquid itself, on every position that can be liquidated. On by default.',
      entry: 'Entry',
      liq: 'Liq.',
    },
    chase: {
      tag: 'Chase and scale',
      title: 'Post-only orders that follow the price.',
      // Alt text of the real shot of Chase in the ticket's «More options».
      alt: "Chase in the RXN ticket's More options: a post-only order that follows the price up to a limit",
    },
    desk: {
      tag: 'Your desk',
      title: 'Arrange it once. Keep it.',
      // The card's picture: a real frame of the terminal on a computer.
      alt: 'The RXN terminal on a computer: chart, order book, trades and ticket on one screen',
    },
  },
  predictions: {
    eyebrow: 'Predictions',
    title: 'Trade the event, too.',
    open: 'Open Predictions',
    // The card's live event: over it while it is live; while the list is read; with nothing to show.
    live: 'Live now',
    loading: 'Reading the markets…',
    none: 'No live price to show right now. The full list is one tap away.',
  },
  cost: {
    title: 'See the whole cost\nbefore you click.',
    cap: "RXN's fee is on top of Hyperliquid's own. TWAP orders carry no RXN fee.",
    more: 'How the fee works',
  },
  fees: {
    // What each fee is for, beside its figure as a percent of the order («0.02%»; also on rxn.gg/docs).
    what: {
      standard: 'crypto and standard markets',
      // Growth mode: a lower fee a market's deployer turns on; most stock markets have it.
      growth: 'markets in growth mode, most stocks among them',
      postOnly: 'post-only limit orders you place',
      algo: 'post-only orders of a chase or a scale',
    },
  },
  calc: {
    title: 'What would RXN charge?',
    size: 'Position size',
    kind: 'Order type',
    // The four kinds of order, short, for buttons.
    kinds: { standard: 'Standard market', growth: 'Growth mode', algo: 'Chase / scale', postOnly: 'Post-only limit' },
    fee: 'RXN fee',
    // {rate} like «0.02%», {size} like «$10,000».
    of: '{rate} of {size}',
  },
  agents: {
    eyebrow: 'Agents',
    // A tag beside «Agents»: the agents' server is not out for everyone yet.
    early: 'Early access',
    // A tag beside «Agents»: agents may read but not trade on this site yet.
    readOnly: 'Read-only for now',
    title: 'Give your agent a budget.\nNot your keys.',
    figures: {
      tools: 'tools to read markets',
      days: 'longest mandate',
      withdraw: 'ways to withdraw',
    },
    mandate: {
      // aria-label of the example card.
      label: 'An example of the limits you sign for an agent',
      head: 'Agent limits',
      tag: 'Example',
      loss: 'Loss limit',
      size: 'Positions up to',
      guard: 'Guard',
      guardValue: 'Before any liquidation',
      note: 'Signed once by your wallet. Closing always goes through.',
    },
    board: {
      title: 'Or pick one from the board',
      // {n}: how many fills an agent needs before it is ranked.
      ranked: 'Ranked after {n} real fills',
      // A tag on an agent with too few fills to be ranked.
      fresh: 'New',
      // What each house agent trades, then «up to {n}×» (figure.upTo).
      'funding-harvest': 'Any market',
      'trend-rider': 'BTC and ETH',
      'earnings-guard': 'US stock perps',
      'weekend-index': 'S&P 500 perp',
    },
    link: 'Browse agents',
  },
  // The Demo block: practice money on Hyperliquid's own perps, no wallet. No season, no board, no points: none is open.
  practice: {
    eyebrow: 'Demo',
    title: 'Practice before you go live.',
    // {balance} like «$10,000».
    line: "{balance} of Demo money on Hyperliquid's own perps. No wallet needed.",
    figures: {
      balance: 'Demo balance',
      // Beside «60×»: the fastest the replay of yesterday's market runs.
      replay: "top replay speed for yesterday's market",
    },
  },
  partners: {
    // {share} like «25%».
    title: 'Bring traders.\nEarn {share} of the fee.',
    line: 'of the RXN fee your traders pay, for {months, plural, one {# month} other {# months}} from their first trade.',
    // Beside «Open Referrals», always: the share is for new traders only.
    fine: "Only new traders count. Your own wallets don't.",
    steps: {
      share: { title: 'Share your link' },
      trade: { title: 'They trade on RXN' },
      paid: { title: 'You get USDC' },
    },
    go: 'Open Referrals',
    creators: {
      tag: 'Agent creators',
      line: "of the RXN fee your agent's trades pay, win or lose. Ranked by real fills.",
      go: 'Build an agent',
    },
  },
  // «From the blog»: the three newest articles of rxn.gg/news, before Start. An article's own title, rubric and
  // line are the blog's and stay as it writes them.
  blog: {
    eyebrow: 'Blog',
    title: 'Markets in numbers.',
    // The link to the whole blog.
    all: 'All posts',
    // On a page in another language, beside an article's rubric: the blog is written in English.
    english: 'In English',
    // An article's day, UTC: {day} like «3», {month} the month's short name («Nov»), {year} like «2026».
    day: '{day} {month} {year}',
  },
  start: {
    title: 'Four steps to your first trade.',
    connect: { title: 'Connect', line: 'The EVM wallet you already use — Rabby, MetaMask or any other.' },
    // Money comes before the key: Hyperliquid takes the key's approval only from an account that holds money.
    fund: { title: 'Add money', line: 'From any network, in about a minute. It stays in your own Hyperliquid account.' },
    enable: { title: 'Turn on trading', line: "One signature. A key that can trade and can't withdraw." },
    trade: { title: 'Trade', line: 'Size from the risk you pick. Guard before liquidation, by default.' },
    // Shown instead of the steps while trading is paused on the site.
    paused: 'Trading opens soon',
    pausedLine: 'Every market is live in the terminal now. No wallet needed to look.',
  },
  faq: {
    title: 'Questions',
    docs: 'Read the docs',
    money: {
      q: 'Where is my money?',
      a: 'In your own Hyperliquid account, in your name. RXN never holds it. Deposits and withdrawals happen only on Hyperliquid, signed by your wallet.',
    },
    key: {
      q: 'Can the RXN key withdraw?',
      // {min}, {max}: how many days the key lives.
      a: "No. It can trade; it can't withdraw or transfer, and it lives {min} to {max} days. The trades it places can still lose margin.",
    },
    wallet: {
      q: 'Do I need a wallet to look?',
      // {balance} like «$10,000».
      a: 'No. Every market, the chart and the book open without one, and Demo gives you {balance} on live prices. Connect only when you want to trade live.',
    },
    cost: {
      q: 'What does it cost?',
      // {standard}, {growth}, {algo}, {postOnly}: the fees as a percent of the order («0.02%»), as under fees.what.
      a: "Hyperliquid's fee plus RXN's: {standard} on crypto and standard markets, {growth} on markets in growth mode, most stocks among them, {algo} on post-only orders of a chase or a scale, {postOnly} on post-only limit orders you place. The ticket shows the total before you sign.",
    },
    stocks: {
      q: 'Are the stocks real shares?',
      a: "No. They're perpetual contracts that track the price: no ownership, dividends or votes.",
    },
    sunday: {
      q: 'How do stocks trade on a Sunday?',
      a: 'Stock perps on exchanges built on Hyperliquid trade around the clock. Outside US hours the price comes from their own order books, so moves and spreads can be wider. The ticket tells you when the US session opens again.',
    },
    guard: {
      q: 'Is Guard a sure exit?',
      // {share} like «80%».
      a: 'No. Guard is a stop on Hyperliquid, {share} of the way from entry to liquidation. In a fast market a stop can fill at a worse price.',
    },
    independent: {
      q: 'Is RXN part of Hyperliquid?',
      a: "No. RXN is an independent terminal built on Hyperliquid's public API. Orders go to Hyperliquid and settle there.",
    },
  },
  final: {
    // The last screen's heading by the US exchange's state; the line break stays.
    closed: 'Market closed.\nRXN open.',
    open: 'Market open.\nRXN stays open.',
  },
};

export default landing;
