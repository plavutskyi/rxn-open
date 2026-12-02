/**
 * Pay by card: a card provider's window for USDC into the person's own wallet on Arbitrum, opened through
 * Privy. Two providers, the same way: **MoonPay** — Privy signs MoonPay's address for this wallet and this amount — and
 * **Meld**, for dollars and euros — Privy opens a Meld session for this wallet and this amount and gives its address.
 * The page opens it in a window of its own — the phone's browser in RXN for Android — and never sees the card, the
 * identity check or the payment; the provider is told the wallet and the amount, never the person's email. The provider
 * charges its own fee and shows it before the person pays; RXN adds none.
 *
 * Which of them the page offers is Privy's own configuration of the app (`cardProviders`): none unless Privy asks the
 * authenticator's code for every wallet operation, and each provider only as the app's funding options name it.
 *
 * Privy signs only for someone signed in to it. A person who signed in with an email already is; a wallet of the browser
 * signs one text (Sign-In With Ethereum — no transaction, no gas) and is then known to Privy by its address alone — and
 * only as long as that wallet is the one connected: when it leaves, or gives way to another account, what it signed in
 * for goes with it (`cardSignOut`).
 *
 * What was bought is found by watching the wallet's USDC, not the provider's window: a window closed, a phone that went
 * to its browser and came back, a page drawn again — the money is picked up all the same (`pending.ts`).
 */

import { unitsToUsd } from '../../../engine/card-deposit.ts';
import type { Eip1193 } from '../providers.ts';
import { privyClient } from './client.ts';
import { cardPage, cardProvidersOf, meldPage, meldRouteOf, type CardCurrency, type CardProvider } from './shape.ts';

/** What MoonPay's window opens on: USDC on Arbitrum by card, in the terminal's own dark. */
const WIDGET = { currencyCode: 'USDC_ARBITRUM', paymentMethod: 'credit_debit_card', uiConfig: { theme: 'dark', accentColor: '#ff681c' } } as const;

/** What Privy is asked to sign for MoonPay: this wallet, USDC on Arbitrum by card, this amount — live, never the sandbox. */
export const moonpayAsk = (address: string, units: bigint) => ({ address, config: { ...WIDGET, quoteCurrencyAmount: unitsToUsd(units) }, useSandbox: false });

type Linked = Readonly<{ type?: unknown; address?: unknown }>;

/** Whether Privy keeps a session in this browser: read from its own notes, without loading its code. */
function kept(): boolean {
  try {
    return localStorage.getItem('privy:token') !== null || localStorage.getItem('privy:refresh_token') !== null;
  } catch {
    return false;
  }
}

/** Whether Privy knows this very wallet asks: only then does it sign a card provider's address for it. */
export async function cardSignedIn(address: string): Promise<boolean> {
  const sdk = await privyClient();
  if (!(await sdk.getAccessToken().catch(() => null))) return false;
  const { user } = await sdk.user.get();
  return (user.linked_accounts as readonly Linked[]).some((account) => account.type === 'wallet' && typeof account.address === 'string' && account.address.toLowerCase() === address.toLowerCase());
}

/**
 * A wallet of the browser makes itself known to Privy: it signs one text Privy wrote for this site and this address
 * (EIP-4361). Nothing is sent to a network and nothing is approved — the signature only says the address is theirs.
 * Whoever was signed in before — another account of the wallet — is signed out first.
 */
export async function cardSignIn(provider: Eip1193, address: string, chainId: number): Promise<void> {
  const sdk = await privyClient();
  if (await sdk.getAccessToken().catch(() => null)) await sdk.auth.logout().catch(() => undefined);
  const { message } = await sdk.auth.siwe.init({ address, chainId: `eip155:${chainId}` }, location.host, location.origin);
  const hex = `0x${Array.from(new TextEncoder().encode(message), (b) => b.toString(16).padStart(2, '0')).join('')}`;
  const signature = await provider.request({ method: 'personal_sign', params: [hex, address] });
  if (typeof signature !== 'string' || !/^0x[0-9a-fA-F]+$/.test(signature)) throw Object.assign(new Error('Not signed.'), { code: 4001 });
  await sdk.auth.siwe.loginWithSiwe(signature);
}

/**
 * A wallet of the browser left, or gave way to another account: what it signed in to Privy for goes with it. Privy's code
 * is loaded only when this browser keeps a session to end.
 */
export async function cardSignOut(): Promise<void> {
  if (!kept()) return;
  try {
    await (await privyClient()).auth.logout();
  } catch {
    /* The next card sign-in signs the old one out before it starts. */
  }
}

/**
 * The card provider's address for `units` of USDC (whole units, six places) into `address`, signed by Privy — opened only
 * when it is MoonPay's own page paying this very wallet in USDC on Arbitrum, for this very amount (`shape.ts`
 * `cardPage`), and nothing else.
 */
export async function cardUrl(address: string, units: bigint): Promise<string> {
  const sdk = await privyClient();
  const { signedUrl } = await sdk.funding.moonpay.sign(moonpayAsk(address, units));
  const page = cardPage(signedUrl, address, units);
  if (page === null) throw new Error('Not the card provider.');
  return page;
}

/**
 * The card providers the page may open now, from the configuration Privy's client read for this app at its start
 * (`cardProvidersOf`): none when Privy does not ask the authenticator's code for every wallet operation.
 */
export async function cardProviders(): Promise<readonly CardProvider[]> {
  const sdk = await privyClient();
  return cardProvidersOf(sdk.app.getConfig());
}

/** Privy's own routes for a card purchase through Meld: its quotes, then the session that gives the window's address. */
export const MELD_QUOTES = { path: '/api/v1/onramp/fiat/provider_quotes', method: 'PUT' } as const;
export const MELD_SESSION = { path: '/api/v1/onramp/fiat/provider_session_url', method: 'POST' } as const;

/** USDC on Arbitrum into this wallet, as Privy's card routes name it. */
const destination = (address: string) => ({ asset: 'USDC', chain: 'eip155:42161', address });
/** What the person pays: this many dollars or euros, written as Privy's routes take an amount. */
const source = (units: bigint, currency: CardCurrency) => ({ asset: currency, amount: String(unitsToUsd(units)) });

/** What Privy is asked for Meld's quotes: this amount paid in this currency, USDC on Arbitrum into this wallet — live, never the sandbox. */
export const meldQuoteAsk = (address: string, units: bigint, currency: CardCurrency) => ({ source: source(units, currency), destination: destination(address), environment: 'production' as const });

/** What Privy is asked for Meld's session: the same purchase, through the route its quote named, back to this page after. */
export const meldSessionAsk = (address: string, units: bigint, currency: CardCurrency, route: Readonly<{ provider: 'meld'; sub_provider: string | null; payment_method: string }>, back: string) => ({
  source: source(units, currency),
  destination: destination(address),
  provider: route.provider,
  ...(route.sub_provider ? { sub_provider: route.sub_provider } : {}),
  payment_method: route.payment_method,
  redirect_url: back,
});

/**
 * Meld's window for `units` dollars or euros of USDC into `address`: Meld's card route from Privy's quotes, then the
 * session Privy opens for it — opened only when its page pays this very wallet (`shape.ts` `meldPage`). Throws when Meld
 * has no card route here now.
 */
export async function meldUrl(address: string, units: bigint, currency: CardCurrency): Promise<string> {
  const sdk = await privyClient();
  const route = meldRouteOf(await sdk.fetchPrivyRoute(MELD_QUOTES, { body: meldQuoteAsk(address, units, currency) }));
  if (route === null) throw new Error('No card route through Meld.');
  const page = meldPage(await sdk.fetchPrivyRoute(MELD_SESSION, { body: meldSessionAsk(address, units, currency, route, location.origin) }), address);
  if (page === null) throw new Error('Not a page that pays this wallet.');
  return page;
}
