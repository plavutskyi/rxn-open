import { parsePortfolio } from '@/engine/competition';
import { infoFetch } from '@/engine/info';
import { isLocale } from '@/i18n/config';
import { getFormat, getT } from '@/i18n/server';
import { budgeted, JOIN_WEIGHT_PER_MINUTE, RESERVE, SPENT } from '@/lib/competitions/read';
import { fixtureWindows } from '@/lib/cup/fixtures';
import { cupRoute, cupStatus, type ReadWindows } from '@/lib/cup/http';
import { placeView } from '@/lib/cup/view';
import { openCup } from '@/lib/cup/wire';
import { checksum, recoverSigner } from '@/lib/partners/recover';

/**
 * The Community Cup: the bar's cup button (GET), a person's place and a winner's claim signed by the
 * wallet (POST) — lib/cup/http.ts. A team's join is /api/competitions, with the cup's own door.
 */

export const dynamic = 'force-dynamic';

export async function GET() {
  return cupStatus({ open: () => openCup(), now: Date.now() });
}

export async function POST(request: Request) {
  const now = Date.now();
  const windows: ReadWindows = async (address) => {
    const cup = await openCup();
    if (!cup) return null;
    if (cup.fixtures) return fixtureWindows(address, now);
    const pay = budgeted(infoFetch(fetch, 8_000), cup.competitions, Date.now, JOIN_WEIGHT_PER_MINUTE, 'join');
    const answer = await pay({ type: 'portfolio', user: address }, RESERVE.portfolio, false);
    if (answer === SPENT) return 'spent';
    if (!Array.isArray(answer)) throw new Error('portfolio');
    return parsePortfolio(answer);
  };
  return cupRoute(
    {
      open: () => openCup(),
      windows,
      say: (place, world, locale) => {
        const l = isLocale(locale) ? locale : 'en';
        return placeView(place, world, { t: getT(l, 'cup'), f: getFormat(l) });
      },
      recover: recoverSigner,
      checksum,
      now,
      onVercel: Boolean(process.env.VERCEL),
    },
    request,
  );
}
