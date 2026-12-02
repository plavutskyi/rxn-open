/**
 * The Elysium swap's way into RXN's bridge, shut like the terminal's door (`components/trading/door.tsx`
 * `BridgeDoor`): only a build that trades and serves the bridge (`NEXT_PUBLIC_RXN_TRADING`, `NEXT_PUBLIC_RXN_BRIDGE`)
 * loads the bridge's browser half — its checked quotes and its signing of their steps (`lib/bridge/client.ts`) — and
 * then only when the swap is shown. Any other build carries none of it: the swap says «Soon».
 *
 * The types are the bridge's own, said once here so the swap never imports the bridge itself.
 */

export type { PageQuote, QuoteError, QuoteInput } from '@/lib/bridge/client';
export type { BridgeChain, Token } from '@/lib/bridge/chains';

export const loadBridge = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_BRIDGE === 'on' ? () => import('@/lib/bridge/client') : null;
