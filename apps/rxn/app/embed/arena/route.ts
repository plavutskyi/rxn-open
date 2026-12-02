import { embedDeps } from '@/lib/embed/deps';
import { serveArena } from '@/lib/embed/serve';

// A partner's widget, written whole by the server with a policy of its own (lib/embed/serve.ts).
export const dynamic = 'force-dynamic';

/** rxn.gg/embed/arena: the season's leaders — only where the build has the arena (`RXN_ARENA`). */
export function GET(request: Request) {
  return serveArena(request, embedDeps());
}
