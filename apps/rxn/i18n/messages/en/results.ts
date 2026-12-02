/**
 * Words of a results card: English, the source. What an account — or one of RXN's algorithms in it, or an agent
 * — did over a period, from Hyperliquid's fills and funding, drawn in the browser, posted on X with its own words and
 * kept on its own page rxn.gg/s/<id>. `{pct}`, `{usd}`, `{rate}` and `{days}` are figures already written («+4.21%»,
 * «+$890.08», «0.031%», «29 Oct – 5 Nov 2026»). Honest words only: every fee as charged, no promise of money, no «degen»,
 * no points or airdrops (`lib/share/card.ts` `BANNED` checks every word drawn). Past results say nothing of the next.
 */
const results = {
  /** What the picture says. Words marked «capitals» are drawn in capitals: write them so. */
  card: {
    practice: 'Demo · no real money',
    tagline: 'Every market. One terminal.',
    // Across a practice card. Capitals.
    stamp: 'DEMO',
    // Whose results. Capitals.
    scope: '{scope, select, grid {GRID BOT} twap {TWAP} chase {CHASE} scale {SCALE} agent {AGENT} other {ACCOUNT}}',
    // The span. Capitals.
    since: 'SINCE {day}',
    period: '{period, select, 24h {24 HOURS} 7d {7 DAYS} 30d {30 DAYS} weeks {{weeks, plural, one {LAST WEEK} other {LAST # WEEKS}}} other {ALL TIME}}',
    // Under the large figure: what it is. Keep « · » between the parts.
    caption: '{practice, select, yes {Demo · } other {}}{kind, select, usd {Net PnL} account {Return on account value} balance {Return on balance} budget {Return on budget at work} other {Net PnL on volume}} · {funding, select, yes {after fees and funding} part {after fees, funding in part} other {after fees, before funding}}',
    // With dollars shown, the return beside them.
    second: '{pct} {kind, select, account {on account value} balance {on balance} other {on budget at work}}',
    // The figures (drawn in capitals).
    volume: 'Volume',
    fees: 'Fees',
    feeRate: 'Fees / volume',
    funding: 'Funding',
    count: '{unit, select, trades {Trades} other {Closes}}',
    winRate: '{unit, select, trades {Trades won} other {Closes won}}',
    drawdown: 'Drawdown · closed',
    open: '{n, plural, one {Open position} other {# open positions}}',
    fills: 'Fills',
    // What the result leaves out: what is still open.
    closedOnly: 'Closed positions only',
    // The foot: where the figures come from, and the days.
    source: '{kind, select, practice {Demo account · live prices} agent {Statements of its Hyperliquid fills} algo {Hyperliquid fills of its orders} other {Hyperliquid fills and funding}} · {days}',
  },
  /** The words of the post on X: English always — what the period did and what each number is of. */
  post: {
    practice: 'Demo account, no real money.',
    who: '{scope, select, account {My RXN account} grid {My grid bot on RXN} twap {My TWAPs on RXN} chase {My chases on RXN} scale {My scale orders on RXN} other {The agent {name} on RXN}}',
    period: '{period, select, 24h {the last 24 hours} 7d {the last 7 days} 30d {the last 30 days} weeks {{weeks, plural, one {the last week} other {the last # weeks}}} other {all time}}',
    head: '{who}, {period}: {result} {kind, select, usd {net} account {on account value} balance {on balance} budget {on budget at work} other {net on volume}}, {funding, select, yes {after fees and funding} part {after fees, funding in part} other {after fees, before funding}}.',
    since: 'since {day}',
    open: '{n, plural, one {One position still open is not in it.} other {# positions still open are not in it.}}',
    past: 'Past results say nothing about what comes next.',
    volume: '{usd} volume',
    feesUsd: '{usd} in fees',
    feeRate: 'fees {rate} of volume',
    count: '{count} {unit, select, trades {trades} other {closes}}{has, select, yes {, {win} won} other {}}',
  },
  /** The card's own page, rxn.gg/s/<id>, and what X shows of it. */
  link: {
    // The page's title, as X writes it over the card: at most 70 characters. `{period}` is «7 days».
    title: '{practice, select, yes {Demo · } other {}}{who} · {period} {figure} · RXN',
    who: '{scope, select, account {Account} grid {Grid bot} twap {TWAP} chase {Chase} scale {Scale} other {Agent {name}}}',
    periodShort: '{period, select, 24h {24h} 7d {7 days} 30d {30 days} weeks {{weeks, plural, one {last week} other {last # weeks}}} other {all time}}',
    // `{caption}` is the card's caption with its first « · » as a comma.
    since: 'since {day}',
    description: '{caption}. {where}, {days}. {tagline}',
    where: '{kind, select, practice {Demo account, live prices, no real money} agent {Weekly statements of its Hyperliquid fills} algo {Hyperliquid fills of its own orders} other {Hyperliquid fills and funding}}',
    // For a reader who cannot see the picture.
    alt: 'RXN results card: {practice, select, yes {demo, } other {}}{who}, {period}, {figure} — {caption}.',
    trade: 'Open the terminal',
    agent: 'See {name} on RXN',
    notePractice: 'A demo account: live prices, no real money.',
    noteLive: 'A card a trader drew in RXN from their own account’s fills and funding.',
    noteAgent: 'Drawn from the agent’s weekly statements, read from Hyperliquid.',
    noteRest: 'RXN shows it as it was shared. Every fee is in it as charged. Past results say nothing about what comes next.',
    noteRestPractice: 'RXN shows it as it was shared. Fees are counted as RXN would charge them. Past results say nothing about what comes next.',
    noteEarn: 'Whoever shared this link may get a share of RXN’s fees from traders who come by it.',
  },
  /** «Results» and its window: in the terminal, on Portfolio, on an agent's page, in practice. */
  dialog: {
    open: 'Results',
    openLabel: 'Share your results over a period',
    title: 'Share results',
    period: 'Period',
    // The dialog's switch.
    periodTab: '{period, select, 24h {24h} 7d {7D} 30d {30D} weeks {{weeks}W} other {All}}',
    scope: 'Whose',
    scopeTab: '{scope, select, grid {Grid} twap {TWAP} chase {Chase} scale {Scale} agent {Agent} other {Account}}',
    reading: 'Reading the fills and funding from Hyperliquid…',
    failed: 'Hyperliquid did not answer. Try again in a minute.',
    retry: 'Try again',
    empty: 'No fills in this period.',
    // Behind «i», sentence by sentence; the window joins them with spaces.
    aboutDrawn: 'Drawn in your browser from {kind, select, practice {your demo journal} agent {the agent’s weekly statements} other {your account’s fills and funding on Hyperliquid}}. Post on X puts the wide card on a link of its own, rxn.gg/s/…: only that picture and what it shows go to RXN, never your address.',
    aboutFees: 'Fees are every fee of the fills, Hyperliquid’s and RXN’s together, as charged.',
    aboutNet: 'Net PnL is the closed PnL of the period’s fills, less every fee{funding, select, yes {, plus funding received and less funding paid} other {}}. Open positions are not in it.',
    aboutAlgo: 'An algorithm’s card counts the fills of its own orders. Funding is paid on the whole position, not on one bot’s orders, so it is not split.',
    aboutBase: '{kind, select, account {Without dollars, the return is on your account’s average value over the period, as Hyperliquid reports it.} balance {Without dollars, the return is on the Demo balance when the period began.} budget {Without dollars, the return is on the agent’s average budget at work.} other {Without dollars, the result is over the volume traded.}}',
    aboutRound: 'Every figure is cut toward the worse side: gains and volume down, losses, fees and drawdown up.',
    aboutTrades: 'Trades count positions taken from flat back to flat and closed in the period; one that opened before the fills read is left out. Max drawdown is the deepest fall of the running net PnL, fill by fill.',
    aboutPartner: 'The link carries your partner code, so traders who come by it are yours.',
    aboutPublic: 'Hyperliquid publishes fills with their accounts: exact dollars can be matched to your address. Post what you are happy to have tied to it.',
    readFrom: 'Hyperliquid serves the last 10,000 fills: this card starts {day}.',
    fundingPart: 'Funding was read only in part for this period.',
    tagsSince: 'Grid orders and TWAPs are told apart from the start; chase and scale orders from 5 Nov 2026.',
  },
};

export default results;
