import { deskCloudDepsOf } from '@/lib/workspace/cloud-deps';
import { deskSyncGetRoute, deskSyncPutRoute } from '@/lib/workspace/cloud-serve';

/** `GET`/`PUT /api/desk/sync` — cross-device sync of signal levels, global DOM settings and saved layouts. */
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return deskSyncGetRoute(deskCloudDepsOf(request), request);
}

export async function PUT(request: Request) {
  return deskSyncPutRoute(deskCloudDepsOf(request), request);
}
