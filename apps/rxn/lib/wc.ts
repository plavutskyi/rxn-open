/**
 * WalletConnect: how a wallet on a phone — or anywhere without an extension — reaches RXN. The page and the
 * wallet talk through WalletConnect's relay, end to end encrypted; the relay sees neither the account nor what is signed.
 *
 * The project's id is WalletConnect Cloud's public name for rxn.gg, set by the operator as `NEXT_PUBLIC_WC_PROJECT_ID`. A
 * build without one offers no WalletConnect at all — no option shown, no address in the page's policy — and nothing
 * else changes: the wallets of the browser connect as before.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { TRADING } from './network.ts';

/**
 * WalletConnect's Verify: the page's client asks it, in a hidden frame, to vouch for the page's address, so the wallet
 * shows «rxn.gg» as verified rather than unknown — without the frame the client waits five seconds for it on every
 * pairing — and reads from it what vouches for the wallet's answers.
 */
export const WC_VERIFY = 'https://verify.walletconnect.org';

/** WalletConnect's relay, its RPC for what a wallet on a phone does not read for the page (a balance, a receipt), and Verify. */
export const WC_ORIGINS: readonly string[] = ['wss://relay.walletconnect.org', 'https://rpc.walletconnect.org', WC_VERIFY];

/** A project id as WalletConnect Cloud writes it — 32 hex characters — or null for anything else. */
export function projectIdOf(value: string | undefined): string | null {
  const id = value?.trim().toLowerCase() ?? '';
  return /^[0-9a-f]{32}$/.test(id) ? id : null;
}

/** The build's project id, or null: WalletConnect is then not offered. */
export const WC_PROJECT_ID: string | null = projectIdOf(process.env.NEXT_PUBLIC_WC_PROJECT_ID);

/** Whether the build offers WalletConnect: a build that trades, with the operator's project id. */
export const WALLET_CONNECT: boolean = TRADING && WC_PROJECT_ID !== null;
