import { visitRoute, visitStoreOf } from '@/lib/visits/visits';

/** A page's view or beat, counted with no cookie and no address kept (lib/visits/visits.ts). */

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return visitRoute(visitStoreOf(), request);
}
