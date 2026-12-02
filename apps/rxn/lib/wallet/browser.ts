/**
 * The page opened in a wallet app's own browser — how a phone connects where its browser has no wallet. A phone's
 * Chrome or Safari carries no extension, so no wallet announces itself there; a wallet app's browser carries the
 * wallet, and the page connects in it as it does at a desk. A press on the app's mark opens **this page** — the market
 * and the page's own words in the address with it — inside that app; without the app, the wallet's own link leads to
 * where it is installed.
 *
 * Each link is the one the wallet documents for it, its source beside it. A wallet without a documented link is not in
 * the list: nothing here is guessed. Looked at 10.11.2026 and left out —
 * - OKX: its «App universal link» page (`okx://wallet/dapp/url?dappUrl=…` behind a download address) could not be read
 *   when this was written, and those who cite it disagree on the host;
 * - Rabby: its phone app opens an address only by a link found in its code, not in its documentation;
 * - Rainbow, Zerion: an in-app browser, and no documented link that opens an address in it;
 * - Uniswap: no browser in the app.
 * They are reached by WalletConnect (`apps.ts`), or by the address pasted into the wallet's browser.
 *
 * These are addresses the person's phone opens, not requests of the page: the page's policy (`lib/csp.ts`) names none
 * of their hosts and needs none.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { WALLET_APPS, type Device } from './apps.ts';

export type WalletBrowser = Readonly<{
  id: string;
  name: string;
  icon: string;
  /** The one host the link is on — the wallet's own, as its documentation writes it. */
  host: string;
  /** The wallet's documentation of the link. */
  source: string;
  /** The link that opens the page in the wallet's browser. */
  link: (page: URL) => string;
}>;

function browser(id: string, host: string, source: string, link: (page: URL) => string): WalletBrowser {
  // The name and the mark are the ones WalletConnect's list shows: one wallet, one face.
  const app = WALLET_APPS.find((a) => a.id === id);
  if (!app) throw new Error(`no wallet app: ${id}`);
  return { id, name: app.name, icon: app.icon, host, source, link };
}

/** An address as a link's own value: nothing of it reads as the link's. */
const enc = encodeURIComponent;

export const WALLET_BROWSERS: readonly WalletBrowser[] = [
  // MetaMask, «Use deeplinks» → «Open a dapp in the in-app browser»: `https://link.metamask.io/dapp/{dappUrl}`, its
  // example `https://link.metamask.io/dapp/app.uniswap.org` — the address without its scheme, as a path. Without the
  // app the link leads to a page that offers it. (Until 2025 the same page wrote `metamask.app.link`, which RXN for
  // Android still opens: `lib/app-shell.ts`.)
  browser('metamask', 'link.metamask.io', 'https://docs.metamask.io/metamask-connect/evm/guides/metamask-exclusive/use-deeplinks/', (page) => `https://link.metamask.io/dapp/${page.host}${page.pathname}${page.search}`),
  // Coinbase Wallet (the Base app), «Mobile Dapp integration via Deep Linking» → «Dapp browser», universal link:
  // `https://go.cb-w.com/dapp?cb_url=[YOUR_URL]`, «YOUR_URL should be encoded with percent-encoding».
  browser('coinbase', 'go.cb-w.com', 'https://docs.cloud.coinbase.com/wallet-sdk/docs/deep-link', (page) => `https://go.cb-w.com/dapp?cb_url=${enc(page.href)}`),
  // Trust Wallet, «Deep Linking» → «Open dapp browser with a specific url and network»:
  // `https://link.trustwallet.com/open_url?coin_id=60&url=https://compound.finance` — `coin_id` is the network's
  // SLIP-44 index, 60 for Ethereum's family, the one a Hyperliquid account signs with. Without the app the link leads
  // to Trust's download page. The example's address has no `?` or `&` of its own; ours may, so it goes percent-encoded,
  // as a link's value does.
  browser('trust', 'link.trustwallet.com', 'https://developer.trustwallet.com/developer/develop-for-trust/deeplinking', (page) => `https://link.trustwallet.com/open_url?coin_id=60&url=${enc(page.href)}`),
  // Bitget Wallet, «Deeplink» → «Open DApp»: `https://bkcode.vip?action=dapp&url={dapp_url}`, its example
  // `https://bkcode.vip?action=dapp&url=https://app.uniswap.org/#/swap`; «Android only support https://bkcode.vip?{params}»,
  // so the one form serves both phones. Ours goes percent-encoded, for the same reason as Trust's.
  browser('bitget', 'bkcode.vip', 'https://web3.bitget.com/en/docs/reference/deeplink/', (page) => `https://bkcode.vip?action=dapp&url=${enc(page.href)}`),
];

/** The word a partner's code rides in (`lib/partners/code.ts` `VIA_PARAM`); a test holds the two together. */
export const VIA = 'via';

/**
 * The page a wallet's browser is to open: the address the person is on — the market in its path, the page's own words
 * after `?` — over http(s) only, without a name and password and without the fragment (a page keeps there what is for
 * this tab alone). A wallet's browser keeps its own storage, so the partner link this person came with
 * (`lib/partners/keep.ts`) goes along as `via`, as it does from RXN for Android — unless the address names one already.
 */
export function pageOf(href: string, via?: string | null): URL | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  url.username = '';
  url.password = '';
  url.hash = '';
  if (via && !url.searchParams.has(VIA)) url.searchParams.set(VIA, via);
  return url;
}

export type BrowserLink = Readonly<{ id: string; name: string; icon: string; href: string }>;

/** Every wallet's link to the page, in the list's order; none for an address no wallet's browser can open. */
export function browserLinks(href: string, via?: string | null): readonly BrowserLink[] {
  const page = pageOf(href, via);
  if (!page) return [];
  return WALLET_BROWSERS.map((b) => ({ id: b.id, name: b.name, icon: b.icon, href: b.link(page) }));
}

/**
 * What the wallets' window offers where the browser has no wallet of its own:
 * - `walletConnect` — the build has WalletConnect: it stands first, as before (the code at a desk, the apps on a phone);
 * - `inApp` — RXN for Android without WalletConnect: its own line, as before (`lib/app-shell.ts`);
 * - `browsers` — a phone: the wallet apps, each opening this page in its own browser;
 * - `get` — a desk: where to get a wallet;
 * - `wait` — the device is not read yet (the first draw): nothing, rather than a desk's words on a phone.
 */
export type NoWallet = 'walletConnect' | 'inApp' | 'browsers' | 'get' | 'wait';

export function noWalletOf(device: Device | null, at: Readonly<{ walletConnect: boolean; inApp: boolean }>): NoWallet {
  if (at.walletConnect) return 'walletConnect';
  if (at.inApp) return 'inApp';
  if (device === null) return 'wait';
  return device === 'desk' ? 'get' : 'browsers';
}

/**
 * Whether the wallets' browsers stand as a second row under WalletConnect: on a phone whose browser has no wallet, in
 * a build with WalletConnect — the way that works when the relay does not, or the wallet does not speak WalletConnect.
 */
export function browsersRowOf(device: Device | null, at: Readonly<{ walletConnect: boolean; inApp: boolean; wallets: number }>): boolean {
  return at.walletConnect && !at.inApp && at.wallets === 0 && (device === 'phone' || device === 'android');
}
