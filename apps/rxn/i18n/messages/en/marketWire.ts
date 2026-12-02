/**
 * Words of the market wire: English, the source. The line beside the chart and its feed — what is new on a
 * market, each fact in one plain sentence with its time and its source. Facts only: no word here says to trade.
 * `{symbol}` is a market's ticker («NVDA»), `{market}` its name, `{when}` the part of the day a report lands in, `{yearly}`
 * and `{change}` a percent as the page writes it, `{name}` a US holiday's own name, `{title}` an article's title,
 * `{count}` a number.
 */
const marketWire = {
  /** The line beside the chart. */
  line: {
    aria: 'What is new on {market}: {line}. Opens the feed.',
    more: '+{count}',
    /** Read out with the line when the feed holds more than its one fact. */
    moreAria: '{count, plural, one {One more fact} other {# more facts}} in the feed.',
    /** Nothing fresh and nothing ahead (or nothing read yet): the line is the feed's door, «News and events» and its count — read out so. */
    doorAria: 'News and events on {market}. Opens the feed.',
    /** Read out with the door when the feed holds facts. */
    countAria: '{count, plural, one {One fact} other {# facts}} in the feed.',
    /** No source was read at all (or the server has been silent a while): the quiet mark's tooltip beside the door, never the line's text. */
    unread: 'Could not read {market}’s news · tries again shortly',
    /** The quiet mark beside a fact (or beside the feed's door) when a source did not answer: its tooltip, and read out with the line. */
    partly: 'Some sources did not answer this time · tries again shortly',
  },
  /** One plain sentence for each kind of fact. */
  say: {
    earningsAhead: '{symbol} reports earnings {when, select, pre {before the US open} post {after the US close} other {during the day}}',
    earningsPast: '{symbol} earnings day, {when, select, pre {before the US open} post {after the US close} other {during the day}}',
    cpi: 'US inflation report (CPI)',
    jobs: 'US jobs report',
    fomc: 'Fed rate decision',
    eia: 'US oil inventories report (EIA)',
    opec: 'OPEC+ meeting',
    holiday: 'US stock market closed: {name}',
    listing: '{symbol} is new on Hyperliquid',
    fundingHigh: '{payer, select, longs {Longs pay} other {Shorts pay}} {yearly} a year: funding at its highest in {days, plural, one {# day} other {# days}}',
    fundingLow: '{payer, select, longs {Longs pay} other {Shorts pay}} {yearly} a year: funding at its lowest in {days, plural, one {# day} other {# days}}',
    moveUp: '{symbol} up {change} in 24 hours',
    moveDown: '{symbol} down {change} in 24 hours',
    filing: '{symbol} filed {form, select, 8-K {a current report} S-1 {for an IPO} S-1/A {an amended IPO filing} other {a document}} with the SEC',
    filingResults: '{symbol} filed its results with the SEC',
    news: 'News: {title}',
  },
  /** The NYSE holidays, each by its own day. */
  holidays: {
    newYear: 'New Year’s Day',
    mlk: 'Martin Luther King Jr. Day',
    washington: 'Washington’s Birthday',
    goodFriday: 'Good Friday',
    memorial: 'Memorial Day',
    juneteenth: 'Juneteenth',
    independence: 'Independence Day',
    labor: 'Labor Day',
    thanksgiving: 'Thanksgiving Day',
    christmas: 'Christmas Day',
  },
  /** A fact's type, as the detailed feed tags it. */
  kind: {
    earnings: 'Earnings',
    macro: 'Macro',
    holiday: 'Holiday',
    listing: 'Listing',
    funding: 'Funding',
    move: 'Move',
    filing: 'SEC',
    news: 'News',
  },
  /** The full feed: a panel on the desk, a sheet from the foot on a phone. */
  feed: {
    title: 'News and events',
    close: 'Close',
    scope: 'Show',
    mine: 'This market',
    all: 'All my positions',
    allNone: 'No open positions: this market only.',
    view: 'View',
    plain: 'Plain',
    detailed: 'Detailed',
    next: 'Coming up',
    latest: 'Latest',
    empty: 'Nothing new here in the last few days.',
    reading: 'Reading…',
    failed: 'The feed did not load. It tries again shortly.',
    unread: '{count, plural, one {# source did not answer this time.} other {# sources did not answer this time.}}',
    source: 'Source',
    original: 'In the source’s words',
    read: 'Read by RXN',
    note: 'Facts with their time and source. Not advice.',
  },
};

export default marketWire;
