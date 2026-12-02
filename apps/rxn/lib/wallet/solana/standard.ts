/**
 * The Solana wallets that can open an RXN account: every wallet of this browser that registers itself the way
 * Solana wallets do (Wallet Standard) — on Android the phone's own wallet apps through Mobile Wallet Adapter (`mwa.ts`:
 * the Seeker's wallet, Phantom, Solflare, Backpack), at a desk the extensions — and can connect (`standard:connect`)
 * and sign a text (`solana:signMessage`). The text is the account's key
 * (`engine/solana-account.ts`); nothing here holds a key.
 *
 * No package: the wallet's own object is all the page talks to. A wallet's icon is shown only as the picture it sends.
 * Pure but for the window it is given: tested with a made-up one (`solana.test.mjs`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const SOLANA_MAINNET = 'solana:mainnet';

export type StandardAccount = Readonly<{ address: string; publicKey?: Uint8Array; chains?: readonly string[]; features?: readonly string[] }>;
export type StandardWallet = Readonly<{
  name: string;
  icon: string;
  chains: readonly string[];
  accounts: readonly StandardAccount[];
  features: Readonly<Record<string, unknown>>;
}>;

/** A wallet that can open an account: its name and icon as shown, and the wallet itself — its features are read at each use, they come and go. */
export type Signer = Readonly<{ id: string; name: string; icon: string | null; wallet: StandardWallet }>;

/** The window as discovery needs it; in tests, a made-up one. */
export type StandardWindow = Pick<Window, 'addEventListener' | 'removeEventListener' | 'dispatchEvent'>;

const iconOf = (value: unknown): string | null => (typeof value === 'string' && /^data:image\/(?:svg\+xml|png|webp|jpeg|gif)[;,]/i.test(value) && value.length < 200_000 ? value : null);
const featureFn = (w: StandardWallet, feature: string, fn: string): unknown => (w.features[feature] as Record<string, unknown> | undefined)?.[fn];

/** A registered wallet that can connect and sign a text on Solana, or null. */
export function signerOf(value: unknown): Signer | null {
  const w = value as Partial<StandardWallet> | null;
  if (!w || typeof w.name !== 'string' || !Array.isArray(w.chains) || !w.features || typeof w.features !== 'object') return null;
  if (!w.chains.some((chain) => typeof chain === 'string' && chain.startsWith('solana:'))) return null;
  if (typeof featureFn(w as StandardWallet, 'standard:connect', 'connect') !== 'function') return null;
  if (typeof featureFn(w as StandardWallet, 'solana:signMessage', 'signMessage') !== 'function') return null;
  const name = w.name.replace(/[<>]/g, '').trim().slice(0, 32);
  if (!name) return null;
  return { id: name.toLowerCase(), name, icon: iconOf(w.icon), wallet: w as StandardWallet };
}

/**
 * Listen for the Solana wallets of this browser: every wallet that registers now and later, one per name. `onChange`
 * gets the whole list each time. Returns the way to stop listening.
 */
export function discoverSigners(win: StandardWindow, onChange: (signers: readonly Signer[]) => void): () => void {
  const found = new Map<string, Signer>();
  const api = Object.freeze({
    register(...wallets: unknown[]) {
      let changed = false;
      for (const raw of wallets) {
        const signer = signerOf(raw);
        if (!signer || found.has(signer.id)) continue;
        found.set(signer.id, signer);
        changed = true;
      }
      if (changed) onChange([...found.values()]);
      return () => undefined;
    },
  });
  const listener = (event: Event) => {
    const callback = (event as CustomEvent).detail;
    if (typeof callback !== 'function') return;
    try {
      callback(api);
    } catch {
      /* A wallet's own fault is not the page's. */
    }
  };
  win.addEventListener('wallet-standard:register-wallet', listener);
  win.dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: api }));
  onChange([...found.values()]);
  return () => win.removeEventListener('wallet-standard:register-wallet', listener);
}

const solanaAccount = (accounts: readonly StandardAccount[] | undefined): StandardAccount | null =>
  accounts?.find((a) => typeof a.address === 'string' && (!a.chains || a.chains.some((c) => c.startsWith('solana:')))) ?? null;

/**
 * Connect: the wallet's first Solana account (its address, base58). `silent` asks without a window — a wallet that let
 * this site in before answers at once, any other answers nothing (null), never a prompt.
 */
export async function connectSigner(s: Signer, silent = false): Promise<StandardAccount | null> {
  const connect = featureFn(s.wallet, 'standard:connect', 'connect') as (input?: { silent?: boolean }) => Promise<{ accounts?: readonly StandardAccount[] } | undefined>;
  const kept = solanaAccount(s.wallet.accounts);
  if (silent && kept) return kept;
  const result = await connect(silent ? { silent: true } : undefined);
  const account = solanaAccount(result?.accounts) ?? solanaAccount(s.wallet.accounts);
  if (!account && !silent) throw Object.assign(new Error('No account'), { code: 4001 });
  return account;
}

/** The wallet's signature of a text, its 64 bytes — only for the account given, and only over exactly these bytes. */
export async function signText(s: Signer, address: string, text: string): Promise<Uint8Array> {
  const account = s.wallet.accounts.find((a) => a.address === address);
  if (!account) throw Object.assign(new Error('The wallet let this account go.'), { code: 'SOLANA_GONE' });
  const message = new TextEncoder().encode(text);
  const sign = featureFn(s.wallet, 'solana:signMessage', 'signMessage') as (...inputs: unknown[]) => Promise<readonly { signature?: Uint8Array; signedMessage?: Uint8Array }[]>;
  const [out] = await sign({ account, message });
  if (!(out?.signature instanceof Uint8Array) || out.signature.length !== 64) throw Object.assign(new Error('The wallet gave no signature.'), { code: 'SOLANA_BYTES' });
  // A wallet that signs other bytes than the text (a prefix, a header) gives a signature of something else: refused.
  if (out.signedMessage instanceof Uint8Array && !signedTheText(out.signedMessage, message, out.signature)) throw Object.assign(new Error('The wallet signed other bytes.'), { code: 'SOLANA_BYTES' });
  return out.signature;
}

const sameBytes = (a: Uint8Array, b: Uint8Array, from = 0): boolean => b.every((byte, i) => a[from + i] === byte);

/**
 * Whether what the wallet says it signed is the text and nothing else. Three forms are the text's own:
 *
 * - the text itself — a browser's wallet (Phantom, Solflare, Backpack);
 * - the text with its signature after it — how Mobile Wallet Adapter's specification hands a signed message back
 *   (`mwa.ts`);
 * - the signature alone — what the Seeker's own wallet hands back through Mobile Wallet Adapter (seen on a real
 *   Seeker, 14.11.2026: 64 bytes, the Ed25519 signature of the raw text), which the package then also reads as the
 *   signature.
 *
 * Anything else — a prefix, a header, other bytes — is a signature of something else. The engine then checks the
 * signature itself over exactly the text (`engine/solana-account.ts`), whatever the wallet says: a wallet that signed
 * an envelope around the text gives no account.
 */
export function signedTheText(signed: Uint8Array, message: Uint8Array, signature: Uint8Array): boolean {
  if (signed.length === message.length && sameBytes(signed, message)) return true;
  if (signed.length === signature.length && sameBytes(signed, signature)) return true;
  return signed.length === message.length + signature.length && sameBytes(signed, message) && sameBytes(signed, signature, message.length);
}

/** Let the wallet go, where it can say so. */
export async function disconnectSigner(s: Signer): Promise<void> {
  const disconnect = featureFn(s.wallet, 'standard:disconnect', 'disconnect') as (() => Promise<void>) | undefined;
  if (typeof disconnect === 'function') await disconnect().catch(() => undefined);
}
