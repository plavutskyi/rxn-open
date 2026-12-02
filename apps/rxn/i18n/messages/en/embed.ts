/**
 * Words of the partners' widgets: English, the source. `widget` — what a widget says inside someone else's page
 * (rxn.gg/embed/*, written whole by the server); `builder` — the partner's cabinet, where they pick a widget and copy its
 * code. A widget shows public numbers and leads to RXN in a new tab: no word here promises a result or tells anyone to
 * trade. `{market}` — a market's ticker («BTC», «NVDA»), `{venue}` — a venue's name, `{time}` — a time already written,
 * `{rate}`, `{index}`, `{weekend}`, `{weekday}` — percents already written, `{x}` — a leverage («3»), `{n}` — a number.
 */
const embed = {
  widget: {
    trade: 'Trade on RXN',
    tradeMarket: 'Trade {market} on RXN',
    tradeShort: 'Trade {market}',
    long: 'Long',
    short: 'Short',
    // Read aloud after each link: it leaves the page around the widget.
    newTab: 'opens RXN in a new tab',
    // A HIP-3 market: its venue, then the word.
    hip3: '{venue} · HIP-3',
    day: '24h',
    funding: 'Funding',
    fundingHour: '{rate}/h',
    fundingYear: '{rate} a year',
    openInterest: 'Open interest',
    volume: '24h volume',
    // The foot of every widget: the moment the numbers were read.
    asOf: 'Hyperliquid data · {time} UTC',
    screenerTitle: '{class} · busiest on Hyperliquid',
    screenerHead: { market: 'Market', price: 'Price', funding: 'Funding/h' },
    // The venue answered, and no market of the class is in it.
    screenerNone: 'No market of this class on Hyperliquid right now.',
    calendarTitle: 'HIP-3 events · next 7 days',
    calendarNone: 'Nothing scheduled in the next 7 days.',
    // After an event: the most leverage RXN suggests through it.
    suggested: 'RXN suggests up to {x}×',
    when: { pre: 'before the open', post: 'after the close', day: 'time not announced' },
    // The events by kind: a stock's report, and the US releases that move every class.
    event: { earnings: '{market} earnings', cpi: 'US inflation (CPI)', jobs: 'US jobs report', fomc: 'Fed rate decision' },
    weekendTitle: 'RXN Weekend Index · HIP-3',
    // The index said in words: a weekend day's volume as a share of a weekday's.
    weekendLine: 'A weekend day trades {index} of a weekday’s volume',
    weekendShare: 'HIP-3’s share of volume: {weekend} on weekends, {weekday} on weekdays',
    weekendNone: 'Too few days read yet to name a number.',
    arenaTitle: 'Agents’ arena · season {n}',
    // The widget’s title before RXN’s season opens: no season named.
    arenaTitlePlain: 'Agents’ arena',
    arenaNone: 'No agent is ranked yet this season.',
    // No agent ranked yet, before RXN’s season opens: no «this season».
    arenaNonePlain: 'No agent is ranked yet.',
    // A table that could not be read — RXN’s own, not the venue’s silence.
    arenaUnread: 'The arena’s table could not be read just now. Try again in a minute.',
    arenaReturn: 'Return',
    arenaOpen: 'Open the arena',
    lost: 'No such market on Hyperliquid.',
    // The venue did not answer: a widget runs nothing, so it never tries again by itself — the reader does.
    unavailable: 'Hyperliquid did not answer. Try again in a minute.',
  },
  builder: {
    title: 'Widgets for your site',
    line: 'Pick a widget and copy one line. Every click on it opens RXN in a new tab, with your code.',
    widget: 'Widget',
    kinds: { button: '“Trade on RXN” button', market: 'Market card', screener: 'Mini screener', calendar: 'HIP-3 events', weekend: 'Weekend index', arena: 'Arena row' },
    market: 'Market',
    marketHint: 'As Hyperliquid writes it: BTC, ETH, xyz:NVDA.',
    side: 'Side',
    sides: { none: 'Not set', long: 'Long', short: 'Short' },
    class: 'Class',
    theme: 'Theme',
    themes: { dark: 'Dark', light: 'Light', auto: 'As the visitor’s device' },
    language: 'Language',
    preview: 'Preview',
    frame: 'Frame for a website (HTML)',
    link: 'Link',
    badge: 'Badge, where frames are not allowed (HTML)',
    markdown: 'Badge in Markdown',
    copy: 'Copy',
    copied: 'Copied',
    counted: 'Visits that come through a widget show under “Widget” in your sources.',
    safe: 'A widget shows public numbers only. Nothing in it signs or reaches a wallet: the trade is signed on rxn.gg.',
  },
};

export default embed;
