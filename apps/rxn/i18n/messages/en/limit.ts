/**
 * Words of the account's day limit: English, the source. One limit a day for the whole account — the most it
 * may lose, the most it may trade and the highest leverage — kept on this device and asked before every order that opens,
 * from the ticket, an algorithm, the grid or an agent. A limit that restrains, never a promise: no word here says it
 * protects from every loss (a gap can cost more) or that it holds outside RXN. `{usd}`, `{result}`, `{limit}`,
 * `{volume}` — dollars already written («$61.95»), `{x}` — leverage already written («5×»), `{line}` — the agent's line
 * («loss=100,volume=50000»), `{parts}` — the parts of a limit already said, joined.
 */
const limit = {
  // The line in the ticket, before the button.
  title: 'Daily limit',
  off: 'Off',
  set: 'Set',
  edit: 'Edit',
  reading: 'Reading today’s trades…',
  unread: 'Today’s trades not read yet: orders that open wait',
  // What is left today, each part of the limit.
  left: {
    loss: '{usd} left to lose today',
    volume: '{usd} left to trade today',
    leverage: 'up to {x}',
  },
  // The limit itself, part by part — before today's trades are read, and what waits for tomorrow.
  part: {
    loss: 'lose at most {usd} a day',
    volume: 'trade at most {usd} a day',
  },
  // A limit reached: the box over the button.
  reached: {
    title: 'Daily limit reached',
    loss: 'Today’s result is {result}. Your limit is a loss of {limit}.',
    volume: 'You traded {volume} today. Your limit is {limit}.',
    tomorrow: 'At midnight, your time, a new day starts and orders open again. Until then closing, cancelling and Panic still work.',
    resting: 'Orders already resting and running TWAPs are not cancelled: cancel them if you want.',
  },
  // Why an order stopped, said where it stopped.
  refused: {
    DAY_LOSS: 'Daily limit reached: today’s loss is at your limit. Nothing new opens until midnight; closing still works.',
    DAY_VOLUME: 'Daily limit reached: today’s volume is at your limit. Nothing new opens until midnight; closing still works.',
    DAY_VOLUME_ORDER: 'This order would take today’s volume past your daily limit. A smaller one may still go.',
    DAY_LEVERAGE: 'Your daily limit allows less leverage than this. Lower the leverage to open.',
    DAY_UNREAD: 'Today’s trades could not be read, so your daily limit cannot be checked. Try again in a moment.',
  },
  // The settings, under «Set» or «Edit».
  form: {
    title: 'Daily limit for this account',
    lead: 'One limit for everything RXN sends from this device: the ticket, algorithms, the grid and your agent.',
    loss: 'Most to lose a day, $',
    volume: 'Most to trade a day, $',
    leverage: 'Highest leverage, ×',
    empty: 'No limit',
    counts: 'Counts closed trades, fees and funding since midnight on this device. An open position counts once it closes.',
    only: 'It holds orders sent through RXN, not Hyperliquid’s own app.',
    later: 'A stricter limit holds at once; a looser one, or none, from tomorrow.',
    waiting: 'From tomorrow: {parts}',
    none: 'no limit',
    agent: 'For your agent (MCP), add to its configuration:',
    copy: 'Copy',
    copied: 'Copied',
    save: 'Save',
    cancel: 'Cancel',
    turnOff: 'Turn off',
  },
};

export default limit;
