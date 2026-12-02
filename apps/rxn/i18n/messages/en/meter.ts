/**
 * The fee meter on rxn.gg/portfolio: English, the source. The last 30 days — volume, every fee, funding, the net
 * — and the last 7 days — trades a day, maker and taker, the Guard's fires — read from the account's own fills and
 * funding, the same figures as its results card. Facts only: no verdict, no «trade more», no streaks, nothing earned by a
 * count of trades. `{pct}`, `{value}` and `{day}` are already written («0.42%», «$5,104», «29 Oct»).
 */
const meter = {
  // Over each half: the span. `{day}` — when the record Hyperliquid serves starts later than the span.
  month: 'Last 30 days',
  week: 'Last 7 days',
  since: 'Since {day}',
  // The 30 days' figures.
  volume: 'Volume',
  fees: 'Fees',
  funding: 'Funding',
  net: 'Net result',
  netNote: '{funding, select, part {closed trades, after fees; funding in part} other {closed trades, after fees and funding}}',
  // One line under them: every fee as a share of what the account held.
  share: 'Fees = {pct} of average account value ({value})',
  // The 7 days' figures.
  perDay: 'Trades a day',
  closed: '{n, plural, one {# trade closed} other {# trades closed}}',
  makerTaker: 'Maker · Taker',
  ofVolume: 'share of volume',
  guard: 'Guard fired',
  times: '{n, plural, one {# time} other {# times}}',
  // Nothing traded in the span.
  noneMonth: 'No trades in the last 30 days.',
  noneWeek: 'No trades in the last 7 days.',
  // The «i»: how it is counted, one short line each.
  about: 'How these figures are counted',
  about1: 'From your Hyperliquid fills and funding: the same figures as your results card. Closed positions only.',
  about2: 'Fees: every perp fee, Hyperliquid’s and RXN’s. Volume: Hyperliquid’s own figure, perps and spot.',
  about3: 'Maker: your order waited in the book. Taker: it filled against the book at once.',
  about4: 'Guard: RXN’s stop ahead of liquidation. Fired: it closed a position.',
  about5: 'Every figure is rounded to the less flattering side.',
  about6: 'Net result counts closed trades only; PnL above also counts open positions.',
};

export default meter;
