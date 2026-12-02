/**
 * Seeker Connect on rxn.gg: the Seeker's own wallet (Seed Vault) as a Wallet Standard wallet of the page —
 * Solana Mobile's package, with Mobile Wallet Adapter (`mwa.ts`) the only Solana packages RXN takes and only in this
 * folder (`tests/guard.mjs`). It carries the page's talk with the wallet over Solana Mobile's relay
 * (`wss://relay.solanamobile.com`, `lib/csp.ts`), each ask a short session the wallet app opens; the page then finds it
 * as it finds any Solana wallet (`standard.ts`).
 *
 * The relay is another service with terms of its own, so this way has its own switch inside the sign-in's:
 * `RXN_SEEKER_RELAY` (`lib/network.ts` `seekerRelayOf`), off until the operator accepts those terms. Without it the Seeker's
 * wallet is reached as every wallet app of a phone is — Mobile Wallet Adapter, on the phone itself.
 *
 * Registered only on Android, only in a build with the relay's switch, and only once a page; the package loads only
 * then, as its own chunk.
 */

/** Solana Mobile's relay, as `lib/csp.ts` names it (`SEEKER_RELAY`): a test holds the two equal. */
export const SEEKER_RELAY_DOMAIN = 'relay.solanamobile.com';
/** The name Seeker Connect registers under. */
export const SEEKER_CONNECT_NAME = 'Seeker Connect';

type Nav = Readonly<{ userAgent?: string; userAgentData?: { platform?: string; getHighEntropyValues?(hints: string[]): Promise<{ model?: string }> } }>;

/** Android: where Mobile Wallet Adapter — and so Seeker Connect — works. */
export function onAndroid(nav: Nav | undefined): boolean {
  return /android/i.test(nav?.userAgentData?.platform ?? '') || /\bAndroid\b/.test(nav?.userAgent ?? '');
}

/**
 * Whether this phone is a Seeker: Chrome names the model only when asked (`getHighEntropyValues`); an older browser may
 * still say it in its user agent. Unknown — not a Seeker: the row then reads «Solana wallet», which is true on a Seeker too.
 */
export async function onSeeker(nav: Nav | undefined): Promise<boolean> {
  if (!onAndroid(nav)) return false;
  if (/\bSeeker\b/i.test(nav?.userAgent ?? '')) return true;
  try {
    const { model } = (await nav?.userAgentData?.getHighEntropyValues?.(['model'])) ?? {};
    return typeof model === 'string' && /seeker/i.test(model);
  } catch {
    return false;
  }
}

let registered: Promise<boolean> | null = null;

/**
 * Register Seeker Connect for this page, once: the page names itself to the wallet (RXN, its own address and icon) and
 * asks for Solana's mainnet — the chain does not matter to a signed text. False when the package did not load.
 */
export function registerSeeker(origin: string): Promise<boolean> {
  registered ??= import('@solana-mobile/seeker-connect-wallet-standard')
    .then(({ registerSeekerConnect }) => {
      registerSeekerConnect({ identity: { name: 'RXN', uri: origin, icon: 'apple-icon.png' }, relayDomain: SEEKER_RELAY_DOMAIN, chain: 'solana:mainnet' });
      return true;
    })
    .catch(() => {
      registered = null;
      return false;
    });
  return registered;
}
