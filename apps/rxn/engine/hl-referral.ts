/**
 * Hyperliquid's own referral code, set on the trader's account by the trader's trading key.
 *
 * Hyperliquid runs a referral programme of its own (hyperliquid.gitbook.io → referrals): a trader who sets a code gets a
 * discount on Hyperliquid's own trading fees, and the code's owner gets a part of what Hyperliquid keeps of them. It sits
 * beside the builder fee and does not touch it: RXN's fee on an order stays what it is, the discount comes off
 * Hyperliquid's part alone (`HL_REFERRAL_TERMS`).
 *
 * - **Who signs.** `setReferrer` is an L1 action (`hyperliquid-python-sdk` `Exchange.set_referrer` → `sign_l1_action`): its
 *   hash is signed as a «phantom agent» under the `Exchange` domain on chain id 1337 (`signing.ts` `l1TypedData`). A
 *   browser wallet refuses typed data for a chain it is not on, so the person's own wallet cannot sign it; an approved
 *   agent can, for its account. The trading key the person approved signs it — only with the deployment's own code, on
 *   the person's press (`allow.ts` `agentReferrerProblem`, `hl-referral-sign.ts` `signReferrerWithKey`). The wallet is
 *   not asked for anything at this step.
 * - **What is checked before anything is signed.** The code is one Hyperliquid can hold (`referralCodeOf`) and is the
 *   deployment's, letter for letter; the action is exactly `{ type, code }`.
 * - **Whether to ask.** The account's `referral` answer says whether a code is already set (`referredByOf`) and how much
 *   it has traded (`tradedOf`): the step is for an account with no code and no volume yet.
 *
 * This module carries nothing of signing — a page outside the trading code may read the terms, the code and an answer
 * here; the typed data, the signature and the body are `hl-referral-sign.ts`.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/**
 * Hyperliquid's terms as its documentation states them (referrals page): what the step says and what the prize fund
 * counts. Read from there, never set here — a change of them on Hyperliquid's side is a change of these words.
 */
export const HL_REFERRAL_TERMS = {
  /** The invited trader's discount on Hyperliquid's own fees, in basis points of them: 4 %. */
  discountBps: 400,
  /** … on their first this many dollars of volume. */
  discountUpToUsd: 25_000_000,
  /** The code owner's part of the invited trader's Hyperliquid fees, after the discount: 10 %. */
  referrerBps: 1_000,
  /** … on the invited trader's first this many dollars of volume. */
  referrerUpToUsd: 1_000_000_000,
  /** A wallet may make a code once it has traded this many dollars itself. */
  codeAfterUsd: 10_000,
} as const;

/** A code as Hyperliquid writes them: letters and digits, at most twenty. Sent exactly as written. */
export const REFERRAL_CODE = /^[A-Za-z0-9]{1,20}$/;

/** The code, or null when it is not one Hyperliquid could hold. */
export function referralCodeOf(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim();
  return REFERRAL_CODE.test(code) ? code : null;
}

export type SetReferrer = Readonly<{ type: "setReferrer"; code: string }>;

/** The action, in the SDK's field order (the order its msgpack bytes — and so its hash — are made in). */
export function setReferrerAction(raw: string): SetReferrer {
  const code = referralCodeOf(raw);
  if (!code) throw new Error("A referral code is letters and digits, at most twenty.");
  return { type: "setReferrer", code };
}

/** How it is signed: an L1 action under `Exchange` on chain id 1337 — by the trading key, never the wallet. */
export const SET_REFERRER_SIGNING = { kind: "l1", domain: "Exchange", chainId: 1337 } as const;

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

/**
 * The account's code as its `referral` answer says it: `{ referrer, code }` when one is set, null when none is,
 * undefined when the answer is not one (nothing is asked on an answer not read).
 */
export function referredByOf(answer: unknown): Readonly<{ referrer: string | null; code: string }> | null | undefined {
  const body = record(answer);
  if (!body || !("referredBy" in body)) return undefined;
  if (body.referredBy === null) return null;
  const by = record(body.referredBy);
  const code = typeof by?.code === "string" ? by.code : null;
  if (!by || code === null) return undefined;
  const referrer = typeof by.referrer === "string" && ADDRESS.test(by.referrer) ? by.referrer.toLowerCase() : null;
  return { referrer, code };
}

/** The account's volume to date, dollars, as its `referral` answer says it (`cumVlm`); null when not read. */
export function tradedOf(answer: unknown): number | null {
  const raw = record(answer)?.cumVlm;
  const n = typeof raw === "string" && /^\d+(\.\d+)?$/.test(raw.trim()) ? Number(raw) : typeof raw === "number" ? raw : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/**
 * Whether the step asks this account: a code to ask with, an answer read, no code set yet and no volume yet — the
 * first entry. An account that has traded is not asked: whether Hyperliquid takes a code after trading is a question for
 * testnet, and the answer widens this only by a change here.
 */
export function asksFor(code: string | null, answer: unknown): boolean {
  if (!referralCodeOf(code)) return false;
  return referredByOf(answer) === null && tradedOf(answer) === 0;
}
