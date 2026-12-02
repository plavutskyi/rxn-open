import { embedDeps } from '@/lib/embed/deps';
import { serveCalendar } from '@/lib/embed/serve';

// A partner's widget, written whole by the server with a policy of its own (lib/embed/serve.ts).
export const dynamic = 'force-dynamic';

/** rxn.gg/embed/calendar: HIP-3's events of the next seven days. */
export function GET(request: Request) {
  return serveCalendar(request, embedDeps());
}
