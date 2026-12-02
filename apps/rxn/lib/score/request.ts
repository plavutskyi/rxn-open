import { headers } from 'next/headers';
import { SITE } from '../site.ts';
import { codeOnXOffered } from './share.ts';

/**
 * What a score's page needs of the request: the site its share links name — rxn.gg on Production, the
 * preview's own address elsewhere — and whether the share window may offer a code on X, by the place Vercel's edge gives
 * the request (`share.ts` `codeOnXOffered`). Off Vercel the place is not known — no code on X is offered — unless a
 * local stand names one for its eyes (`RXN_STAND_PLACE=US`, as `/api/region` reads it): never read on Vercel. Nothing is kept.
 * Server only.
 */
export async function requestFacts(env: Readonly<Record<string, string | undefined>> = process.env): Promise<Readonly<{ site: string; codeOnX: boolean }>> {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host');
  const proto = h.get('x-forwarded-proto') ?? (host?.startsWith('localhost') || host?.startsWith('127.') ? 'http' : 'https');
  const site = env.VERCEL_ENV === 'production' || !host ? SITE : `${proto}://${host}`;
  return { site, codeOnX: codeOnXOffered(env.VERCEL === '1' ? h.get('x-vercel-ip-country') : env.RXN_STAND_PLACE) };
}
