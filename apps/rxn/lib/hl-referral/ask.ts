/**
 * Whether the first entry asks this wallet to set Hyperliquid's referral code, and what this browser keeps of
 * the answer — the wallets that said «Not now» or set the code — in `localStorage` alone, no cookie, nothing sent.
 *
 * Asked once a wallet: an account with the trading key approved in this browser (the key signs `setReferrer`, the wallet
 * cannot), trading not paused or refused here, the code set by the build, no code set on the account yet and no volume
 * yet (`engine/hl-referral.ts` `asksFor`). «Not now» and a code set are kept for the wallet; a refusal by Hyperliquid too —
 * it would refuse again.
 *
 * Pure but for `loadAsked` / `keepAsked`. Relative imports only: `node --test` imports this module directly.
 */

import { asksFor } from '../../engine/hl-referral.ts';

export const HL_REFERRAL_KEY = 'rxn.hlref.v1';

/** What this browser kept of a wallet's answer. */
export type Answered = 'later' | 'set' | 'refused';

/**
 * The access states an account may be asked in: the trading key approved here (`fee` — RXN's fee still to approve;
 * `ready`). Without it (`off`, or `replaced` by a key elsewhere) nothing here could sign the step: it waits for trading on.
 */
const ASKED_IN = new Set(['fee', 'ready']);

export type AskInput = Readonly<{
  /** The build's code (`lib/network.ts` `HL_REFERRAL_CODE`); null — no step. */
  code: string | null;
  /** The account's access (`lib/trading/store.ts` `accessOf`). */
  access: string;
  /** The account's `referral` answer from Hyperliquid; undefined — not read. */
  answer: unknown;
  /** What this browser kept of the wallet, if anything. */
  answered: Answered | null;
}>;

/** Whether an account in this access state may be asked at all, before its referral answer is read. */
export const accessAsked = (access: string): boolean => ASKED_IN.has(access);

export function shouldAsk(input: AskInput): boolean {
  if (!input.code || input.answered !== null || !accessAsked(input.access)) return false;
  return asksFor(input.code, input.answer);
}

type Kept = Readonly<Record<string, Answered>>;

/** The kept answers, whole; anything that is not one is dropped. */
export function parseAsked(raw: string | null): Kept {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, Answered> = {};
    for (const [wallet, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (/^0x[0-9a-f]{40}$/.test(wallet) && (value === 'later' || value === 'set' || value === 'refused')) out[wallet] = value;
    }
    return out;
  } catch {
    return {};
  }
}

/** The kept answers with this wallet's; at most the last 16 wallets. */
export function withAnswer(kept: Kept, wallet: string, answer: Answered): Kept {
  const rest = Object.entries(kept).filter(([w]) => w !== wallet.toLowerCase());
  return Object.fromEntries([...rest.slice(-15), [wallet.toLowerCase(), answer]]);
}

type Local = Readonly<{ getItem(key: string): string | null; setItem(key: string, value: string): void }> | null;

const local = (): Local => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

/** What this browser kept of a wallet; null — nothing (or no storage here). */
export function loadAsked(wallet: string, store: Local = local()): Answered | null {
  try {
    return parseAsked(store?.getItem(HL_REFERRAL_KEY) ?? null)[wallet.toLowerCase()] ?? null;
  } catch {
    return null;
  }
}

/** Keep a wallet's answer; a browser that keeps nothing asks again next time, and Hyperliquid's own answer still holds. */
export function keepAsked(wallet: string, answer: Answered, store: Local = local()): void {
  try {
    store?.setItem(HL_REFERRAL_KEY, JSON.stringify(withAnswer(parseAsked(store.getItem(HL_REFERRAL_KEY)), wallet, answer)));
  } catch {
    /* Nothing kept: the step may ask again, and the account's referral answer says the code is set. */
  }
}
