/**
 * The email wallet's key, exported to its owner: the wallet is the person's, and with its key it opens in any
 * wallet — MetaMask, Rabby — whatever becomes of RXN or of Privy.
 *
 * Only a protected wallet's key is shown: one with no second step yet is told to protect itself first (`second.ts`).
 * Before anything is asked the person proves it is them, now: a fresh code from their inbox must open this very wallet —
 * for an account opened with Google, a sign-in with Google made on this page a few minutes ago (`provenFresh`; older, the
 * key's window sends the person through Google again) — and then the second step's code, the one thing whoever only
 * reads the inbox does not have.
 *
 * The key never travels in the clear and never reaches RXN's server: the page makes a one-time key of its own — which
 * the browser will not give out, even to this page — asks Privy's wallet API for the wallet's key sealed to it (HPKE,
 * `hpke.ts`), and the request is authorised by the person's own signer, the same one that authorises each signature of
 * the wallet. What comes back is opened here, checked to be the key of this very address, shown once, and forgotten when
 * its window closes.
 */

import { privateKeyToAddress } from 'viem/accounts';
import { PRIVY_APP_ID, privyClient } from './client.ts';
import { EXPORT_ROUTE, exportBody, exportPayload, keyOf, provenFresh } from './export-shape.ts';
import { hpkeOpen } from './hpke.ts';
import { askCode } from './consent.ts';
import { protectFirst, secondStep } from './second.ts';
import { privySession, proveAgain, refusal, sendCode } from './session.ts';
import { maskedEmail } from './shape.ts';

/** What an account opened with Google is refused with when its sign-in is not fresh: the key's window sends it through Google again. */
export const SIGN_IN_AGAIN = 'SIGN_IN_AGAIN';

/** How long the signed request stays valid: Privy's own half hour. */
const EXPIRY_MS = 30 * 60_000;

const base64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string): Uint8Array => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** The signed-in person's wallet key. Throws when Privy does not give it, or when what came is not this address's key. */
export async function exportKey(): Promise<string> {
  const session = privySession();
  if (!session?.walletId || !PRIVY_APP_ID) throw new Error('No wallet.');
  if (!session.second) {
    await protectFirst();
    throw refusal(4001, 'Not protected.');
  }
  if (session.byCode && session.email) {
    await sendCode(session.email);
    for (let wrong = false; ; wrong = true) {
      const code = await askCode('email', maskedEmail(session.email), wrong);
      if (code === null) throw refusal(4001, 'Declined.');
      if (await proveAgain(code)) break;
    }
  } else if (!provenFresh(session.provenAt, Date.now())) {
    throw Object.assign(new Error('Sign in with Google again.'), { code: SIGN_IN_AGAIN });
  }
  await secondStep({ always: true });
  const sdk = await privyClient();
  // Not extractable: the browser derives with this key and never hands it out — not to this page, not to anything on it.
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const recipient = base64(new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey)));
  const route = EXPORT_ROUTE as never;
  const params = { wallet_id: session.walletId };
  const expiry = String(Date.now() + EXPIRY_MS);
  const payload = exportPayload({ url: sdk.getCompiledPath(route, { params }), appId: PRIVY_APP_ID, expiry, recipient });
  const { signature } = await sdk.embeddedWallet.signWithUserSigner({ message: base64(new TextEncoder().encode(payload)) });
  const answer = (await sdk.fetchPrivyRoute(route, { body: exportBody(recipient) as never, params, headers: { 'privy-authorization-signature': signature, 'privy-request-expiry': expiry } })) as { ciphertext?: unknown; encapsulated_key?: unknown } | null;
  if (typeof answer?.ciphertext !== 'string' || typeof answer.encapsulated_key !== 'string') throw new Error('No key.');
  const key = keyOf(await hpkeOpen(pair, fromBase64(answer.encapsulated_key), fromBase64(answer.ciphertext)));
  // Shown only as the key of the wallet on screen: any other key would be someone else's account.
  if (!key || privateKeyToAddress(key as `0x${string}`).toLowerCase() !== session.address.toLowerCase()) throw new Error('Not this wallet’s key.');
  return key;
}
