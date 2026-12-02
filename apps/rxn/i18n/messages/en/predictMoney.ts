/**
 * Words of the AGG account's money in Predictions: English, the source. The balance at AGG with «Add» and
 * «Withdraw», a withdrawal from its figures to its end, AGG's mode («Paper · not real money» while AGG runs on paper),
 * and «View only» on a venue no one here can buy on. Each says a figure, one sentence, or what to do — never a promise.
 * `{amount}` is dollars already written («$4.77»); `{wallet}` a wallet already shortened («0x12ab…cd34»); `{chain}` and
 * `{own}` a network's name («Base»); `{chains}` several, already joined («Arbitrum, Base»); `{venues}` venue names already
 * joined («Kalshi»); `{why}` AGG's own words; `{minutes}` a number.
 */
const predictMoney = {
  card: {
    balance: 'Predictions balance',
    // Beside the balance: what open orders hold of it.
    held: '{amount} in orders',
    // The same while AGG runs on paper money.
    heldPaper: '{amount} in orders · Paper',
    // AGG's mode could not be read: nothing that moves money in or out is offered.
    modeUnread: 'Couldn’t read whether this is real money. Add and Withdraw wait.',
    add: 'Add',
    withdraw: 'Withdraw',
    reading: 'Reading…',
    unread: 'Your balance could not be read.',
    again: 'Try again',
  },
  // The sheet «Add» and «Withdraw» open in: its heading, and its close button's name.
  sheet: {
    add: 'Add USDC',
    out: 'Withdraw USDC',
    close: 'Close',
  },
  add: {
    how: 'Send USDC on {chains} from your wallet to this address. It shows here in a minute or two.',
    copy: 'Copy address',
    copied: 'Copied',
    preparing: 'Your address is being made. Try again in a minute.',
  },
  out: {
    amount: 'Amount',
    max: 'Max {amount}',
    network: 'Network',
    get: 'You get {amount}',
    fee: 'Fee {amount}',
    eta: '≈ {minutes} min',
    // Under the figures: the least the withdrawal may deliver and still go.
    floor: 'Below {amount} on arrival, nothing is sent: you see the new figure first.',
    // The figure fell under the person's click: nothing went.
    moved: 'The amount changed: you now get {amount}. Withdraw at this figure?',
    to: 'To your wallet {wallet} on {chain}',
    // A smart wallet signed in on `{own}` and withdrawing to `{chain}`.
    smartOther: 'Your wallet signed in as a smart wallet on {own}. Its address on {chain} may not be yours.',
    // A session that does not say how the wallet signed in.
    smartUnknown: 'If your wallet is a smart wallet, its address on {chain} may not be yours.',
    smartHold: 'I hold this address on {chain}',
    reading: 'Reading the fee…',
    checking: 'Checking the figures…',
    go: 'Withdraw {amount}',
    sending: 'Sending…',
    back: 'Back',
  },
  state: {
    moving: 'On its way: {amount} to {wallet} on {chain}',
    checking: 'Sent. Checking with AGG how it stands…',
    // AGG lists nothing yet and the balance is lower: the card waits for the person.
    unclear: 'Not confirmed yet: AGG hasn’t listed it, and your balance is lower.',
    paused: 'Paused.',
    done: 'Arrived: {amount} in your wallet on {chain}.',
    partly: 'Part arrived: {amount}. AGG says: {why}. Check your balance before you withdraw again.',
    failed: 'Not sent: {why}.',
    failedBare: 'Not sent.',
    // After «Not sent», only once the balance was read again.
    same: 'Your balance is as it was: {amount}.',
    check: 'Check your balance before you withdraw again.',
    notSent: 'Not sent. Your balance is as it was: {amount}.',
    noRecord: 'Not sent: AGG has no record of it. Check your balance before you withdraw again.',
    close: 'Done',
  },
  problem: {
    signIn: 'Your predictions session ended. Sign in with your wallet again.',
    busy: 'Too many requests. Try again in a minute.',
    chain: 'Pick a network your account takes USDC on.',
    more: 'More than can go now. Withdraw up to {amount}.',
    least: 'Too small: the fee would take it all. Withdraw more.',
    route: 'No route to your wallet right now. Try again in a minute.',
    paper: 'AGG runs on paper money now: nothing real to add or withdraw.',
    // The same refusal while AGG's mode is not read: never called paper.
    unread: 'Couldn’t read whether this is real money: nothing can be added or withdrawn yet.',
    smart: 'A smart wallet withdraws on the network it signed in on. Pick it, or confirm you hold this address here.',
    other: 'Not sent. AGG says: {why}',
    otherBare: 'Not sent. Try again in a minute.',
  },
  // AGG's mode beside a figure or the ticket's sum, one word; what it means behind «i». Real money carries none.
  mode: {
    paper: 'Paper',
    paperAbout: 'AGG runs on paper trading now: made-up money on real markets. Nothing real is spent or paid out.',
    unknown: 'Unknown',
    unknownAbout: 'Couldn’t read whether AGG runs on real money or on paper. Buying waits until it can.',
  },
  // Why a buy sent nothing, as a fragment for «Not bought: …»: the price moved, busy, the market, the balance, the sign-in, the cap, closed, refused.
  notSent: '{reason, select, price {the price moved before it went} busy {trading was busy for a moment} market {the market isn’t taking this buy right now} unfit {the market won’t take a buy like this here} balance {your Predictions balance is short} session {your predictions sign-in ended} limit {it’s above the most one buy may spend here} closed {buying is closed for this account} other {the buy was refused}}',
  ticket: {
    // A buy refused before anything was sent: «Not bought: your Predictions balance is short. Nothing was spent.»
    notSent: 'Not bought: {reason}. Nothing was spent.',
    // After the buy's label while AGG runs on paper money: «Buy Yes · Paper».
    paperBuy: 'Paper',
    // The buy's button while AGG's mode is not read: a tap reads it again.
    wait: 'Buying waits · Try again',
    // AGG switched between paper and real money between the ticket and Review: nothing went.
    changed: 'AGG switched between paper and real money. Nothing was sent; look at the ticket again.',
    // AGG's mode could not be read when the quote or the order was asked: nothing went.
    unread: 'Couldn’t read whether AGG runs on real money or on paper. Nothing was sent; try again in a moment.',
    // In place of the buy while an order sent from here is filling.
    filling: 'Order sent · filling…',
    // An order sent from here whose state could not be read in a minute: the buy waits until it is.
    open: 'Couldn’t read how your order stands. Check Mine before you buy again.',
    checkAgain: 'Check again',
    checking: 'Checking…',
  },
  view: {
    only: 'View only',
    // `{venues}`: where the event trades («Kalshi»), each needing the person's own account there.
    why: 'Trades on {venues}, which needs your own account there. RXN can’t place this order.',
  },
};

export default predictMoney;
