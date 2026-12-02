/**
 * The version of the points rules this deployment counts the season by, by name — as the season's round reads its two
 * settings (`apps/rxn-points/src/rules.ts` `rulesChoiceOf`): `RXN_POINTS_RULES` (unset — s1.1), and under s1.2 the cap
 * `RXN_POINTS_CAP` (unset — none). The docs and the door that takes the season's files read it here: they cannot import the
 * round, whose copy lives with the admin. A test holds the two the same, name for name.
 *
 * Pure. Relative imports only.
 */

export const POINTS_RULES_VAR = 'RXN_POINTS_RULES';
export const POINTS_CAP_VAR = 'RXN_POINTS_CAP';
/** The names `RXN_POINTS_RULES` takes. */
export const POINTS_RULE_NAMES = ['s1.1', 's1.2'] as const;
/** The caps `RXN_POINTS_CAP` may name, points a UTC day. */
export const POINTS_CAP_POINTS: readonly number[] = [10_000, 20_000, 50_000, 100_000];

export type PointsCap = Readonly<{ kind: 'off' } | { kind: 'wallet' | 'cluster' | 'soft'; points: number }>;

type Env = Readonly<Record<string, string | undefined>>;

/** The cap `RXN_POINTS_CAP` names: unset, blank or `off` — none; `wallet:20000`, `cluster:50000`, `soft:10000`; else why not. */
export function pointsCapOf(env: Env): Readonly<{ ok: true; cap: PointsCap } | { ok: false; error: string }> {
  const text = env[POINTS_CAP_VAR]?.trim() ?? '';
  if (!text || text === 'off') return { ok: true, cap: { kind: 'off' } };
  const m = /^(wallet|cluster|soft):(\d+)$/.exec(text);
  const points = m ? Number(m[2]) : Number.NaN;
  if (m && POINTS_CAP_POINTS.includes(points)) return { ok: true, cap: { kind: m[1] as 'wallet' | 'cluster' | 'soft', points } };
  return { ok: false, error: `${POINTS_CAP_VAR}=${text} names no cap: off, or wallet, cluster or soft with ${POINTS_CAP_POINTS.join(', ')} (wallet:20000)` };
}

/** The version a cap gives s1.2: `s1.2-off`, `s1.2` (20,000 a wallet a day, the cap first measured), `s1.2-soft-50k`. */
export function s12Name(cap: PointsCap): string {
  if (cap.kind === 'off') return 's1.2-off';
  return cap.kind === 'wallet' && cap.points === 20_000 ? 's1.2' : `s1.2-${cap.kind}-${cap.points / 1_000}k`;
}

/**
 * The version this deployment counts by: its name, and under s1.2 its cap (null under s1.1); or why the settings name none
 * — the round then scores nothing, and no new week is taken.
 */
export function pointsRulesOf(env: Env): Readonly<{ ok: true; version: string; cap: PointsCap | null } | { ok: false; error: string }> {
  const name = env[POINTS_RULES_VAR]?.trim() ?? '';
  if (!name || name === 's1.1') return { ok: true, version: 's1.1', cap: null };
  if (name !== 's1.2') return { ok: false, error: `${POINTS_RULES_VAR}=${name} names no rules: ${POINTS_RULE_NAMES.join(', ')}` };
  const cap = pointsCapOf(env);
  return cap.ok ? { ok: true, version: s12Name(cap.cap), cap: cap.cap } : { ok: false, error: cap.error };
}
