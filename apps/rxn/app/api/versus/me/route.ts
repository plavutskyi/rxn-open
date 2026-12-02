import { depsOf } from '@/lib/versus/http';
import { meRoute } from '@/lib/versus/serve';

/** `GET /api/versus/me` — an entrant's week of Versus: its fills, what it holds now, its row (lib/versus/serve.ts). */
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return meRoute(depsOf(), request);
}
