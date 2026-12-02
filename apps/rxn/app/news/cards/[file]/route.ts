import { depsOf, serveCard } from '@/lib/news/serve';

// The picture of an article: a card of apps/rxn-cards from the news store (lib/news/cards.ts), only for an article a
// reader may see. Drawn on request, kept by the CDN and the browser: a card never changes under its id.
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  return serveCard((await params).file, depsOf());
}
