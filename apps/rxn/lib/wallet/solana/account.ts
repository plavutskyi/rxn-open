/**
 * An RXN account opened with a Seeker or any Solana wallet, as the page keeps any wallet: an EIP-1193 provider
 * (`../providers.ts`). Everything that signs for the account — the RXN key (`approveAgent`), the builder's ceiling,
 * «Turn off», a withdrawal, a signed link — asks this provider exactly as it asks MetaMask, and gets the account's own
 * EVM signature; the trading code does not know the difference (`lib/trading/approvals.ts`).
 *
 * The account's key is made from the Solana wallet's signature of one fixed text (`engine/solana-account.ts`):
 *
 * - **connect** (`eth_requestAccounts`) — the wallet connects (the person's first approval), the page shows the text and
 *   why, the person presses, the wallet signs it (the second). The key's address is the account; it is remembered here,
 *   the key is not.
 * - **a master action** (`eth_signTypedData_v4`, `personal_sign`) — the two approvals before the first trade
 *   (`HELD_SIGNS`: the RXN key, the builder's ceiling) are signed by the key made at connection while it is held; every
 *   other one — a withdrawal, a transfer, «Turn off», a signed text — by a new signature of the same text, held key or
 *   not. The key made now must be the account remembered (`sameAccount`), or nothing is signed and the person is told
 *   why in one sentence.
 * - **before the first money** (`confirmSame`) — the wallet signs the text once more and must give the same account: a
 *   wallet that signs differently each time would leave money in an account whose key can never be made again. Asked
 *   once an account and remembered (`checked`); an account made again at a later connection is proven by that.
 * - **the key's life** — in this tab's memory only, for `HOLD_MS` after the signature that made it (the steps before the
 *   first trade: the deposit, then the RXN key and the builder's ceiling), dropped at once on Disconnect and when the page
 *   goes away; never written anywhere. JavaScript cannot promise the bytes are wiped: the page drops every reference.
 *   The RXN key (the agent that trades) lives as it always has (`engine/key-vault.ts`).
 * - **export** — a fresh signature, the same check, the key handed to the page to show once: the account moves to any
 *   EVM wallet.
 *
 * Pure but for the hooks and the memory it is given: tested with a made-up wallet (`solana.test.mjs`).
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

import { accountMessage, deriveSolanaAccount, sameAccount, SolanaAccountError, type SolanaAccount } from '../../../engine/solana-account.ts';
import type { Eip1193 } from '../providers.ts';
import { MWA_NO_WALLET } from './mwa.ts';
import { connectSigner, disconnectSigner, signText, type Signer } from './standard.ts';

/** How long a key made from a signature stays in memory: the steps to the first trade, then it is gone. */
export const HOLD_MS = 10 * 60_000;

/**
 * The network the account's signatures name (`signatureChainId`): Hyperliquid takes any, and these are its own bridge's —
 * Arbitrum One for mainnet, Arbitrum Sepolia for testnet.
 */
export const SIGNATURE_CHAIN = { mainnet: 42_161, testnet: 421_614 } as const;

/** Where the page remembers the accounts this browser opened: Solana address → account, and the last one connected. */
export const ACCOUNT_STORE = 'rxn.seeker.v1';

/**
 * What the key held in memory may sign on its own: the two approvals before the first trade — the RXN key and the
 * builder's ceiling — each once, only this network's own (`ownApproval`), and once both are signed the key goes. Neither
 * takes money out of the account, but an approved agent trades with it, so the held key is no more than these two
 * signatures wide. Everything else — a withdrawal, a transfer, «Turn off», any signed text, a second approval — asks
 * the wallet for a fresh signature each time, and a key made for one of those is not kept.
 */
export const HELD_SIGNS: readonly string[] = ['HyperliquidTransaction:ApproveAgent', 'HyperliquidTransaction:ApproveBuilderFee'];

/** What the page tells the person, as it happens. `none` — no wallet app on the phone answered. */
export type Problem = 'mismatch' | 'bytes' | 'browser' | 'gone' | 'none';
/** `stopped` — the wallet said no or went quiet: nothing is asked any more, the sheet steps aside for the wallets' window and its «Try again». */
export type Moment = Readonly<{ kind: 'connecting' | 'signing' | 'ready' | 'dropped' | 'stopped' }> | Readonly<{ kind: 'problem'; problem: Problem }>;
/**
 * Why the text is to be signed: the account's first key, a master action, the key exported — or, before the first money
 * goes in, the check that the wallet signs the same text the same way twice (`confirmSame`).
 */
export type Why = 'create' | 'action' | 'export' | 'check';

export type Hooks = Readonly<{
  /** The wallet to use: the only one, the Seeker's on a Seeker, or the person's pick; null — none. */
  pick(signers: readonly Signer[]): Promise<Signer | null>;
  /**
   * Before the wallet is asked to sign the text: the page shows the text and why, and the person presses — everything is
   * seen before the signature, and a phone opens the wallet only from a press. False: the person said no.
   */
  confirm(why: Why, text: string): Promise<boolean>;
  tell(moment: Moment): void;
}>;

/**
 * `checked` — the Solana addresses whose wallet gave the same account from two separate signatures: only then is the
 * account safe to fund, for only then can its key be made again once it is gone from memory.
 */
export type Remembered = Readonly<{ accounts: Readonly<Record<string, string>>; last: Readonly<{ wallet: string; solana: string }> | null; checked?: readonly string[] }>;
export type Memory = Readonly<{ read(): Remembered; write(next: Remembered): void }>;

const EMPTY: Remembered = { accounts: {}, last: null, checked: [] };

/** This browser's `localStorage`, or null where there is none — or where the very name throws (site data blocked). */
function ownStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** The memory in this browser's `localStorage`; one that cannot be read is empty, one that cannot be written forgets. */
export function browserMemory(storage: Pick<Storage, 'getItem' | 'setItem'> | null = ownStorage()): Memory {
  return {
    read() {
      try {
        const kept = JSON.parse(storage?.getItem(ACCOUNT_STORE) ?? 'null') as Remembered | null;
        if (!kept || typeof kept !== 'object' || !kept.accounts || typeof kept.accounts !== 'object') return EMPTY;
        const accounts = Object.fromEntries(Object.entries(kept.accounts).filter(([, a]) => typeof a === 'string' && /^0x[0-9a-f]{40}$/.test(a)));
        const last = kept.last && typeof kept.last.wallet === 'string' && typeof kept.last.solana === 'string' && accounts[kept.last.solana] ? kept.last : null;
        const checked = Array.isArray(kept.checked) ? kept.checked.filter((solana) => typeof solana === 'string' && typeof accounts[solana] === 'string') : [];
        return { accounts, last, checked };
      } catch {
        return EMPTY;
      }
    },
    write(next) {
      try {
        storage?.setItem(ACCOUNT_STORE, JSON.stringify(next));
      } catch {
        /* The next visit connects again. */
      }
    },
  };
}

type Held = { key: Hex; account: string; until: number; timer: ReturnType<typeof setTimeout> | null };

export type SolanaAccountSession = Readonly<{
  provider: Eip1193;
  /** The Solana wallet and address behind the account, while connected: the deposit window pays from it. */
  side(): Readonly<{ signer: Signer; address: string }> | null;
  /** When the key in memory goes, or null when none is held. */
  heldUntil(): number | null;
  /** Whether two separate signatures of this wallet already gave this account: money may go in. */
  checked(): boolean;
  /**
   * Before the first money goes in: the wallet signs the text once more and the key made must be the account connected
   * — a wallet that signs differently each time would leave money in an account whose key can never be made again.
   * True once it held; asked once an account, remembered. False when the person said no; throws on a mismatch, said.
   */
  confirmSame(): Promise<boolean>;
  /** A fresh signature, the same check, and the key — for the page to show once. */
  exportKey(): Promise<Hex>;
  /** Drop the key in memory now. */
  dropKey(): void;
  /** Disconnect: the key dropped, the wallet let go, the next visit starts on «Connect wallet». */
  forget(): Promise<void>;
}>;

const refusal = (code: string | number, message: string) => Object.assign(new Error(message), { code });

/**
 * Whether a wallet's failure is «no wallet app on this phone answered»: Mobile Wallet Adapter's own word — on the error
 * or under it, for the package wraps its own error once at each step (twice at a connection).
 */
function noWallet(error: unknown): boolean {
  let e = error as { code?: unknown; cause?: unknown } | null | undefined;
  for (let depth = 0; e && typeof e === 'object' && depth < 5; depth += 1) {
    if (e.code === MWA_NO_WALLET) return true;
    e = e.cause as typeof e;
  }
  return false;
}

/**
 * Whether an approval's typed data is this build's own to sign with the key held: Hyperliquid's signing domain on this
 * network's chain, said for this network. An approval for another network, or under another domain, is asked of the
 * wallet like everything else.
 */
function ownApproval(data: Readonly<{ domain: Record<string, unknown>; message: Record<string, unknown> }>, network: keyof typeof SIGNATURE_CHAIN): boolean {
  return data.domain.name === 'HyperliquidSignTransaction' && Number(data.domain.chainId) === SIGNATURE_CHAIN[network] && data.message.hyperliquidChain === (network === 'mainnet' ? 'Mainnet' : 'Testnet');
}

/** The typed data as viem signs it: the domain's own type left to viem, 64-bit numbers back from their decimal strings. */
function typedData(json: string) {
  const data = JSON.parse(json) as { domain: Record<string, unknown>; types: Record<string, readonly { name: string; type: string }[]>; primaryType: string; message: Record<string, unknown> };
  const { EIP712Domain: _domain, ...types } = data.types;
  const fields = types[data.primaryType] ?? [];
  const message = Object.fromEntries(Object.entries(data.message).map(([name, value]) => {
    const type = fields.find((f) => f.name === name)?.type ?? '';
    return [name, /^u?int\d*$/.test(type) && typeof value === 'string' && /^\d+$/.test(value) ? BigInt(value) : value];
  }));
  return { domain: data.domain, types, primaryType: data.primaryType, message };
}

/**
 * The session of one browser tab: at most one account connected, at most one key held. `signers` is read at each ask —
 * wallets register late.
 */
export function solanaAccountSession(input: Readonly<{
  signers(): readonly Signer[];
  memory: Memory;
  network: keyof typeof SIGNATURE_CHAIN;
  hooks: Hooks;
  holdMs?: number;
  now?: () => number;
  derive?: (args: Readonly<{ solanaAddress: string; signature: Uint8Array }>) => Promise<SolanaAccount>;
}>): SolanaAccountSession {
  const holdMs = input.holdMs ?? HOLD_MS;
  const now = input.now ?? Date.now;
  const derive = input.derive ?? deriveSolanaAccount;
  const { hooks, memory } = input;
  let current: { signer: Signer; solana: string; account: string } | null = null;
  let held: Held | null = null;
  /** The approvals the key now held has signed: each of the two once, then the key goes. */
  let heldSigned = new Set<string>();
  /** Bumped by Disconnect: a signature that comes back after it changes nothing and signs nothing. */
  let epoch = 0;
  /**
   * The chain the account's signer says it is on. A key, not a wallet of a chain: it signs typed data of any domain and
   * sends no EVM transaction, so a page that asks to move it is moved — Relay's authorization of a withdrawal from
   * Hyperliquid is signed on Ethereum's domain, and Hyperliquid takes a signature made on any chain. This network's own
   * chain again with every account connected and at Disconnect.
   */
  let chain: number = SIGNATURE_CHAIN[input.network];
  /**
   * Whether this visit itself made the account from a signature — at connection, or at a fresh signature that gave the
   * account remembered. An account only read back from the browser's memory is not proven: money does not go to it
   * until the wallet has signed in this visit (`confirmSame`), whatever the memory says of it.
   */
  let proven = false;
  /** Checked in this tab, kept beside the browser's memory: a memory that cannot be written still lets the check pass. */
  const checkedHere = new Set<string>();
  const listeners = new Map<string, Set<(...args: never[]) => void>>();
  const emit = (event: string, value: unknown) => listeners.get(event)?.forEach((fn) => (fn as (v: unknown) => void)(value));

  const dropKey = () => {
    heldSigned = new Set();
    if (!held) return;
    if (held.timer) clearTimeout(held.timer);
    held = null;
    hooks.tell({ kind: 'dropped' });
  };
  const hold = (made: SolanaAccount) => {
    if (held?.timer) clearTimeout(held.timer);
    const timer = holdMs > 0 ? setTimeout(dropKey, holdMs) : null;
    (timer as { unref?: () => void } | null)?.unref?.();
    held = { key: made.key, account: made.address, until: now() + holdMs, timer };
    heldSigned = new Set();
  };

  /** A signature of the text, made into the account: refused, said and thrown when the wallet or the browser cannot. */
  const signAndDerive = async (signer: Signer, solana: string, why: Why): Promise<SolanaAccount> => {
    const text = accountMessage();
    if (!(await hooks.confirm(why, text))) throw refusal(4001, 'Declined.');
    hooks.tell({ kind: 'signing' });
    let signature: Uint8Array;
    try {
      signature = await signText(signer, solana, text);
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      if (code === 'SOLANA_GONE') hooks.tell({ kind: 'problem', problem: 'gone' });
      else if (code === 'SOLANA_BYTES') hooks.tell({ kind: 'problem', problem: 'bytes' });
      else hooks.tell(noWallet(error) ? { kind: 'problem', problem: 'none' } : { kind: 'stopped' });
      throw error;
    }
    try {
      return await derive({ solanaAddress: solana, signature });
    } catch (error) {
      const code = error instanceof SolanaAccountError ? error.code : null;
      hooks.tell({ kind: 'problem', problem: code === 'NO_ED25519' ? 'browser' : 'bytes' });
      throw refusal('WALLET', 'No account key.');
    }
  };

  const isChecked = (solana: string): boolean => checkedHere.has(solana) || (memory.read().checked ?? []).includes(solana);
  /** A second, separate signature gave the same account: written down, so the check is asked once an account. */
  const markChecked = (solana: string) => {
    checkedHere.add(solana);
    const kept = memory.read();
    if ((kept.checked ?? []).includes(solana) || !kept.accounts[solana]) return;
    memory.write({ ...kept, checked: [...(kept.checked ?? []), solana] });
  };

  /**
   * The key for a master action: the one held — only for what a held key may sign (`HELD_SIGNS`, `ownApproval`) — or a
   * new signature; always the account remembered, or nothing. `holdAfter` — the new key stays for the approval beside
   * this one; a key made for anything else (a withdrawal, a signed text, the export) is used once and let go.
   */
  const masterKey = async (why: Why = 'action', mayUseHeld = true, holdAfter = false): Promise<Hex> => {
    const at = current;
    const asked = epoch;
    if (!at) throw refusal(4100, 'Not connected.');
    if (why === 'action' && mayUseHeld && held && held.account === at.account && now() < held.until) return held.key;
    const made = await signAndDerive(at.signer, at.solana, why);
    // Disconnected while the wallet was asked: nothing is signed with what came back, and nothing is held.
    if (asked !== epoch) throw refusal(4100, 'Disconnected.');
    if (!sameAccount(made, at.account)) {
      hooks.tell({ kind: 'problem', problem: 'mismatch' });
      throw refusal('ACCOUNT', 'This signature makes another account.');
    }
    // The account was made from an earlier signature: this one, made apart from it, agrees — and this visit has now
    // made the account itself.
    proven = true;
    markChecked(at.solana);
    if (why === 'check' || (why === 'action' && holdAfter)) hold(made);
    return made.key;
  };

  const restore = async (): Promise<string[]> => {
    if (current) return [current.account];
    const { accounts, last } = memory.read();
    if (!last) return [];
    const signer = input.signers().find((s) => s.id === last.wallet);
    const account = accounts[last.solana];
    if (!signer || !account) return [];
    const found = await connectSigner(signer, true).catch(() => null);
    if (found?.address !== last.solana) return [];
    current = { signer, solana: last.solana, account };
    chain = SIGNATURE_CHAIN[input.network];
    return [account];
  };

  const open = async (): Promise<string[]> => {
    if (current) return [current.account];
    const asked = epoch;
    hooks.tell({ kind: 'connecting' });
    const signer = await hooks.pick(input.signers());
    if (!signer) throw refusal(4001, 'No wallet.');
    let found: Awaited<ReturnType<typeof connectSigner>>;
    try {
      found = await connectSigner(signer);
    } catch (error) {
      // The wallet said no, or no wallet app answered: the sheet does not stay on «Confirm in your wallet…».
      hooks.tell(noWallet(error) ? { kind: 'problem', problem: 'none' } : { kind: 'stopped' });
      throw error;
    }
    if (!found) throw refusal(4001, 'No account.');
    const known = memory.read().accounts[found.address];
    const made = await signAndDerive(signer, found.address, 'create');
    if (asked !== epoch) throw refusal(4100, 'Disconnected.');
    if (known && !sameAccount(made, known)) {
      // The same Solana address made another account before: never a silent switch to an empty one.
      hooks.tell({ kind: 'problem', problem: 'mismatch' });
      throw refusal('ACCOUNT', 'This signature makes another account.');
    }
    const kept = memory.read();
    // An account this browser already knew, made again now from a new signature: the wallet signs the same way twice.
    if (known) checkedHere.add(found.address);
    const checked = known && !(kept.checked ?? []).includes(found.address) ? [...(kept.checked ?? []), found.address] : (kept.checked ?? []);
    memory.write({ accounts: { ...kept.accounts, [found.address]: made.address }, last: { wallet: signer.id, solana: found.address }, checked });
    current = { signer, solana: found.address, account: made.address };
    chain = SIGNATURE_CHAIN[input.network];
    proven = true;
    hold(made);
    hooks.tell({ kind: 'ready' });
    emit('accountsChanged', [made.address]);
    return [made.address];
  };

  const provider: Eip1193 = {
    async request({ method, params }) {
      switch (method) {
        case 'eth_accounts':
          return restore();
        case 'eth_requestAccounts':
          return open();
        case 'eth_chainId':
          return `0x${chain.toString(16)}`;
        case 'wallet_switchEthereumChain':
        case 'wallet_addEthereumChain': {
          const id = Number.parseInt(String((params as readonly { chainId?: unknown }[] | undefined)?.[0]?.chainId ?? ''), 16);
          if (!Number.isSafeInteger(id) || id <= 0) throw refusal(-32602, 'No chain named.');
          if (id !== chain) {
            chain = id;
            emit('chainChanged', `0x${id.toString(16)}`);
          }
          return null;
        }
        case 'eth_signTypedData_v4': {
          const [from, json] = (params ?? []) as [string, string];
          if (!current || String(from).toLowerCase() !== current.account) throw refusal('ACCOUNT', 'Another account.');
          const data = typedData(json);
          // The key held signs only the two approvals before the first trade — this network's own, each once, and then
          // it goes; anything else is a fresh signature.
          const approval = HELD_SIGNS.includes(data.primaryType) && ownApproval(data, input.network);
          const key = await masterKey('action', approval && !heldSigned.has(data.primaryType), approval);
          if (approval && held) {
            heldSigned.add(data.primaryType);
            if (HELD_SIGNS.every((type) => heldSigned.has(type))) dropKey();
          }
          return privateKeyToAccount(key).signTypedData(data as Parameters<ReturnType<typeof privateKeyToAccount>['signTypedData']>[0]);
        }
        case 'personal_sign': {
          const [message, from] = (params ?? []) as [Hex, string];
          if (!current || String(from).toLowerCase() !== current.account) throw refusal('ACCOUNT', 'Another account.');
          // A signed text can stand for anything the reader takes it for: never the key held, always the wallet.
          const key = await masterKey('action', false);
          return privateKeyToAccount(key).signMessage({ message: { raw: message } });
        }
        default:
          // An EVM transaction (the Arbitrum deposit) has no EVM wallet behind it: this account pays from Solana.
          throw refusal(4200, 'This account deposits from Solana.');
      }
    },
    on(event, listener) {
      const set = listeners.get(event) ?? new Set();
      set.add(listener);
      listeners.set(event, set);
    },
    removeListener(event, listener) {
      listeners.get(event)?.delete(listener);
    },
  };

  return {
    provider,
    side: () => (current ? { signer: current.signer, address: current.solana } : null),
    heldUntil: () => (held && held.until > now() ? held.until : null),
    checked: () => (current ? proven && isChecked(current.solana) : false),
    async confirmSame() {
      const at = current;
      if (!at) throw refusal(4100, 'Not connected.');
      if (proven && isChecked(at.solana)) return true;
      try {
        await masterKey('check', false);
      } catch (error) {
        if ((error as { code?: unknown } | null)?.code === 4001) return false;
        throw error;
      }
      return current === at && proven && isChecked(at.solana);
    },
    exportKey: () => masterKey('export'),
    dropKey,
    async forget() {
      epoch += 1;
      proven = false;
      dropKey();
      const at = current;
      current = null;
      chain = SIGNATURE_CHAIN[input.network];
      const kept = memory.read();
      memory.write({ ...kept, last: null });
      if (at) await disconnectSigner(at.signer);
    },
  };
}
