import { depsOf, makeRoute } from '@/lib/replay/serve';

/** `POST /api/replay` — a trade's replay made from Hyperliquid's own fills (lib/replay/serve.ts). */
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return makeRoute(depsOf(request), request);
}
