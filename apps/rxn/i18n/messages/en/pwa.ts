/**
 * Words of RXN as an app and its service pages: English, the source. The install row and the price alerts, the
 * block frame of the desk and a block on another monitor, «No connection», the desktop app's page and AGG's check.
 */
const pwa = {
  // The rows under the account: install RXN, and its alerts on this device.
  install: {
    go: 'Install RXN',
    // On an iPhone: <icon></icon> is the Share button's picture; «Share» and «Add to Home Screen» are the names iOS shows.
    share: 'Tap <icon></icon> Share, then Add to Home Screen.',
  },
  alerts: {
    on: 'Alerts',
    blocked: 'Alerts blocked',
    allow: 'Allow notifications for this site in the browser\'s settings.',
    // Under «Alerts», when RXN's server could not take this device for alerts with RXN closed (Web Push).
    full: 'Alerts with RXN closed are full right now. They still come while RXN is open.',
    account: 'This account has the most devices from this network for alerts with RXN closed. They still come while RXN is open here.',
    busy: 'Too many new devices from this network today. Alerts still come while RXN is open.',
  },
  // The bell beside the market. {coin} is the market's name: «BTC».
  bell: {
    title: 'Price alerts · {coin}',
    field: 'Alert price for {coin}',
    add: 'Add',
    none: 'No alerts on {coin} yet. Type a price: you hear it once the market crosses it.',
    // An alert set: the side, before its price.
    side: '{op, select, above {Above} other {Below}}',
    // {price} is the alert's level as the market quotes it.
    remove: 'Remove the alert {op, select, above {above} other {below}} {price}',
  },
  // The block frame's own controls on the desk; a block's title is its own.
  window: {
    full: 'Full screen',
    exitFull: 'Exit full screen',
    close: 'Close',
    openWindows: 'Open blocks',
    goOut: 'Open on another monitor',
    backToDesk: 'Back to the desk',
    confirmInWallet: 'Confirm in your wallet',
    outTray: 'Blocks on another monitor',
    // {title} is the block's own title: «Bring Order book back».
    bringBack: 'Bring {title} back',
    loading: 'Loading',
    // Over the place a dragged block snaps to: short.
    snap: 'Snap here',
  },
  // «No connection»: the installed app with no line to the internet.
  offline: {
    title: 'No connection',
    retry: 'Try again',
  },
  // The desktop app's page in the browser, on a build that does not trade.
  desktop: {
    title: 'RXN desktop',
    soon: 'Trading opens soon',
  },
  // Under the desktop app's page when it is opened by hand: the way out, three links.
  wayBack: {
    // aria-label of the row of links.
    label: 'Leave this page',
    terminal: 'Open the terminal',
    // Only where the desktop app can be downloaded.
    download: 'Get RXN for Windows',
    home: 'Home',
  },
  // AGG's check before a sign-in to predictions, in a window of its own.
  aggCheck: {
    wait: 'One moment: AGG asks for a quick check while many people sign in.',
    wrongWay: 'Open this from the predictions ticket on RXN.',
    done: 'Done. Back to the ticket.',
    failed: 'The check did not load. Close this window and try again.',
  },
};

export default pwa;
