import { NextResponse } from 'next/server';
import { closedPlace } from '@/lib/legal/closed';

/**
 * `GET /api/region` → `{ closed: true | false | null }`: whether this visitor is where RXN is not offered
 * (`lib/legal/closed.ts`, the [Restricted Jurisdictions](/restricted)), by the place Vercel's edge gives the request;
 * null off Vercel or when the edge could not place it.
 *
 * Asked by the deposit window only after Unit gave no address: Unit refuses deposit addresses in the US and
 * other places with a page of its own the browser may not read, so the window could only say «Unit did not answer».
 * Now it says the true reason. Nothing is kept: no address, no place.
 *
 * Off Vercel there is no place to read, unless a local stand names one for its eyes (`RXN_STAND_PLACE=US`): never read
 * on Vercel, so no deployment can be told where its visitors are.
 */

export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  const onVercel = process.env.VERCEL === '1';
  const closed = onVercel ? closedPlace(request.headers.get('x-vercel-ip-country'), request.headers.get('x-vercel-ip-country-region')) : closedPlace(process.env.RXN_STAND_PLACE, null);
  return NextResponse.json({ closed }, { headers: { 'cache-control': 'no-store, private', 'x-robots-tag': 'noindex' } });
}
