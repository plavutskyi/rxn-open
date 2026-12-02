/**
 * The EVM wallets in this browser that can sign for Hyperliquid — found the way wallets ask to be found (EIP-6963):
 * the page asks, each wallet answers with its name, its icon and its provider. Rabby, MetaMask and the rest answer this
 * way; a wallet that only puts itself on `window.ethereum` is taken as one more when no wallet answered.
 *
 * No package and no script from elsewhere: the wallet's own provider (EIP-1193) is all the page talks to, so the page's
 * policy stays as tight as it is. A wallet's icon is shown only as the picture it sends (`data:image/…`) — the policy
 * loads no picture from anywhere else.
 *
 * Pure but for the window it is given: tested with a made-up one.
 */

import type { SolanaWallet } from '../deposit/solana-wallet.ts';

export type Eip1193 = Readonly<{
  request(args: Readonly<{ method: string; params?: readonly unknown[] }>): Promise<unknown>;
  on?(event: string, listener: (...args: never[]) => void): void;
  removeListener?(event: string, listener: (...args: never[]) => void): void;
}>;

/** `note` — one quiet line under the name, where a row needs it (which wallets a phone's row opens). */
export type WalletInfo = Readonly<{ id: string; name: string; icon: string | null; note?: string }>;

export type FoundWallet = Readonly<{
  info: WalletInfo;
  provider: Eip1193;
  /**
   * An account opened with a Solana wallet: the Solana wallet and address behind it while connected — the
   * deposit window pays from it in one signature. Absent for every EVM wallet.
   */
  solana?: () => Readonly<{ wallet: SolanaWallet; address: string }> | null;
}>;

/** The window as discovery needs it; in tests, a made-up one. */
export type WalletWindow = Pick<Window, 'addEventListener' | 'removeEventListener' | 'dispatchEvent'> & { ethereum?: unknown };

/** The id the page keeps for a wallet found only on `window.ethereum`. */
export const INJECTED_ID = 'injected';

const isProvider = (value: unknown): value is Eip1193 => !!value && typeof (value as { request?: unknown }).request === 'function';

/** A wallet's name as the page shows it: its own words, short, no markup. */
function nameOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.replace(/[<>]/g, '').trim().slice(0, 32);
  return name || null;
}

/** Only a picture the wallet sends itself: the page loads none from elsewhere. */
function iconOf(value: unknown): string | null {
  return typeof value === 'string' && /^data:image\/(?:svg\+xml|png|webp|jpeg|gif)[;,]/i.test(value) && value.length < 200_000 ? value : null;
}

/** One wallet's answer (`eip6963:announceProvider`), or null when it is not one. */
export function announced(detail: unknown): FoundWallet | null {
  const d = detail as { info?: { rdns?: unknown; uuid?: unknown; name?: unknown; icon?: unknown }; provider?: unknown } | null;
  const id = typeof d?.info?.rdns === 'string' && d.info.rdns ? d.info.rdns : typeof d?.info?.uuid === 'string' ? d.info.uuid : null;
  const name = nameOf(d?.info?.name);
  if (!d || !id || !name || !isProvider(d.provider)) return null;
  return { info: { id, name, icon: iconOf(d.info?.icon) }, provider: d.provider };
}

/** A wallet that only sits on `window.ethereum`, named by what it says it is. */
export function injected(ethereum: unknown): FoundWallet | null {
  if (!isProvider(ethereum)) return null;
  const flags = ethereum as { isRabby?: unknown; isMetaMask?: unknown };
  const name = flags.isRabby === true ? 'Rabby' : flags.isMetaMask === true ? 'MetaMask' : 'Browser wallet';
  return { info: { id: INJECTED_ID, name, icon: null }, provider: ethereum };
}

/**
 * Listen for the wallets of this browser: every answer now and later (a wallet that loads after the page), one per
 * wallet. `onChange` gets the whole list each time; `window.ethereum` stands in only while no wallet has answered.
 * Returns the way to stop listening.
 */
export function discoverWallets(win: WalletWindow, onChange: (wallets: readonly FoundWallet[]) => void): () => void {
  const found = new Map<string, FoundWallet>();
  const publish = () => {
    const list = [...found.values()];
    const fallback = list.length ? null : injected(win.ethereum);
    onChange(fallback ? [fallback] : list);
  };
  const listener = (event: Event) => {
    const wallet = announced((event as CustomEvent).detail);
    if (!wallet || found.has(wallet.info.id)) return;
    found.set(wallet.info.id, wallet);
    publish();
  };
  win.addEventListener('eip6963:announceProvider', listener);
  win.dispatchEvent(new Event('eip6963:requestProvider'));
  publish();
  return () => win.removeEventListener('eip6963:announceProvider', listener);
}

/** A short form of an address for the header: `0xAbCd…1234`. */
export function shortAddress(address: string): string {
  return address.length > 12 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address;
}
