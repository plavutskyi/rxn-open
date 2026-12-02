import { depsOf, dropRoute } from '@/lib/replay/serve';

/** `DELETE /api/replay/<id>` — a replay taken back by the browser that made it (lib/replay/serve.ts). */
export const dynamic = 'force-dynamic';

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return dropRoute(depsOf(request), request, id);
}
