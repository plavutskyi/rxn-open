/**
 * Cashback on trades through RXN, its own switch `RXN_CASHBACK`, off by default:
 *
 * - `on` with the first day counted in `RXN_CASHBACK_FROM` (`YYYY-MM-DD`, UTC) — rxn.gg/rewards/cashback counts each
 *   trader's cashback from their own fills (`engine/cashback.ts`) and takes claims from $10 into the project's Redis; the
 *   owner pays them himself and marks them paid on rxn.gg/admin. Without the day, or without a Redis, it reads as off.
 * - `fixtures` — made-up fills of made-up traders and claims in memory (`fixtures.ts`), for a machine of one's own: never
 *   on a deployment, where it reads as off.
 * - anything else — no page (the site's 404), no menu item, no claim.
 *
 * RXN's builder is `RXN_BUILDER`, or the one the weekly report reads (`rxn-report` `BUILDER`, said here again — the build
 * reads this module through `lib/network.ts`, so it imports nothing; a test holds the two equal).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** RXN's builder on Hyperliquid mainnet, as `rxn-report`'s `BUILDER`. */
export const RXN_BUILDER_DEFAULT = '0x4480dcf81d177a4295b4ff32393ebeda35bb02e2';

type Env = Readonly<Record<string, string | undefined>>;

export const CASHBACK_FLAG = 'RXN_CASHBACK';
export const CASHBACK_FROM_VAR = 'RXN_CASHBACK_FROM';

/** The first day `fixtures` counts. */
export const FIXTURE_FROM = '2026-11-01';

export type CashbackMode = 'on' | 'fixtures' | 'off';

const deployed = (env: Env): boolean => env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview';

/** The first day counted, as the start of that UTC day in ms; null when it is not a day. */
export function fromOf(raw: string | undefined): number | null {
  const day = raw?.trim() ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const ms = Date.parse(`${day}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === day ? ms : null;
}

export function cashbackModeOf(env: Env = process.env): CashbackMode {
  const word = env[CASHBACK_FLAG]?.trim().toLowerCase() ?? '';
  if (word === 'on') return fromOf(env[CASHBACK_FROM_VAR]) !== null ? 'on' : 'off';
  if (word === 'fixtures' && !deployed(env)) return 'fixtures';
  return 'off';
}

export const cashbackOn = (env: Env = process.env): boolean => cashbackModeOf(env) !== 'off';

/** What cashback counts by here, or null — off. */
export function cashbackSetupOf(env: Env = process.env): Readonly<{ mode: Exclude<CashbackMode, 'off'>; from: number; builder: string }> | null {
  const mode = cashbackModeOf(env);
  if (mode === 'off') return null;
  const from = mode === 'fixtures' ? fromOf(env[CASHBACK_FROM_VAR]) ?? fromOf(FIXTURE_FROM)! : fromOf(env[CASHBACK_FROM_VAR])!;
  const named = env.RXN_BUILDER?.trim().toLowerCase() ?? '';
  return { mode, from, builder: /^0x[0-9a-f]{40}$/.test(named) ? named : RXN_BUILDER_DEFAULT };
}
