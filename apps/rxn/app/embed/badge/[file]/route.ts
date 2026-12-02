import { embedDeps } from '@/lib/embed/deps';
import { serveBadge } from '@/lib/embed/serve';

// A partner's picture badge for the places that allow no frame: an SVG that runs nothing (lib/embed/serve.ts).
export const dynamic = 'force-dynamic';

/** rxn.gg/embed/badge/<market>.svg: the market's ticker, price and day beside «Trade on RXN». */
export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  return serveBadge(request, (await params).file, embedDeps());
}
