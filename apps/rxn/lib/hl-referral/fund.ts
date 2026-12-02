/**
 * The prize fund as the server reads it: Hyperliquid's public `referral` answer for the code owner's address,
 * less the payouts written in `payouts.ts`, made public by the engine's rule (`engine/prize-fund.ts` `publicFundOf`) —
 * nothing until a whole dollar is in. The answer counts only when the code Hyperliquid names for that address is the
 * deployment's own (`RXN_HL_REFERRAL_CODE`): an address that owns another code — a typo in `RXN_HL_REFERRER`, a code made
 * anew — would show someone else's income as RXN's, so it shows nothing. One read a `FUND_KEEP_MS` per server, whoever
 * asks; a read that fails is not kept and shows nothing (never a zero), and the next ask reads again.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { fundOf, incomeOf, publicFundOf, type FundPayout, type PublicFund } from '../../engine/prize-fund.ts';
import { fixtureFetchOf } from './fixtures.ts';
import { hlReferralCodeOf, hlReferralModeOf, hlReferrerOf } from './flag.ts';
import { FUND_PAYOUTS } from './payouts.ts';

/** How long one read serves every page and the JSON. */
export const FUND_KEEP_MS = 5 * 60_000;

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export type FundReaders = Readonly<{
  /** The code owner's address (`flag.ts` `hlReferrerOf`); null — the fund is not counted here. */
  referrer: string | null;
  /** The deployment's code (`flag.ts` `hlReferralCodeOf`): the only code whose income is the fund's. */
  code: string | null;
  /** Hyperliquid's `/info` on the build's network. */
  infoUrl: string;
  fetch?: Fetch;
  payouts?: readonly FundPayout[];
  now?: number;
}>;

/** One read of the fund now: the public counter, or null — nothing to show, or not read. */
export async function readFund(readers: FundReaders): Promise<PublicFund | null> {
  if (!readers.referrer || !readers.code) return null;
  const now = readers.now ?? Date.now();
  const response = await (readers.fetch ?? fetch)(readers.infoUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'referral', user: readers.referrer }),
    signal: AbortSignal.timeout(8_000),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`hyperliquid info ${response.status}`);
  const income = incomeOf(await response.json());
  if (!income) throw new Error('hyperliquid referral: not an answer');
  // No code yet is an empty fund (`publicFundOf` shows nothing); another code is not the fund at all.
  if (income.code !== null && income.code !== readers.code) throw new Error('hyperliquid referral: the address owns another code');
  return publicFundOf(fundOf(income, readers.payouts ?? FUND_PAYOUTS, now));
}

type Held = { key: string; at: number; fund: Promise<PublicFund | null> };
let held: Held | null = null;

/** The fund, read once a `FUND_KEEP_MS` per server; a failed read shows nothing and is not kept. */
export function fundNow(readers: FundReaders): Promise<PublicFund | null> {
  const now = readers.now ?? Date.now();
  const key = `${readers.referrer ?? ''}|${readers.code ?? ''}|${readers.infoUrl}`;
  if (held && held.key === key && now - held.at >= 0 && now - held.at < FUND_KEEP_MS) return held.fund;
  const fund = readFund({ ...readers, now }).catch(() => {
    if (held?.fund === fund) held = null;
    return null;
  });
  held = { key, at: now, fund };
  return fund;
}

/** The fund's readers on this server: the code and its owner of the flag, Hyperliquid's `/info` — or, in `fixtures`, the recorded answer. */
export function fundReadersOf(env: Readonly<Record<string, string | undefined>>, infoUrl: string): FundReaders {
  const code = hlReferralCodeOf(env);
  return { referrer: hlReferrerOf(env), code, infoUrl, ...(hlReferralModeOf(env) === 'fixtures' && code ? { fetch: fixtureFetchOf(code) } : {}) };
}

/** Forget the kept read — for tests. */
export function forgetFund(): void {
  held = null;
}
