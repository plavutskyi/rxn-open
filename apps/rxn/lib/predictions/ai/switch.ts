/**
 * Switch for the Prediction AI Analyst (plain-English event research & screener AI scan).
 * Off unless `RXN_PREDICT_AI` explicitly says on/true/1.
 *
 * Pure. Relative imports only.
 */

export const PREDICT_AI_FLAG = 'RXN_PREDICT_AI' as const;

type Env = Readonly<Record<string, string | undefined>>;

export function predictAiOn(env: Env): boolean {
  const v = env[PREDICT_AI_FLAG]?.trim().toLowerCase();
  return v === 'on' || v === 'true' || v === '1';
}

export function predictAiOffered(buildFlag: string | undefined, env: Env): boolean {
  return buildFlag === 'on' && predictAiOn(env);
}
