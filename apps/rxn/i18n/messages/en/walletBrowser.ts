/**
 * Words of the wallets’ browsers: on a phone whose browser has no wallet, the wallets’ window offers the wallet apps that
 * open this page in their own browser (`components/trading/WalletBrowsers.tsx`, `lib/wallet/browser.ts`). Four short lines:
 * the window is read at a glance. RXN and the wallets’ names stay as written in every language.
 */
const walletBrowser = {
  // Above the wallet apps: the one line of the window.
  line: 'Pick your wallet. RXN opens inside it.',
  // Under WalletConnect: the row that opens the same list.
  row: 'Open RXN inside your wallet',
  // For a screen reader, on each app’s mark: {wallet} is the app’s name, e.g. «MetaMask».
  openIn: 'Open RXN in {wallet}',
  // Under the apps, beside «Copy link»: any other wallet app with a browser of its own.
  other: 'Other wallet? Paste the link in its browser.',
};

export default walletBrowser;
