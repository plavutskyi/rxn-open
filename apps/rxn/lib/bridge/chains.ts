/**
 * The chains of rxn.gg/bridge — read from Relay at run time (`GET /chains`), never a hand list: every chain
 * Relay lists and RXN can serve, its name, icon, explorer, coin and featured tokens, as Relay says them.
 *
 * What RXN serves, by the kind of chain Relay names (`vmType`):
 *
 * - `evm` — every EVM chain (Ethereum, Base, Arbitrum, Robinhood Chain, HyperEVM and the rest): from and to; the
 *   person's EVM wallet signs;
 * - `svm` — Solana itself (its Wallet Standard chain `solana:mainnet`): from and to; the person's Solana wallet signs.
 *   Eclipse, an SVM chain of its own, has no wallet here;
 * - `hypevm` — HyperCore, the person's Hyperliquid account (Relay's chain 1337): from and to; from it the EVM wallet signs
 *   Hyperliquid's own `sendAsset`;
 * - `bvm` — Bitcoin: to only. From Bitcoin Relay wants a Bitcoin wallet to sign a PSBT, and the site has none.
 *
 * Tron, TON, XRP and Lighter are not served: no wallet here signs for them, and none was asked for. Elysium
 * (99901) is served only where the deployment says `RXN_BRIDGE_ELYSIUM=on`, its gas pinned to HYPE and its USDC to
 * Kinetiq's own address (`elysium.ts`).
 *
 * Featured first: Solana, Robinhood Chain, Hyperliquid, then Ethereum, Base, Arbitrum; every
 * other chain by its name. What Relay writes is data, never markup: a name is cut to plain text, an icon is kept only
 * as an https address on a host the page's logo route fetches (`LOGO_HOSTS`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { isEvmAddress } from '../../engine/address.ts';
import { isSolanaAddress } from '../deposit/solana-tx.ts';
import { isBitcoinAddress } from './btc.ts';
import { ELYSIUM, ELYSIUM_GAS, elysiumAsset, gasProblem } from './elysium.ts';

export const RELAY_API = 'https://api.relay.link';
export const HYPERCORE = 1337;
export const SOLANA = 792703809;
export const BITCOIN = 8253038;
export const ROBINHOOD = 4663;
export const HYPEREVM = 999;

/**
 * The nodes RXN itself reads 0x's registry through (`check.ts` `zeroExProblem`): chosen here, never Relay's — a node a
 * hostile list named could answer with its own contract, or point this server at a host of its choosing. Each answered
 * `ownerOf(2)` with 0x's Settler on 4.11. The wallet's balances are read through the same nodes. A chain not here swaps,
 * and shows balances, only with a node the deployment names (`RXN_EVM_RPC_<chainId>`, `nodeOf`); otherwise its swaps
 * are refused and its balances not shown — its bridges and deposits stay. Elysium (99901) is such a chain: no node of
 * its own answered a read of 0x's registry for RXN yet, so `RXN_EVM_RPC_99901` names it.
 */
export const SETTLER_NODES: Readonly<Record<number, string>> = {
  1: 'https://ethereum-rpc.publicnode.com',
  999: 'https://rpc.hyperliquid.xyz/evm',
  10: 'https://optimism-rpc.publicnode.com',
  56: 'https://bsc-rpc.publicnode.com',
  100: 'https://gnosis-rpc.publicnode.com',
  130: 'https://unichain-rpc.publicnode.com',
  137: 'https://polygon-bor-rpc.publicnode.com',
  4663: 'https://rpc.mainnet.chain.robinhood.com',
  5000: 'https://mantle-rpc.publicnode.com',
  8453: 'https://base-rpc.publicnode.com',
  42161: 'https://arbitrum-one-rpc.publicnode.com',
  43114: 'https://avalanche-c-chain-rpc.publicnode.com',
  59144: 'https://linea-rpc.publicnode.com',
  534352: 'https://scroll-rpc.publicnode.com',
};

type Env = Readonly<Record<string, string | undefined>>;

/**
 * The node RXN reads a chain through — 0x's registry, the wallet's balances: the deployment's (`RXN_EVM_RPC_<chainId>`),
 * else RXN's own (`SETTLER_NODES`), and only on a public name (`isPublicNode`). Never Relay's: no list Relay writes is
 * asked. Null — the chain has none here.
 */
export function nodeOf(chainId: number, env: Env): string | null {
  const named = env[`RXN_EVM_RPC_${chainId}`]?.trim() || SETTLER_NODES[chainId] || '';
  return named && isPublicNode(named) ? named : null;
}

/** The featured chains, in this order, at the top of every picker. */
export const FEATURED: readonly number[] = [SOLANA, ROBINHOOD, HYPERCORE, 1, 8453, 42161];

export type Vm = 'evm' | 'svm' | 'hypercore' | 'bitcoin';

export type Token = Readonly<{
  chainId: number;
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logo: string | null;
  /** Relay's id of the asset (`usdc`, `eth`), when Relay names one: the same id on two chains is the same asset. */
  asset: string | null;
  verified: boolean;
}>;

export type BridgeChain = Readonly<{
  id: number;
  name: string;
  vm: Vm;
  icon: string | null;
  explorer: string | null;
  native: Token;
  featured: readonly Token[];
  /** Whether a person can send from it here, and receive on it. */
  from: boolean;
  to: boolean;
}>;

/** The server's view of a chain: the node it reads balances from (Relay's), and Relay's depository there. */
export type ServerChain = BridgeChain & Readonly<{ rpc: string | null; depository: string | null; assets: Readonly<Record<string, string>>; decimals: Readonly<Record<string, number>> }>;

/** The hosts token and chain pictures come from in Relay's lists: the logo route fetches from these alone. */
export const LOGO_HOSTS: readonly string[] = [
  'assets.relay.link',
  'coin-images.coingecko.com',
  'assets.coingecko.com',
  'raw.githubusercontent.com',
  'ethereum-optimism.github.io',
  'static.optimism.io',
  'upload.wikimedia.org',
  'static.relay.link',
  'arweave.net',
  'ipfs.io',
  'cdn.jsdelivr.net',
];

const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/**
 * Whether the server may post to this node: https, a name (never an address of a machine — no IP, no localhost, no
 * name of a private network) — Relay's `/chains` names the EVM nodes, so a hostile list must not turn this server
 * against its own network.
 */
export function isPublicNode(url: string): boolean {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
    if (/^[\d.]+$/.test(host) || host.includes(':') || host.startsWith('[')) return false;
    return !/(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain)$/.test(host) && host.includes('.');
  } catch {
    return false;
  }
}

/** Plain text of at most `max` characters: no markup, no control characters. */
export function plain(v: unknown, max = 40): string {
  if (typeof v !== 'string') return '';
  return v.replace(/[<>\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
}

/** An https picture on a host the logo route serves, or null. */
export function logoOf(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 400) return null;
  try {
    const url = new URL(v);
    return url.protocol === 'https:' && LOGO_HOSTS.includes(url.hostname) && !url.username && !url.password ? url.toString() : null;
  } catch {
    return null;
  }
}

const VMS: Readonly<Record<string, Vm>> = { evm: 'evm', svm: 'svm', hypevm: 'hypercore', bvm: 'bitcoin' };

/** A currency's address as its chain writes it: EVM and HyperCore in lower case, Solana's and Bitcoin's as they are. */
export function addressKey(vm: Vm, address: string): string {
  return vm === 'evm' || vm === 'hypercore' ? address.toLowerCase() : address;
}

/** Whether `address` can hold money on a chain of this kind — the recipient's check before anything is asked. */
export function isAddressOf(vm: Vm, address: unknown): address is string {
  if (vm === 'evm' || vm === 'hypercore') return isEvmAddress(address);
  if (vm === 'svm') return isSolanaAddress(address);
  return isBitcoinAddress(address);
}

/** A currency as Relay writes it (in `/chains`, `/currencies/v2` or a quote), or null when it is not one. */
export function tokenOf(chainId: number, vm: Vm, v: unknown, asset: string | null = null): Token | null {
  const t = record(v);
  if (!t) return null;
  const address = typeof t.address === 'string' ? t.address : '';
  const decimals = typeof t.decimals === 'number' && Number.isInteger(t.decimals) && t.decimals >= 0 && t.decimals <= 36 ? t.decimals : null;
  const symbol = plain(t.symbol, 16);
  if (!address || address.length > 64 || !/^[0-9A-Za-z:]+$/.test(address) || decimals === null || !symbol) return null;
  const meta = record(t.metadata);
  const id = typeof t.id === 'string' && /^[a-z0-9-]{1,16}$/.test(t.id) ? t.id : asset;
  return {
    chainId,
    address: addressKey(vm, address),
    symbol,
    name: plain(t.name, 40) || symbol,
    decimals,
    logo: logoOf(meta?.logoURI ?? t.logoURI),
    asset: id,
    verified: meta?.verified !== false,
  };
}

/**
 * Relay's `/chains`, cut to the chains RXN serves, featured first. The server's own view keeps the node and depository.
 * Elysium only with `elysium` (the deployment's `RXN_BRIDGE_ELYSIUM`, `elysium.ts`), and only as an EVM chain whose gas
 * is HYPE as the chain has it.
 */
export function chainsOf(body: unknown, options: Readonly<{ elysium?: boolean }> = {}): readonly ServerChain[] {
  const list = Array.isArray(record(body)?.chains) ? (record(body)!.chains as unknown[]) : [];
  const out: ServerChain[] = [];
  for (const raw of list) {
    const c = record(raw);
    const id = typeof c?.id === 'number' && Number.isSafeInteger(c.id) && c.id > 0 ? c.id : null;
    const vm = VMS[String(c?.vmType)];
    if (!c || id === null || !vm || c.disabled === true) continue;
    /* An SVM chain is served only when it is Solana: Eclipse has no wallet here. */
    if (vm === 'svm' && id !== SOLANA) continue;
    /* Elysium on the deployment's word alone, its gas HYPE as the chain has it — never another coin Relay names. */
    const elysium = id === ELYSIUM;
    if (elysium && (!options.elysium || vm !== 'evm' || gasProblem(c.currency) !== null)) continue;
    const native = tokenOf(id, vm, { ...record(c.currency), ...(elysium ? { id: ELYSIUM_GAS.asset } : {}), metadata: { logoURI: c.iconUrl } });
    const name = plain(c.displayName, 32);
    if (!native || !name) continue;
    const assets: Record<string, string> = {};
    const decimals: Record<string, number> = {};
    const featured: Token[] = [];
    for (const list of [[c.currency], c.featuredTokens, c.erc20Currencies, c.solverCurrencies]) {
      for (const tok of Array.isArray(list) ? list : []) {
        const read = tokenOf(id, vm, tok);
        /* Elysium's assets are the chain's own addresses, whatever id Relay gives: its gas is HYPE (HYPE to HYPE on
           HyperEVM is a bridge), Kinetiq's USDC is USDC, and a look-alike named `usdc` is neither (`elysiumAsset`). */
        const t = elysium && read ? { ...read, asset: elysiumAsset(read.address, read.asset) } : read;
        if (!t) continue;
        if (t.asset && !assets[t.address]) assets[t.address] = t.asset;
        decimals[t.address] ??= t.decimals;
        if (list === c.featuredTokens && featured.length < 8 && !featured.some((f) => f.address === t.address)) featured.push(t);
      }
    }
    const v2 = record(record(c.protocol)?.v2);
    const explorer = typeof c.explorerUrl === 'string' && /^https:\/\/[\w.-]+(\/[\w./-]*)?$/.test(c.explorerUrl) ? c.explorerUrl.replace(/\/+$/, '') : null;
    const rpc = typeof c.httpRpcUrl === 'string' && isPublicNode(c.httpRpcUrl) ? c.httpRpcUrl : null;
    out.push({
      id,
      name,
      vm,
      /* Relay draws each chain twice; this page is dark, so it takes the mark drawn for a dark ground. */
      icon: logoOf(typeof c.iconUrl === 'string' ? c.iconUrl.replace(/^(https:\/\/assets\.relay\.link\/icons\/\d+\/)light\.png$/, '$1dark.png') : c.iconUrl),
      explorer,
      native: { ...native, asset: native.asset ?? assets[native.address] ?? null },
      featured: featured.length ? featured : [native],
      from: vm !== 'bitcoin' && c.depositEnabled !== false,
      to: true,
      rpc,
      depository: typeof v2?.depository === 'string' ? addressKey(vm, v2.depository) : null,
      assets,
      decimals,
    });
  }
  const rank = (id: number) => {
    const i = FEATURED.indexOf(id);
    return i < 0 ? FEATURED.length : i;
  };
  return out.sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name, 'en'));
}

/** The page's view of a chain: nothing of the server's. */
export const publicChain = ({ rpc: _rpc, depository: _depository, assets: _assets, decimals: _decimals, ...chain }: ServerChain): BridgeChain => chain;

/** Relay's id of the asset at `address` on `chain` — from its own lists — or null. */
export const assetOf = (chain: ServerChain, address: string): string | null => chain.assets[addressKey(chain.vm, address)] ?? null;

/** The tokens of `/currencies/v2`, on chains RXN serves, one per chain and address. */
export function tokensOf(body: unknown, chains: readonly ServerChain[]): readonly Token[] {
  const out: Token[] = [];
  const seen = new Set<string>();
  for (const raw of Array.isArray(body) ? body : []) {
    const r = record(raw);
    const chain = chains.find((c) => c.id === r?.chainId);
    if (!chain) continue;
    const t = tokenOf(chain.id, chain.vm, raw);
    if (!t) continue;
    const key = `${t.chainId}:${t.address}`;
    if (seen.has(key)) continue;
    seen.add(key);
    /* On Elysium the asset is the address's own, in a search as in the chain's list (`elysiumAsset`). */
    out.push({ ...t, asset: chain.id === ELYSIUM ? elysiumAsset(t.address, t.asset) : (t.asset ?? assetOf(chain, t.address)) });
  }
  return out;
}
