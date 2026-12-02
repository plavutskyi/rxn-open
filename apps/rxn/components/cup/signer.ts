'use client';

import { create } from 'zustand';
import type { Signer } from '@/lib/partners/client';

/**
 * The wallet the terminal's own window connected on a cup page: its address and what signs for it — a wallet of
 * this browser or one paired over WalletConnect on a phone. Filled by `WalletBridge` in a build that trades; empty
 * elsewhere, where the page signs with a wallet of the browser it found itself.
 */
export const useTerminalSigner = create<Readonly<{ address: string | null; provider: Signer | null }>>(() => ({ address: null, provider: null }));
