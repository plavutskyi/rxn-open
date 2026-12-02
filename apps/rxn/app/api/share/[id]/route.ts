import { depsOf, dropRoute } from '@/lib/share/serve';

/** A card's link taken back by the browser that made it (lib/share/serve.ts). */

export const dynamic = 'force-dynamic';

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return dropRoute(depsOf(request), request, id);
}
