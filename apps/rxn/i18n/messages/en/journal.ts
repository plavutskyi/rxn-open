/**
 * The trader journal and the week's mirror on rxn.gg/portfolio: the person's own trades, each with the market
 * at its entry, and the week in facts. Every figure is the engine's (`engine/trade-journal.ts`, `engine/plan.ts`); the
 * words only name them — numbers, never a paragraph, no advice. A trend is what the price did, not a forecast.
 */
const journal = {
  // The Journal's list of the person's own trades: its tab beside Orders and Algorithms.
  tab: 'Trades',
  lead: 'Your own trades, each with the market at its entry.',
  device: 'Your lines stay on this device.',
  empty: 'No trades of your own in the last 30 days.',
  more: 'More',
  open: 'Open',
  capped: 'Hyperliquid serves the last 2,000 fills: older trades are not here.',
  partial: 'Some market data did not load: those entries say «Not read».',
  // The trades' results without the funding of their hours, when it could not be read.
  beforeFunding: 'before funding',
  noFunding: 'Some funding did not load: those trades are after fees, before funding. It loads on your next visit.',
  // While the funding of the trades' hours is still being read.
  fundingReading: 'Funding is loading: results are after fees until it does.',
  // Builder-deployed markets: their funding is not counted in the results yet.
  hip3Funding: 'Some markets from other venues: after fees, before funding — Hyperliquid does not give their funding in full.',
  // A trade's entry: what the market showed when it opened.
  entry: 'Entry price',
  funding: 'Funding',
  // {rate}: «0.0013%».
  fundingRate: '{rate} an hour',
  trend: 'Trend',
  frames: { h1: '1h', h4: '4h', d1: '1d' },
  way: { up: 'Up', down: 'Down', flat: 'Sideways', unread: 'Not read' },
  align: { with: 'With the trend', against: 'Against the trend', mixed: 'Mixed', unread: 'Not read' },
  checks: { AGAINST_TREND: 'Against the trend', REENTRY_AFTER_GUARD: 'Re-entry after Guard', TOPUP_AFTER_LIMIT: 'Money added after the day limit', OVERNIGHT: 'Held overnight' },
  plan: 'Plan',
  noPlan: 'No plan',
  why: { trend: 'Trend', level: 'Level', news: 'News', other: 'Other' },
  // {why}: «Trend»; {stop}: «94,200»; {risk}: «$1.00».
  planLine: '{why} · stop {stop} · risk {risk}',
  result: 'Result',
  // A closed trade's result in parts. {pnl}: «+$12.00»; {fees}: «−$0.40». Each line is whole: the funding's slot takes
  // only a number, so no language says «funding» twice. funded — every hour read, {funding}: «−$0.12»; reading — still
  // being read; unread — did not load this visit; hip3 — a HIP-3 market, whose funding is not counted.
  resultLine: {
    funded: 'PnL {pnl} · fees {fees} · funding {funding}',
    reading: 'PnL {pnl} · fees {fees} · funding loading',
    unread: 'PnL {pnl} · fees {fees} · funding not loaded',
    hip3: 'PnL {pnl} · fees {fees} · funding of this market not given in full by Hyperliquid',
  },
  news: 'News that hour',
  noNews: 'No headlines that hour',
  // The person's own line on a trade.
  note: 'My line',
  add: 'Add a line',
  edit: 'Edit',
  save: 'Save',
  cancel: 'Cancel',
  placeholder: 'Why I entered, what I saw',
  notSaved: 'This browser keeps nothing: the line lasts this visit.',
  // The week's mirror, beside the fee meter: counts and what they made.
  mirror: {
    title: 'This week',
    with: 'With the trend',
    against: 'Against the trend',
    afterGuard: 'After Guard',
    kept: 'Plan kept',
    broken: 'Plan broken',
    mixed: 'Mixed',
    unread: 'Not read',
    closed: 'Closed',
    // {count}: «2» — the week's closed trades whose result is without funding.
    unfunded: '{count} before funding',
    reading: 'funding loading',
    // In place of «Plan kept / broken» while a planned trade's funding is still loading: no verdict that may turn.
    planPending: 'after funding loads',
    open: 'Open',
    none: 'No closed trades this week.',
    // What the week could not count. {count}: «2»; {date}: «Nov 10, 14:00».
    outside: 'Not counted: {count} closed this week that opened over 30 days ago or before the oldest fill read.',
    before: 'Hyperliquid serves the last 2,000 fills: this week before {date} is not counted.',
    about: 'How the week is counted',
    about1: 'With the trend: at the entry, 1h, 4h and 1d all went the trade’s way. Against: all three the other way. Mixed: the rest.',
    about2: 'After Guard: opened after Guard closed the same market and side twice within 6 hours.',
    about3: 'Trades closed this week, Monday to Sunday on this device’s clock, and what they made after fees and funding.',
    about3Fees: 'Trades closed this week, Monday to Sunday on this device’s clock, and what they made after fees; funding only where it loaded.',
    about4: 'A trend is what the price did, not a forecast.',
    // {times}: «1.5».
    about5: 'Plan broken: a trade opened with a plan grew past the plan’s size, or lost more than {times}× the plan’s risk.',
  },
};

export default journal;
