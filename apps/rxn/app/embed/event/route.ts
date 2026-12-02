import { eventDeps } from '@/lib/predict-embed/deps';
import { serveEventWidget } from '@/lib/predict-embed/serve';

// A prediction event's widget, written whole by the server with a policy of its own (lib/predict-embed/serve.ts).
export const dynamic = 'force-dynamic';

/** rxn.gg/embed/event?id=<event>: the event's chance, a week of it and «Trade on RXN», for a frame on another site. */
export async function GET(request: Request) {
  return serveEventWidget(request, eventDeps());
}
