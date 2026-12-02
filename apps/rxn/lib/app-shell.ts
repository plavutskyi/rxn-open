import { ANDROID_PACKAGE } from './android.ts';

/**
 * RXN opened by its Android app: the app starts every page with `?app=android`, and since 1.1.0 — its own
 * WebView shell (Solana Mobile's Web Shell) — also says so in its user agent (`RXNAndroid/…`);
 * 1.0.0 was a Trusted Web Activity, which Chrome named as the page's referrer (`android-app://gg.rxn.app`). The page
 * notes it for the tab's life and takes the word off the address. What changes in the app: the deposit window opens on
 * Crypto with SOL picked — the Solana wallet on the Seeker funds the account through Unit; nothing else.
 *
 * Kept in the tab's own storage, never the device's: 1.0.0 ran on Chrome's storage for rxn.gg, which the person's
 * Chrome tabs share. Pure but for the window it is given: tested with a made-up one.
 */

/** The word the app adds to the address it opens. */
export const APP_PARAM = 'app';
export const ANDROID_APP = 'android';

/** The coin the deposit window picks first in the app: the Seeker's own. */
export const APP_FIRST_ASSET = 'sol';

const KEY = 'rxn.app.v1';

/**
 * The word RXN for Android adds to its user agent since 1.1.0: the app is a WebView shell of its own, so every page it
 * shows says so — a link opened in it, a page reloaded, a tab's storage lost.
 */
export const APP_AGENT = /\bRXNAndroid\/\d/;

/**
 * Whether this page was opened by RXN for Android: the app's word in the address, the app as the referrer (1.0.0, a
 * Trusted Web Activity), or the app's own word in the user agent (1.1.0 on, its own shell).
 */
export function launchedByApp(search: string, referrer: string, userAgent = ''): boolean {
  if (new URLSearchParams(search).get(APP_PARAM) === ANDROID_APP) return true;
  if (APP_AGENT.test(userAgent)) return true;
  return referrer === `android-app://${ANDROID_PACKAGE}` || referrer.startsWith(`android-app://${ANDROID_PACKAGE}/`);
}

/** The address without the app's word — the rest as it was. */
export function withoutApp(href: string): string {
  const url = new URL(href);
  url.searchParams.delete(APP_PARAM);
  return url.toString();
}

type Win = Readonly<{
  location: Pick<Location, 'href' | 'search'>;
  document: Pick<Document, 'referrer'>;
  navigator?: Pick<Navigator, 'userAgent'>;
  history: Pick<History, 'replaceState' | 'state'>;
  sessionStorage: Pick<Storage, 'getItem' | 'setItem'>;
  setTimeout: (run: () => void, ms: number) => unknown;
}>;

/** On a page's first draw (`components/AppNote.tsx`, the root layout): notes the app for this tab and takes its word off the address. */
export function rememberApp(win: Win): boolean {
  const launched = launchedByApp(win.location.search, win.document.referrer, win.navigator?.userAgent ?? '');
  if (launched) {
    try {
      win.sessionStorage.setItem(KEY, ANDROID_APP);
    } catch {
      /* Storage refused: the app is still seen from its word on this load. */
    }
  }
  // A moment later, as `captureRef` does (lib/ref.ts): the router wraps `history` in an effect of its own, which runs
  // after this page's first effects. Then a null state is taken as the router's own address and the word never comes
  // back; before it, the router's state would be wiped from the entry and «Back» to this page left dead.
  if (new URLSearchParams(win.location.search).has(APP_PARAM)) win.setTimeout(() => win.history.replaceState(null, '', withoutApp(win.location.href)), 0);
  return launched || inAndroidApp(win.sessionStorage);
}

/**
 * Where an EVM wallet signs when the app cannot reach one: the app has no extension, so no EVM wallet announces itself
 * in it (the Seeker's own wallet and every Solana wallet of the phone sign in through the Solana sign-in of RXN, where the build offers
 * it; WalletConnect opens the EVM wallet apps, where the build has it). MetaMask's universal link opens
 * the same page in MetaMask's own browser, its wallet inside — or MetaMask's install page when it is not on the phone.
 * The page keeps the app's word, so the deposit window there opens on SOL as well. MetaMask's browser keeps its own
 * storage: the partner link this person came with (`lib/partners/keep.ts`) goes along as `via`, or the join is
 * never offered there and the partner loses the trader the app sent away. There it is that browser's first link.
 */
export function walletBrowserUrl(path: string, via?: string | null): string {
  const url = new URL(path, 'https://rxn.gg');
  url.searchParams.set(APP_PARAM, ANDROID_APP);
  if (via) url.searchParams.set('via', via);
  return `https://metamask.app.link/dapp/rxn.gg${url.pathname}${url.search}`;
}

/**
 * The page's root says the tab is the app's (`html[data-app]`) — for the styles that are the app's alone
 * (`app/globals.css`: a pull down at the top of a list is not the browser's «reload»). Set after the first draw, never
 * taken back: the tab stays the app's.
 */
export function markApp(root: { dataset: Record<string, string | undefined> }, app: boolean): void {
  if (app) root.dataset[APP_PARAM] = ANDROID_APP;
}

/** Whether this tab is RXN for Android. */
export function inAndroidApp(storage?: Pick<Storage, 'getItem'> | null): boolean {
  try {
    const from = storage ?? (typeof sessionStorage === 'undefined' ? null : sessionStorage);
    return from?.getItem(KEY) === ANDROID_APP;
  } catch {
    return false;
  }
}
