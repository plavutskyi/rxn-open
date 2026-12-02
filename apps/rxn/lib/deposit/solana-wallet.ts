/**
 * The Solana wallets in this browser — found the way they ask to be found (Wallet Standard): the page says it is ready,
 * each wallet registers itself with its name, icon, chains and features. Phantom, Solflare, Backpack and the rest
 * answer this way. No package and no script from elsewhere: the wallet's own object is all the page talks to, so the
 * page's policy stays as it is; an icon is shown only as the picture the wallet sends (`data:image/…`).
 *
 * Only a wallet that connects (`standard:connect`) and signs and sends on Solana's mainnet
 * (`solana:signAndSendTransaction`) is listed: the router's transaction goes through the wallet's own node.
 *
 * Pure but for the window it is given: tested with a made-up one.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { base58Encode } from './solana-tx.ts';

export const SOLANA_MAINNET = 'solana:mainnet';

type StandardAccount = Readonly<{ address: string; chains?: readonly string[] }>;
type StandardWallet = Readonly<{
  name: string;
  icon: string;
  chains: readonly string[];
  accounts: readonly StandardAccount[];
  features: Readonly<Record<string, unknown>>;
}>;

export type SolanaWallet = Readonly<{ id: string; name: string; icon: string | null; wallet: StandardWallet }>;

/** The window as discovery needs it; in tests, a made-up one. */
export type StandardWindow = Pick<Window, 'addEventListener' | 'removeEventListener' | 'dispatchEvent'>;

const iconOf = (value: unknown): string | null => (typeof value === 'string' && /^data:image\/(?:svg\+xml|png|webp|jpeg|gif)[;,]/i.test(value) && value.length < 200_000 ? value : null);

/** A registered wallet that can connect and sign and send on Solana's mainnet, or null. */
export function solanaWalletOf(value: unknown): SolanaWallet | null {
  const w = value as Partial<StandardWallet> | null;
  if (!w || typeof w.name !== 'string' || !Array.isArray(w.chains) || !w.features || typeof w.features !== 'object') return null;
  if (!w.chains.includes(SOLANA_MAINNET)) return null;
  const connect = (w.features['standard:connect'] as { connect?: unknown } | undefined)?.connect;
  const send = (w.features['solana:signAndSendTransaction'] as { signAndSendTransaction?: unknown } | undefined)?.signAndSendTransaction;
  if (typeof connect !== 'function' || typeof send !== 'function') return null;
  const name = w.name.replace(/[<>]/g, '').trim().slice(0, 32);
  if (!name) return null;
  return { id: name.toLowerCase(), name, icon: iconOf(w.icon), wallet: w as StandardWallet };
}

/**
 * Listen for the Solana wallets of this browser: every wallet that registers now and later, one per name. `onChange`
 * gets the whole list each time. Returns the way to stop listening.
 */
export function discoverSolanaWallets(win: StandardWindow, onChange: (wallets: readonly SolanaWallet[]) => void): () => void {
  const found = new Map<string, SolanaWallet>();
  const api = Object.freeze({
    register(...wallets: unknown[]) {
      let changed = false;
      for (const raw of wallets) {
        const wallet = solanaWalletOf(raw);
        if (!wallet || found.has(wallet.id)) continue;
        found.set(wallet.id, wallet);
        changed = true;
      }
      if (changed) onChange([...found.values()]);
      return () => undefined;
    },
  });
  const listener = (event: Event) => {
    const callback = (event as CustomEvent).detail;
    if (typeof callback === 'function') {
      try {
        callback(api);
      } catch {
        /* A wallet's own fault is not the page's. */
      }
    }
  };
  win.addEventListener('wallet-standard:register-wallet', listener);
  win.dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: api }));
  onChange([...found.values()]);
  return () => win.removeEventListener('wallet-standard:register-wallet', listener);
}

/** Connect: the wallet's first account on Solana's mainnet (its address, base58). */
export async function connectSolana(w: SolanaWallet): Promise<string> {
  const feature = w.wallet.features['standard:connect'] as { connect(input?: unknown): Promise<{ accounts?: readonly StandardAccount[] }> };
  const result = await feature.connect();
  const accounts = result?.accounts ?? w.wallet.accounts;
  const account = accounts.find((a) => !a.chains || a.chains.includes(SOLANA_MAINNET)) ?? accounts[0];
  if (!account || typeof account.address !== 'string') throw Object.assign(new Error('No account'), { code: 4001 });
  return account.address;
}

/** Sign and send the unsigned transaction through the wallet; the signature it gives back, base58. */
export async function signAndSendSolana(w: SolanaWallet, address: string, transaction: Uint8Array, minContextSlot?: number): Promise<string> {
  const account = w.wallet.accounts.find((a) => a.address === address);
  if (!account) throw Object.assign(new Error('deposit step: solanaGone'), { step: 'solanaGone' });
  const feature = w.wallet.features['solana:signAndSendTransaction'] as { signAndSendTransaction(...inputs: unknown[]): Promise<readonly { signature?: Uint8Array }[]> };
  /* The slot the server read the blockhash at: the wallet's node must have seen it before it simulates and sends. */
  const options = typeof minContextSlot === 'number' && Number.isSafeInteger(minContextSlot) && minContextSlot > 0 ? { minContextSlot } : undefined;
  const [out] = await feature.signAndSendTransaction({ account, chain: SOLANA_MAINNET, transaction, ...(options ? { options } : {}) });
  if (!(out?.signature instanceof Uint8Array) || out.signature.length !== 64) throw Object.assign(new Error('deposit step: solanaNotSent'), { step: 'solanaNotSent' });
  return base58Encode(out.signature);
}
