import { pushRoute } from '@/lib/push/http';

/**
 * A browser's push subscription: `POST` keeps it with what it watches — the account, the price alerts,
 * the device's zone — and answers with the price alerts push said; `DELETE` forgets it. Until push is live
 * (`lib/push/server.ts`: `RXN_PUSH=on`, the VAPID key and the store) it answers 404, as `/api/trading` does on a build
 * that does not trade.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request) {
  return pushRoute(request);
}

export async function DELETE(request: Request) {
  return pushRoute(request);
}
