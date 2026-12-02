/**
 * Words of the API reference, rxn.gg/docs/api: English, the source. The frame of the page — its head, its
 * menu, the form, «Run» and the answer — and one sentence for each route and each parameter. What a route takes and
 * answers is not said here: the page reads it from the API's own document (`lib/docs/api/reference.ts`). Code samples
 * and the names of their languages are not words: they are the same everywhere (`lib/docs/api/samples.ts`).
 */
const apiDocs = {
  // The page's heading, its line in the docs' menu and the last step of its breadcrumb.
  title: 'API reference',
  // To a search and a preview: one sentence, 70–160 characters.
  description: 'Every route of RXN’s free read-only API for Hyperliquid perps. Run it in your browser, then copy the call in curl, TypeScript or Python. No key.',
  // The sentence under the heading.
  lead: 'Live Hyperliquid perps data over plain HTTP. Pick a route, press Run, copy the code.',
  // The one line of limits and honesty under the lead: three short facts in a row. {n} — requests a minute.
  facts: {
    key: 'No key, no sign-up',
    limit: '{n} requests a minute per address, Run included',
    source: 'Data from Hyperliquid, every answer timed',
  },
  // The menu of routes: its name to a screen reader, and its bar on a phone.
  menu: 'Routes',
  // The menu's groups.
  groups: {
    markets: 'Markets',
    screener: 'Screener',
    book: 'Book and trades',
    funding: 'Funding',
    risk: 'Size and calendar',
    verdicts: 'Verdicts',
    about: 'The API itself',
  },
  // A route this site does not serve yet: the mark beside its name, and the line where «Run» would stand.
  soon: 'Soon',
  soonLine: 'Not switched on at rxn.gg yet. It runs here once it is.',
  // The form.
  parameters: 'Parameters',
  noParameters: 'This route takes no parameters.',
  required: 'required',
  optional: 'optional',
  // Under a parameter's name: what the route takes when the field is left empty.
  byDefault: 'default {value}',
  // The disclosure over the parameters a call rarely needs.
  moreParameters: '{n, plural, one {# more parameter} other {# more parameters}}',
  // The one main button, while it works, and while the limit asks to wait. {s} — seconds.
  run: 'Run',
  running: 'Running…',
  wait: 'Wait {s} s',
  // A required field left empty. {name} — the parameter's name.
  fill: 'Fill in {name} first.',
  // The code samples and the answer.
  request: 'Request',
  response: 'Response',
  responseEmpty: 'Press Run to see the live answer here.',
  // The answer's line, after how long it took (the browser writes the milliseconds in the page's language): what is left of the limit.
  left: '{left} of {limit} left this minute',
  failed: 'No answer. Check your connection and press Run again.',
  showAll: 'Show all {n} lines',
  copyCode: 'Copy the code',
  copyResponse: 'Copy the response',
  // The disclosure over the answer's fields, and the name of one of several shapes an answer may take.
  fields: 'Response fields',
  variant: 'Shape {n}',
  // Each route: its name and what it gives, in one sentence.
  routes: {
    listMarkets: { title: 'List markets', line: 'Every market RXN trades on Hyperliquid, with price, volume, open interest, funding and leverage.' },
    getMarket: { title: 'One market now', line: 'One market right now: price, funding, leverage limits, the best bid and ask, and the fees an order pays.' },
    screenMarkets: { title: 'Screener', line: 'Markets ranked by volume, 24h move or funding, with the floors you set.' },
    getOrderBook: { title: 'Order book', line: 'The live order book: bids, asks, the spread, and the dollars resting near the price.' },
    getRecentTrades: { title: 'Recent trades', line: 'The latest trades with price, size, side and time.' },
    getCandles: { title: 'Candles', line: 'Price candles for an interval: open, high, low, close and volume.' },
    getFunding: { title: 'Funding and open interest', line: 'Funding now and predicted, its history for up to 7 days, and open interest.' },
    getSpotBasis: { title: 'Spot and basis', line: 'The spot price beside the perp, and the gap between them in basis points.' },
    sizeForRisk: { title: 'Size for a risk', line: 'The position size for your stop and the dollars you accept to lose, fees included.' },
    getEvents: { title: 'Event calendar', line: 'Earnings, US macro reports and market closures ahead, with RXN’s suggested leverage.' },
    costToHold: { title: 'Cost to hold a position', line: 'What holding a position costs over a number of days: fees in and out, plus funding.' },
    pretradeCheck: { title: 'Check an order before signing', line: 'An order checked before anyone signs it: full price, margin, liquidation and warnings.' },
    bestVenue: { title: 'Cheapest venue for an asset', line: 'The cheapest venue to enter the same asset on, and by how much.' },
    getIndex: { title: 'The API at a glance', line: 'The API’s name, version, routes and limit in one answer.' },
    getOpenApi: { title: 'This document', line: 'The OpenAPI 3.1 document this page is drawn from.' },
  },
  // Each parameter, by its name, in one short line; its type, range and values come from the API's document.
  params: {
    asset: 'A market (xyz:TSLA), a symbol (TSLA) or a name (Tesla).',
    class: 'Only markets of this class.',
    coin: 'The market’s name on Hyperliquid: BTC, or xyz:TSLA for a HIP-3 market.',
    coins: 'Position size in coins, instead of dollars.',
    count: 'How many candles.',
    days: 'How many days to cover.',
    dex: 'Only markets of one HIP-3 dex, such as xyz.',
    direction: 'Which way to sort: rising first or falling first.',
    entry: 'Entry price; the price now when left empty.',
    hours: 'Hours of funding history.',
    interval: 'Candle interval.',
    levels: 'Price levels on each side.',
    leverage: 'The leverage you plan to use.',
    limit: 'How many to return.',
    margin: 'Margin mode: isolated or cross.',
    minLeverage: 'Only markets that allow at least this leverage.',
    minOpenInterestUsd: 'Only markets with at least this much open interest, in dollars.',
    minVolumeUsd: 'Only markets with at least this much 24h volume, in dollars.',
    riskUsd: 'Dollars you accept to lose if the stop is hit, fees included.',
    search: 'A word to find markets by: a symbol, a name or a keyword.',
    side: 'Buy (long) or sell (short).',
    sizeUsd: 'Position size in dollars.',
    stop: 'Stop-loss price.',
    view: 'How to rank the markets.',
  },
} as const;

export default apiDocs;
