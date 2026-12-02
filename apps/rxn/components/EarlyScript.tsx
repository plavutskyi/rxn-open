import { headers } from 'next/headers';
import { earlyScript } from '@/lib/market/early';
import { themeScript } from '@/lib/theme/early';
import { HL } from '@/lib/network';
import { WINDOWED_FROM } from '@/lib/window/geometry';

/**
 * A trading page's first script (`lib/market/early.ts`): asks for the first screen and opens the sockets while the page's
 * code is still on its way. It runs under the request's nonce (`middleware.ts`), read from the policy the request
 * carries; a page with no nonce to give it runs none, and reads as before.
 */
export async function EarlyScript({ page, sockets = 2 }: { page: 'trade' | 'spot' | 'desk'; sockets?: number }) {
  const policy = (await headers()).get('content-security-policy') ?? '';
  const nonce = /'nonce-([A-Za-z0-9+/=]+)'/.exec(policy)?.[1];
  if (!nonce) return null;
  // The terminal's theme comes with the first frame (`lib/theme/early.ts`). A browser hides a script's nonce from the page
  // once it has run, so the attribute read back while the page wakes is empty by design: React is told not to mind.
  const html = earlyScript({ page, socket: HL.ws, sockets, wide: WINDOWED_FROM }) + (page === 'trade' ? themeScript() : '');
  return <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: html }} />;
}
