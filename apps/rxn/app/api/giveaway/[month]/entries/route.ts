import { entriesRoute } from '@/lib/giveaway/http';
import { giveawayOf } from '@/lib/giveaway/wire';

/** The list a month's draw read, as text, once drawn (lib/giveaway/http.ts). The site's 404 before, or while off. */

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ month: string }> }) {
  return entriesRoute(await giveawayOf(), (await params).month);
}
