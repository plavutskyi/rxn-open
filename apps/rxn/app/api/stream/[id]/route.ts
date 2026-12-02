import { changeRoute, depsOf, dropRoute, statusRoute } from '@/lib/stream/serve';

/**
 * An overlay's link (lib/stream/serve.ts): `GET` — the switch, the language, the partner link, never the
 * account, kept by no cache; `PATCH` and `DELETE` — changed or turned off by the key of the browser that made it. The
 * frame itself is `frame/route.ts`.
 */
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const { id } = await params;
  return statusRoute(depsOf(request), request, id);
}

export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  return changeRoute(depsOf(request), request, id);
}

export async function DELETE(request: Request, { params }: Params) {
  const { id } = await params;
  return dropRoute(depsOf(request), request, id);
}
