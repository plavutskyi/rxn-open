import { depsOf } from '@/lib/versus/http';
import { orderRoute } from '@/lib/versus/serve';

/** `POST /api/versus/order` — a paper order of Versus, filled at Hyperliquid's mid now (lib/versus/serve.ts). */
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return orderRoute(depsOf(), request);
}
