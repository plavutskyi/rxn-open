import { roundRoute } from '@/lib/giveaway/http';
import { giveawayOf } from '@/lib/giveaway/wire';

/** One month's giveaway with its protocol, read only (lib/giveaway/http.ts). The site's 404 while it is off. */

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ month: string }> }) {
  return roundRoute(await giveawayOf(), (await params).month);
}
