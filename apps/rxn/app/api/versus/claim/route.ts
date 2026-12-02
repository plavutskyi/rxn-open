import { depsOf } from '@/lib/versus/http';
import { claimRoute } from '@/lib/versus/serve';

/** `POST /api/versus/claim` — a week's prize claimed by the wallet its entrant joined with (lib/versus/serve.ts). */
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return claimRoute(depsOf(), request);
}
