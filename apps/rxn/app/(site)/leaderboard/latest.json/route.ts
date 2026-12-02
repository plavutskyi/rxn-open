import { publishedStore } from '@/lib/points/blob';
import { fileRoute } from '@/lib/points/publish';
import { SEASON_OPEN } from '@/lib/points/view';

/** rxn.gg/leaderboard reads the week's tables here (lib/leaderboard/view.ts `BOARDS_URL`), from the store (lib/points/blob.ts). */

export const dynamic = 'force-dynamic';

// Before the season opens (`RXN_SEASON_START`) the site shows no table of it: the address answers as with
// nothing published (204). The daily run and what it publishes are untouched (`app/api/points/publish/route.ts`).

export async function GET() {
  return fileRoute(SEASON_OPEN ? publishedStore() : null, 'leaderboard');
}
