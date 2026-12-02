/**
 * Words of an event's page beyond its chance, chart and ticket: the line of what is new, «Alert me» on the
 * chance, and a perp against the bet. English, the source. `{title}` an event's title, `{outcome}` an outcome's name,
 * `{points}` points of chance, `{chance}`, `{from}` and `{level}` a percent as the page writes it, `{side}` a side's name,
 * `{coin}` a perp's ticker, `{usd}`, `{margin}`, `{bet}`, `{both}` and `{min}` dollars, `{size}` and `{shares}` amounts,
 * `{leverage}`, `{most}` and `{minutes}` numbers, `{pct}` a percent, `{dir}` `up` or `down` (funding: `pay` or `get`),
 * `{rule}` an alert's rule.
 */
const predictEvent = {
  news: {
    /** Read out with the line: the fact, and when. */
    aria: 'What is new: {line}, {when}',
  },
  alert: {
    /** The bell beside the star, as it is read out. */
    open: 'Alert me on {title}',
    /** In a question of several outcomes: the one the alert watches. */
    on: 'On {outcome}',
    move: 'Moves by',
    reach: 'Reaches',
    points: 'pts',
    now: 'Now {chance}',
    save: 'Set alert',
    cancel: 'Cancel',
    thin: 'The book is thin now: there is no chance to set an alert against.',
    blocked: 'Notifications are blocked in this browser. Allow them in its settings.',
    rangeMove: 'From 1 to 50 points.',
    rangeReach: 'From 1 to 99%, other than the chance now.',
    scope: 'Said only while RXN is open in this browser, each alert at most once in {minutes} min.',
    /** The device keeps at most `{most}`: the oldest goes when one more is set — named before it is. */
    full: 'You have {most} alerts: setting this one removes the oldest, {title}: {rule}.',
    ruleMove: 'Moves {points} pts',
    ruleReach: '{op, select, above {Reaches} other {Falls to}} {level}',
    remove: 'Remove the alert: {rule}',
    /** The radar's list of every alert set on an event. */
    head: 'Event alerts',
    /** The notification: its title, then its line. */
    noteMove: '{title}: {dir, select, up {up} other {down}} {points} pts',
    noteReach: '{title}: {chance}',
    noteBody: 'Chance {chance}, was {from}.',
  },
  hedge: {
    title: 'Hedge with a perp',
    /** Against the shares held on this outcome. */
    held: 'Against your {shares} {side} shares, ≈ {usd} now',
    /** Nothing held yet, buying open: the stake typed. */
    stake: 'If you buy',
    on: 'of {side}',
    size: '{side, select, short {Short} other {Long}} {size} {coin}',
    worth: '≈ {usd} · {margin} isolated margin at {leverage}×',
    open: 'Open in the ticket',
    loss: 'Most the perp can lose',
    cover: 'Covers',
    coverValue: '{pct} of the bet’s move now',
    range: 'Liquidated at a move of',
    rangeValue: '{dir, select, up {+} other {−}}{pct} {coin}',
    funding: 'Funding now',
    fundingValue: '{dir, select, pay {pays} other {gets}} {usd} an hour',
    worst: 'Past that move the perp is liquidated and {margin} is gone. At worst {coin} goes past it and back before the close: {bet} lost on the bet and {margin} on the perp, {both} in all.',
    info: 'The size is the odds radar’s model of how your bet moves with {coin} now — its price, its volatility over two days and the time left; not a forecast. A bet can win at most $1 a share and a perp can lose without end, so the perp is cut until its margin is no more than your bet can still win: isolated, it can lose that margin and nothing more. That cut is why it covers only part of the bet’s move. The ticket opens filled, with its fees, funding and liquidation price, and nothing is placed until you review it.',
    time: 'No hedge in the last hour: the bet moves too fast to size one.',
    from: 'Hedge from a {usd} bet',
  },
};

export default predictEvent;
