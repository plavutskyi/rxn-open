import { elysiumHubOn } from '@/lib/elysium/switch';
import { HUB_PER_MINUTE, serveHub } from '@/lib/reads/elysium/hub-serve';
import { elysiumShareOf, elysiumSitePart } from '@/lib/v1/elysium';
import { v1Deps } from '@/lib/v1/server';

/**
 * rxn.gg/elysium's reads: `GET /api/elysium?read=radar|board|balance|sell` — `lib/reads/elysium/hub-serve.ts`
 * answers, on the REST's own Elysium sources, window and callers' keys: the same budgets and kept answers the agents'
 * reads spend, the section's own half of each budget apart (`elysiumSitePart`). Off unless the deployment says `RXN_ELYSIUM_HUB` (`lib/elysium/switch.ts`): then a 404, before anything
 * is built or read.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 30;

const MINUTE = 60_000;

const answer = async (request: Request) => {
  const on = elysiumHubOn(process.env);
  if (!on) return serveHub(request, { on, elysium: null, callerOf: () => '', limit: async () => ({ ok: true, waitMs: 0 }), shareOf: () => ({ take: async () => ({ ok: true, waitMs: 0 }), give: async () => undefined }) });
  const v1 = v1Deps();
  return serveHub(request, {
    on,
    elysium: v1.elysium ?? null,
    callerOf: (r) => v1.callerOf(r),
    limit: (caller) => v1.window.take(`elysium-hub:${caller}`, 1, HUB_PER_MINUTE, MINUTE, v1.now()),
    shareOf: (caller) => elysiumShareOf(v1.window, caller, v1.now),
    sitePart: elysiumSitePart(v1.window, v1.now),
  });
};

export const GET = answer;
export const HEAD = answer;
