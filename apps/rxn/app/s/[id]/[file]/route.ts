import { depsOf, imageRoute } from '@/lib/share/serve';

/** rxn.gg/s/<id>/card.png — the card's picture, from the store (lib/share/serve.ts); any other name is no file. */

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ id: string; file: string }> }) {
  const { id, file } = await params;
  return imageRoute(depsOf(request), id, file);
}
