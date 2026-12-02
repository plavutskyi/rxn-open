import { depsOf } from '@/lib/versus/http';
import { joinRoute } from '@/lib/versus/serve';

/** `POST /api/versus/join` — this week of Versus joined, with a wallet's signature or without (lib/versus/serve.ts). */
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return joinRoute(depsOf(), request);
}
