/**
 * Words of the Predictions showcase: English, the source. The generic names venues write for an outcome or a
 * side that is no one's name, said in the page's language; the quiet mark of an event RXN cannot buy; the phone's first
 * row of fast questions; the «Embed» action of an event's page and the event's widget on someone else's site (written
 * whole by the server). Venue names (Hyperliquid, Polymarket, Kalshi, AGG) are data. `{venues}` — venue names already
 * joined; `{date}`, `{time}` — a date or a time already written; `{title}` — an event's own title.
 */
const predictBrowse = {
  /** An outcome or a side a venue names with a common word: «Draw» of a match, «Over» of a total, «Up» of a price. */
  names: {
    draw: 'Draw',
    tie: 'Tie',
    other: 'Other',
    none: 'None of these',
    yes: 'Yes',
    no: 'No',
    over: 'Over',
    under: 'Under',
    up: 'Up',
    down: 'Down',
  },
  /** A total's line («Over 2.5») and a price question's «Higher» / «Lower»; `{line}` — the venue's number as written. */
  lines: {
    over: 'Over {line}',
    under: 'Under {line}',
    higher: 'Higher',
    lower: 'Lower',
  },
  // An event RXN cannot buy for anyone: its chance shows, no button to buy. Said quietly where the buttons stand.
  viewOnly: 'View only',
  viewOnlyTitle: 'Trades only on {venues}: RXN can’t buy there for you',
  // The phone's first row of price questions: its way to the whole Fast board.
  fastAll: 'All',
  /** An event's page: one line to paste into another site, with the person's partner code if they have one. */
  embed: {
    action: 'Embed',
    title: 'Embed this event',
    line: 'One line for any site or blog: the chance, a small chart and a button to trade on RXN.',
    code: 'Partner code',
    optional: 'optional',
    copy: 'Copy',
    copied: 'Copied',
  },
  /** The event's widget inside someone else's page. */
  widget: {
    // After a large percent: «63% chance».
    chance: 'chance',
    week: '7 days',
    ends: 'Ends {date}',
    thin: 'Thin market',
    none: 'No price yet',
    lost: 'This event is not on RXN now.',
    down: 'The venue did not answer. Try again in a minute.',
    open: 'Open on RXN',
    sourceAgg: '{venues} via AGG · {time} UTC',
    title: '{title} — chance on RXN',
  },
};

export default predictBrowse;
