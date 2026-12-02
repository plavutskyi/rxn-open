/**
 * Hyperliquid's referral code on RXN, its own flag `RXN_HL_REFERRAL`, off by default:
 *
 * - `on` with a code in `RXN_HL_REFERRAL_CODE` — the first entry asks the person's own wallet to set the code
 *   (`components/trading/HlReferral.tsx`), in a build that carries the trading code; and, with the code owner's address in
 *   `RXN_HL_REFERRER`, rxn.gg/rewards/hub counts the prize fund the code brings in (`/api/hl-referral` the same in JSON) —
 *   only once a whole dollar is in.
 * - `fixtures` — a made-up code (`RXN_HL_REFERRAL_CODE`, or `RXNDEMO`) and a recorded answer of a made-up code owner in
 *   memory (`fixtures.ts`), for a machine of one's own: never on a deployment, where it reads as off.
 * - anything else — unset, a typo, a code Hyperliquid could not hold — and there is no step, no counter, and the JSON is
 *   the site's 404.
 *
 * The code is made on Hyperliquid by the code owner's wallet once it has traded $10,000 itself; nothing here makes one.
 * RXN's own fee does not change with it.
 *
 * The build reads this module (`lib/network.ts`), so it imports nothing: the code's rule is the engine's
 * (`engine/hl-referral.ts` `REFERRAL_CODE`), said here again, and a test holds the two equal.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** A code as Hyperliquid writes them: letters and digits, at most twenty — the engine's `REFERRAL_CODE`. */
export const CODE = /^[A-Za-z0-9]{1,20}$/;

type Env = Readonly<Record<string, string | undefined>>;

export const HL_REFERRAL_FLAG = 'RXN_HL_REFERRAL';
export const HL_REFERRAL_CODE_VAR = 'RXN_HL_REFERRAL_CODE';
export const HL_REFERRER_VAR = 'RXN_HL_REFERRER';

/** The made-up code and code owner of `fixtures`. */
export const FIXTURE_CODE = 'RXNDEMO';
export const FIXTURE_REFERRER = '0x4444444444444444444444444444444444444444';

export type HlReferralMode = 'on' | 'fixtures' | 'off';

/** Any deployment — production or a preview — where made-up figures must never show. */
const deployed = (env: Env): boolean => env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview';

export function hlReferralModeOf(env: Env = process.env): HlReferralMode {
  const word = env[HL_REFERRAL_FLAG]?.trim().toLowerCase() ?? '';
  if (word === 'on') return 'on';
  if (word === 'fixtures' && !deployed(env)) return 'fixtures';
  return 'off';
}

/** The code the step asks with, or null — the flag is off, or there is no code that could be one. */
export function hlReferralCodeOf(env: Env = process.env): string | null {
  const mode = hlReferralModeOf(env);
  if (mode === 'off') return null;
  const code = env[HL_REFERRAL_CODE_VAR]?.trim() || (mode === 'fixtures' ? FIXTURE_CODE : '');
  return CODE.test(code) ? code : null;
}

/** The code owner's address the fund is read for, or null — no code, or no address. */
export function hlReferrerOf(env: Env = process.env): string | null {
  if (hlReferralCodeOf(env) === null) return null;
  if (hlReferralModeOf(env) === 'fixtures') return FIXTURE_REFERRER;
  const address = env[HL_REFERRER_VAR]?.trim().toLowerCase() ?? '';
  return /^0x[0-9a-f]{40}$/.test(address) ? address : null;
}
