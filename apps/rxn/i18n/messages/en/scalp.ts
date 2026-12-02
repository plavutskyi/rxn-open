/**
 * The Scalp desk: several markets (`RXN_MULTI`), the line on speed (`RXN_SPEED`) and the switch for order
 * priority (`RXN_PRIORITY`). English, the source. The
 * desk's market and the ones the person pins, each with its own book and trades; one of them is «On chart» — the chart,
 * the ticket and the keys trade it. `{market}` is a market's name as the header writes it («ETH-USD»); `{n}` — how many
 * the desk holds pinned.
 */
const scalp = {
  // The block's name for a screen reader.
  block: 'Pinned markets',
  // Under the head while nothing is pinned.
  hint: 'Pin up to {n} markets to watch each one’s book and trades side by side.',
  // The «i» beside «Pin» while nothing is pinned: it opens the hint above.
  pinAbout: 'About pinning markets',
  // Each market's own part, for a screen reader.
  tile: '{market}: book and trades',
  // The desk's market: its mark and why.
  onChart: 'On chart',
  onChartHint: 'The chart, its price ladder, the ticket and the keys trade this market.',
  // Another market's name: a press brings it onto the chart.
  trade: 'Trade {market} on the chart',
  tradeHint: 'Click to trade this market: the chart, the ticket and the keys follow it.',
  // The head's button.
  pin: 'Pin',
  pinLabel: 'Pin {market}',
  unpin: 'Unpin {market}',
  full: '{n} markets are pinned: unpin one first.',
  // What a press did, or why a key waited — one line over the markets.
  onChartNow: '{market} is on the chart.',
  notOnChart: '{market} is not on the chart: click it first. From here only Esc and the terminal’s cancel (exits kept) and stop-chase keys work — on {chart}.',
  settling: '{market} just came onto the chart: keys that open, close or cancel everything wait a second.',
  armedSwitch: 'One-click trading is on: click {market}’s name or double-click it to bring it onto the chart.',
  notListed: 'Not listed on Hyperliquid',
  reading: 'Reading…',
  // The desk's line on speed (`RXN_SPEED`): from the click or key that starts an order to Hyperliquid's answer,
  // in ms. `{ms}` — a number as the language writes it; `{n}` — how many; `{here}`, `{venue}` — ms of the last one.
  latency: {
    label: 'Click → Hyperliquid',
    ms: '{ms} ms',
    median: 'median {ms} ms of {n}',
    none: 'from your next order',
    practice: 'not measured in Demo',
    about: 'About the time from a click to Hyperliquid',
    aboutText: 'From your click or key to Hyperliquid’s answer, for each new order you send in this tab — from the ticket, the chart, the ladder, the Q and W keys, or a chase’s first order: the last one, and the median of the last {n}. Closes, flips, cancels and TP/SL are not timed. Nor is an order if any other action leaves for Hyperliquid between your click and its answer.',
    split: 'The last one: {here} ms here — checks, the account read, the signature — and {venue} ms to Hyperliquid and back.',
    practiceText: 'Demo orders never leave this page: there is nothing to measure.',
  },
  // Priority on the desk (`RXN_PRIORITY`): Hyperliquid's order priority for an immediate order. `{n}` — a rate in
  // basis points; `{usd}`, `{per}` — dollars as the language writes them; `{hype}`, `{need}`, `{have}`, `{min}`,
  // `{delegated}`, `{undelegated}` — HYPE, a number;
  // `{ms}` — milliseconds and `{max}` — basis points, numbers.
  priority: {
    label: 'Priority',
    // The switch for a screen reader, and its choices.
    choose: 'Order priority',
    off: 'Off',
    rate: '{n} bps',
    // Beside the rates: what the figures are.
    unit: 'bps',
    // The whole fee on the ticket's order — or, while the ticket has no size, on a round sum — and the time it buys.
    cost: '≈ {usd} · {hype} HYPE',
    costPer: '≈ {usd} per {per} filled',
    sooner: '~{ms} ms sooner',
    // The fee of the last order that carried a priority, where it is not the one the line says (an order from the book or the chart).
    last: 'Last order: ≈ {usd} · {hype} HYPE',
    // Why the switch is off, or why this order goes without priority: one sentence each.
    short: 'This order’s fee of {need} HYPE would leave less than {min} HYPE not delegated (you have {have}): it goes without priority.',
    // An account not in Standard mode; one short of the {min} HYPE delegated and {min} not delegated that RXN asks for.
    mode: 'Priority works only for an account in Standard mode: on a unified account or portfolio margin you would pay and gain nothing.',
    stake: 'Priority needs {min} HYPE delegated to validators and {min} more in your staking balance that is not delegated: you have {delegated} and {undelegated}.',
    // Hyperliquid refused the priority of the last order, which went again at once without it (`{min}` — HYPE, a number); and
    // the last order went without one because another action of the person's was still on its way.
    refused: 'Hyperliquid did not take priority on your last order: it asks for {min} HYPE of delegatable staking balance. The order went without priority; the switch is off until your HYPE is read again.',
    lastAction: 'Your last order went without priority: another action of yours, such as a leverage change, was still on its way to Hyperliquid.',
    wallet: 'Connect a wallet that trades to use priority.',
    reading: 'Reading your HYPE…',
    practice: 'not in Demo',
    about: 'About order priority',
    aboutText: 'Hyperliquid moves an immediate order ahead for a fee: about {ms} ms sooner for each basis point, up to {max}. The fee is that share of what fills, paid in HYPE from your staking balance that is not delegated, and burned. RXN earns nothing from it.',
    aboutNeeds: 'Hyperliquid gives it only to an account in Standard mode with at least {min} HYPE of “delegatable” staking balance. Until RXN has seen which HYPE that counts, it asks for {min} delegated to validators and {min} more not delegated, which also pays the fee. If Hyperliquid still refuses, your order goes again at once without priority.',
    aboutWhich: 'It rides on market and IOC orders you place from this desk without TP/SL. Closes, exits, Guard and algorithms go as before.',
    aboutHave: 'Not delegated now: {have} HYPE.',
    // Hyperliquid takes priority off while another kind of action of the account is on its way: RXN reads the whole account
    // and says why orders go without it now — not read yet, a TWAP running, Hyperliquid's clock not seen (a
    // transfer's time cannot be weighed against this machine's clock alone), a transfer in the last minute, actions from
    // elsewhere.
    aboutQuiet: 'Hyperliquid takes priority away while any other kind of action of your account, such as a transfer, a leverage change or a TWAP, is on its way. RXN reads your whole account and gives priority only while nothing else acts on it.',
    held: {
      UNREAD: 'Checking what else acts on your account: until then, orders go without priority.',
      TWAP: 'A TWAP is running on your account. Hyperliquid may hold priority back while it runs, so orders go without it until the TWAP ends.',
      CLOCK: 'Hyperliquid’s clock has not been seen lately, so RXN cannot tell how recent the last transfer was: orders go without priority until it is seen.',
      MOVED: 'A transfer or another non-trading action on your account in the last minute: orders go without priority until the account is quiet.',
      ELSEWHERE: 'Something else is acting on your account, such as another tab, a bot or an app: orders go without priority until it is quiet.',
    },
    // The chart's confirmation of an order: the priority on that very order, of its own size. `{bps}` — basis points, a
    // number; `{usd}` — dollars as the language writes them; `{hype}` — HYPE, a number.
    review: 'Priority {bps} bps on this order: ≈ {usd} · {hype} HYPE from your staking balance, burned if it fills.',
    reviewNone: 'Priority {bps} bps: this order goes without it.',
  },
};

export default scalp;
