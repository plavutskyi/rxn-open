/**
 * The person signed in with an email: a code from their inbox, or their Google account, opens a wallet of their
 * own — made on the first sign-in, the same one ever after — and that wallet is to the page what any wallet is: an
 * EIP-1193 provider that gives one address and signs.
 *
 * It has no window of its own, so the page's provider stands in front of Privy's with a closed list (`gate.ts`,
 * `gated.ts`): silent only for what the person pressed for a moment ago and saw — RXN's own key, RXN's own fee, the card
 * way's one USDC authorization; RXN's own window for everything else, with what, how much and to whom (`consent.ts`,
 * `Asks.tsx`); the second step as well for whatever moves money out (`second.ts`); and never what is signed by its hash.
 *
 * A wallet without the second step is protected first: right after the first sign-in the person is asked to (`waiting`
 * holds the signed-in wallet until they answer), and until they do, money does not leave it and its key is not shown.
 *
 * Signing out forgets the session in this browser; the wallet stays the person's, opened again by the same email.
 */

import { create } from 'zustand';
import { RYNTRA_PERP_MAX_FEE_RATE } from '../../../engine/market.ts';
import { HYPERCORE_DEPOSITORY } from '../../bridge/check.ts';
import { relayOrder } from '../../bridge/relay-order.ts';
import { HL } from '../../network.ts';
import { loadAgent } from '../../trading/key.ts';
import { useTrading } from '../../trading/store.ts';
import { useEmailSecond } from '../funds-in.ts';
import type { Eip1193 } from '../providers.ts';
import { privyClient, type PrivySdk } from './client.ts';
import { askSign, dropPermit, dropSecondPassed, noteSigning, permitGrant, pressedMsAgo, watchPresses } from './consent.ts';
import { keyAgainNote, keyAgainOf } from './export-shape.ts';
import type { Own } from './gate.ts';
import { gatedProvider, refusal } from './gated.ts';
import { PRIVY_MARK } from './shape.ts';

export { refusal };

export type PrivySession = Readonly<{
  address: string;
  /** Privy's id for the wallet: what the key's export is asked for. */
  walletId: string | null;
  email: string | null;
  /** Whether the email is the person's own way in (a code to the inbox), not Google's word for it. */
  byCode: boolean;
  /** Whether the person has a second step — a code from an authenticator app — on this wallet. */
  second: boolean;
  /** When the person signed in on this page — an inbox's code, Google's page — or null for a session found again. */
  provenAt: number | null;
  provider: Eip1193;
}>;

let session: PrivySession | null = null;

/**
 * What the page's windows draw of the session: whether its wallet is protected by the second step (null — no session),
 * and a wallet signed in a moment ago that waits for the person's answer to «Protect your wallet» before it is connected.
 */
export const usePrivy = create<{ second: boolean | null; waiting: PrivySession | null }>(() => ({ second: null, waiting: null }));

function hold(next: PrivySession | null): void {
  session = next;
  usePrivy.setState({ second: next ? next.second : null, ...(next ? {} : { waiting: null }) });
  // Said to the deposit window and the bridge too, which read it without Privy's code: no money in before the second step.
  useEmailSecond.setState({ second: next ? next.second : null });
}

/** The session this page holds, or null. */
export const privySession = (): PrivySession | null => session;

/** The second step is on from now on (`second.ts`, once it is set up). */
export function markSecond(): void {
  if (!session) return;
  hold({ ...session, second: true });
  const waiting = usePrivy.getState().waiting;
  if (waiting) usePrivy.setState({ waiting: { ...waiting, second: true } });
}

function mark(on: boolean): void {
  try {
    if (on) localStorage.setItem(PRIVY_MARK, '1');
    else localStorage.removeItem(PRIVY_MARK);
  } catch {
    /* The next visit asks for the email again. */
  }
}

/** Whether this browser signed in with an email and has not signed out. */
export function privyMarked(): boolean {
  try {
    return localStorage.getItem(PRIVY_MARK) === '1';
  } catch {
    return false;
  }
}

type User = Awaited<ReturnType<PrivySdk['user']['get']>>['user'];
type Linked = Readonly<{ type?: unknown; address?: unknown; email?: unknown }>;

function emailOfUser(user: User): Readonly<{ email: string | null; byCode: boolean }> {
  const accounts = user.linked_accounts as readonly Linked[];
  const own = accounts.find((account) => account.type === 'email' && typeof account.address === 'string');
  if (own) return { email: own.address as string, byCode: true };
  const google = accounts.find((account) => account.type === 'google_oauth' && typeof account.email === 'string');
  return { email: google ? (google.email as string) : null, byCode: false };
}

/**
 * Whose address a send out of the account may name besides the person's: the bridge's, which pays the address they
 * typed — signed only for the withdrawal the page started (`relayOrder`), and shown with that address.
 */
const KNOWN: Readonly<Record<string, string>> = { [HYPERCORE_DEPOSITORY.toLowerCase()]: 'Relay' };

/** What is the page's own right now, for the gate: the key this browser keeps, RXN's fee, the card way's grant, the last real press, the second step. */
async function ownNow(address: string): Promise<Own> {
  const agent = await loadAgent(address.toLowerCase()).catch(() => null);
  const builder = useTrading.getState().config?.builder ?? null;
  return {
    address,
    hyperliquidChain: HL.chain,
    agent: agent?.address ?? null,
    builder: builder ? { address: builder, maxFeeRate: RYNTRA_PERP_MAX_FEE_RATE } : null,
    permit: permitGrant(),
    pressedMsAgo: pressedMsAgo(),
    second: session !== null && session.address.toLowerCase() === address.toLowerCase() && session.second,
    known: KNOWN,
    relay: relayOrder(),
  };
}

/** The wallet's provider as the page's own: one account, and Privy's signatures only through the gate (`gated.ts`). */
function providerOf(address: string, inner: Eip1193): Eip1193 {
  return gatedProvider(address, inner, {
    own: () => ownNow(address),
    askSign,
    protectFirst: async () => (await import('./second.ts')).protectFirst(),
    secondStep: async (party, ownKey, shown) => (await import('./second.ts')).secondStep({ party, ownKey, shown }),
    dropPermit,
    signing: noteSigning,
  });
}

/** The signed-in person's wallet — made now if they have none yet — as the session the page keeps. */
async function open(sdk: PrivySdk, signedIn: User, provenAt: number | null): Promise<PrivySession> {
  const { getUserEmbeddedEthereumWallet } = await import('@privy-io/js-sdk-core');
  let user = signedIn;
  let wallet = getUserEmbeddedEthereumWallet(user);
  if (!wallet) {
    user = (await sdk.embeddedWallet.create({})).user;
    wallet = getUserEmbeddedEthereumWallet(user);
  }
  if (!wallet || !/^0x[0-9a-fA-F]{40}$/.test(wallet.address)) throw new Error('No wallet.');
  watchPresses();
  // Where Privy's own API asks for the second step before it signs, the same windows answer it (`second.ts`): its code
  // when the wallet has one; when it has none, the person is told to protect the wallet first — never set up mid-signature.
  const enrollFirst = async (): Promise<never> => {
    await (await import('./second.ts')).protectFirst();
    throw refusal(4001, 'Not protected.');
  };
  const inner = (await sdk.embeddedWallet.getProvider(wallet, undefined, undefined, undefined, undefined, enrollFirst, async () => (await import('./second.ts')).verifySecond())) as unknown as Eip1193;
  // Privy's frame may also hold a signature until a code comes: heard from now on, and answered in the same window.
  void import('./second.ts').then((second) => second.hearPrivyCodes()).catch(() => undefined);
  const walletId = typeof (wallet as { id?: unknown }).id === 'string' ? (wallet as unknown as { id: string }).id : null;
  const second = Array.isArray((user as { mfa_methods?: unknown }).mfa_methods) && (user as { mfa_methods: readonly unknown[] }).mfa_methods.length > 0;
  const opened: PrivySession = { address: wallet.address, walletId, ...emailOfUser(user), second, provenAt, provider: providerOf(wallet.address, inner) };
  hold(opened);
  mark(true);
  return opened;
}

/** A six-digit code to the person's inbox. */
export async function sendCode(email: string): Promise<void> {
  const sdk = await privyClient();
  await sdk.auth.email.sendCode(email);
}

/** The inbox's code: signed in, and the wallet opened. */
export async function loginWithCode(email: string, code: string): Promise<PrivySession> {
  const sdk = await privyClient();
  const { user } = await sdk.auth.email.loginWithCode(email, code);
  return open(sdk, user, Date.now());
}

/**
 * The same person again, proven now: a fresh code from the inbox must open the very wallet this session holds. Asked
 * before the wallet's key is shown. False when the code is wrong; throws when it opens another wallet.
 */
export async function proveAgain(code: string): Promise<boolean> {
  const held = session;
  if (!held?.email || !held.byCode) throw new Error('No email to prove.');
  const sdk = await privyClient();
  try {
    const { user } = await sdk.auth.email.loginWithCode(held.email, code, 'no-signup');
    const { getUserEmbeddedEthereumWallet } = await import('@privy-io/js-sdk-core');
    if (getUserEmbeddedEthereumWallet(user)?.address.toLowerCase() !== held.address.toLowerCase()) throw refusal(4100, 'Another wallet.');
    return true;
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code === 4100) throw error;
    return false;
  }
}

/** Where Google's sign-in starts; it comes back to `redirect` with its words in the address (`shape.ts` `oauthReturn`). */
export async function googleUrl(redirect: string): Promise<string> {
  const sdk = await privyClient();
  const { url } = await sdk.auth.oauth.generateURL('google', redirect);
  if (typeof url !== 'string' || !url.startsWith('https://')) throw new Error('No sign-in address.');
  return url;
}

/** Where the note that brings the key's window back after Google's sign-in is kept, for this tab alone. */
const KEY_AGAIN = 'rxn.privy.key';

/**
 * Google's sign-in again, before the key of an account opened with Google is shown: where it starts — back to this very
 * page — with a note for this tab that brings the key's window back when it returns (`keyAskedAgain`).
 */
export async function googleAgain(): Promise<string> {
  const held = session;
  if (!held || held.byCode) throw new Error('Not a Google account.');
  const url = await googleUrl(`${location.origin}${location.pathname}`);
  try {
    sessionStorage.setItem(KEY_AGAIN, keyAgainNote(held.address, Date.now()));
  } catch {
    /* The key's window is opened again by hand. */
  }
  return url;
}

/** Whether the sign-in that came back was asked for this wallet's key a moment ago. The note is read once. */
export function keyAskedAgain(address: string): boolean {
  let note: string | null = null;
  try {
    note = sessionStorage.getItem(KEY_AGAIN);
    sessionStorage.removeItem(KEY_AGAIN);
  } catch {
    return false;
  }
  return keyAgainOf(note, address, Date.now());
}

/** What Google's sign-in brought back: signed in, and the wallet opened. */
export async function loginWithOAuth(code: string, state: string): Promise<PrivySession> {
  const sdk = await privyClient();
  const { user } = await sdk.auth.oauth.loginWithCode(code, state, 'google');
  return open(sdk, user, Date.now());
}

/** The session this browser kept from the last visit, or null: nothing is asked of the person. */
export async function restore(): Promise<PrivySession | null> {
  if (session) return session;
  const sdk = await privyClient();
  if (!(await sdk.getAccessToken().catch(() => null))) {
    mark(false);
    return null;
  }
  const { user } = await sdk.user.get();
  return open(sdk, user, null);
}

/** Signed out in this browser. The wallet stays the person's. */
export async function logout(): Promise<void> {
  hold(null);
  mark(false);
  dropPermit();
  dropSecondPassed();
  try {
    const sdk = await privyClient();
    await sdk.auth.logout();
  } catch {
    /* The tokens are gone from this page either way. */
  }
}
