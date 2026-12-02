import { embedDeps } from '@/lib/embed/deps';
import { serveScreener } from '@/lib/embed/serve';

// A partner's widget, written whole by the server with a policy of its own (lib/embed/serve.ts).
export const dynamic = 'force-dynamic';

/** rxn.gg/embed/screener/<class>: `crypto`, `stocks`… — the class's busiest markets now. */
export async function GET(request: Request, { params }: { params: Promise<{ class: string }> }) {
  return serveScreener(request, (await params).class, embedDeps());
}
