import { after } from 'next/server';
import { linkRoute } from '@/lib/partners/http';
import { partnerStoreOf } from '@/lib/partners/store';
import { checksum, recoverSigner } from '@/lib/partners/recover';
import { SITE } from '@/lib/site';
import { refStore } from '@/lib/ref-tally';

/**
 * rxn.gg/r/<code> — a partner's link: one click counted for a code the programme knows, then on to the site
 * with the code and the visit's tag (lib/partners/code.ts). Never an error page: a word that is no code opens the site.
 * The click is counted after the answer (`after`): the person waits for one read of the store — is the code live — not
 * for the count. A HEAD or a robot's fetch is no click: with the count of places on (`lib/ref-tally.ts`) it is counted as
 * left out, so the overview says how many.
 */

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const tally = refStore();
  return linkRoute(
    { store: partnerStoreOf(), recover: recoverSigner, checksum, site: SITE, now: Date.now(), onVercel: Boolean(process.env.VERCEL), later: (work) => after(work), ...(tally ? { skipped: (day: string) => tally.skip(day, 'click') } : {}) },
    request,
    code,
  );
}
