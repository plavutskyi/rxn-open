/**
 * The trade receipt: English, the source. After each order, what the ticket promised before the press beside
 * what really filled, the difference, and where it came from — in the history, in the terminal's Journal and on
 * rxn.gg/portfolio's. Facts only: no «saved» without the ticket to compare with, a dearer fill said as plainly as a cheaper
 * one. `{usd}`, `{bps}`, `{price}`, `{size}` are already written («$0.20», «2.0 bps», «98,120», «0.01 BTC»).
 */
const receipt = {
  title: 'Receipt',
  // Basis points as the language writes them.
  bps: '{n} bps',
  // The verdict of one receipt, short: on its row and beside a line of the history.
  same: 'As promised',
  dearer: '{bps} dearer',
  cheaper: '{bps} cheaper',
  waiting: 'Waiting for a fill',
  nothing: 'Nothing filled',
  moved: 'Moved after the press',
  gone: 'Not in the book',
  unanswered: 'No answer',
  // The order: its side and kind; who placed it when the person's ticket did not.
  side: '{side, select, buy {Buy} other {Sell}}',
  kind: '{kind, select, market {Market} limit {Limit} other {Stop}}',
  by: {
    guard: 'Closed by Guard',
    exit: 'Take profit or stop loss',
    algo: 'Algorithm',
    agent: 'Agent',
    liquidation: 'Liquidated',
    none: 'No promise',
  },
  // Why there is no promise to compare with: one line each.
  byLine: {
    guard: 'Guard’s stop placed this order, not a ticket: there was no promise to keep. Only the fills are shown.',
    exit: 'A take profit or stop loss filled at the market when it fired. The ticket priced the order that opened.',
    algo: 'An algorithm placed this order: a TWAP, Chase, Scale or a grid. Only the fills are shown here; its plan beside its fact is in its run.',
    agent: 'An agent placed this order under its mandate. Only the fills are shown.',
    liquidation: 'Hyperliquid liquidated the position. Only the fills are shown.',
    none: 'No ticket promise was kept on this device for this order: a close from the position, an order from another app or device, or one placed before receipts. Only the fills are shown.',
  },
  // The two columns and the rows.
  promised: 'Promised',
  came: 'Filled',
  price: 'Average price',
  slippage: 'Slippage',
  fees: 'Fees',
  allIn: 'All-in',
  size: 'Size',
  allInLine: '{usd} · {bps}',
  // Under the table.
  why: 'Where the difference came from',
  causes: {
    same: 'Filled as the ticket said.',
    unpriced: 'The ticket showed no full price for this order (the book was not read), so only the fees are compared.',
    moved: 'The order was moved after the press: its price is no longer the one the ticket counted, so only the fees are compared.',
    partial: 'Only {filled} of {of} filled; the ticket’s figures are taken at that size. {rests, select, yes {The rest still rests in the book or was cancelled.} other {The book did not hold the rest within the order’s price limit.}}',
    bookDearer: 'The book moved against the order between the press and the fill: {usd} ({bps}).',
    bookCheaper: 'The book moved in the order’s favour between the press and the fill: {usd} ({bps}).',
    taker: 'More of it took from the book than the ticket expected, at the taker fee: {usd}.',
    maker: 'More of it rested in the book than the ticket expected, at the maker fee: {usd}.',
    rates: 'The fees were charged at other rates than the ticket counted: {usd}.',
  },
  waitingLine: 'No fill yet: the order still rests in the book, or was cancelled.',
  nothingLine: 'Nothing filled. A market order takes only what the book holds within its price limit.',
  goneLine: 'No fill, and the order is no longer among your open orders: it was cancelled, or Hyperliquid did not keep it.',
  unansweredLine: 'Hyperliquid did not answer about this order and no fill came. Check your open orders.',
  liquidation: 'Liquidation the ticket showed: {price}',
  fills: '{n, plural, one {# fill} other {# fills}} · Hyperliquid {hl} · RXN {rxn}',
  realised: 'Result before fees: {usd}',
  // The receipt's own button beside a line of the history (for screen readers).
  open: 'Receipt of this order',
  // An algorithm's order: the way to its run in the algorithm journal.
  openRun: 'Open its run',
  // The Journal: every receipt in a list, newest first.
  journal: {
    lead: 'What each ticket promised before the press, beside what filled.',
    empty: 'Your receipts appear here after each trade.',
    device: 'Promises are kept on this device only.',
    practice: 'Demo',
    more: 'Show more',
  },
};

export default receipt;
