/**
 * The person's own consent, as the email wallet's gate reads it (`gate.ts`):
 *
 * - **a real press** — the last moment the person themselves pressed or tapped something on the page. Only the
 *   browser's own events count (`isTrusted`): a click a script makes is not one;
 * - **the card way's grant** — one USDC authorization, for exactly the amount on the button the person pressed, used
 *   once and gone in two minutes;
 * - **RXN's own window** — what an ask that is not silent waits on: the page shows what would be signed, and the answer
 *   is the person's press in that window (`components/trading/privy/Asks.tsx`), or a code they type there;
 * - **the second step** — passed a moment ago or not, and what is done before money moves out (`secondPlan`).
 *
 * Nothing here signs or sends.
 */

import { create } from 'zustand';
import { PRESS_FRESH_MS, type Party, type PermitGrant, type Shown } from './gate.ts';

let pressedAt: number | null = null;
let watching = false;

/** Hear the person's own presses from now on: once a page. */
export function watchPresses(): void {
  if (watching || typeof window === 'undefined') return;
  watching = true;
  const note = (event: Event) => {
    if (event.isTrusted) pressedAt = Date.now();
  };
  for (const name of ['pointerdown', 'keydown'] as const) window.addEventListener(name, note, { capture: true, passive: true });
}

/** How long ago the person really pressed something, or null: never on this page. */
export const pressedMsAgo = (now: number = Date.now()): number | null => (pressedAt === null ? null : now - pressedAt);

let permit: Readonly<{ grant: PermitGrant; until: number }> | null = null;

/** The card way's press: one authorization for exactly this, soon. Refused unless the press is the person's own. */
export function grantPermit(grant: PermitGrant, press: Readonly<{ isTrusted: boolean }>): boolean {
  if (!press.isTrusted) return false;
  permit = { grant, until: Date.now() + PRESS_FRESH_MS };
  return true;
}

/** The grant still standing, or null. */
export const permitGrant = (now: number = Date.now()): PermitGrant | null => (permit && permit.until > now ? permit.grant : null);

/** Used, or let go: a grant signs once. */
export function dropPermit(): void {
  permit = null;
}

/**
 * How long a second step just passed covers the next signature of the same flow: a withdrawal through Relay is two of
 * them, bound by the one nonce they share (`gate.ts` `Party`). Covered once, it is spent.
 */
export const SECOND_FRESH_MS = 120_000;
let passed: Readonly<{ at: number; party: Party }> | null = null;
/** When a code of the second step last passed in this browser, whatever it was asked for. */
let codeAt: number | null = null;

/** The second step was passed now, for an ask of this party (`gate.ts` `Party`). */
export function markSecondPassed(party: Party, now: number = Date.now()): void {
  passed = { at: now, party };
  codeAt = now;
}

/** A code of the second step passed now in this browser — Privy's own ask among them. */
export function markCodePassed(now: number = Date.now()): void {
  codeAt = now;
}

/**
 * Whether a code of the second step passed in this browser a moment ago, whatever it was asked for. It covers only
 * this browser's own trading key, pressed for a moment ago — the same press's next signature: the code is what a browser
 * that opened the wallet with the inbox alone does not have, and this browser has just shown it. Money out never rides
 * on it (`secondFresh`). Once a key rode on it, it is spent (`spendCode`).
 */
export const codeFresh = (now: number = Date.now()): boolean => codeAt !== null && now - codeAt >= 0 && now - codeAt <= SECOND_FRESH_MS;

/**
 * Whether the second step was passed a moment ago for the same party: the same flow's next signature does not ask for
 * its code again — one to another address does, the next withdrawal through Relay does (another nonce), and so does one
 * with no party at all. Once a signature rode on it, it is spent (`spendSecond`).
 */
export const secondFresh = (party: Party, now: number = Date.now()): boolean => passed !== null && party !== null && passed.party === party && now - passed.at >= 0 && now - passed.at <= SECOND_FRESH_MS;

/** A passed second step covered the one signature after it: nothing more rides on it. */
export function spendSecond(): void {
  passed = null;
}

/** A code passed in this browser covered this browser's own key: nothing more rides on it. */
export function spendCode(): void {
  codeAt = null;
}

/** What Privy is asked to sign now, or null: what a code Privy asks for on its own is for. */
let signingNow: Shown | null = null;

/** Privy is asked to sign this now — or, with null, answered. */
export function noteSigning(shown: Shown | null): void {
  signingNow = shown;
}

/** What Privy is signing now, or null. */
export const signing = (): Shown | null => signingNow;

/** Signed out: nothing passed carries over. */
export function dropSecondPassed(): void {
  passed = null;
  codeAt = null;
  signingNow = null;
}

/**
 * What the second step does before money moves out or the key is shown: `signed-out`; `protect-first` — the wallet has
 * none yet, so the action is refused and the person is told to protect the wallet (no step is set up on the way: whoever
 * reads the inbox could set up their own); `pass` — passed a moment ago in the same flow; `ask` — its code, now.
 */
export function secondPlan(state: Readonly<{ signedIn: boolean; second: boolean; fresh: boolean; always: boolean }>): 'signed-out' | 'protect-first' | 'pass' | 'ask' {
  if (!state.signedIn) return 'signed-out';
  if (!state.second) return 'protect-first';
  return state.fresh && !state.always ? 'pass' : 'ask';
}

/**
 * What a code of the second step is for, said in its window: a signature, shown as RXN's window shows it — what, how
 * much, to whom — or the wallet's key; null when nothing is known.
 */
export type CodeFor = Readonly<{ kind: 'sign'; shown: Shown }> | Readonly<{ kind: 'key' }> | null;

/** What RXN's own window is asking the person right now. */
export type Asked =
  /** Confirm what would be signed. */
  | Readonly<{ kind: 'sign'; shown: Shown; answer(yes: boolean): void }>
  /** A code typed: the second step's, or the inbox's before the key is shown. `wrong` — the last one was; `purpose` — what it is for. */
  | Readonly<{ kind: 'code'; of: 'second' | 'email'; email: string | null; wrong: boolean; purpose: CodeFor; answer(code: string | null): void }>
  /** Set the second step up: the authenticator's key to scan, then its first code. */
  | Readonly<{ kind: 'setup'; secret: string; uri: string; wrong: boolean; answer(code: string | null): void }>
  /** The second step cannot be set up here now: said, with one way out. */
  | Readonly<{ kind: 'unavailable'; answer(): void }>
  /** Money out, or the key, asked of a wallet not protected yet: refused, and the person may protect it now — true. */
  | Readonly<{ kind: 'protectFirst'; answer(protect: boolean): void }>;

/** One question at a time: a second waits for the first. */
export const useAsks = create<{ asked: Asked | null }>(() => ({ asked: null }));

let line: Promise<unknown> = Promise.resolve();

/**
 * One question in RXN's window, after the ones before it. `gone` withdraws it: answered with its `value` at once — closed
 * if it stands, never shown if it still waits — when whatever asked no longer listens.
 */
function ask<T>(make: (answer: (value: T) => void) => Asked, gone?: Readonly<{ signal: AbortSignal; value: T }>): Promise<T> {
  const mine = line.then(
    () =>
      new Promise<T>((resolve) => {
        if (gone?.signal.aborted) return resolve(gone.value);
        let done = false;
        const finish = (value: T) => {
          if (done) return;
          done = true;
          gone?.signal.removeEventListener('abort', away);
          useAsks.setState({ asked: null });
          resolve(value);
        };
        const away = () => finish((gone as { value: T }).value);
        gone?.signal.addEventListener('abort', away, { once: true });
        useAsks.setState({ asked: make(finish) });
      }),
  );
  line = mine.catch(() => undefined);
  return mine;
}

/** RXN's window: what would be signed — true only once the person confirmed it there. */
export const askSign = (shown: Shown): Promise<boolean> => ask<boolean>((answer) => ({ kind: 'sign', shown, answer }));
/** A code the person types, or null when they closed the window — or when `signal` withdrew the question. `purpose` — what it is for. */
export const askCode = (of: 'second' | 'email', email: string | null, wrong: boolean, signal?: AbortSignal, purpose: CodeFor = null): Promise<string | null> =>
  ask<string | null>((answer) => ({ kind: 'code', of, email, wrong, purpose, answer }), signal ? { signal, value: null } : undefined);
/** The second step's setup: its first code, or null when they closed the window. */
export const askSetup = (secret: string, uri: string, wrong: boolean): Promise<string | null> => ask<string | null>((answer) => ({ kind: 'setup', secret, uri, wrong, answer }));
/** The second step is not there to set up: said. */
export const sayUnavailable = (): Promise<void> => ask<void>((answer) => ({ kind: 'unavailable', answer: () => answer() }));
/** Protect the wallet first: true when the person chose to do it now. */
export const sayProtectFirst = (): Promise<boolean> => ask<boolean>((answer) => ({ kind: 'protectFirst', answer }));
