import { publishedStore } from '@/lib/points/blob';
import { githubKeys, publishRoute } from '@/lib/points/publish';
import { pointsRulesOf } from '@/lib/points/rules-switch';
import { noteRun, runNoteOf, runPrefix, runRedisOf } from '@/lib/points/runs';

/**
 * The season's files from the scheduled job that makes them (lib/points/publish.ts): GitHub's token, no secret.
 * What the run was told is written down for the admin (lib/points/runs.ts) — only once its token was checked.
 * A new week is taken only under the points rules this deployment counts by (lib/points/rules-switch.ts).
 */

export const dynamic = 'force-dynamic';

const keys = githubKeys();

export async function POST(request: Request) {
  const now = Date.now();
  const rules = pointsRulesOf(process.env);
  const response = await publishRoute({ store: publishedStore(), keys, now, rules: rules.ok ? rules.version : null }, request);
  const note = runNoteOf(response.status, await response.clone().json().catch(() => null), now);
  const redis = note ? runRedisOf(process.env) : null;
  if (note && redis) await noteRun(redis, runPrefix(process.env), 'points', note).catch(() => undefined);
  return response;
}
