import { create } from 'zustand';
import { WC_PROJECT_ID } from '../wc.ts';
import { appOfName, deviceOf } from './apps.ts';
import { discoverWallets, type Eip1193, type FoundWallet } from './providers.ts';
import { HL } from '../network.ts';
import { dropPairing, forget, hearAsks, pair, restore } from './wc-client.ts';
import { contractAccount, peerName, sessionAccount, wcError, WC_ID, type WcProvider, type WcSession } from './walletconnect.ts';
import type { T } from '../../i18n/t.ts';

/**
 * The wallet the person connected: which one, its address and the network it is on. The address is the person's
 * Hyperliquid account — their money stays there; RXN never holds it. The page asks the wallet once (`eth_requestAccounts`)
 * and remembers in this browser which wallet it was, so the next visit finds the same account without asking again
 * (`eth_accounts`, which asks nothing). Disconnect forgets it here.
 *
 * A wallet without an extension comes through WalletConnect (`walletconnect.ts`): the window offers a pairing —
 * the code at a desk, the apps' links on a phone — and the wallet that approves it is the connected one, the same as a
 * wallet of the browser; the session is kept by WalletConnect's client and found again on the next visit.
 */

export type WalletStatus = 'idle' | 'connecting' | 'connected';

/** WalletConnect's offer while the window shows it: its link once the relay has it (`uri`), or that it failed. */
export type Pairing = Readonly<{ uri: string | null; failed: boolean; until: number }>;

/** A signature asked of a wallet on WalletConnect: its name, and the link that brings it forward on a phone. */
export type Asking = Readonly<{ name: string; open: string | null }>;

/** How long a pairing is shown before it is made again: WalletConnect drops a proposal after five minutes. */
export const PAIRING_MS = 4.5 * 60_000;
/** How long the relay may take to give a pairing before it is asked again. */
export const PAIRING_WAIT_MS = 20_000;

type State = {
  wallets: readonly FoundWallet[];
  status: WalletStatus;
  wallet: FoundWallet | null;
  /** As the wallet writes it (checksummed); the account is this address, lower-cased, on Hyperliquid. */
  address: string | null;
  chainId: number | null;
  /** The last thing that went wrong (`problemText` says it in the page's words); cleared by the next try. */
  error: WalletProblem | null;
  /** WalletConnect's pairing, while one is offered (null: none; a build without its project id never has one). */
  pairing: Pairing | null;
  /** A signature the wallet on WalletConnect is asked for right now. */
  asking: Asking | null;
  start(): () => void;
  connect(id: string): Promise<void>;
  /**
   * Offer a WalletConnect pairing — kept while it is fresh, made again once it grew old or the relay kept it waiting.
   * One that failed is made again only when the person asks (`retry`), never on its own.
   */
  pair(retry?: boolean): Promise<void>;
  disconnect(): void;
  /**
   * Wallets the page brings itself, listed before the browser's own (a Solana wallet's account) — found again
   * on the next visit as any wallet is. Returns the way to take them away.
   */
  addWallets(wallets: readonly FoundWallet[]): () => void;
};

const REMEMBERED = 'rxn.wallet.v1';
/**
 * When a WalletConnect pairing was last offered: a phone may drop the page while the person approves in the wallet's
 * app, and the page that comes back then takes the session that settled meanwhile.
 */
const PAIRING_MARK = 'rxn.wc.pairing.v1';

function pairingMark(at: number | null): void {
  try {
    if (at) localStorage.setItem(PAIRING_MARK, String(at));
    else localStorage.removeItem(PAIRING_MARK);
  } catch {
    /* The person pairs again. */
  }
}

function pairingSince(): number | null {
  try {
    const at = Number(localStorage.getItem(PAIRING_MARK));
    return Number.isSafeInteger(at) && at > 0 && Date.now() - at < PAIRING_MS + 60_000 ? at : null;
  } catch {
    return null;
  }
}

function remembered(): string | null {
  try {
    return localStorage.getItem(REMEMBERED);
  } catch {
    return null;
  }
}

function remember(id: string | null): void {
  try {
    if (id) localStorage.setItem(REMEMBERED, id);
    else localStorage.removeItem(REMEMBERED);
  } catch {
    /* The next visit asks again. */
  }
}

/**
 * What went wrong with a wallet, as a key of the `wallet` words (`errors.*`) — or the wallet's own short words, which
 * come as it said them (the page says the rest in its language, `problemText`).
 */
export type WalletProblem = Readonly<{ kind: 'declined' | 'asking' | 'silent' | 'contract' | 'noEvm' | 'reconnectNetwork' }> | Readonly<{ kind: 'said'; said: string }>;

/** A wallet's refusal, for the page to say: the person said no, or the wallet could not. */
export function walletError(error: unknown): WalletProblem {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 4001 || code === 'ACTION_REJECTED') return { kind: 'declined' };
  if (code === -32002) return { kind: 'asking' };
  // WalletConnect's own «reconnect with this network» (`walletconnect.ts`) is the page's words, said in its language.
  if ((error as { key?: unknown } | null)?.key === 'reconnectNetwork') return { kind: 'reconnectNetwork' };
  // A wallet that cannot do this says so in its own short words — RXN desktop's: «Deposit from rxn.gg in your browser.»
  const said = (error as { message?: unknown } | null)?.message;
  if (code === 4200 && typeof said === 'string' && said.trim() && said.length <= 80) return { kind: 'said', said: said.trim() };
  return { kind: 'silent' };
}

/** A wallet's problem in the page's words: `t` of the `wallet` words. */
export function problemText(t: T<'wallet'>, problem: WalletProblem): string {
  return problem.kind === 'said' ? problem.said : t(`errors.${problem.kind}`);
}

const accountOf = (value: unknown): string | null => (Array.isArray(value) && typeof value[0] === 'string' && /^0x[0-9a-fA-F]{40}$/.test(value[0]) ? value[0] : null);
const chainOf = (value: unknown): number | null => {
  const id = typeof value === 'string' ? Number.parseInt(value, 16) : typeof value === 'number' ? value : Number.NaN;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

let unlisten: (() => void) | null = null;

/** The wallet of a WalletConnect session, as the page keeps a wallet: its own name, and its mark when RXN knows the app. */
function wcWallet(provider: WcProvider, session: WcSession): FoundWallet {
  const name = peerName(session);
  return { info: { id: WC_ID, name, icon: appOfName(name)?.icon ?? '/wallets/walletconnect.svg' }, provider };
}

/**
 * The link that brings a session's wallet forward — only RXN's own for an app it knows, never one the wallet gives: a
 * wallet names itself, and its link could open anything, even a page inside the real app's browser. An app RXN does not
 * know: the pill shows no «Open».
 */
function openOf(session: WcSession): string | null {
  return appOfName(peerName(session))?.open ?? null;
}

/** Follow the connected wallet: another account picked in it, another network, or the wallet letting the page go. */
function follow(provider: Eip1193, set: (part: Partial<State>) => void, drop: () => void): void {
  unlisten?.();
  const accounts = (value: unknown) => {
    const address = accountOf(value);
    if (address) set({ address });
    else drop();
  };
  const chain = (value: unknown) => set({ chainId: chainOf(value) });
  provider.on?.('accountsChanged', accounts as (...args: never[]) => void);
  provider.on?.('chainChanged', chain as (...args: never[]) => void);
  unlisten = () => {
    provider.removeListener?.('accountsChanged', accounts as (...args: never[]) => void);
    provider.removeListener?.('chainChanged', chain as (...args: never[]) => void);
    unlisten = null;
  };
}

export const useWallet = create<State>((set, get) => {
  /** Bumped by every let-go (Disconnect, the wallet's own, the page's stop): an answer from before it changes nothing. */
  let epoch = 0;
  /** Bumped by every new pairing: an answer to an older one is no longer shown. */
  let pairs = 0;
  /** The link that brings the session's wallet forward, while one is connected through WalletConnect. */
  let wcOpen: string | null = null;
  const drop = () => {
    epoch += 1;
    unlisten?.();
    remember(null);
    const wallet = get().wallet;
    if (wallet?.info.id === WC_ID) forget((wallet.provider as WcProvider).topic);
    wcOpen = null;
    asks = 0;
    set({ status: 'idle', wallet: null, address: null, chainId: null, asking: null });
  };

  /** The browser's own wallets (EIP-6963) and the page's own (`addWallets`): the list is the page's first. */
  let found: readonly FoundWallet[] = [];
  let extra: readonly FoundWallet[] = [];
  /** Whether this start already found the remembered wallet again: once a start. */
  let restored = false;
  const publish = () => {
    const wallets = [...extra, ...found];
    set({ wallets });
    const id = remembered();
    const wallet = id ? wallets.find((w) => w.info.id === id) : undefined;
    if (restored || !wallet || get().status !== 'idle') return;
    restored = true;
    // Silently: a wallet that no longer lets this site in simply leaves the page on «Connect wallet».
    void take(wallet, false).catch(() => remember(null));
  };

  /** Signatures asked through WalletConnect and not yet answered: the pill stays while any is. */
  let asks = 0;
  // A signature asked through WalletConnect: said on the page; on a phone, once the ask has left for the wallet, its app
  // is brought forward — soon enough after the press that the browser still lets the page open an app.
  hearAsks(
    ({ done }) => {
      const wallet = get().wallet;
      asks = done ? Math.max(0, asks - 1) : asks + 1;
      if (asks === 0 || !wallet || wallet.info.id !== WC_ID) return set({ asking: null });
      set({ asking: { name: wallet.info.name, open: wcOpen } });
    },
    (method) => {
      // Only for what the person must confirm: a switch of network a wallet often makes without a word.
      if (method === 'wallet_switchEthereumChain' || !wcOpen || !get().asking || deviceOf(navigator) === 'desk') return;
      try {
        location.href = wcOpen;
      } catch {
        /* The pill's «Open» is there. */
      }
    },
  );

  /**
   * A session the wallet approved, or the one this browser kept: the connected wallet from now on — unless its account
   * is a contract (a Safe, a smart account), which Hyperliquid could never take a signature from: refused, let go.
   */
  const takeSession = async (provider: WcProvider, session: WcSession, at: number = epoch) => {
    const account = sessionAccount(session, HL.network);
    if (account && WC_PROJECT_ID && (await contractAccount({ projectId: WC_PROJECT_ID, address: account.address, chains: account.chains }))) {
      forget(session.topic);
      if (at === epoch) set({ error: { kind: 'contract' } });
      return false;
    }
    // The page stopped meanwhile (it was left, or React drew it again): the session stays kept for the next start.
    if (at !== epoch) return false;
    // Another wallet was connected meanwhile: this session is let go — the person chose that one.
    if (get().status !== 'idle') {
      forget(session.topic);
      return false;
    }
    wcOpen = openOf(session);
    const ok = await take(wcWallet(provider, session), false, at);
    if (!ok && at === epoch) {
      wcOpen = null;
      forget(session.topic);
    }
    return ok;
  };

  /** Take the account a wallet gives: its address, its network, and from now on its changes. */
  const take = async (wallet: FoundWallet, ask: boolean, at: number = epoch) => {
    const accounts = await wallet.provider.request({ method: ask ? 'eth_requestAccounts' : 'eth_accounts' });
    if (at !== epoch) return false;
    const address = accountOf(accounts);
    if (!address) {
      if (ask) throw Object.assign(new Error('No account'), { code: 4001 });
      return false;
    }
    const chainId = chainOf(await wallet.provider.request({ method: 'eth_chainId' }).catch(() => null));
    if (at !== epoch) return false;
    follow(wallet.provider, set, drop);
    remember(wallet.info.id);
    set({ status: 'connected', wallet, address, chainId, error: null });
    return true;
  };

  return {
    wallets: [],
    status: 'idle',
    wallet: null,
    address: null,
    chainId: null,
    error: null,
    pairing: null,
    asking: null,

    start() {
      restored = false;
      // Back on the terminal with the wallet still connected (the page was left and opened again without a reload): the
      // wallet is read again — another account or network may have been picked meanwhile, or the site let go — and its
      // changes followed from here on; the last page's stop let them go.
      const now = get();
      if (now.status === 'connected' && now.wallet) {
        const at = epoch;
        void take(now.wallet, false, at)
          .then((ok) => {
            if (!ok && at === epoch) drop();
          })
          .catch(() => {
            if (at === epoch) drop();
          });
      }
      // A wallet on WalletConnect kept from the last visit: its session is read again, silently, and if the wallet let
      // go meanwhile the page stays on «Connect wallet».
      // So is one approved in the wallet's app while the phone dropped this page: settled after the last pairing offered.
      const kept = remembered() === WC_ID;
      const since = kept ? null : pairingSince();
      if (WC_PROJECT_ID && (kept || since) && get().status === 'idle') {
        restored = kept;
        const at = epoch;
        void restore(since)
          .then(async (found) => {
            pairingMark(null);
            if (!found) return kept ? remember(null) : undefined;
            await takeSession(found.provider, found.session, at);
          })
          .catch(() => {
            /* The relay did not answer: the next visit tries again. */
          });
      }
      const stop = discoverWallets(window, (wallets) => {
        found = wallets;
        publish();
      });
      return () => {
        epoch += 1;
        stop();
        unlisten?.();
      };
    },

    async connect(id) {
      const wallet = get().wallets.find((w) => w.info.id === id);
      if (!wallet || get().status === 'connecting') return;
      set({ status: 'connecting', error: null });
      try {
        // An answer after a let-go (the page left meanwhile) is not taken: the button comes back, never stuck «connecting».
        if (!(await take(wallet, true)) && get().status === 'connecting') set({ status: 'idle' });
      } catch (error) {
        set({ status: 'idle', error: walletError(error) });
      }
    },

    async pair(retry = false) {
      if (!WC_PROJECT_ID || get().status === 'connected') return;
      const now = get().pairing;
      if (now && (now.failed ? !retry : Date.now() < now.until)) return;
      // The pairing shown before, never approved, is let go: the client stops listening for it.
      if (now?.uri) dropPairing(now.uri, true);
      const at = ++pairs;
      set({ pairing: { uri: null, failed: false, until: Date.now() + PAIRING_WAIT_MS } });
      let offered: string | null = null;
      try {
        const { uri, approved } = await pair();
        offered = uri;
        if (at !== pairs) return dropPairing(uri);
        set({ pairing: { uri, failed: false, until: Date.now() + PAIRING_MS } });
        pairingMark(Date.now());
        const { provider, session } = await approved;
        // The person approved it in their wallet: it is theirs to take, unless a wallet is connected meanwhile.
        if (get().status !== 'idle') {
          pairingMark(null);
          return forget(session.topic);
        }
        if (at === pairs) set({ pairing: null });
        // The mark stays until the session is taken: a page left meanwhile finds it again on its next start.
        if (await takeSession(provider, session)) pairingMark(null);
      } catch (error) {
        if (at !== pairs) return;
        const code = (error as { code?: unknown } | null)?.code;
        if (code === 'NO_EVM') return set({ pairing: null, error: { kind: 'noEvm' } });
        // A «no» in the wallet is the person's: said so, and a fresh pairing offered — never an outage.
        if (wcError(error).code === 4001) {
          if (offered) dropPairing(offered);
          return set({ pairing: null, error: { kind: 'declined' } });
        }
        set({ pairing: { uri: null, failed: true, until: 0 } });
      }
    },

    disconnect: drop,

    addWallets(wallets) {
      const ids = new Set(wallets.map((w) => w.info.id));
      extra = [...wallets, ...extra.filter((w) => !ids.has(w.info.id))];
      publish();
      return () => {
        extra = extra.filter((w) => !wallets.includes(w));
        set({ wallets: [...extra, ...found] });
      };
    },
  };
});
