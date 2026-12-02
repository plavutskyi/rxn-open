import { embedDeps } from '@/lib/embed/deps';
import { serveButton } from '@/lib/embed/serve';

// A partner's widgets are written whole by the server with a policy of their own (lib/embed/serve.ts): any site
// may frame them, they run nothing. Drawn on request, kept by the CDN.
export const dynamic = 'force-dynamic';

/** rxn.gg/embed/button: «Trade on RXN», or a market's ticket (`?market=BTC&side=long`). */
export function GET(request: Request) {
  return serveButton(request, embedDeps());
}
