// Written by scripts/locales.mjs from app/replay/[id]/route.ts: edit that page, then run `node scripts/locales.mjs`.
import { depsOf, pageRoute } from '@/lib/replay/serve';

// rxn.gg/replay/<id> — a trade's replay, written whole by the server with its own policy (lib/replay/page.ts),
// as a card's link is: the `og:` and `twitter:` tags name the replay's own card, so X and Telegram show it with the post.
// While NEXT_PUBLIC_RXN_REPLAY is not `on`, the page of a replay that is not there.
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return pageRoute(depsOf(request), id, 'pt');
}
