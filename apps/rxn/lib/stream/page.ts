import { cache } from 'react';
import { headers } from 'next/headers';
import { depsOf, overlayOf, type OverlayOf } from './serve';

/**
 * The overlay's facts for its page and its root, read once a request: the switch, the language and the
 * partner link — never the account, which only the server's reads name (`live.ts`) — or null, and the page is the 404.
 * A store that does not answer is a 404 too: OBS shows nothing and the next load reads again. The site the partner link
 * names is the request's own off production, as the API's answers name it.
 */
export const overlayFor = cache(async (id: string): Promise<OverlayOf | null> => {
  const head = await headers();
  const host = head.get('x-forwarded-host') ?? head.get('host') ?? 'rxn.gg';
  const proto = head.get('x-forwarded-proto') ?? (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https');
  try {
    return await overlayOf(depsOf(new Request(`${proto}://${host}/stream/${encodeURIComponent(id)}`)), id);
  } catch (error) {
    console.error('[stream] page', error instanceof Error ? error.message : 'unknown');
    return null;
  }
});
