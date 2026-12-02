/**
 * Setting Hyperliquid's referral code on the person's account with the trading key they approved — on their
 * press, and only with the build's own code:
 *
 * 1. the press is the person's own: a click the browser itself made (`isTrusted`), never one a script dispatched or a
 *    page effect ran (`PRESS` otherwise — nothing signed, nothing said);
 * 2. the trading key signs `setReferrer` (`key.ts` `signReferrerAction` → `engine/hl-referral-sign.ts`): an L1 action,
 *    which the person's wallet would refuse on chain id 1337 and which Hyperliquid takes from an approved agent for its
 *    account. The engine signs only the build's own code; without a key here, or on its refusal, nothing is sent (`KEY`);
 * 3. Hyperliquid's answer: taken, refused with its words (`REFUSED`), or silent (`SILENT`).
 *
 * The wallet is asked for nothing here: the key in this browser signs, as it signs an order.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { readDefaultOutcome } from '../../engine/market.ts';
import { setReferrerBody } from '../../engine/hl-referral-sign.ts';
import type { HlSignature } from '../../engine/signing.ts';

export type ReferralRefusal = 'PRESS' | 'KEY' | 'REFUSED' | 'SILENT';

export type ReferralOutcome = Readonly<{ ok: true }> | Readonly<{ ok: false; reason: ReferralRefusal; detail?: string }>;

export type SetReferrerInput = Readonly<{
  /** Whether the step's button was pressed by the person: the click event's `isTrusted`. */
  pressed: boolean;
  /** The build's code (`lib/network.ts` `HL_REFERRAL_CODE`). */
  code: string;
  /** Signs `setReferrer` with the trading key (`key.ts` `signReferrerAction`); null — no key ready in this browser. */
  sign: ((code: string) => Promise<Readonly<{ nonce: number; signature: HlSignature }>>) | null;
  /** Sends the body to Hyperliquid's `/exchange` and gives its answer (`lib/trading/venue.ts` `postExchange`). */
  send: (body: unknown) => Promise<unknown>;
  /** Whether a failed send means Hyperliquid did not answer (`VenueSilentError`). */
  silent?: (error: unknown) => boolean;
}>;

export async function setReferrerWithKey(input: SetReferrerInput): Promise<ReferralOutcome> {
  if (input.pressed !== true) return { ok: false, reason: 'PRESS' };
  if (!input.sign) return { ok: false, reason: 'KEY' };
  let signed: Readonly<{ nonce: number; signature: HlSignature }>;
  try {
    signed = await input.sign(input.code);
  } catch {
    return { ok: false, reason: 'KEY' };
  }
  try {
    const answer = readDefaultOutcome(await input.send(setReferrerBody(input.code, signed.nonce, signed.signature)));
    return answer.ok ? { ok: true } : { ok: false, reason: 'REFUSED', detail: answer.detail };
  } catch (error) {
    if (input.silent?.(error)) return { ok: false, reason: 'SILENT' };
    return { ok: false, reason: 'REFUSED', detail: error instanceof Error ? error.message.slice(0, 200) : 'refused' };
  }
}
