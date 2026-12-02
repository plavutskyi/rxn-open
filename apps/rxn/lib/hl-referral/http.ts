/**
 * `GET /api/hl-referral`: the prize fund of RXN's Hyperliquid referral code in JSON — the code, Hyperliquid's
 * terms the step says, and the fund's public counter (`engine/prize-fund.ts` `PublicFund`), or `fund: null` while there is
 * nothing to count (no code owner's address, a read that failed, less than a whole dollar in). With the flag off — the
 * site's 404, before anything is read.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { HL_REFERRAL_TERMS } from '../../engine/hl-referral.ts';
import type { PublicFund } from '../../engine/prize-fund.ts';

export type FundRouteDeps = Readonly<{
  /** The code the flag carries (`flag.ts` `hlReferralCodeOf`); null — off. */
  code: string | null;
  /** The fund now (`fund.ts` `fundNow`), or null. */
  fund: () => Promise<PublicFund | null>;
}>;

const headers = (cache: string) => ({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache });

export async function fundRoute(deps: FundRouteDeps): Promise<Response> {
  if (!deps.code) return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  const fund = await deps.fund().catch(() => null);
  const body = { v: 1, kind: 'rxn-hl-referral', code: deps.code, terms: HL_REFERRAL_TERMS, fund };
  return new Response(`${JSON.stringify(body)}\n`, { status: 200, headers: headers('public, max-age=60, s-maxage=300') });
}
