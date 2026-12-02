import { listRoute } from '@/lib/giveaway/http';
import { giveawayOf } from '@/lib/giveaway/wire';

/** The monthly giveaway: every round, read only (lib/giveaway/http.ts). The site's 404 while it is off. */

export const dynamic = 'force-dynamic';

export async function GET() {
  return listRoute(await giveawayOf());
}
