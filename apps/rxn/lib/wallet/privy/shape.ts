/**
 * Sign in with an email: the plain parts — what the person typed, what a provider's sign-in brought back in
 * the address, and why Privy said no, as a key of the `privy` words. Nothing here loads Privy's code or asks anything.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { cardUnits } from '../../../engine/card-deposit.ts';

/** The id the page keeps for a wallet opened with an email: one per browser, as any wallet's. */
export const PRIVY_ID = 'privy';

/** Whether a wallet's id is the email wallet's. */
export const isPrivyWallet = (id: string | null | undefined): boolean => id === PRIVY_ID;

/** This browser signed in with an email and has not signed out: the page looks for the session on its next visit. */
export const PRIVY_MARK = 'rxn.privy.v1';

/** An email as a person types it, trimmed and in small letters — or null when it cannot be one. */
export function emailOf(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const email = text.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@<>()"',;:\\]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(email)) return null;
  return email.split('@')[0]!.length <= 64 ? email : null;
}

/** The inbox's code is six digits; spaces and a dash a person copied with it are dropped. Null until it is whole. */
export function codeOf(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const code = text.replace(/[\s-]/g, '');
  return /^\d{6}$/.test(code) ? code : null;
}

/** What the code's field keeps as the person types: digits only, six at most. */
export const codeTyped = (text: string): string => text.replace(/\D/g, '').slice(0, 6);

const OAUTH_CODE = 'privy_oauth_code';
const OAUTH_STATE = 'privy_oauth_state';
const OAUTH_PROVIDER = 'privy_oauth_provider';

/** What a provider's sign-in brought back in the address (`?privy_oauth_code=…&privy_oauth_state=…`), or null. */
export function oauthReturn(search: string): Readonly<{ code: string; state: string }> | null {
  const params = new URLSearchParams(search);
  const code = params.get(OAUTH_CODE);
  const state = params.get(OAUTH_STATE);
  if (!code || !state || code.length > 2_000 || state.length > 2_000) return null;
  return { code, state };
}

/** The address without the sign-in's words — the rest as it was. */
export function withoutOAuth(href: string): string {
  const url = new URL(href);
  for (const key of [OAUTH_CODE, OAUTH_STATE, OAUTH_PROVIDER]) url.searchParams.delete(key);
  return url.toString();
}

/** Why a sign-in did not go, as a key of the `privy` words (`errors.*`). */
export type PrivyProblem = 'badCode' | 'tooMany' | 'offline' | 'closedHere' | 'other';

/** Privy's refusal in the page's words: a wrong or old code, too many tries, no line — or simply «try again». */
export function problemOf(error: unknown): PrivyProblem {
  const e = error as { status?: unknown; code?: unknown; message?: unknown; name?: unknown } | null;
  const status = typeof e?.status === 'number' ? e.status : null;
  const code = typeof e?.code === 'string' ? e.code : '';
  const said = typeof e?.message === 'string' ? e.message.toLowerCase() : '';
  if (status === 429 || code === 'too_many_requests' || said.includes('too many')) return 'tooMany';
  if (status === 403 && (code === 'origin_not_allowed' || said.includes('origin'))) return 'closedHere';
  if (code === 'invalid_credentials' || code === 'invalid_data' || said.includes('invalid') || said.includes('incorrect') || said.includes('expired') || status === 401 || status === 422) return 'badCode';
  if (e?.name === 'TypeError' || said.includes('failed to fetch') || said.includes('network') || said.includes('timeout')) return 'offline';
  return 'other';
}

/** MoonPay's own purchase pages: the only sites the card way ever opens. */
const MOONPAY_HOSTS: ReadonlySet<string> = new Set(['buy.moonpay.com', 'buy-sandbox.moonpay.com']);

/**
 * The card provider's page as the card way may open it, or null: MoonPay's own purchase page over https, that pays this
 * very wallet (`walletAddress`, or every entry of `walletAddresses`) in USDC on Arbitrum, for exactly the amount on the
 * person's screen (`quoteCurrencyAmount`, in whole USDC units) — whoever signed the address. An address that names
 * another wallet, another coin, another amount, or none of them, is not opened.
 */
export function cardPage(signed: unknown, address: string, units: bigint): string | null {
  if (typeof signed !== 'string' || signed.length > 4_000) return null;
  let url: URL;
  try {
    url = new URL(signed);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || !MOONPAY_HOSTS.has(url.hostname) || url.port !== '' || url.username !== '' || url.password !== '') return null;
  const mine = (value: unknown): boolean => typeof value === 'string' && value.toLowerCase() === address.toLowerCase();
  const one = url.searchParams.getAll('walletAddress');
  const many = url.searchParams.getAll('walletAddresses');
  if (one.length + many.length !== 1) return null;
  if (one.length === 1 && !mine(one[0])) return null;
  if (many.length === 1) {
    let named: unknown;
    try {
      named = JSON.parse(many[0]!);
    } catch {
      return null;
    }
    const all = named && typeof named === 'object' && !Array.isArray(named) ? Object.values(named) : [];
    if (all.length === 0 || !all.every(mine)) return null;
  }
  const coin = url.searchParams.getAll('currencyCode');
  if (coin.length !== 1 || coin[0]!.toLowerCase() !== 'usdc_arbitrum') return null;
  const amount = url.searchParams.getAll('quoteCurrencyAmount');
  if (amount.length !== 1 || cardUnits(amount[0]) !== units) return null;
  return signed;
}

/** An email with its middle hidden, for a line the page may show on a stream: `d•••@gmail.com`. */
export function maskedEmail(email: string): string {
  const [name = '', host = ''] = email.split('@');
  return `${name.slice(0, 1)}•••@${host}`;
}

/** The card providers the card way opens, each in a window of its own. */
export type CardProvider = 'moonpay' | 'meld';
const CARD_PROVIDERS: readonly CardProvider[] = ['moonpay', 'meld'];

/**
 * Which card providers the card way may open, read from Privy's own public configuration of the app — none at all
 * unless Privy itself asks the authenticator's code for every wallet operation (`mfa_enforcement_mode:
 * ALL_WALLET_OPERATIONS`, with TOTP among its methods). The code RXN's window asks is the page's own; Privy's server
 * asking it too is what stops someone who has the inbox alone, in a browser of their own, from moving money the card
 * brought in. Then MoonPay and Meld, each only as the app's funding options name it for a card — Meld is there once its
 * business check is through.
 */
export function cardProvidersOf(config: unknown): readonly CardProvider[] {
  if (!config || typeof config !== 'object') return [];
  const c = config as { mfa_enforcement_mode?: unknown; mfa_methods?: unknown; funding_config?: unknown };
  if (c.mfa_enforcement_mode !== 'ALL_WALLET_OPERATIONS') return [];
  if (!Array.isArray(c.mfa_methods) || !c.mfa_methods.includes('totp')) return [];
  const funding = c.funding_config && typeof c.funding_config === 'object' ? (c.funding_config as { options?: unknown }) : null;
  const options = Array.isArray(funding?.options) ? funding.options : [];
  const named = new Set(options.filter((o): o is { method: unknown; provider: unknown } => !!o && typeof o === 'object' && (o as { method?: unknown }).method === 'card').map((o) => o.provider));
  return CARD_PROVIDERS.filter((provider) => named.has(provider));
}

/** The currencies a Meld purchase is paid in. */
export type CardCurrency = 'USD' | 'EUR';

/** Meld's route for a card purchase, as Privy's quotes name it: Meld, the provider Meld goes through, the way to pay. */
export type MeldRoute = Readonly<{ provider: 'meld'; sub_provider: string | null; payment_method: string }>;

/**
 * Meld's card route out of Privy's quotes (`PUT /api/v1/onramp/fiat/provider_quotes`), or null: Meld itself — never its
 * sandbox — paid by card, through a provider named plainly. No such quote: Meld has no card route here now.
 */
export function meldRouteOf(body: unknown): MeldRoute | null {
  const quotes = body && typeof body === 'object' ? (body as { quotes?: unknown }).quotes : null;
  if (!Array.isArray(quotes)) return null;
  for (const quote of quotes) {
    if (!quote || typeof quote !== 'object') continue;
    const q = quote as { provider?: unknown; sub_provider?: unknown; payment_method?: unknown; payment_method_category?: unknown };
    if (q.provider !== 'meld' || typeof q.payment_method !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(q.payment_method)) continue;
    const category = typeof q.payment_method_category === 'string' ? q.payment_method_category : q.payment_method;
    if (!/card/i.test(category)) continue;
    if (q.sub_provider !== undefined && q.sub_provider !== null && (typeof q.sub_provider !== 'string' || !/^[A-Za-z0-9_.-]{1,64}$/.test(q.sub_provider))) continue;
    return { provider: 'meld', sub_provider: typeof q.sub_provider === 'string' ? q.sub_provider : null, payment_method: q.payment_method };
  }
  return null;
}

/** Meld's own sites: its window carries a one-time session, not the wallet, in its address. */
const MELD_HOSTS: readonly string[] = ['meldcrypto.com', 'meld.io'];
const meldOwn = (host: string): boolean => MELD_HOSTS.some((own) => host === own || host.endsWith(`.${own}`));

/**
 * The page Meld's session opens (`POST /api/v1/onramp/fiat/provider_session_url` → `{type: 'url', url}`), as the card
 * way may open it, or null: https on its standard port, with no one's name and password in it, and every wallet address
 * it names this very wallet. Meld's own page carries a one-time session, so it may name none; a provider's own page Meld
 * sends the person to must name this wallet — a page that names no wallet of a provider no one can check is not opened.
 */
export function meldPage(session: unknown, address: string): string | null {
  if (!session || typeof session !== 'object') return null;
  const s = session as { type?: unknown; url?: unknown };
  if (s.type !== 'url' || typeof s.url !== 'string' || s.url.length > 4_000) return null;
  let url: URL;
  try {
    url = new URL(s.url);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.port !== '' || url.username !== '' || url.password !== '') return null;
  const wallets = [...url.searchParams.values(), url.hash].flatMap((value) => value.match(/0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/g) ?? []);
  if (wallets.some((wallet) => wallet.toLowerCase() !== address.toLowerCase())) return null;
  if (!meldOwn(url.hostname) && wallets.length === 0) return null;
  return s.url;
}
