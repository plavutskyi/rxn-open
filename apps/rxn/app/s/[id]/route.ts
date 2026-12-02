import { depsOf, pageRoute } from '@/lib/share/serve';

// rxn.gg/s/<id> — a card's link, written whole by the server with its own policy (lib/share/serve.ts), as
// /markets and /news are: the `og:` and `twitter:` tags name the card's own picture, so X shows the card with the post.
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return pageRoute(depsOf(request), id);
}
