/**
 * A wallet reached through WalletConnect, as the rest of RXN talks to a wallet: one EIP-1193 provider. The
 * person's wallet — on their phone, or wherever it lives — holds a session with this page; what it must sign goes to it
 * through the session, and what it need not sign (a balance, a receipt) is read from WalletConnect's RPC, as an
 * extension reads it from its own. So the RXN key, the builder fee, a move to spot and a deposit take the same path as
 * from Rabby or MetaMask in the browser: the engine's typed data, the wallet's signature, the proof it is the wallet's own.
 *
 * Pure but for the client and the fetch it is given: tested with made-up ones.
 */

import type { Eip1193 } from './providers.ts';

/** The id the page keeps for the wallet of a WalletConnect session. */
export const WC_ID = 'walletconnect';

/**
 * What the page asks a session's wallet for — what only the wallet can do. No `wallet_addEthereumChain`: a chain the
 * wallet adds is still not a chain of the session, so the page answers it itself (`request`).
 */
export const WC_METHODS = ['personal_sign', 'eth_signTypedData_v4', 'eth_sendTransaction', 'wallet_switchEthereumChain'] as const;
export const WC_EVENTS = ['accountsChanged', 'chainChanged'] as const;

/** What the wallet signs, sends or switches to: the page says so, and brings the wallet forward on a phone. */
const SIGNS = new Set<string>(['personal_sign', 'eth_signTypedData_v4', 'eth_sendTransaction', 'wallet_switchEthereumChain']);

/** What is read and never signed: from the RPC, for the chain the page is on. */
const READS = new Set<string>(['eth_call', 'eth_getTransactionReceipt', 'eth_getTransactionByHash', 'eth_blockNumber', 'eth_getBalance', 'eth_estimateGas', 'eth_gasPrice', 'eth_maxPriorityFeePerGas', 'eth_feeHistory', 'eth_getTransactionCount', 'eth_getCode']);

/**
 * The chains a session is asked for: Arbitrum first — where the deposit's USDC lives, and the chain Hyperliquid's
 * signatures name — then the chains a route deposit starts from (`lib/deposit/relay.ts`). Testnet: Arbitrum Sepolia.
 */
export function wcChains(network: 'mainnet' | 'testnet'): readonly number[] {
  return network === 'testnet' ? [421614] : [42161, 1, 8453, 10, 137, 56];
}

/** What a session proposal asks the wallet for. */
export function wcNamespaces(network: 'mainnet' | 'testnet') {
  return { eip155: { chains: wcChains(network).map((id) => `eip155:${id}`), methods: [...WC_METHODS], events: [...WC_EVENTS] } };
}

export type WcMetadata = Readonly<{ name?: unknown; icons?: unknown; url?: unknown; redirect?: Readonly<{ native?: unknown; universal?: unknown }> }>;

export type WcSession = Readonly<{
  topic: string;
  expiry: number;
  namespaces: Readonly<Record<string, Readonly<{ accounts: readonly string[]; chains?: readonly string[]; methods?: readonly string[] }>>>;
  peer: Readonly<{ metadata: WcMetadata }>;
}>;

/** The client's part the provider uses: one request into the session. */
export type WcClient = Readonly<{
  request(args: Readonly<{ topic: string; chainId: string; request: Readonly<{ method: string; params?: unknown }> }>): Promise<unknown>;
}>;

/** A session's EVM account and the chains the wallet took, in the page's order of choice; null for a session with none. */
export function sessionAccount(session: WcSession, network: 'mainnet' | 'testnet'): Readonly<{ address: string; chains: readonly number[] }> | null {
  const ns = session.namespaces.eip155;
  if (!ns) return null;
  let address: string | null = null;
  const taken = new Set<number>();
  for (const account of ns.accounts) {
    const m = /^eip155:(\d{1,12}):(0x[0-9a-fA-F]{40})$/.exec(account);
    if (!m) continue;
    if (address && address.toLowerCase() !== m[2].toLowerCase()) continue;
    address ??= m[2];
    taken.add(Number(m[1]));
  }
  if (!address) return null;
  // The page's own order first (Arbitrum), then whatever else the wallet gave.
  const chains = [...wcChains(network).filter((id) => taken.has(id)), ...[...taken].filter((id) => !wcChains(network).includes(id))];
  return { address, chains };
}

/** The wallet's name as it gives it, short, no markup — «WalletConnect» when it gives none. */
export function peerName(session: WcSession): string {
  const name = session.peer.metadata.name;
  const clean = typeof name === 'string' ? name.replace(/[<>]/g, '').trim().slice(0, 32) : '';
  return clean || 'WalletConnect';
}

/**
 * A link that brings an app forward — the app's own scheme only: never a web address, which would take the page away
 * where no app answers it, never one that runs anything in the page.
 */
export function appLink(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 200) return null;
  const link = value.trim();
  if (!/^[a-z][a-z0-9+.-]*:\/\/\S*$/i.test(link)) return null;
  return /^(?:javascript|data|vbscript|file|blob|about|https?|wss?|ftp|intent|content|chrome[a-z-]*|edge|filesystem):/i.test(link) ? null : link;
}

/**
 * Whether an account's code is a contract's — a Safe, a smart account. Hyperliquid credits a deposit to the address
 * that sent it and takes only that address's own signature, so such an account could never use what it deposits. An
 * EOA that delegates under EIP-7702 (`0xef0100` and an address) still signs as itself.
 */
export function isContractCode(code: unknown): boolean {
  if (typeof code !== 'string' || !/^0x(?:[0-9a-fA-F]{2})*$/.test(code)) return false;
  return code !== '0x' && !/^0xef0100[0-9a-fA-F]{40}$/.test(code);
}

/** A refusal in EIP-1193's words: «declined» is 4001 whichever way the wallet said it (WalletConnect's own is 5000). */
export function wcError(error: unknown): Error & { code: number | string } {
  const e = (error ?? {}) as { code?: unknown; message?: unknown };
  const message = typeof e.message === 'string' ? e.message : typeof error === 'string' ? error : 'Your wallet did not answer.';
  const declined = e.code === 4001 || e.code === 5000 || e.code === 5001 || e.code === 5002 || /\b(?:reject|denied|declin|cancel)/i.test(message);
  const code = declined ? 4001 : typeof e.code === 'number' || typeof e.code === 'string' ? e.code : -32603;
  return Object.assign(new Error(message.slice(0, 200)), { code });
}

let rpcId = 0;

/** A read from WalletConnect's RPC on one chain — what an extension reads from its own node. */
export async function wcRead(input: Readonly<{ projectId: string; chain: number; method: string; params?: unknown; fetch?: typeof fetch }>): Promise<unknown> {
  const read = input.fetch ?? ((url, init) => fetch(url, init));
  const url = `https://rpc.walletconnect.org/v1/?chainId=eip155:${input.chain}&projectId=${input.projectId}`;
  const response = await read(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method: input.method, params: input.params ?? [] }) });
  const body = (await response.json().catch(() => null)) as { result?: unknown; error?: { code?: unknown; message?: unknown } } | null;
  if (!response.ok || !body || body.error) throw Object.assign(new Error(typeof body?.error?.message === 'string' ? body.error.message : 'The network did not answer.'), { code: typeof body?.error?.code === 'number' ? body.error.code : -32603 });
  return body.result;
}

/**
 * Whether a session's account is a contract on any of its chains (`isContractCode`). A chain that does not answer is
 * passed over: Hyperliquid's own check of each signature (`signWalletAction`) still stands behind it.
 */
export async function contractAccount(input: Readonly<{ projectId: string; address: string; chains: readonly number[]; fetch?: typeof fetch }>): Promise<boolean> {
  const codes = await Promise.all(input.chains.map((chain) => wcRead({ ...input, chain, method: 'eth_getCode', params: [input.address, 'latest'] }).catch(() => '0x')));
  return codes.some(isContractCode);
}

const hex = (id: number) => `0x${id.toString(16)}`;
const chainNumber = (value: unknown): number | null => {
  const id = typeof value === 'number' ? value : typeof value === 'string' ? (value.startsWith('0x') ? Number.parseInt(value, 16) : Number(value.replace(/^eip155:/, ''))) : Number.NaN;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

type Listener = (...args: never[]) => void;

/** The provider of a session, and the ways the client tells it what the wallet did. */
export type WcProvider = Eip1193 &
  Readonly<{
    topic: string;
    /** The wallet changed the session: other accounts or chains. */
    update(session: WcSession): void;
    /** The wallet said something: another account, another chain. */
    event(name: string, data: unknown): void;
    /** The session is over — the wallet let go, or it expired: the page lets go of the account. */
    ended(): void;
  }>;

export type WcAsk = Readonly<{ method: string; done: boolean }>;

/** How long a switch of network may hold a signature up: the wallet may switch without a word, or not answer at all. */
export const SWITCH_WAIT_MS = 15_000;

export function wcProvider(input: Readonly<{
  client: WcClient;
  session: WcSession;
  network: 'mainnet' | 'testnet';
  projectId: string;
  fetch?: typeof fetch;
  /** Hears each signature asked and answered: the page shows it and, on a phone, brings the wallet forward. */
  onAsk?: (ask: WcAsk) => void;
}>): WcProvider {
  const { client, network, projectId } = input;
  const read = input.fetch ?? ((url, init) => fetch(url, init));
  let account = sessionAccount(input.session, network);
  let chain = account?.chains[0] ?? wcChains(network)[0];
  const methods = input.session.namespaces.eip155?.methods ?? [];
  /** Whether the wallet's own network is known to be the page's: until then, the first signature switches it there. */
  let synced = false;
  /** The switch on its way: two signatures asked at once wait for the same one. */
  let switching: Promise<void> | null = null;
  const listeners = new Map<string, Set<Listener>>();
  const emit = (name: string, value: unknown) => listeners.get(name)?.forEach((fn) => (fn as (v: unknown) => void)(value));
  const accounts = () => (account ? [account.address] : []);

  const ask = async (method: string, params: unknown, on: number = chain) => {
    const signs = SIGNS.has(method);
    if (signs) input.onAsk?.({ method, done: false });
    try {
      return await client.request({ topic: input.session.topic, chainId: `eip155:${on}`, request: { method, params } });
    } catch (error) {
      throw wcError(error);
    } finally {
      if (signs) input.onAsk?.({ method, done: true });
    }
  };

  /**
   * The wallet onto a chain of the session. A wallet on a phone signs typed data only on its own active network (MetaMask
   * refuses a domain on another), so the page moves the wallet before it moves itself; a wallet that cannot be asked
   * (the method not granted, or not known to it) is taken at its word that each ask names its chain. A refusal stands.
   */
  const switchTo = (to: number): Promise<void> => {
    if (switching) return switching.then(() => (to === chain ? undefined : switchTo(to)));
    switching = (async () => {
      if (methods.includes('wallet_switchEthereumChain')) {
        try {
          // Asked from the chain the wallet is taken to be on; a wallet that switches without a word, or never answers,
          // holds the signature up no longer than SWITCH_WAIT_MS.
          let timer: ReturnType<typeof setTimeout> | undefined;
          await Promise.race([ask('wallet_switchEthereumChain', [{ chainId: hex(to) }], chain), new Promise((resolve) => (timer = setTimeout(resolve, SWITCH_WAIT_MS)))]).finally(() => clearTimeout(timer));
        } catch (error) {
          if ((error as { code?: unknown }).code === 4001) throw error;
        }
      }
      synced = true;
      if (to !== chain) {
        chain = to;
        emit('chainChanged', hex(to));
      }
    })().finally(() => {
      switching = null;
    });
    return switching;
  };

  const rpc = (method: string, params: unknown) => wcRead({ projectId, chain, method, params, fetch: read });

  return {
    topic: input.session.topic,
    async request({ method, params }) {
      switch (method) {
        case 'eth_accounts':
        case 'eth_requestAccounts':
          return accounts();
        case 'eth_chainId':
          return hex(chain);
        case 'net_version':
          return String(chain);
        case 'wallet_switchEthereumChain': {
          const to = chainNumber((params?.[0] as { chainId?: unknown } | undefined)?.chainId);
          if (to === null) throw Object.assign(new Error('Not a chain.'), { code: -32602 });
          if (!account) throw Object.assign(new Error('Not connected.'), { code: 4100 });
          if (to === chain && synced) return null;
          if (account.chains.includes(to)) return switchTo(to).then(() => null);
          throw Object.assign(new Error('Your wallet did not add this network to the connection.'), { code: 4902 });
        }
        case 'wallet_addEthereumChain':
          throw Object.assign(new Error('Reconnect your wallet with this network.'), { code: 4200, key: 'reconnectNetwork' });
        default:
          if ((WC_METHODS as readonly string[]).includes(method)) {
            if (!account) throw Object.assign(new Error('Not connected.'), { code: 4100 });
            if (!synced) await switchTo(chain);
            return ask(method, params);
          }
          if (READS.has(method)) return rpc(method, params);
          throw Object.assign(new Error(`${method} is not supported.`), { code: 4200 });
      }
    },
    on(event, listener) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(listener);
    },
    removeListener(event, listener) {
      listeners.get(event)?.delete(listener);
    },
    update(session) {
      const before = account?.address;
      account = sessionAccount(session, network);
      if (account && !account.chains.includes(chain)) {
        chain = account.chains[0];
        emit('chainChanged', hex(chain));
      }
      if (account?.address !== before) emit('accountsChanged', accounts());
    },
    event(name, data) {
      if (name === 'chainChanged') {
        // The wallet's own network now: the page signs there from now on, without asking it to switch.
        const to = chainNumber(data);
        if (to !== null && account?.chains.includes(to)) {
          synced = true;
          if (to !== chain) {
            chain = to;
            emit('chainChanged', hex(to));
          }
        }
        // A network outside the session: the next signature moves the wallet back first.
        else if (to !== null) synced = false;
      }
      if (name === 'accountsChanged' && Array.isArray(data)) {
        const next = data.map((a) => (typeof a === 'string' ? a.split(':').pop()! : '')).find((a) => /^0x[0-9a-fA-F]{40}$/.test(a));
        if (next && account && next.toLowerCase() !== account.address.toLowerCase()) {
          account = { ...account, address: next };
          emit('accountsChanged', accounts());
        }
      }
    },
    ended() {
      account = null;
      emit('accountsChanged', []);
    },
  };
}
