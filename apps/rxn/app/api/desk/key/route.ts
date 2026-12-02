import { deskCloudDepsOf } from '@/lib/workspace/cloud-deps';
import { deskKeyRoute } from '@/lib/workspace/cloud-serve';

/** `POST /api/desk/key` — opens a device key for cross-device RXN Scalp Desk Cloud Sync via wallet signature. */
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return deskKeyRoute(deskCloudDepsOf(request), request);
}
