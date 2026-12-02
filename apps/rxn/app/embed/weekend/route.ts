import { embedDeps } from '@/lib/embed/deps';
import { serveWeekend } from '@/lib/embed/serve';

// A partner's widget, written whole by the server with a policy of its own (lib/embed/serve.ts).
export const dynamic = 'force-dynamic';

/** rxn.gg/embed/weekend: the RXN Weekend Index of HIP-3. */
export function GET(request: Request) {
  return serveWeekend(request, embedDeps());
}
