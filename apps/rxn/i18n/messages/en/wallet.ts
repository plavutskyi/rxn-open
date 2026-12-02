/**
 * Words of wallet: English, the source. The wallet and its connection (the header's button, the wallets'
 * window, WalletConnect, rxn.gg/desktop), the deposit window (Crypto through Unit, Arbitrum, Any chain through Relay,
 * Exchange) and the partner card in the terminal.
 *
 * Kept as written in every language: RXN, Hyperliquid, HyperCore, HyperEVM, USDC, Unit, Relay, WalletConnect, chain and
 * coin names, tickers. Tags like `<b>…</b>` mark bold words or a link: keep them around the matching words.
 */
const wallet = {
  // Shared by every part: buttons and short states.
  common: {
    // While the person's wallet shows its own window.
    confirmInWallet: 'Confirm in your wallet…',
    tryAgain: 'Try again',
    close: 'Close',
    copy: 'Copy',
    copied: 'Copied',
    amount: 'Amount',
    // A link to the transaction on its chain's explorer; the arrow means it opens elsewhere.
    tx: 'Tx ↗',
    deposit: 'Deposit',
  },

  // A wallet's refusal or trouble, in the page's words.
  errors: {
    declined: 'You declined in your wallet.',
    asking: 'Your wallet is already asking — open it.',
    silent: 'Your wallet did not answer.',
    contract: 'This wallet is a contract — Hyperliquid can’t use it.',
    noEvm: 'Your wallet gave no EVM account.',
    reconnectNetwork: 'Reconnect your wallet with this network.',
  },

  // The header's wallet button and the account it opens.
  button: {
    connect: 'Connect wallet',
    // Screen readers: {network} is «Mainnet» or «Testnet», {address} the short address.
    account: '{network} account {address}',
    accountWindow: 'Account',
  },

  // The account behind the address: «Copy» beside it (for a screen reader and the pointer's hint), and the line that
  // folds what HIP-3 venues hold of their own.
  account: {
    copyAddress: 'Copy address',
    // {count}: how many venues hold money of the account's own.
    venues: '{count, plural, one {# more venue} other {# more venues}}',
  },

  // The window that lists the browser's wallets. Its title is the button's own words: the same action, the same name.
  connect: {
    title: 'Connect wallet',
    // The window's foot: one line, its details behind the «i».
    safe: 'Your money stays on Hyperliquid',
    whereMoney: 'Where your money stays',
    whereMoneyText: 'Your money stays in your Hyperliquid account. RXN never holds it.',
    // A desk with no wallet: the line over where to get one; {wallet} is a wallet's name («Rabby»).
    none: 'No wallet in this browser',
    get: 'Get {wallet}',
    // Between the wallets and Demo.
    or: 'or',
    // Demo needs no wallet: the button and its small line.
    demo: 'Try Demo',
    demoNote: 'No wallet needed',
    // Deposit pressed with no wallet: the window's title.
    depositTitle: 'Connect a wallet to deposit',
    // One line under the wallets: where to get one. <mm> and <ph> are links to the wallets’ own pages.
    noWallet: 'No wallet? Get <mm>MetaMask</mm> or <ph>Phantom</ph>',
    // Demo as a quiet line under it; <demo> is the button.
    demoQuiet: 'Just looking? <demo>Try Demo</demo> — no wallet needed',
  },

  // WalletConnect: a code to scan at a desk, wallet apps on a phone.
  walletConnect: {
    copyLink: 'Copy link',
    failed: 'WalletConnect did not answer.',
    code: 'WalletConnect code',
    preparing: 'Preparing the code',
    scan: 'Scan with your phone’s wallet',
    otherWallet: 'Other wallet',
    // Beside «WalletConnect» in the wallets list: where the wallet is.
    hintPhone: 'Phone',
    hintOtherApp: 'Other app',
    // {wallet} is the wallet app's name, e.g. «MetaMask».
    confirmIn: 'Confirm in {wallet}',
    open: 'Open',
  },

  // rxn.gg/desktop: the browser answers what the RXN desktop app asks the person's wallet.
  desktop: {
    inApp: {
      title: 'Open this in your browser',
      line: 'RXN desktop asks your wallet in the browser where it lives.',
    },
    nothing: {
      title: 'RXN desktop',
      line: 'The desktop app opens this page when your wallet needs to sign. Nothing is waiting now.',
    },
    sent: {
      title: 'Back to RXN desktop',
      line: 'Your browser hands the answer to the app. You can close this tab.',
      open: 'Open RXN desktop',
    },
    // What the app asks for, as the page's heading.
    titles: {
      connect: 'Connect your wallet to RXN desktop',
      message: 'Sign a message for RXN desktop',
      typed: 'Sign for RXN desktop',
      approveAgent: 'Approve a trading key for RXN desktop',
      approveBuilderFee: 'Approve RXN’s builder fee',
      usdClassTransfer: 'Move USDC between perps and spot',
      // {kind} is Hyperliquid's own name of the action, as it comes.
      other: 'Sign {kind} for RXN desktop',
    },
    // The label of the text to sign.
    message: 'Message',
    noWallet: 'No wallet in this browser.',
    getRabby: 'Get Rabby',
    // {address} is the short address the app asks for.
    wrongAccount: 'RXN desktop asks for {address}. Pick that account in your wallet.',
    connectApp: 'Connect RXN desktop',
    sign: 'Sign in your wallet',
    notSigned: 'Your wallet did not sign. Try again, or decline.',
    decline: 'Decline',
    fine: 'The answer goes only to the RXN app on this computer.',
  },

  // The card in the terminal for a person who came by a partner's link.
  partner: {
    label: 'Partner link',
    // {code} is the partner's code in the link.
    done: 'Done. You joined by rxn.gg/r/{code}.',
    came: 'You came by rxn.gg/r/{code}',
    // What the press costs, under what the partner will see.
    short: 'One signature to credit them. No gas, your fees stay the same.',
    // What the partner will see, in sight before the signature; the whole of it behind the «i».
    sees: 'They’ll see your short address, volume and fees.',
    // The trader learns what the partner sees before they sign — behind the «i» beside the line.
    whatLabel: 'What the partner sees',
    line: 'Confirm with your wallet so they are credited. They’ll see your address shortened, the days you joined and traded, and your volume and fees on RXN. A signature only: no transaction, no gas. Your fees stay the same.',
    busy: 'Check your wallet…',
    confirm: 'Confirm',
    later: 'Not now',
  },

  // The deposit window.
  deposit: {
    // {address} is the account's short address; the testnet case adds the network's name.
    to: 'To your Hyperliquid account <b>{address}</b>{network, select, testnet { · Testnet} other {}}',
    ways: 'Ways to deposit',
    // The tabs: one word or two each.
    tabs: {
      unit: 'Crypto',
      relay: 'Any network',
      arbitrumOfficial: 'Arbitrum · official',
      arbitrum: 'Arbitrum',
      route: 'Any chain',
      // Relay's route on an account opened with a Solana wallet: it pays from that same wallet.
      routeWallet: 'From your wallet',
      exchange: 'Exchange',
    },
    loading: 'One moment…',
    // A time a deposit takes, as Unit or Relay says it: {n} is a number; s — seconds, m — minutes, h — hours.
    eta: '≈ {n} {unit, select, s {s} m {min} other {h}}',
  },

  // The deposit window’s one card — money on Hyperliquid picked up, or one move from the wallet.
  quick: {
    // The window’s title over money already on Hyperliquid.
    readyHead: 'Ready to trade',
    reading: 'Looking for your money…',
    // Money already on Hyperliquid, trading not on yet. {usd} — «$1,250.00».
    readyTitle: 'Your {usd} on Hyperliquid is ready',
    readyLine: 'Trade it here — no deposit needed. It stays in your Hyperliquid account.',
    // The one button: turn trading on if needed, then the ticket.
    readyGo: 'Trade it here',
    // Under it: how many signatures turning trading on asks for (the RXN key, RXN’s fee).
    readySigns: '{n, plural, one {# signature in your wallet turns on trading} other {# signatures in your wallet turn on trading}}',
    readyNone: 'Trading is on',
    // The ticket’s note once trading is on.
    readyDone: 'Trading is on. Pick a market and trade.',
    addMore: 'Add more money',
    // Money in the wallet. {amount} {symbol} — «280.54 USDC», {chain} — «Base».
    have: 'You have <b>{amount} {symbol}</b> on {chain}',
    amount: 'Amount to move',
    // The one button: «Move $100 and trade».
    go: 'Move {usd} and trade',
    // The button when the amount is under the least worth moving.
    least: 'At least {usd}',
    // Under the button: all the signatures, then how they split.
    signsSplit: '{n, plural, one {# signature} other {# signatures}} in your wallet · {move} to move, {enable} to turn on trading',
    // While the press goes on: the amount and the network it leaves.
    moving: 'Moving <b>{amount}</b> from {chain}',
    // A step waiting for the wallet: {at} of {of}.
    confirm: 'Confirm in your wallet · {at} of {of}',
    confirmOne: 'Confirm in your wallet',
    // The step after the wallet: {usd} is what arrives.
    arriving: '{usd} arrives on Hyperliquid',
    enable: 'Turn on trading',
    slow: 'Still on its way — it lands in your account. You can close this window.',
    // The ticket’s note once the money is on the account and the ticket filled with it.
    inTicket: '{usd} arrived. Your ticket is ready.',
    // One balance in the line below: «0.0005 ETH on Base».
    held: '{amount} {symbol} on {chain}',
    shortTitle: 'Not enough to move yet',
    // {list} — the balances; {min} — «$5».
    shortLine: 'Your wallet holds {list} — keep it for network fees. Add at least {min} in USDC.',
    emptyTitle: 'No money in this wallet yet',
    emptyEvm: 'Send USDC on Arbitrum or Base to this wallet — from an exchange or another wallet — then press Check again.',
    emptySolana: 'Send USDC or SOL on Solana to this wallet, then press Check again.',
    unread: 'Could not read your wallet right now',
    copy: 'Copy your wallet address',
    check: 'Check again',
    other: 'Other ways',
    // Beside «Other ways», the fold over the window’s other ways in.
    otherHint: 'another network or token',
  },

  // Crypto: BTC, ETH, SOL and others through Unit, Hyperliquid's asset layer.
  unit: {
    whatYouSend: 'What you send',
    more: 'More',
    pick: 'Pick what you send. It arrives on Hyperliquid’s spot as Unit’s token — UBTC for BTC — ready to sell for USDC.',
    // {symbol} is the coin's ticker, {chain} its network.
    send: 'Send only <b>{symbol}</b> on <b>{chain}</b> to:',
    asking: 'Asking Unit for your address…',
    copyAddress: 'Copy your {symbol} address',
    // The facts under the address, joined with « · ».
    min: 'Min {amount} {symbol}',
    minAdvised: 'Send at least {amount} {symbol}',
    // Under the facts, when the least worth sending is more than Unit's own minimum: why.
    advised: 'Unit’s own minimum is {min} {symbol}, and its network fee comes out of what arrives: from {least} {symbol}, what arrives can be sold for USDC or sent back.',
    fee: 'network fee ≈ {fee} {symbol}',
    feeOut: 'network fee comes out of it',
    signedLabel: 'About the guardians’ signatures',
    signed: '✓ Signed by {signed} of {of} Unit guardians',
    signedText:
      'Unit’s guardians each sign the address they made for your account. RXN checks their signatures in this browser against their public keys and shows the address only when at least 2 of 3 signed it — an address swapped on the way would carry no such signatures.',
    // {prefix} is how the address starts, e.g. «bc1p».
    taproot: 'A Taproot address ({prefix}…): check that your wallet or exchange can send to it.',
    tex: 'A TEX address ({prefix}…): send transparent ZEC only, from a wallet or exchange that can send to TEX.',
    aboutLabel: 'About Unit',
    // {token} is Unit's token on Hyperliquid, e.g. «UBTC».
    about:
      'Unit is Hyperliquid’s asset layer. Your {symbol} goes to an address only Unit’s guardians control together — 2 of 3 must sign, each key share sealed in an enclave — and arrives on this account’s spot as {token}. The address is yours for good: anything above the minimum sent to it later is credited here too. Send only {symbol} on {chain} — another coin or network sent to it may be lost. Under the minimum it is not processed. Unit takes no fee of its own; the networks’ fees come out of the deposit.',
    honest: 'Unit’s guardians hold it on the way. RXN takes no fee.',
    errors: {
      unsigned: 'Unit’s guardians did not sign this address, so RXN does not show it. Try again later.',
      // {detail} is Unit's own words, as it sent them.
      refused: 'Unit refused: {detail}',
      refusedStatus: 'Unit refused: Unit answered {status}.',
      silent: 'Unit did not answer.',
      // Unit gave no address and RXN places the visitor in a restricted jurisdiction; the link is the list.
      region: 'RXN isn’t offered where you are, so Unit gives no deposit address here.',
      regionLink: 'Restricted Jurisdictions',
    },
    deposits: 'Deposits',
    // Where a deposit is now. {chain} is the network it was sent on.
    operation: {
      seen: 'Seen on {chain}',
      confirming: 'Confirming on {chain}',
      // {done} of {of} confirmations the network needs.
      confirmingCount: 'Confirming on {chain} · {done}/{of}',
      signing: 'Unit guardians signing',
      arriving: 'Arriving on Hyperliquid',
      arrived: 'Arrived',
      failed: 'Not processed — see Unit',
      other: 'With Unit',
    },
    // A failed deposit: Unit's page that sends it back.
    revert: 'Revert ↗',
  },

  // What arrived through Unit, sold for USDC in one tap.
  sell: {
    onAccount: 'On your account',
    noMarket: 'No USDC market',
    underMinimum: 'Under $10',
    selling: 'Selling…',
    sell: 'Sell for USDC',
    paused: 'Trading is paused: selling waits until it opens.',
    needsKey: 'Selling in one tap needs the RXN key.',
    enable: 'Enable trading',
    // {size} and {coin}: what was sold; {usdc}: what it brought, in dollars. {mode}: the account's kind; {all}: whether
    // the book took all of it.
    sold: 'Sold {size} {coin} for ≈ {usdc} before Hyperliquid’s fee. {mode, select, unified {It is your margin now.} other {It is in spot — move it to perps on Hyperliquid to trade.}}{all, select, part { The book took part of it; the rest stays.} other {}}',
    unmatched: 'No buyer within 2% of the price right now — nothing was sold. Try again in a moment.',
    silent: 'Hyperliquid did not answer. Check your balance before trying again.',
    // {detail} is Hyperliquid's own words.
    refused: 'Hyperliquid refused the sale: {detail}',
    keyFailed: 'Hyperliquid refused the sale: The RXN key did not sign. Reload the page.',
    aboutLabel: 'About selling',
    about:
      'One immediate sell of everything free of the token on its USDC market, no worse than 2% under the middle of the book; what the book does not take at that price stays. Hyperliquid’s spot fee applies — 0.07% at its base tier. RXN takes nothing: the order carries no RXN fee. {mode, select, unified {Your account is unified: USDC in spot is your margin.} other {Your account keeps margin per dex: move USDC from spot to perps on Hyperliquid to trade with it.}}',
    honest: 'Sells at market on Hyperliquid’s spot. RXN takes no fee.',
  },

  // USDC through Hyperliquid's own bridge on Arbitrum. {chain} is «Arbitrum One» (or its testnet).
  arbitrum: {
    offChain: 'Your wallet moved off Arbitrum. Switch back and try again.',
    intro: 'USDC on <b>{chain}</b>, from this wallet — the account it credits is yours.',
    switch: 'Switch to {chain}',
    // {balance} is the wallet's USDC there.
    balance: 'USDC on <b>{chain}</b> in this wallet: <b>{balance}</b>',
    placeholder: '{min} or more',
    max: 'Max',
    underMinimum: 'Hyperliquid’s bridge loses anything under {min} USDC.',
    overBalance: 'More than this wallet holds on {chain}.',
    mining: 'Sent {amount} USDC — waiting for {chain}.',
    crossing: '{amount} USDC on its way to Hyperliquid — about a minute.',
    arrived: '{amount} USDC arrived on your account.',
    failed: 'The transaction failed on {chain}; nothing was sent.',
    facts: 'Min {min} USDC · ≈ 1 min · Arbitrum’s network fee in ETH',
    aboutLabel: 'About Hyperliquid’s bridge',
    about:
      'Hyperliquid’s own bridge on {chain}: the validators who run Hyperliquid hold the USDC that crosses, and Hyperliquid credits the address that sent it — this wallet, which is your account here. Under {min} USDC is lost, so RXN never sends less. Only from your own wallet: an exchange that sends to the bridge gets the deposit credited to itself.',
    honest: 'Hyperliquid’s bridge holds it on the way. RXN takes no fee.',
  },

  // The withdrawal window: USDC out of the Hyperliquid account. {address} is a short address; {chain} is «Arbitrum One»;
  // {amount} is USDC with cents; {fee} is Hyperliquid's fee in USDC; {n} is minutes.
  withdraw: {
    title: 'Withdraw',
    from: 'From your Hyperliquid account <b>{address}</b>',
    ways: 'Ways to withdraw',
    tabs: {
      unit: 'SOL to your wallet',
      relay: 'Any network',
      arbitrum: 'Arbitrum · official',
    },
    available: 'Available to withdraw: <b>{amount} USDC</b>',
    availableUnified: 'Available to withdraw: <b>{amount} USDC</b> on spot (your unified balance)',
    // A standard account's USDC on spot (a sale for USDC lands there), sent by «Any network» when its perps hold none.
    availableSpot: 'Available to withdraw: <b>{amount} USDC</b> on spot',
    reading: 'Reading what you can withdraw…',
    unread: 'Hyperliquid did not answer — reading again.',
    intro: 'USDC to this wallet <b>{address}</b> on <b>{chain}</b>, through Hyperliquid’s own bridge.',
    amount: 'Amount',
    placeholder: 'More than {fee}',
    max: 'Max',
    notAmount: 'Enter an amount in dollars and cents.',
    get: 'You get on {chain}',
    fee: 'Hyperliquid fee',
    rxn: 'RXN fee',
    rxnFree: 'Free',
    time: 'Time',
    minutes: '≈ {n} min',
    tooSmall: 'Hyperliquid keeps {fee} USDC of each withdrawal: enter more than that.',
    held: 'Open positions and orders hold the rest as margin. You can withdraw up to {amount} USDC now — close or reduce a position to free more.',
    overBalance: 'More than your account holds.',
    button: 'Withdraw',
    accepted: 'Done: Hyperliquid accepted the withdrawal. {amount} USDC arrive on {chain} in about {n} min.',
    explorer: 'On Hyperliquid ↗',
    aboutLabel: 'About Hyperliquid’s bridge',
    about: 'Hyperliquid’s own bridge: your wallet signs the withdrawal, and Hyperliquid’s validators send the USDC from its bridge on {chain} to this same address. Hyperliquid keeps {fee} USDC for it; you pay no gas. Here it goes only to your own wallet: for another address, network or token, use «Any network».',
    honest: 'Hyperliquid’s bridge sends it. RXN takes no fee.',
  },

  // From an exchange: straight on the Hyperliquid network, or through Unit.
  exchange: {
    question: 'Does your exchange let you withdraw USDC on the <b>Hyperliquid</b> network?',
    questionLabel: 'Hyperliquid network on your exchange',
    yes: 'Yes',
    no: 'No',
    direct: 'Withdraw USDC on the <b>Hyperliquid</b> network to your account:',
    copyAddress: 'Copy your Hyperliquid address',
    facts: 'Minutes · the exchange’s withdrawal fee',
    aboutLabel: 'About a direct withdrawal',
    about:
      'The exchange sends USDC straight to your Hyperliquid account — nobody else holds it on the way. Pick the network named Hyperliquid (HyperCore), not HyperEVM: on HyperEVM it lands on Hyperliquid’s EVM side under the same address, and you move it in Hyperliquid’s app. If it lands in your spot balance: on a unified account that is your margin; on a standard one, move it to perps on Hyperliquid.',
    honest: 'Straight to your account. RXN takes no fee.',
    throughUnit: 'Withdraw BTC, ETH, SOL or another coin to your own Unit address instead:',
    // {address} is the person's short address.
    arbitrum: 'USDC on Arbitrum: withdraw it to your own wallet {address} first, then deposit it from the Arbitrum tab.',
    never: 'Never withdraw from an exchange to Hyperliquid’s bridge contract: the bridge credits the sender, so the money would go to the exchange.',
  },

  // Any chain: Solana or an EVM chain through Relay, a cross-chain router.
  route: {
    fromNetwork: 'From network',
    coin: 'Coin',
    // {wallet} is the Solana wallet's name, {address} its short address.
    from: 'From {wallet} {address}',
    change: 'Change',
    noSolana: 'No Solana wallet in this browser.',
    getPhantom: 'Get Phantom',
    // Under the amount when the wallet cannot send any SOL: the network fee and a small reserve are more than it holds.
    walletEmpty: 'Your wallet has {balance} SOL: add SOL to it first.',
    // A Solana wallet's own SOL, read before anything is typed; «Max» fills in all that may go.
    walletSol: 'In your wallet: {balance} SOL',
    max: 'Max',
    // Under the field: the amount typed is more than the wallet can send.
    over: 'Up to {max} SOL can go: the network fee and a small reserve stay in your wallet.',
    unread: 'Your wallet’s balance could not be read.',
    // Why the Solana transaction was kept from the wallet at the press: one sentence each.
    refused: {
      balance: 'Your wallet does not hold enough for this, so it was not asked. What can go is above.',
      stale: 'The transfer went stale before your wallet sent it. Nothing was sent: try again.',
      other: 'Solana says this transfer would fail, so your wallet was not asked. Nothing was sent.',
    },
    asking: 'Asking Relay…',
    // {chain} is the network the money comes from.
    intro: 'From {chain} to your Hyperliquid account, as USDC.',
    // The quote, in parts joined with « · ». {amount}, {fee}: figures as Relay gave them.
    quote: {
      get: 'You get ≈ {amount} USDC',
      relay: 'Relay {fee}',
      network: 'network {fee}',
      networkActivation: 'network {fee} with Hyperliquid’s $1 activation',
    },
    // The deposit button while the wallet is asked several times: {at} of {of}.
    confirmStep: 'Confirm {at} of {of} in your wallet…',
    depositSignatures: '{n, plural, one {Deposit · # signature} other {Deposit · # signatures}}',
    noQuote: 'No quote now. Try again.',
    moved: 'The quote moved to ≈ {amount} USDC. Check it and press Deposit again.',
    strayed: 'Relay names another deposit for this order. Check it on Relay before trying again.',
    arrived: '≈ {amount} USDC arrived on your account.',
    sent: 'Sent — Relay is filling.',
    // Where Relay's order is now.
    status: {
      waiting: 'Waiting for your deposit to land.',
      filling: 'Relay is filling.',
      arriving: 'Arriving on Hyperliquid.',
      arrived: 'Arrived.',
      refunded: 'Refunded to your wallet.',
      failed: 'Not filled.',
      other: 'With Relay.',
    },
    // Why a step in the wallet did not go. {chain} is a network's name.
    steps: {
      approvalFailed: 'The approval failed on chain.',
      approvalSlow: 'The approval is not mined yet. Try again in a minute.',
      noSolanaWallet: 'Connect a Solana wallet first.',
      noTransaction: 'No transaction to sign. Try again.',
      noWallet: 'Connect your wallet first.',
      notOurChain: 'Not a chain RXN sends from.',
      wrongChain: 'Your wallet is not on {chain}.',
      notYours: 'Not your transaction.',
      notSent: 'Your wallet did not say it sent.',
      notSigned: 'Your wallet did not sign.',
      permitRefused: 'Relay refused the signature.',
      solanaGone: 'The Solana wallet no longer has this account.',
      solanaNotSent: 'The Solana wallet did not say it sent.',
    },
    aboutLabel: 'About Relay',
    about:
      'Relay is a cross-chain router. Your coins go into Relay’s depository contract on their own chain; one of its solvers pays the USDC into your Hyperliquid account from its own money at once and is repaid from the depository after Relay proves the fill. If the order is not filled, it is refunded to the wallet that sent it, on that chain. The quote names Relay’s fee and the networks’; RXN adds nothing. A Hyperliquid account’s first deposit pays Hyperliquid’s one-time $1 activation, which Relay takes out of it.',
    honest: 'Relay holds it on the way. RXN takes no fee.',
  },
};

export default wallet;
