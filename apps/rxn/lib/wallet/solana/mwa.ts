/**
 * Mobile Wallet Adapter on rxn.gg: the wallet apps of an Android phone — the Seeker's own wallet, Phantom,
 * Solflare, Backpack, any wallet that speaks it — as one Wallet Standard wallet of the page («Mobile Wallet Adapter»).
 * Solana Mobile's package, and with Seeker Connect (`seeker.ts`) the only Solana packages RXN takes, only in this folder
 * (`tests/guard.mjs`). A press opens the phone's wallet (Android asks which when there are several), the wallet and the
 * page talk over a socket on the phone itself (`ws://localhost`, `lib/csp.ts` `MWA_LOCAL`) — nothing leaves the device,
 * no relay.
 *
 * Where RXN offers it: RXN for Android — Solana Mobile's Web Shell, which says so in its user agent; the package then
 * skips the browser's «local network» permission, which the shell does not have. Not in Chrome
 * on Android yet: there the package first walks the person through that permission in a window of its own, drawn in the
 * page under RXN's own windows (a `<dialog>` stands over everything and makes the rest inert) — it would never be seen.
 * That way needs RXN's windows to step aside for it: its own task. No other app's browser (a WebView) can open a wallet
 * this way at all.
 *
 * Registered once a page, only where it works; the package loads only then, as its own chunk. A phone with no wallet
 * that answers is said by the page itself (`account.ts`, the problem «none»): the package's own window for it is turned
 * off — it would stand under RXN's, and it loads a font from another site, which the page's policy refuses.
 */

/** The name Mobile Wallet Adapter registers under. */
export const MWA_NAME = 'Mobile Wallet Adapter';
/** The package's own word for «no wallet app answered» (`SolanaMobileWalletAdapterErrorCode`), on the error's cause. */
export const MWA_NO_WALLET = 'ERROR_WALLET_NOT_FOUND';
/** The word Solana Mobile's Web Shell adds to its user agent — the package reads the same (`registerMwa`). */
export const WEB_SHELL_MARK = 'Solana Mobile Web Shell';

type Nav = Readonly<{ userAgent?: string }>;

/** RXN for Android: Solana Mobile's Web Shell around rxn.gg. */
export function inWebShell(nav: Nav | undefined): boolean {
  return (nav?.userAgent ?? '').includes(WEB_SHELL_MARK);
}

/**
 * Whether RXN offers the phone's wallet apps on this page: Android, in RXN's own shell, on a page the browser holds
 * secure (the package registers nothing on any other).
 */
export function mobileWalletsHere(nav: Nav | undefined, secure: boolean): boolean {
  return secure && /android/i.test(nav?.userAgent ?? '') && inWebShell(nav);
}

/**
 * The id under which the package looks for its windows' font before loading it from another site (Google Fonts) — which
 * the page's policy refuses, with an error in the console at every connection. An empty element under that id tells the
 * package the font is already there: nothing is asked of another site, and its windows (which RXN does not show) would
 * fall back to the system's font. A test reads the package for this very id, so an update that renames it is seen.
 */
export const MWA_FONT_ID = 'mobile-wallet-adapter-embedded-modal-font';

function withoutForeignFont(doc: Document | undefined): void {
  if (!doc || doc.getElementById(MWA_FONT_ID)) return;
  const mark = doc.createElement('style');
  mark.id = MWA_FONT_ID;
  doc.head.appendChild(mark);
}

let registered: Promise<boolean> | null = null;

/**
 * Register Mobile Wallet Adapter for this page, once: the page names itself to the wallet (RXN, its own address and
 * icon) and asks for Solana's mainnet — the chain does not matter to a signed text. False when the package did not load.
 */
export function registerMobileWallets(origin: string): Promise<boolean> {
  registered ??= import('@solana-mobile/wallet-standard-mobile')
    .then(({ registerMwa }) => {
      withoutForeignFont(typeof document === 'undefined' ? undefined : document);
      // No wallet answered: the page says so in its own words (`account.ts`), the package's window stays shut.
      registerMwa({ appIdentity: { name: 'RXN', uri: origin, icon: 'apple-icon.png' }, chains: ['solana:mainnet'], onWalletNotFound: async () => undefined });
      return true;
    })
    .catch(() => {
      registered = null;
      return false;
    });
  return registered;
}
