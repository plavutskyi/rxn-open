/**
 * Words of privy: English, the source. Sign in with an email — the first rows of the wallets' window, the
 * email and the six digits from the inbox — the account's line about the wallet and its key, and the deposit window's
 * card way: what is bought, what the move costs, what lands, and each step until the ticket.
 *
 * Only in a build with `RXN_PRIVY`: elsewhere the browser gets none of these words. Kept as written in every language:
 * RXN, USDC, Hyperliquid, MoonPay, Meld, Google, MetaMask, Rabby.
 */
const privy = {
  // The wallets' window: the first rows, above every wallet.
  row: {
    email: 'Continue with email',
    emailNote: 'No wallet needed',
    google: 'Continue with Google',
    // The connected wallet's name, where a wallet's name stands.
    wallet: 'Email wallet',
    // Between these rows and the wallets under them.
    or: 'or a wallet',
  },
  email: {
    label: 'Your email',
    send: 'Send code',
    sending: 'Sending…',
    codeSent: 'Enter the 6 digits we sent to {email}.',
    // For screen readers: the code's field.
    codeLabel: '6-digit code',
    go: 'Continue',
    checking: 'Checking…',
    opening: 'Opening your wallet…',
    again: 'Send again',
    againIn: 'Send again in {n} s',
    change: 'Change email',
    back: 'Back',
    // Under the email’s field: what an email wallet is, said before the person signs in.
    inbox: 'Whoever can read this inbox can open the wallet. Next, you protect it with a code from an authenticator app.',
  },
  errors: {
    badCode: 'That code is wrong or too old. Check it or send a new one.',
    tooMany: 'Too many tries. Wait a minute and try again.',
    offline: 'No connection. Check your internet and try again.',
    closedHere: 'Email sign-in is not open at this address.',
    other: 'That did not work. Try again.',
  },
  // The account: whose wallet it is, and its key.
  account: {
    signedIn: 'Signed in as {email}',
    exportKey: 'Export key',
    exportTitle: 'Your wallet’s key',
    exportLead: 'This wallet is yours. Its key opens it in any wallet — MetaMask, Rabby — with everything on it.',
    exportWarn: 'Whoever sees this key can take the money. RXN never asks for it.',
    exportShared: 'Never open it on a shared or public computer.',
    exportShow: 'Show my key',
    exportAsking: 'Asking for your key…',
    exportCopy: 'Copy key',
    exportCopied: 'Copied',
    exportGone: 'Hidden again in a minute, or when you leave this page.',
    exportFailed: 'The key did not come. Try again.',
    close: 'Close',
    exportAgain: 'Sign in with Google again to show your key.',
    exportAgainGo: 'Sign in with Google',
  },
  // RXN’s own window for the email wallet: what is about to be signed, shown before it is.
  sign: {
    title: 'Confirm in RXN',
    // What it is, by its kind: a line above the amount and the recipient.
    kinds: {
      withdraw: 'Withdraw from your Hyperliquid account',
      send: 'Send from your Hyperliquid account',
      key: 'Let another key trade your account',
      ownKey: 'Turn on trading with this browser’s RXN key',
      fee: 'Approve a fee on your orders',
      permit: 'Let USDC leave your wallet',
      allowance: 'Let someone spend your tokens',
      safe: 'Approve a Safe transaction',
      text: 'Sign this text',
      transaction: 'Send a transaction from your wallet',
      other: 'Sign this request',
    },
    amount: 'Amount',
    to: 'To',
    unlimited: 'Unlimited',
    warn: 'Confirm only if you started this yourself and every detail is right.',
    confirm: 'Confirm',
    cancel: 'Cancel',
  },
  // The second step: a code from an authenticator app, before money leaves and before the key is shown.
  second: {
    setupLead: 'Scan this with your authenticator app, then enter the 6 digits it shows.',
    setupScan: 'Code for your authenticator app',
    setupKey: 'Can’t scan? Type this key instead',
    codeTitle: 'Enter your code',
    codeLead: 'Open your authenticator app and enter the 6 digits for RXN.',
    // Above the code's field: what the code is for — the action as RXN's window shows it.
    codeFor: 'This code is for',
    forKey: 'This code shows your wallet’s key',
    emailTitle: 'Check your email',
    wrong: 'That code is wrong. Try the next one.',
    unavailable: 'A second step cannot be added right now, so this was not done. Try again later.',
  },
  // «Protect your wallet»: the second step set up right after the first sign-in, in the account, before the first card
  // purchase; until then money does not leave the wallet and its key is not shown.
  protect: {
    title: 'Protect your wallet',
    lead: 'Add a code from an authenticator app, so your email alone can never move your money.',
    go: 'Protect my wallet',
    later: 'Not now',
    why: 'Why and how',
    whyText: 'Your email opens this wallet, so whoever reads your inbox could open it too. The code changes every 30 seconds and lives only in your app — Google Authenticator, 1Password or any app with 6-digit codes. Until you add it, no money comes in or goes out and your key stays closed.',
    cardLead: 'Before you add money, protect your wallet with a code from an authenticator app.',
    firstTitle: 'Protect your wallet first',
    firstLead: 'Withdrawals and your key open once a code from an authenticator app protects this wallet.',
  },
  // The deposit window's card way.
  card: {
    // The folded row any wallet can open.
    open: 'Pay by card',
    openHint: 'Buy USDC, no crypto needed',
    title: 'Buy USDC with a card',
    // For screen readers: the amount's field and its quick amounts.
    amount: 'Amount in USDC',
    // Through Meld the amount is what the person pays, in dollars or euros; the providers and currencies are buttons.
    amountPay: 'Amount you pay',
    provider: 'Pay with',
    currency: 'Currency',
    fee: 'Card fee',
    feeBy: 'shown by {provider}',
    move: 'Move to Hyperliquid',
    lands: 'On your account',
    go: 'Continue to card',
    opening: 'Opening {provider}…',
    signFirst: 'Sign to continue',
    enter: 'Enter amount',
    least: 'From {usd}',
    most: 'Up to {usd} at a time',
    after: 'After you pay, your USDC arrives in your own wallet. One press here then moves it to your Hyperliquid account.',
    afterWallet: '{n, plural, one {# signature} other {# signatures}} in your wallet, no gas.',
    signIn: 'One signature in your wallet opens the card window. It sends nothing and costs nothing.',
    afterInfoLabel: 'What turns on',
    afterInfo: 'Turning trading on approves RXN’s trading key — it places and cancels orders and can never withdraw — and RXN’s fee per order. Turn either off in your account at any time.',
    kyc: 'On a first card payment {provider} checks your identity. The money arrives in minutes.',
    waitingTitle: 'Finish paying in {provider}',
    waiting: 'Waiting for your USDC. It usually takes a few minutes.',
    waitingAway: 'When it arrives, one press here moves it to your account. Closed this window? Press Deposit again.',
    reopen: 'Open {provider} again',
    openProvider: 'Open {provider}',
    cancel: 'I did not pay',
    have: 'You have {amount} USDC in your wallet',
    noGas: 'One step moves it to your Hyperliquid account. No gas.',
    moveGo: 'Move {usd} and trade',
    buyMore: 'Buy more with a card',
    moving: 'Moving <b>{usd}</b> to your Hyperliquid account',
    steps: {
      sign: 'Sign the move, no gas',
    },
    noRoute: 'No route right now. Your USDC is in your wallet: try again in a moment.',
    failed: 'The move did not go. Your USDC is still in your wallet.',
    refunded: 'The move was sent back. Your USDC is in your wallet.',
    unavailable: 'The card window did not open. Try again.',
  },
};

export default privy;
