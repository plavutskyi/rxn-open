/**
 * The live eval's settings (`scripts/ai-eval.mjs`): the real model with RXN's own key, on this machine — never Vercel,
 * so `RXN_AI_LOCAL=1` (otherwise a «production» build off Vercel is shut and every ask answers 503). The credits store is
 * the eval's own memory; the day caps are lifted for the run.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { aiSettings, type AiSettings } from '../config.ts';

export function evalSettings(env: Readonly<{ secret: string; apiKey: string; deepModel?: string; quickModel?: string }>): AiSettings {
  return {
    ...aiSettings({ RXN_AI: 'on', RXN_AI_LOCAL: '1', RXN_AI_PERCENT: '100', RXN_AI_SECRET: env.secret, ANTHROPIC_API_KEY: env.apiKey, RXN_AI_DEEP_MODEL: env.deepModel, RXN_AI_QUICK_MODEL: env.quickModel }),
    memory: true,
    dayUsd: 1_000,
    guestDayUsd: 1_000,
  };
}
