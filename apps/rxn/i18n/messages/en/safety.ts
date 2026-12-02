/**
 * Words of the safety catch: English, the source. Limits the order path itself holds — one trade's risk, the
 * most trades a day, a pause after losses in a row — two warnings, and «Strict», where a broken limit stops a new trade.
 * A limit restrains, it never promises: no word here says it caps a loss or protects from every loss — slippage and a
 * liquidation can take more than the stop, and only orders sent through RXN are held.
 * `{n}` — a count, `{h}` — hours, `{usd}` `{risk}` `{limit}` `{last}` — dollars already written («$20»), `{when}` — a
 * moment already written («Thu 00:00»), `{side}` — long or short, `{say}` — one of the findings below, already written.
 */
const safety = {
  group: 'Safety catch',
  strict: {
    label: 'Strict',
    hint: 'A broken limit stops a new trade',
  },
  trades: {
    label: 'Trades a day',
    hint: 'Most new trades from midnight',
    empty: 'No limit',
  },
  streak: {
    label: 'Losses in a row',
    hint: 'Then a pause with no new trades',
    off: 'Off',
    pause: 'Pause',
    hours: '{h} h',
  },
  // Said under the group, always: what a limit does not do.
  honest: 'A limit does not cap the loss itself: slippage and a liquidation can take more than the stop. It holds only orders sent through RXN.',
  warns: 'Always said: a bigger trade after a loss, and adding to a losing position.',
  // The rules at a glance: the ticket's line, the portfolio's card, a phone's Me.
  glance: {
    strict: 'strict',
    trades: '{n, plural, one {# trade} other {# trades}} a day',
    streak: 'pause after {n, plural, one {# loss} other {# losses}}',
  },
  // What the safety catch finds on an order, in one line each.
  find: {
    RISK_OVER: 'Risk {risk} — above your {limit} a trade',
    RISK_OVER_MARGIN: 'No stop: {risk} of margin at risk — above your {limit} a trade',
    RISK_OVER_ACCOUNT: 'No stop: the whole account is at risk — your limit is {limit} a trade',
    TRADES_DAY: 'Trades today: {n} of {limit} — new ones from {when}',
    LOSS_STREAK: '{n, plural, one {# loss} other {# losses}} in a row — pause until {when}',
    SIZE_UP: 'Bigger than the trade that just lost: {usd} against {last}',
    ADD_TO_LOSER: 'Adding to a losing {side, select, long {long} other {short}}: {usd} now',
    UNREAD: 'Reading today’s trades…',
    UNREAD_POSITION: 'Reading the position…',
    UNREAD_PRICE: 'Pricing the order…',
  },
  // Strict holds the order: the finding, and that a way out still works.
  held: 'Strict: {say}. Closing still works.',
  // A way into «My rules» where there is no ticket line: the desk.
  open: 'My rules',
  // The journal's «Make it a rule»: the period's longest run of losing trades, and the press that makes a pause of it.
  journal: {
    say: 'Longest run of losses: {n, plural, one {# trade} other {# trades}} in a row, {usd}',
    make: 'Make it a rule',
  },
};

export default safety;
