import { embedDeps } from '@/lib/embed/deps';
import { serveBadge } from '@/lib/embed/serve';

// A partner's picture badge for the places that allow no frame: an SVG that runs nothing (lib/embed/serve.ts).
export const dynamic = 'force-dynamic';

/** rxn.gg/embed/badge.svg: «Trade on RXN». */
export function GET(request: Request) {
  return serveBadge(request, null, embedDeps());
}
