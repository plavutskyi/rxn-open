'use client';

import { useEffect } from 'react';
import { useWallet } from '@/lib/wallet/store';
import { useTerminalSigner } from '../cup/signer';

/**
 * Hands the terminal's connected wallet to the Community Cup's cards (`components/cup/signer.ts`), so a wallet paired in
 * the terminal's own window — WalletConnect on a phone among them — signs a join or a claim on the cup's pages. Reached
 * only through the door, in a build that trades.
 */
export default function CupSigner() {
  const address = useWallet((st) => st.address);
  const wallet = useWallet((st) => st.wallet);
  useEffect(() => {
    useTerminalSigner.setState({ address: address?.toLowerCase() ?? null, provider: address && wallet ? wallet.provider : null });
  }, [address, wallet]);
  return null;
}
