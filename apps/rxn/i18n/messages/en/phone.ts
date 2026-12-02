/** The phone's own words: the first visit's three steps, the tabs at the foot, Fast's cards and the Bots page. */
const phone = {
  first: {
    // The region's name for a screen reader.
    label: 'First steps',
    close: 'Close the first steps',
    // For a screen reader beside the row of steps.
    step: 'Step {n} of {total}',
    // Read after a step's word once it is done.
    done: 'done',
    // The row of three at the sheet's top: one short word a step.
    steps: {
      look: 'Market',
      sides: 'Long · Short',
      practice: 'Demo',
    },
    // {market}: the market's name as the top of the page writes it (`BTC`); {amount}: `$10,000`.
    look: {
      title: 'Look at the market',
      line: 'Live price and chart. Tap {market} at the top for any other market.',
      // On a market its venue delisted: its price is the last one, nothing on it is live.
      lineGone: 'Delisted by its venue: its last price, nothing live. Tap {market} at the top for any other market.',
      go: 'Next',
    },
    // Long and Short are the two buttons under the sheet: the step says what each means and what a tap does.
    sides: {
      title: 'Long or Short',
      line: 'Long if you think the price will rise, Short if you think it will fall. Tap one to set the amount.',
      go: 'Next',
    },
    practice: {
      title: 'Try in Demo',
      line: '{amount} to trade on live prices. No wallet, no real money.',
      go: 'Try in Demo',
    },
  },
  // The tabs at a phone's foot the desk's row has no word for (one short word each: five tabs share 360 px),
  // and `account`: the line under «Portfolio» at the top of Me.
  tabs: {
    predict: 'Predict',
    bots: 'Bots',
    me: 'Me',
    account: 'Balance, positions and history',
  },
  // The professional ticket on a phone: where {algo} and {grid} (the ticket's own names for them) start from —
  // with real money on a computer, in Demo from Bots, the first of More's tools; `loading`: for a screen reader while the
  // ticket's shape stands in its place.
  ticket: {
    algoDesk: 'Live, {algo} and {grid} start on a computer. In Demo, from More → Bots.',
    loading: 'Loading the ticket',
  },
  // Fast on a phone: cards a thumb swipes sideways. `rail` — the row's name for a screen reader; `wins` — under
  // a side's price: what {stake} («$25») pays if the side wins («$136.90»); `noSellers` — a side no one sells now;
  // `card` — which card of how many.
  predict: {
    rail: 'Fast markets. Swipe sideways for the next one.',
    wins: '{stake} wins {payout}',
    noSellers: 'No sellers now',
    card: '{n} of {total}',
  },
  // Bots: everything automatic on one screen. A bot's kind is named by its own dictionary (`bots`, `algos`).
  bots: {
    title: 'Bots',
    sub: 'Everything that trades by itself, in one place.',
    mine: 'My bots',
    stop: 'Stop',
    stopAll: 'Stop all',
    // For a screen reader on a card's Stop: {bot} — «Grid · BTC».
    stopOne: 'Stop {bot}',
    none: 'Nothing is running',
    noneLine: 'Start one below. It shows up here with its Stop.',
    start: 'Start',
    // The market a bot starts on, over its form: {market} — «BTC».
    market: 'Market: {market}',
    change: 'Change',
    state: {
      running: 'Running',
      paused: 'Paused',
      stopping: 'Stopping',
    },
    // A card's one figure: a grid's result so far, a bot's realised dollars, how much of a TWAP is done.
    result: {
      net: 'Net {amount}',
      realised: 'Realised {amount}',
      done: '{percent} done',
    },
    // Where a bot runs — said on every bot, from what the code does.
    where: {
      about: 'Where a bot runs',
      self: 'Runs by itself',
      exchange: 'On the exchange',
      open: 'While RXN is open',
      computer: 'On your computer',
    },
    whereLine: {
      self: 'Keeps trading with the phone locked. Soon.',
      exchange: 'Hyperliquid runs it. Close RXN and it goes on.',
      open: 'Runs in this app. Close RXN and it waits. Orders already on the exchange stay there.',
      computer: 'Runs on your computer, not on this phone.',
    },
    // A start's name where no other dictionary has it — the agents' is their page's own (`chrome.nav.agents`) — and each
    // start in one line.
    names: {
      agent: 'Agents',
      sentence: 'Say what your bot should do',
    },
    lines: {
      agent: 'Pick an agent. It trades inside a budget you sign.',
      sentence: 'One sentence becomes a bot. You check it before it starts.',
      grid: 'Buys lower and sells higher inside a range you set.',
      dca: 'Buys a set amount on a schedule.',
      twap: 'Splits one large order over time.',
    },
    // What a start says when it is not one tap away here.
    note: {
      soon: 'Soon',
      demo: 'In Demo now. Live comes next.',
      desk: 'With real money it starts on a computer.',
    },
    // The way into Demo under a start that real money cannot reach here — and the first steps' last button.
    tryDemo: 'Try in Demo',
    // Under the starts on a phone: real money starts on a computer, so the page hands over its own link — the phone's
    // share sheet, or the link copied (`copied`, said in the button's place for a moment).
    computer: {
      title: 'Continue on a computer',
      line: 'With real money, bots start at rxn.gg on a computer. Send yourself the link and open it there.',
      send: 'Send myself the link',
      copied: 'Link copied',
    },
  },
  // The open position's strip over Long and Short, for a screen reader: {side} — Long or Short with the size, {pnl} — signed dollars.
  // Its Close at the strip's end: `close` — the button (the positions' own word for it), `closing` — while it
  // goes, `closeLabel` — for a screen reader ({coin}: «BTC»). Demo's question before its paper close, in the words Live's
  // asks in: `ask` — its title, `askNote` — the line under it, `back` — the way out. `turnOn` — in Close's place while the
  // RXN key in this browser no longer works (it ran out, or trading was turned on in another browser): it opens the
  // ticket at that step, in the words of its button. `closed` — for a screen reader once Demo's close went ({size}:
  // «0.00123»), in the words Live's close says it in.
  position: {
    label: 'Your {market} position: {side}, {pnl}. Show positions',
    close: 'Close',
    closing: 'Closing…',
    closeLabel: 'Close the {coin} position',
    ask: 'Close {coin}?',
    askNote: 'At the market price.',
    back: 'Back',
    turnOn: 'Turn on trading',
    closed: 'Closed {size} {coin}',
  },
  // The grip at the end of the tabs under the chart, for a screen reader: what a tap on it does.
  panel: {
    raise: 'Raise the panel over the chart',
    lower: 'Lower the panel, show the chart',
  },
  // Mobile signal levels sheet & cross-device cloud sync (Desktop ↔ Web ↔ Phone).
  levels: {
    button: 'Levels & sync',
    title: 'Levels · {coin}',
    close: 'Close levels',
    cloudSync: 'Cloud sync',
    cloudSynced: 'Synced',
    cloudSyncing: 'Syncing…',
    cloudLocal: 'Local only',
    cloudHint: 'Sync levels across Desktop, Web and Phone with 1 wallet signature.',
    cloudConnect: 'Enable sync',
    cloudNow: 'Sync now',
    pricePlaceholder: 'Price',
    notePlaceholder: 'Label (optional)',
    push: 'Push',
    add: 'Add',
    none: 'No signal levels on {coin} yet. Levels set on Desktop appear here automatically.',
    otherCoins: 'Other markets',
    share: 'Share setup',
    copied: 'Link copied',
    remove: 'Remove level',
    pushToggle: 'Toggle push alert',
  },
};

export default phone;
