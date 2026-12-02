/**
 * The second step of the email wallet: a six-digit code from an authenticator app, asked before anything that
 * moves money out of the account, before a new trading key of a protected wallet and before the wallet's key is shown. An email opens the wallet; whoever reads that
 * inbox could open it too — the second step is what an inbox alone does not have.
 *
 * It is Privy's own (a wallet's MFA, kept and checked by Privy): the page only shows the windows — the authenticator's
 * key to scan when it is set up, the code when it is asked — and hands the code on.
 *
 * Setting it up — «Protect your wallet» (`protect`) — is a step of its own, offered right after the first sign-in, then in
 * the account and before the first card purchase. It is never part of a withdrawal or of the key's export: there,
 * whoever holds the inbox could set up an authenticator of their own and go on. A wallet that is not protected yet is
 * refused both, and told to protect itself first.
 */

import { privyClient } from './client.ts';
import { askCode, askSetup, codeFresh, markCodePassed, markSecondPassed, sayProtectFirst, sayUnavailable, secondFresh, secondPlan, signing, spendCode, spendSecond, type CodeFor } from './consent.ts';
import type { Party, Shown } from './gate.ts';
import { hearCodes, verifyWithCodes, type MfaPromises } from './mfa.ts';
import { markSecond, privySession, refusal } from './session.ts';

/** How a code reaches Privy: the authenticator's, for this site. */
const submit = (code: string) => ({ mfaMethod: 'totp' as const, mfaCode: code, relyingParty: location.host });

/**
 * Set the second step up: Privy gives the authenticator's key, the person scans it and types its first code. Gives back
 * the person as Privy has them now. Throws `4001` when the person closed the window, or when it cannot be set up here.
 * A wallet that has one already is not given another.
 */
async function setUpSecond(): Promise<unknown> {
  const sdk = await privyClient();
  if (privySession()?.second) return (await sdk.user.get()).user;
  let start: Awaited<ReturnType<typeof sdk.mfa.initEnrollMfa>>;
  try {
    start = await sdk.mfa.initEnrollMfa({ method: 'totp' });
  } catch {
    await sayUnavailable();
    throw refusal(4001, 'No second step.');
  }
  if (typeof start.secret !== 'string' || typeof start.authUrl !== 'string' || !start.authUrl.startsWith('otpauth://')) {
    await sayUnavailable();
    throw refusal(4001, 'No second step.');
  }
  for (let wrong = false; ; wrong = true) {
    const code = await askSetup(start.secret, start.authUrl, wrong);
    if (code === null) throw refusal(4001, 'Declined.');
    try {
      await sdk.mfa.submitEnrollMfa({ method: 'totp', code });
      break;
    } catch {
      /* A wrong code: asked again. */
    }
  }
  markSecond();
  return (await sdk.user.get()).user;
}

/**
 * «Protect your wallet»: the second step set up, on the person's own press — right after the first sign-in, in the
 * account, before the first card purchase. True once the wallet is protected.
 */
export async function protect(): Promise<boolean> {
  if (!privySession()) return false;
  try {
    await setUpSecond();
    return true;
  } catch {
    return false;
  }
}

/**
 * The refusal of money out, or of the key, while the wallet is not protected: said in RXN's window, which offers the
 * protection as a step of its own — the refused action does not go on after it.
 */
export async function protectFirst(): Promise<void> {
  if (await sayProtectFirst()) void protect();
}

/** What a code is for when nothing else says it: what Privy is signing now, or nothing known. */
const signingNow = (): CodeFor => {
  const shown = signing();
  return shown ? { kind: 'sign', shown } : null;
};

/**
 * Ask for the second step's code now and have Privy check it. Throws `4001` when it is not passed — declined, or wrong
 * once too often: Privy's last refusal closes the code's window too (`mfa.ts`). Its window says what the code is for
 * (`purpose`): by default, what Privy is signing now — Privy's API asks for the code mid-signature this way.
 */
export async function verifySecond(purpose: CodeFor = signingNow()): Promise<void> {
  const sdk = await privyClient();
  try {
    await verifyWithCodes(sdk.mfaPromises as unknown as MfaPromises, () => sdk.mfa.verifyMfa(), (wrong, signal) => askCode('second', null, wrong, signal, purpose), submit, () => refusal(4001, 'Declined.'));
  } catch {
    throw refusal(4001, 'The second step was not passed.');
  }
  markCodePassed();
}

let hearing = false;

/**
 * Privy's frame may hold a signature until a code comes, asking for it on its own: that ask is answered in the same
 * window as every other (`mfa.ts` `hearCodes`), never left unanswered for Privy's five minutes — the window saying what
 * Privy is signing. A code it took is a code passed in this browser: the same press's own key rides on it. Once a page.
 */
export async function hearPrivyCodes(): Promise<void> {
  if (hearing) return;
  hearing = true;
  const sdk = await privyClient();
  hearCodes(sdk.mfaPromises as unknown as MfaPromises, (wrong, signal) => askCode('second', null, wrong, signal, signingNow()), submit, () => refusal(4001, 'Declined.'), undefined, () => markCodePassed());
}

/**
 * The second step, before what moves money out, before a protected wallet's new trading key and before the key is shown
 * (`secondPlan`): a wallet with none is refused and told to protect itself first; otherwise its code is asked. One code
 * covers the next signatures of one flow for the same party (a withdrawal through Relay is two, each shown in RXN's
 * window): passed a moment ago for that party, it is not asked again — once: never for another address, never for the
 * next withdrawal, and never for the key, which takes a code of its own every time (`always`). This browser's own
 * trading key, pressed for a moment ago (`ownKey`), rides on any code passed in this browser a moment ago — Privy's own
 * ask on the move before it among them — so one press asks one code. The code's window says what it is for (`shown`).
 */
export async function secondStep({ party = null, always = false, ownKey = false, shown = null }: Readonly<{ party?: Party; always?: boolean; ownKey?: boolean; shown?: Shown | null }> = {}): Promise<void> {
  const held = privySession();
  const sameFlow = secondFresh(party);
  const sameKey = ownKey && codeFresh();
  const plan = secondPlan({ signedIn: held !== null, second: held?.second === true, fresh: sameFlow || sameKey, always });
  if (plan === 'signed-out') throw refusal(4100, 'Not signed in.');
  if (plan === 'protect-first') {
    await protectFirst();
    throw refusal(4001, 'Not protected.');
  }
  // Covered once, spent: the code covers the one signature after it and nothing more.
  if (plan === 'pass') {
    if (sameFlow) spendSecond();
    else spendCode();
    return;
  }
  await verifySecond(always ? { kind: 'key' } : shown ? { kind: 'sign', shown } : signingNow());
  markSecondPassed(always ? null : party);
}
