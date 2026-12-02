/**
 * The wallet apps a phone opens straight into a WalletConnect connection: a press opens the app with the
 * page's pairing, the app asks the person, and the page has the account. Each app's own link for it, as the app
 * documents it (the same as RainbowKit's, MIT); each mark is the app's own, kept on this site (`public/wallets`) — the
 * page's policy loads no picture from elsewhere.
 *
 * Any other wallet that speaks WalletConnect: on Android the pairing itself (`wc:`) opens it; anywhere, the copied link
 * pasted into it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export type WalletApp = Readonly<{
  id: string;
  name: string;
  icon: string;
  /** The app with the pairing in it. */
  link: (uri: string) => string;
  /** The app brought forward, for a signature it is asked for. */
  open: string;
}>;

const app = (id: string, name: string, base: string, open: string): WalletApp => ({ id, name, icon: `/wallets/${id}.svg`, link: (uri) => `${base}${encodeURIComponent(uri)}`, open });

export const WALLET_APPS: readonly WalletApp[] = [
  app('metamask', 'MetaMask', 'https://metamask.app.link/wc?uri=', 'metamask://'),
  // Rabby — the wallet most Hyperliquid traders sign with; Backpack — the wallet a Seeker's owner is likeliest to have
  // that also signs for Ethereum's family (the Seeker's own wallet signs Solana only). Their links and Ledger's and
  // Binance's are WalletConnect's registry's own (explorer-api.walletconnect.com, read 12.11.2026).
  app('rabby', 'Rabby', 'rabby://wc?uri=', 'rabby://'),
  app('okx', 'OKX', 'okex://main/wc?uri=', 'okex://main'),
  app('backpack', 'Backpack', 'backpack://wc?uri=', 'backpack://'),
  app('trust', 'Trust', 'trust://wc?uri=', 'trust://'),
  app('coinbase', 'Coinbase', 'cbwallet://wc?uri=', 'cbwallet://'),
  app('bitget', 'Bitget', 'bitkeep://wc?uri=', 'bitkeep://'),
  app('binance', 'Binance', 'bnc://app.binance.com/cedefi/wc?uri=', 'bnc://app.binance.com/cedefi/'),
  app('ledger', 'Ledger', 'ledgerlive://wc?uri=', 'ledgerlive://'),
  app('rainbow', 'Rainbow', 'rainbow://wc?uri=', 'rainbow://'),
  app('zerion', 'Zerion', 'zerion://wc?uri=', 'zerion://'),
  app('uniswap', 'Uniswap', 'uniswap://wc?uri=', 'uniswap://'),
];

/** The app a connected wallet is, by the name it gives — to show its mark and bring it forward. */
export function appOfName(name: string): WalletApp | null {
  const n = name.toLowerCase();
  return WALLET_APPS.find((a) => n.includes(a.name.toLowerCase())) ?? null;
}

export type Device = 'phone' | 'android' | 'desk';

/**
 * Whether the page is on a phone — the apps' list — or at a desk — the code to scan. Android is a phone that also opens
 * any wallet from the pairing itself. An iPad says it is a Mac, with a touch screen.
 */
export function deviceOf(nav: Readonly<{ userAgent: string; maxTouchPoints?: number }>): Device {
  const ua = nav.userAgent;
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && (nav.maxTouchPoints ?? 0) > 1)) return 'phone';
  return 'desk';
}
