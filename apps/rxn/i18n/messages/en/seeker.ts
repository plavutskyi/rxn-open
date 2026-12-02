/**
 * Words of seeker: English, the source. Sign in with a Seeker or any Solana wallet — the first row of the
 * wallets' window, the sheet that walks the person through three asks of their wallet (connect, the account's key,
 * money), the one signature a later master action asks, the account key's export, and SOL sent in one signature.
 *
 * Only in a build with `RXN_SEEKER_CONNECT`: elsewhere the browser gets none of these words. Kept as written in every
 * language: RXN, Seeker, Solana, USDC, SOL, MetaMask, Rabby, EVM, rxn.gg. The text the wallet signs is not here: it is
 * the engine's, English and fixed (`engine/solana-account.ts`) — a translation would be another account.
 */
const seeker = {
  // The wallets' window: the first row, by the phone it is on.
  row: {
    seeker: 'Seeker wallet',
    solana: 'Solana wallet',
    // Under the row's name: the wallets the phone's row opens; and a desk wallet's chain.
    seekerNote: 'Or Phantom, Solflare, Backpack',
    solanaNote: 'Phantom, Solflare, Backpack',
    solanaTag: 'Solana',
  },
  // The sheet over the window: three steps, one at a time.
  steps: {
    title: 'Three steps to your first trade',
    connect: 'Connect your wallet',
    key: 'Create your account key',
    money: 'Add money',
    // Beside a step that is done; for screen readers.
    done: 'Done',
    // While the wallet shows its own window.
    inWallet: 'Confirm in your wallet…',
    close: 'Close',
  },
  // Before the wallet is asked to sign the text: what it is and why, the text itself, one press.
  sign: {
    titleCreate: 'Create your account key',
    titleAction: 'Confirm with your wallet',
    leadCreate: 'Your wallet signs this text once. The signature makes the key of your trading account, on this device. Nothing is sent and it costs nothing.',
    leadAction: 'Your wallet signs the same text again, so this step can be signed for your account.',
    // Before the first money goes in: one more signature of the same text, which must give the same account.
    leadCheck: 'Your wallet signs the same text once more. RXN checks it gives the same account before any money goes in.',
    warn: 'Sign this text only on rxn.gg. Anyone who gets this signature can take the money in this account.',
    textLabel: 'The text your wallet will sign',
    go: 'Sign in wallet',
    notNow: 'Not now',
  },
  // Pick a wallet when the browser has several.
  choose: 'Choose your Solana wallet',
  // Step three: money in from the same wallet.
  money: {
    lead: 'Add money from the same wallet: one more approval there.',
    usdc: 'Add USDC',
    sol: 'Add SOL',
    later: 'Later',
    // The account of the wallet just connected is still being read: its money is not known yet.
    reading: 'Reading your account…',
    // Several reads of the account failed in a row: a way to try again, and the ways in meanwhile.
    unread: 'Your account could not be read. Try again, or add money now.',
    again: 'Try again',
    // The account already holds money.
    ready: 'Your account is ready. Turn trading on in the ticket.',
    done: 'Done',
  },
  // One sentence each: why nothing went.
  problems: {
    mismatch: 'This signature makes a different account than the one you connected, so nothing was sent.',
    bytes: 'Your wallet signed the text in a way RXN can’t use. Try another Solana wallet.',
    browser: 'This browser can’t check the signature. Update it and try again.',
    gone: 'Your wallet let this account go. Connect it again.',
    // No wallet app on the phone answered the page.
    none: 'No Solana wallet answered on this phone. Install one, or pick another way to connect.',
  },
  // The account's key, out to any EVM wallet.
  export: {
    row: 'Export key',
    title: 'Export your account key',
    warn: 'This key controls your RXN account and its money. Paste it only into your own EVM wallet, such as MetaMask or Rabby. Never share it.',
    move: 'With it, your account opens in any EVM wallet. Your wallet signs the text once more to show it.',
    show: 'Show key',
    copy: 'Copy key',
    copied: 'Copied',
    hide: 'Done',
  },
  // SOL into the account in one signature, under Unit's address.
  sol: {
    send: 'Send from {wallet}',
    // On a phone the wallets are reached under the protocol's name, not a wallet's: the button says «your wallet».
    sendPhone: 'Send from your wallet',
    // On the button while RXN checks the transfer on Solana, before the wallet opens.
    checking: 'Checking…',
    sending: 'Confirm in your wallet…',
    // Once the wallet sent it, while Solana confirms it; then confirmed.
    sent: 'Sent. Confirming on Solana…',
    confirmed: 'Confirmed on Solana. Unit credits it in about a minute: it shows below.',
    amount: 'Amount',
    tx: 'Tx ↗',
    // The wallet’s own SOL, read before anything is typed; «Max» fills in all that may go.
    wallet: 'In your wallet: {balance} SOL',
    max: 'Max',
    // Under the field: why the amount typed cannot go.
    minimum: 'Send at least {min} SOL: less arrives too small to sell or send back.',
    over: 'Up to {max} SOL can go: the network fee and a small reserve stay in your wallet.',
    empty: 'Your wallet has {balance} SOL. Send at least {min} SOL plus the network fee, so add SOL to your wallet first.',
    unread: 'Your wallet’s balance could not be read.',
    again: 'Try again',
    // Why nothing went, or what became of it: one sentence each.
    stop: {
      failed: 'The transfer was not sent. Try again.',
      mismatch: 'The transfer did not match the address above, so nothing was signed.',
      refused: 'Solana says this transfer would fail, so your wallet was not asked. Nothing was sent.',
      minimum: 'This is under the least worth sending, so your wallet was not asked.',
      balance: 'Your wallet does not hold enough for this, so it was not asked. What can go is above.',
      stale: 'The transfer went stale before your wallet sent it. Nothing was sent: try again.',
      declined: 'Declined in your wallet. Nothing was sent.',
      unsure: 'Your wallet did not say whether it sent the transfer. Check its activity before sending again: if it went, it shows below within a minute.',
      noSend: 'This wallet can’t send from here. Copy the address above instead.',
      gone: 'Your wallet let this account go. Connect it again.',
      landFailed: 'Solana refused the transfer. Only the network fee was taken.',
      expired: 'Solana did not confirm the transfer in time. Check your wallet’s activity before sending again.',
    },
  },
  // SOL back to the account's own Solana wallet through Unit: the withdrawal window's first way for such an account.
  out: {
    intro: 'SOL from this account back to your Solana wallet <b>{address}</b>, through Unit.',
    asking: 'Asking Unit for the way back…',
    region: 'RXN isn’t offered where you are, so Unit gives no withdrawal address here.',
    unsigned: 'Unit’s guardians did not sign the address for your wallet, so nothing can go. Try again later.',
    silent: 'Unit did not answer.',
    again: 'Try again',
    free: 'On this account: <b>{amount} SOL</b>',
    unread: 'This account’s SOL could not be read.',
    // Nothing of SOL on the account: said quietly, nothing to do here.
    none: 'This account holds no SOL to send back.',
    // Hyperliquid's one-time fee for the first transfer to Unit's address: the row, and the account that cannot pay it.
    opening: 'Opening Unit’s address, once',
    activation: 'The first time, Hyperliquid takes 1 USDC from this account to open Unit’s address for your wallet, and this account has no USDC. Sell a little SOL for USDC first (Hyperliquid’s least sale is $10), then send back the rest.',
    // The way out of it, right here: the least SOL worth Hyperliquid's $10 sale, signed by the RXN key as every sale.
    feeSell: 'Sell {size} SOL for USDC',
    feeSelling: 'Selling…',
    feeSold: 'Sold {size} SOL for {usdc} USDC. Now send the rest back.',
    // Too little to sell $10 and still send back Unit’s minimum: what the account needs.
    feeNeed: 'To sell $10 for the fee and still send back at least {min} SOL, this account needs {need} SOL, and it holds {free}. Add SOL first.',
    // Sent when Unit's fee or time back was not read: no figure the page does not have.
    sentSoon: 'Done: Hyperliquid accepted it. Unit sends {amount} SOL to your wallet, less its network fee.',
    aboutFirst: 'The first time, Hyperliquid also takes 1 USDC from this account to open Unit’s address for your wallet: its rule for any new address, not Unit’s or RXN’s.',
    // Less than Unit sends back: what the person can do instead.
    short: 'Unit sends back from {min} SOL, and this account holds {free} SOL. Add SOL to reach {min} — or sell it for USDC once it is worth $10.',
    amount: 'Amount',
    placeholder: 'From {min}',
    max: 'Max',
    notAmount: 'Enter an amount in SOL, like 0.15.',
    minimum: 'Unit sends back from {min} SOL.',
    over: 'This account holds {free} SOL to send.',
    arrives: 'You get in your wallet',
    fee: 'Unit’s network fee',
    rxn: 'RXN fee',
    rxnFree: 'Free',
    time: 'Time',
    minutes: '≈ {n} min',
    button: 'Send SOL to my wallet',
    signing: 'Confirm in your wallet…',
    sent: 'Done: Hyperliquid accepted it. {amount} SOL arrive in your wallet in about {n} min.',
    explorer: 'On Hyperliquid ↗',
    list: 'Withdrawals',
    // A withdrawal's state in Unit's list, in the window's words.
    state: {
      confirming: 'Confirming on Hyperliquid',
      queued: 'In Unit’s queue',
      sending: 'Sending on Solana',
      arrived: 'Arrived',
      failed: 'Failed',
      other: 'Under way',
    },
    tx: 'Tx ↗',
    aboutLabel: 'About Unit’s way back',
    about:
      'Your wallet signs the account’s text once more, and the account sends its SOL on Hyperliquid to an address Unit’s guardians signed for your wallet — RXN checks 2 of 3 signatures before anything goes. Unit then sends native SOL to that same wallet, less its network fee. From {min} SOL: under it, Unit does not send it back.',
    honest: 'Unit’s guardians send it. RXN takes no fee.',
  },
};

export default seeker;
