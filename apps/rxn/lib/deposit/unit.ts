/**
 * Unit (hyperunit.xyz) — the asset layer of Hyperliquid: real BTC, ETH, SOL and the rest, sent from a wallet or an
 * exchange to an address Unit gives the person, arrive on Hyperliquid's spot as UBTC, UETH, USOL… Unit takes no fee
 * of its own; the network's fees come out of the deposit (docs.hyperunit.xyz, «How do fees on Unit work?»).
 *
 * - **The address** — `GET /gen/:src/hyperliquid/:asset/:hl_addr`: permanent, tied to the person's Hyperliquid address;
 *   every transfer above the minimum to it is credited there. One address per source chain's kind: all EVM chains share
 *   one, Solana and its tokens share one — so the page says which asset on which network goes to it, and nothing else.
 * - **The guardians' signatures** — 2 of 3 must sign the address before the page shows it (`verifyAddress`). Read
 *   against the live API on 1.11 (the docs' example is older): the message is
 *   `<node>:user-<coinType>-hyperliquid-<checksummed hl address>-<address>`, P-256 over SHA-256, 64-byte signatures; a
 *   Zcash TEX address (`tex1…`) is signed in its transparent form (`t1…`), which the page derives and checks.
 * - **The operations** — `GET /operations/:hl_addr`: every deposit to the person's addresses with its state, read while
 *   the window is open.
 * - **Fees and time** — `GET /v2/estimate-fees`, per chain.
 *
 * Pure but for `fetch` and WebCrypto, which tests give. Relative imports only: `node --test` imports this module directly.
 */

import { getAddress } from 'viem';
import { UNIT_API } from '../deposits.ts';
import type { Network } from '../network.ts';

export type UnitChain = 'bitcoin' | 'ethereum' | 'solana' | 'plasma' | 'monad' | 'zcash' | 'avalanche' | 'base';
/** The kind of address a chain's deposits go to: what the guardians sign it as. */
export type CoinType = 'bitcoin' | 'ethereum' | 'solana' | 'zcash';

export { UNIT_API };

/**
 * Each chain: its name for the person (the testnet's own name on a testnet build), its address kind, and its explorer's
 * page of a transaction — `{tx}` stands for the hash.
 */
export const UNIT_CHAINS: Readonly<Record<UnitChain, Readonly<{ name: string; testnet: string; coinType: CoinType; tx: Readonly<Record<Network, string>> }>>> = {
  bitcoin: { name: 'Bitcoin', testnet: 'Bitcoin Signet', coinType: 'bitcoin', tx: { mainnet: 'https://mempool.space/tx/{tx}', testnet: 'https://mempool.space/signet/tx/{tx}' } },
  ethereum: { name: 'Ethereum', testnet: 'Sepolia', coinType: 'ethereum', tx: { mainnet: 'https://etherscan.io/tx/{tx}', testnet: 'https://sepolia.etherscan.io/tx/{tx}' } },
  solana: { name: 'Solana', testnet: 'Solana Devnet', coinType: 'solana', tx: { mainnet: 'https://solscan.io/tx/{tx}', testnet: 'https://solscan.io/tx/{tx}?cluster=devnet' } },
  plasma: { name: 'Plasma', testnet: 'Plasma Testnet', coinType: 'ethereum', tx: { mainnet: 'https://plasmascan.to/tx/{tx}', testnet: 'https://testnet.plasmascan.to/tx/{tx}' } },
  monad: { name: 'Monad', testnet: 'Monad Testnet', coinType: 'ethereum', tx: { mainnet: 'https://monadscan.com/tx/{tx}', testnet: 'https://testnet.monadscan.com/tx/{tx}' } },
  zcash: { name: 'Zcash', testnet: 'Zcash Testnet', coinType: 'zcash', tx: { mainnet: 'https://blockchair.com/zcash/transaction/{tx}', testnet: 'https://blockexplorer.one/zcash/testnet/tx/{tx}' } },
  avalanche: { name: 'Avalanche C-Chain', testnet: 'Avalanche Fuji', coinType: 'ethereum', tx: { mainnet: 'https://snowtrace.io/tx/{tx}', testnet: 'https://testnet.snowtrace.io/tx/{tx}' } },
  base: { name: 'Base', testnet: 'Base Sepolia', coinType: 'ethereum', tx: { mainnet: 'https://basescan.org/tx/{tx}', testnet: 'https://sepolia.basescan.org/tx/{tx}' } },
};

export type UnitAsset = Readonly<{
  /** Unit's name for it in `/gen` and in an operation: «btc», «spxs». */
  asset: string;
  /** What the person sends: «BTC». */
  symbol: string;
  name: string;
  chain: UnitChain;
  /** A token on its chain (SPL, ERC-20), not the chain's own coin: its network fee is not in its own units. */
  token: boolean;
  /** Unit's minimum (docs, «Supported Assets», 1.11): below it a transfer is not processed. */
  min: number;
  /** Decimals of an operation's `sourceAmount`; null when not known — the amount is then not shown. */
  decimals: number | null;
  /** The spot token it arrives as on Hyperliquid, by its id on each network (null — not on that network). */
  tokenId: Readonly<Record<Network, string | null>>;
}>;

/**
 * What Unit takes, in its «Supported Assets» order (docs, 1.11), with the spot token each arrives as — the ids are
 * Hyperliquid's (`spotMeta`, mainnet 1.11; testnet from Unit's «Token Metadata (Testnet)»), never a name, which differs
 * between networks («UNIT» is testnet's BTC).
 */
export const UNIT_ASSETS: readonly UnitAsset[] = [
  { asset: 'btc', symbol: 'BTC', name: 'Bitcoin', chain: 'bitcoin', token: false, min: 0.0003, decimals: 8, tokenId: { mainnet: '0x8f254b963e8468305d409b33aa137c67', testnet: '0x5314ecc85ee6059955409e0da8d2bd31' } },
  { asset: 'eth', symbol: 'ETH', name: 'Ethereum', chain: 'ethereum', token: false, min: 0.007, decimals: 18, tokenId: { mainnet: '0xe1edd30daaf5caac3fe63569e24748da', testnet: '0xe4371d8166f362d6578725f11e0a14f3' } },
  { asset: 'sol', symbol: 'SOL', name: 'Solana', chain: 'solana', token: false, min: 0.12, decimals: 9, tokenId: { mainnet: '0x49b67c39f5566535de22b29b0e51e685', testnet: '0x57ead23624b114018cc0e49d01cc7b6b' } },
  { asset: 'xpl', symbol: 'XPL', name: 'Plasma', chain: 'plasma', token: false, min: 60, decimals: 18, tokenId: { mainnet: '0x2c54c60600e1d786b2dfc139a38a5a99', testnet: '0x9d63f24c61da7bd3c67ff78ed1799756' } },
  { asset: 'mon', symbol: 'MON', name: 'Monad', chain: 'monad', token: false, min: 450, decimals: 18, tokenId: { mainnet: '0x58dae745c8c5fed4012f35ef39829c2d', testnet: null } },
  { asset: 'pump', symbol: 'PUMP', name: 'Pump', chain: 'solana', token: true, min: 5_500, decimals: 6, tokenId: { mainnet: '0x544e60f98a36d7b22c0fb5824b84f795', testnet: '0xdc348378290f167692e50bfb49c60696' } },
  { asset: 'fart', symbol: 'FARTCOIN', name: 'Fartcoin', chain: 'solana', token: true, min: 55, decimals: 6, tokenId: { mainnet: '0x7650808198966e4285687d3deb556ccc', testnet: '0x5c1a98b4df03401e19acb16bcf2ffabf' } },
  { asset: 'spxs', symbol: 'SPX', name: 'SPX6900', chain: 'solana', token: true, min: 32, decimals: 8, tokenId: { mainnet: '0x2ff71b802a6788a052c7f1a58ec863af', testnet: '0x2f5b5d85f4f86f683f681d2fa791adab' } },
  { asset: 'bonk', symbol: 'BONK', name: 'Bonk', chain: 'solana', token: true, min: 1_800_000, decimals: 5, tokenId: { mainnet: '0xb113d34e351cf195733c98442530c099', testnet: '0x07258d30c89f37d852314bbdd90ac0ff' } },
  { asset: '2z', symbol: '2Z', name: 'DoubleZero', chain: 'solana', token: true, min: 150, decimals: 8, tokenId: { mainnet: '0x9cd8fd4cae61e63a10ba7615780ee520', testnet: null } },
  { asset: 'zec', symbol: 'ZEC', name: 'Zcash', chain: 'zcash', token: false, min: 0.07, decimals: 8, tokenId: { mainnet: '0x1c994ad3381d31c86c8c2d74ed89a365', testnet: '0xc8e8047efa1400eb0b7b9bbee16b759d' } },
  { asset: 'virtual', symbol: 'VIRTUAL', name: 'Virtual', chain: 'base', token: true, min: 25, decimals: 18, tokenId: { mainnet: '0x85b8124314ae77b78b4b6f20ecd93149', testnet: '0x0740d272a61e2ee49107c96562b23934' } },
  { asset: 'avax', symbol: 'AVAX', name: 'Avalanche', chain: 'avalanche', token: false, min: 1.5, decimals: 18, tokenId: { mainnet: '0x730fc3855fb77d2aa5a19dd7891dbe80', testnet: '0xcc5da3a373f1e28955ab309b99293e58' } },
  { asset: 'ansem', symbol: 'ANSEM', name: 'Ansem', chain: 'solana', token: true, min: 400, decimals: null, tokenId: { mainnet: '0xa7e941cbc468d48b99dc6002f8f5042b', testnet: null } },
];

/** The assets a build offers: those whose spot token is known on its network. */
export function unitAssets(network: Network): readonly UnitAsset[] {
  return UNIT_ASSETS.filter((a) => a.tokenId[network] !== null);
}

/** A chain's name on the build's network. */
export function chainName(chain: UnitChain, network: Network): string {
  return network === 'testnet' ? UNIT_CHAINS[chain].testnet : UNIT_CHAINS[chain].name;
}

/* ------------------------------------------------------------ guardians -- */

/**
 * The guardians' public keys (docs, «Key Addresses», 1.11). On testnet the node Unit's page calls `unit-node` signs as
 * `node-1` (its example and the live API, 1.11) — the same key.
 */
export const GUARDIANS: Readonly<Record<Network, Readonly<Record<string, string>>>> = {
  mainnet: {
    'unit-node': '04dc6f89f921dc816aa69b687be1fcc3cc1d48912629abc2c9964e807422e1047e0435cb5ba0fa53cb9a57a9c610b4e872a0a2caedda78c4f85ebafcca93524061',
    'hl-node': '048633ea6ab7e40cdacf37d1340057e84bb9810de0687af78d031e9b07b65ad4ab379180ab55075f5c2ebb96dab30d2c2fab49d5635845327b6a3c27d20ba4755b',
    'field-node': '04ae2ab20787f816ea5d13f36c4c4f7e196e29e867086f3ce818abb73077a237f841b33ada5be71b83f4af29f333dedc5411ca4016bd52ab657db2896ef374ce99',
  },
  testnet: {
    'node-1': '04bab844e8620c4a1ec304df6284cd6fdffcde79b3330a7bffb1e4cecfee72d02a7c1f3a4415b253dc8d6ca2146db170e1617605cc8a4160f539890b8a24712152',
    'hl-node-testnet': '04502d20a0d8d8aaea9395eb46d50ad2d8278c1b3a3bcdc200d531253612be23f5f2e9709bf3a3a50d1447281fa81aca0bf2ac2a6a3cb8a12978381d73c24bb2d9',
    'field-node': '04e674a796ff01d6b74f4ee4079640729797538cdb4926ec333ce1bd18414ef7f22c1a142fd76dca120614045273f30338cd07d79bc99872c76151756aaec0f8e8',
  },
};

/** How many guardians must sign an address before it is shown: Unit's own threshold, 2 of 3. */
export const GUARDIAN_THRESHOLD = 2;

const hexBytes = (hex: string): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
};

function base64Bytes(text: string): Uint8Array<ArrayBuffer> | null {
  try {
    const raw = atob(text);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

const BECH32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const BECH32M_CONST = 0x2bc830a3;

function polymod(values: readonly number[]): number {
  const gen = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i += 1) if ((top >>> i) & 1) chk ^= gen[i]!;
  }
  return chk >>> 0;
}

/** A bech32m string's human part and 8-bit data, or null when its checksum or shape is wrong (BIP-350). */
export function bech32mDecode(text: string): Readonly<{ hrp: string; data: Uint8Array<ArrayBuffer> }> | null {
  if (text !== text.toLowerCase() || text.length > 90) return null;
  const at = text.lastIndexOf('1');
  if (at < 1 || at + 7 > text.length) return null;
  const hrp = text.slice(0, at);
  const values = [...text.slice(at + 1)].map((c) => BECH32.indexOf(c));
  if (values.some((v) => v < 0)) return null;
  const expanded = [...[...hrp].map((c) => c.charCodeAt(0) >> 5), 0, ...[...hrp].map((c) => c.charCodeAt(0) & 31), ...values];
  if (polymod(expanded) !== BECH32M_CONST) return null;
  let acc = 0;
  let bits = 0;
  const bytes: number[] = [];
  for (const v of values.slice(0, -6)) {
    acc = (acc << 5) | v;
    bits += 5;
    while (bits >= 8) {
      bits -= 8;
      bytes.push((acc >> bits) & 0xff);
    }
  }
  if (bits >= 5 || (acc & ((1 << bits) - 1)) !== 0) return null;
  return { hrp, data: Uint8Array.from(bytes) };
}

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

async function base58check(payload: Uint8Array<ArrayBuffer>): Promise<string> {
  const once = new Uint8Array(await crypto.subtle.digest('SHA-256', payload));
  const twice = new Uint8Array(await crypto.subtle.digest('SHA-256', once));
  const all = new Uint8Array(payload.length + 4);
  all.set(payload);
  all.set(twice.subarray(0, 4), payload.length);
  let n = 0n;
  for (const b of all) n = (n << 8n) | BigInt(b);
  let out = '';
  while (n > 0n) {
    out = BASE58[Number(n % 58n)] + out;
    n /= 58n;
  }
  for (const b of all) {
    if (b !== 0) break;
    out = `1${out}`;
  }
  return out;
}

/**
 * The transparent address of a Zcash TEX address (ZIP-320): the same 20-byte key hash as `t1…` (mainnet) or `tm…`
 * (testnet); null when it is not a valid TEX address of that network.
 */
export async function texToTransparent(address: string, network: Network): Promise<string | null> {
  const decoded = bech32mDecode(address);
  if (!decoded || decoded.hrp !== (network === 'testnet' ? 'textest' : 'tex') || decoded.data.length !== 20) return null;
  const payload = new Uint8Array(22);
  payload.set(network === 'testnet' ? [0x1d, 0x25] : [0x1c, 0xb8]);
  payload.set(decoded.data, 2);
  return base58check(payload);
}

/** What each guardian signs for a deposit address of `coinType` to the Hyperliquid address `destination`. */
export function guardianMessage(node: string, coinType: CoinType, destination: string, address: string): string {
  return `${node}:user-${coinType}-hyperliquid-${getAddress(destination)}-${address}`;
}

export type Verified = Readonly<{ ok: boolean; signed: number; of: number; nodes: Readonly<Record<string, boolean>> }>;

/**
 * Whether at least 2 of the network's 3 guardians signed this deposit address for this Hyperliquid address. A node not
 * on the network's list, a signature of the wrong length or a key that does not import counts as not signed.
 */
export async function verifyAddress(input: Readonly<{ network: Network; coinType: CoinType; destination: string; address: string; signatures: Readonly<Record<string, unknown>> }>): Promise<Verified> {
  const keys = GUARDIANS[input.network];
  let signedAs = input.address;
  if (input.coinType === 'zcash' && /^tex/.test(input.address)) {
    const transparent = await texToTransparent(input.address, input.network);
    if (!transparent) return { ok: false, signed: 0, of: Object.keys(keys).length, nodes: {} };
    signedAs = transparent;
  }
  const nodes: Record<string, boolean> = {};
  await Promise.all(
    Object.entries(keys).map(async ([node, hex]) => {
      const signature = input.signatures[node];
      const bytes = typeof signature === 'string' ? base64Bytes(signature) : null;
      if (!bytes || bytes.length !== 64) return (nodes[node] = false);
      try {
        const key = await crypto.subtle.importKey('raw', hexBytes(hex), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
        const message = new TextEncoder().encode(guardianMessage(node, input.coinType, input.destination, signedAs));
        nodes[node] = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes, message);
      } catch {
        nodes[node] = false;
      }
    }),
  );
  const signed = Object.values(nodes).filter(Boolean).length;
  return { ok: signed >= GUARDIAN_THRESHOLD, signed, of: Object.keys(keys).length, nodes };
}

/** The shape of an address on its chain — a last check that the API gave an address of the chain it was asked for. */
export function addressShape(coinType: CoinType, address: string, network: Network): boolean {
  if (coinType === 'ethereum') return /^0x[0-9a-fA-F]{40}$/.test(address);
  if (coinType === 'solana') return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address);
  if (coinType === 'bitcoin') return network === 'testnet' ? /^tb1[02-9ac-hj-np-z]{8,87}$/.test(address) : /^bc1[02-9ac-hj-np-z]{8,87}$/.test(address);
  return network === 'testnet' ? /^(textest1[02-9ac-hj-np-z]{8,87}|tm[1-9A-HJ-NP-Za-km-z]{33})$/.test(address) : /^(tex1[02-9ac-hj-np-z]{8,87}|t1[1-9A-HJ-NP-Za-km-z]{33})$/.test(address);
}

export type Fetch = typeof fetch;

/**
 * Why Unit gave no address or operations. The message is for logs; the page says `kind` in its own words, with
 * Unit's own words (`said`) or the HTTP status of a refusal that carried none.
 */
export class UnitError extends Error {
  readonly kind: 'silent' | 'refused' | 'unsigned';
  readonly said: string | null;
  readonly status: number | null;
  constructor(kind: 'silent' | 'refused' | 'unsigned', message: string, said: string | null = null, status: number | null = null) {
    super(message);
    this.kind = kind;
    this.said = said;
    this.status = status;
  }
}

/** How long Unit is waited for: a caller's own signal (the window closing) ends it sooner, never later. */
export const UNIT_TIMEOUT_MS = 12_000;

const timed = (signal: AbortSignal | undefined): AbortSignal => {
  const timeout = AbortSignal.timeout(UNIT_TIMEOUT_MS);
  if (!signal) return timeout;
  return typeof AbortSignal.any === 'function' ? AbortSignal.any([signal, timeout]) : signal;
};

async function getJson(url: string, fetchImpl: Fetch, signal?: AbortSignal): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchImpl(url, { signal: timed(signal), cache: 'no-store' });
  } catch {
    throw new UnitError('silent', 'Unit did not answer.');
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const said = typeof (body as { error?: unknown } | null)?.error === 'string' ? (body as { error: string }).error : null;
    throw new UnitError(response.status >= 500 || response.status === 429 ? 'silent' : 'refused', said ?? `Unit answered ${response.status}.`, said, response.status);
  }
  return body;
}

/**
 * An address the page may show: the asset, the address, how many guardians signed it — and their signatures as Unit gave
 * them, which travel with it (the server checks them again before it compiles a transfer to it, `givenAddress`).
 */
export type DepositAddress = Readonly<{ asset: UnitAsset; address: string; verified: Verified; signatures: Readonly<Record<string, string>> }>;

/** Unit's answer of `/gen` — or an address and signatures the page brought — checked: the chain's shape, then 2 of 3 guardians. */
async function checkedAnswer(network: Network, asset: UnitAsset, owner: string, body: { address?: unknown; signatures?: unknown } | null): Promise<DepositAddress> {
  const address = typeof body?.address === 'string' ? body.address : null;
  const raw = body?.signatures && typeof body.signatures === 'object' && !Array.isArray(body.signatures) ? (body.signatures as Record<string, unknown>) : null;
  const coinType = UNIT_CHAINS[asset.chain].coinType;
  if (!address || !raw || !addressShape(coinType, address, network)) throw new UnitError('unsigned', 'Unit’s answer is not an address of that network.');
  /* Only the network's own guardians, and only signatures that are text: nothing else travels on with the address. */
  const signatures: Record<string, string> = {};
  for (const node of Object.keys(GUARDIANS[network])) if (typeof raw[node] === 'string' && (raw[node] as string).length <= 200) signatures[node] = raw[node] as string;
  const verified = await verifyAddress({ network, coinType, destination: owner, address, signatures });
  if (!verified.ok) throw new UnitError('unsigned', `Only ${verified.signed} of ${verified.of} Unit guardians signed this address.`);
  return { asset, address, verified, signatures };
}

/**
 * The person's deposit address for an asset, with the guardians' signatures checked. Throws `UnitError` — «unsigned»
 * when fewer than 2 guardians signed it or it is not an address of that chain: the page never shows such an address.
 */
export async function depositAddress(network: Network, asset: UnitAsset, destination: string, fetchImpl: Fetch = fetch, signal?: AbortSignal): Promise<DepositAddress> {
  const owner = getAddress(destination);
  const body = (await getJson(`${UNIT_API[network]}/gen/${asset.chain}/hyperliquid/${asset.asset}/${owner}`, fetchImpl, signal)) as { address?: unknown; signatures?: unknown } | null;
  return checkedAnswer(network, asset, owner, body);
}

/**
 * An address the page brought with Unit's guardians' signatures, checked exactly as Unit's own answer is — without
 * asking Unit. The server compiles a transfer only to an address 2 of 3 guardians signed for this very account:
 * the page cannot make it send anywhere else, and the server needs no word from Unit — whose `/gen` refuses requests
 * from the US, where the site's functions run (seen 15.11.2026: every «Send from your wallet» failed there).
 */
export async function givenAddress(network: Network, asset: UnitAsset, destination: string, address: unknown, signatures: unknown): Promise<DepositAddress> {
  return checkedAnswer(network, asset, getAddress(destination), { address, signatures });
}

/* ---------------------------------------------------------- withdrawals -- */

/**
 * What each guardian signs for a withdrawal address (read against the live API on 16.11.2026): the protocol address on
 * Hyperliquid is an EVM one, so `user-ethereum-<destination chain>-<destination>-<Hyperliquid address as Unit wrote it>`.
 */
export function withdrawalMessage(node: string, chain: UnitChain, destination: string, address: string): string {
  return `${node}:user-ethereum-${chain}-${destination}-${address}`;
}

export type WithdrawalAddress = Readonly<{ asset: UnitAsset; destination: string; address: string; verified: Verified }>;

/**
 * Unit's withdrawal address on Hyperliquid for the person's own address on the asset's chain (`GET /gen/hyperliquid/
 * :chain/:asset/:dst`): every transfer above Unit's minimum to it leaves as the native coin to that address. Shown — and
 * sent to — only once 2 of 3 guardians signed it for exactly that destination. Throws `UnitError` as `depositAddress`.
 */
export async function withdrawalAddress(network: Network, asset: UnitAsset, destination: string, fetchImpl: Fetch = fetch, signal?: AbortSignal): Promise<WithdrawalAddress> {
  const coinType = UNIT_CHAINS[asset.chain].coinType;
  if (!addressShape(coinType, destination, network)) throw new UnitError('unsigned', 'Not an address of that network.');
  const body = (await getJson(`${UNIT_API[network]}/gen/hyperliquid/${asset.chain}/${asset.asset}/${destination}`, fetchImpl, signal)) as { address?: unknown; signatures?: unknown } | null;
  const address = typeof body?.address === 'string' && /^0x[0-9a-fA-F]{40}$/.test(body.address) ? body.address : null;
  const raw = body?.signatures && typeof body.signatures === 'object' && !Array.isArray(body.signatures) ? (body.signatures as Record<string, unknown>) : null;
  if (!address || !raw) throw new UnitError('unsigned', 'Unit’s answer is not a Hyperliquid address.');
  const keys = GUARDIANS[network];
  const nodes: Record<string, boolean> = {};
  await Promise.all(
    Object.entries(keys).map(async ([node, hex]) => {
      const bytes = typeof raw[node] === 'string' ? base64Bytes(raw[node] as string) : null;
      if (!bytes || bytes.length !== 64) return (nodes[node] = false);
      try {
        const key = await crypto.subtle.importKey('raw', hexBytes(hex), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
        nodes[node] = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes, new TextEncoder().encode(withdrawalMessage(node, asset.chain, destination, address)));
      } catch {
        nodes[node] = false;
      }
    }),
  );
  const signed = Object.values(nodes).filter(Boolean).length;
  const verified = { ok: signed >= GUARDIAN_THRESHOLD, signed, of: Object.keys(keys).length, nodes };
  if (!verified.ok) throw new UnitError('unsigned', `Only ${signed} of ${verified.of} Unit guardians signed this address.`);
  return { asset, destination, address: getAddress(address), verified };
}

/* ----------------------------------------------------------- operations -- */

export type OperationState =
  | 'sourceTxDiscovered'
  | 'waitForSrcTxFinalization'
  | 'buildingDstTx'
  | 'additionalChecks'
  | 'signTx'
  | 'broadcastTx'
  | 'waitForDstTxFinalization'
  | 'readyForWithdrawQueue'
  | 'queuedForWithdraw'
  | 'done'
  | 'failure';

export type Operation = Readonly<{
  id: string;
  createdAt: number | null;
  chain: UnitChain;
  asset: string;
  /** In the asset's own units, or null when its decimals are not known. */
  amount: number | null;
  state: OperationState | 'unknown';
  confirmations: number | null;
  sourceTx: string;
  protocolAddress: string;
}>;

const CHAINS = new Set(Object.keys(UNIT_CHAINS));
const STATES = new Set<string>(['sourceTxDiscovered', 'waitForSrcTxFinalization', 'buildingDstTx', 'additionalChecks', 'signTx', 'broadcastTx', 'waitForDstTxFinalization', 'readyForWithdrawQueue', 'queuedForWithdraw', 'done', 'failure']);

/** An amount in the smallest units as a number of whole ones — exact enough for a line on screen. */
export function fromUnits(raw: string, decimals: number): number | null {
  if (!/^\d+(\.\d+)?$/.test(raw)) return null;
  const whole = raw.split('.')[0]!;
  const padded = whole.padStart(decimals + 1, '0');
  return Number(`${padded.slice(0, -decimals || undefined)}.${decimals ? padded.slice(-decimals) : '0'}`);
}

/** `/operations/:address`: the deposits to Hyperliquid, newest first; an entry of another shape is left out. Null when not that answer. */
export function parseOperations(body: unknown): readonly Operation[] | null {
  const list = (body as { operations?: unknown } | null)?.operations;
  if (!Array.isArray(list)) return null;
  const out: Operation[] = [];
  for (const raw of list) {
    const op = raw as Record<string, unknown> | null;
    if (!op || op.destinationChain !== 'hyperliquid' || typeof op.sourceChain !== 'string' || !CHAINS.has(op.sourceChain) || typeof op.asset !== 'string') continue;
    const chain = op.sourceChain as UnitChain;
    const asset = UNIT_ASSETS.find((a) => a.asset === op.asset && a.chain === chain) ?? null;
    const created = typeof op.opCreatedAt === 'string' ? Date.parse(op.opCreatedAt) : Number.NaN;
    const sourceTx = typeof op.sourceTxHash === 'string' ? op.sourceTxHash : '';
    out.push({
      id: typeof op.operationId === 'string' && op.operationId ? op.operationId : sourceTx,
      createdAt: Number.isFinite(created) ? created : null,
      chain,
      asset: op.asset,
      amount: asset?.decimals != null && typeof op.sourceAmount === 'string' ? fromUnits(op.sourceAmount, asset.decimals) : null,
      state: typeof op.state === 'string' && STATES.has(op.state) ? (op.state as OperationState) : 'unknown',
      confirmations: typeof op.sourceTxConfirmations === 'number' ? op.sourceTxConfirmations : null,
      sourceTx,
      protocolAddress: typeof op.protocolAddress === 'string' ? op.protocolAddress : '',
    });
  }
  return out.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

/** A withdrawal through Unit: to which chain, its state, and the native transaction once Unit sent it. */
export type Withdrawal = Readonly<{ id: string; createdAt: number | null; chain: UnitChain; asset: string; state: OperationState | 'unknown'; destinationTx: string }>;

/** `/operations/:address`'s withdrawals — from Hyperliquid to a chain Unit serves — newest first; null when not that answer. */
export function parseWithdrawals(body: unknown): readonly Withdrawal[] | null {
  const list = (body as { operations?: unknown } | null)?.operations;
  if (!Array.isArray(list)) return null;
  const out: Withdrawal[] = [];
  for (const raw of list) {
    const op = raw as Record<string, unknown> | null;
    if (!op || op.sourceChain !== 'hyperliquid' || typeof op.destinationChain !== 'string' || !CHAINS.has(op.destinationChain) || typeof op.asset !== 'string') continue;
    const created = typeof op.opCreatedAt === 'string' ? Date.parse(op.opCreatedAt) : Number.NaN;
    const destinationTx = typeof op.destinationTxHash === 'string' ? op.destinationTxHash : '';
    const sourceTx = typeof op.sourceTxHash === 'string' ? op.sourceTxHash : '';
    out.push({
      id: typeof op.operationId === 'string' && op.operationId ? op.operationId : sourceTx || destinationTx,
      createdAt: Number.isFinite(created) ? created : null,
      chain: op.destinationChain as UnitChain,
      asset: op.asset,
      state: typeof op.state === 'string' && STATES.has(op.state) ? (op.state as OperationState) : 'unknown',
      destinationTx,
    });
  }
  return out.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

export async function readWithdrawals(network: Network, owner: string, fetchImpl: Fetch = fetch, signal?: AbortSignal): Promise<readonly Withdrawal[]> {
  const ops = parseWithdrawals(await getJson(`${UNIT_API[network]}/operations/${getAddress(owner)}`, fetchImpl, signal));
  if (!ops) throw new UnitError('silent', 'Unit’s operations are not the answer it documents.');
  return ops;
}

/** A withdrawal's native transaction on its chain's explorer (Solscan, mempool, Etherscan…), or null before Unit sent it. */
export function withdrawalLink(w: Withdrawal, network: Network): string | null {
  const hash = w.destinationTx.split(':')[0] ?? '';
  if (!/^[0-9A-Za-z]{16,128}$/.test(hash)) return null;
  return UNIT_CHAINS[w.chain].tx[network].replace('{tx}', hash);
}

export async function readOperations(network: Network, destination: string, fetchImpl: Fetch = fetch, signal?: AbortSignal): Promise<readonly Operation[]> {
  const ops = parseOperations(await getJson(`${UNIT_API[network]}/operations/${getAddress(destination)}`, fetchImpl, signal));
  if (!ops) throw new UnitError('silent', 'Unit’s operations are not the answer it documents.');
  return ops;
}

/** Confirmations Unit waits for on each chain (docs, «API», 1.11) — said beside a deposit still confirming. */
export const CONFIRMATIONS: Readonly<Record<UnitChain, number>> = { bitcoin: 3, ethereum: 14, solana: 32, plasma: 3, monad: 5, zcash: 100, avalanche: 15, base: 140 };

/** Where a deposit is: a key of the `wallet` words (`unit.operation.*`) and the values it says. */
export type OperationStage = Readonly<{
  key: 'seen' | 'confirming' | 'confirmingCount' | 'signing' | 'arriving' | 'arrived' | 'failed' | 'other';
  values: Readonly<{ chain: string; done?: number; of?: number }>;
}>;

export function operationStage(op: Operation, network: Network): OperationStage {
  const chain = chainName(op.chain, network);
  switch (op.state) {
    case 'sourceTxDiscovered':
      return { key: 'seen', values: { chain } };
    case 'waitForSrcTxFinalization':
      return op.confirmations !== null ? { key: 'confirmingCount', values: { chain, done: Math.min(op.confirmations, CONFIRMATIONS[op.chain]), of: CONFIRMATIONS[op.chain] } } : { key: 'confirming', values: { chain } };
    case 'buildingDstTx':
    case 'additionalChecks':
    case 'signTx':
      return { key: 'signing', values: { chain } };
    case 'broadcastTx':
    case 'waitForDstTxFinalization':
      return { key: 'arriving', values: { chain } };
    case 'done':
      return { key: 'arrived', values: { chain } };
    case 'failure':
      return { key: 'failed', values: { chain } };
    default:
      return { key: 'other', values: { chain } };
  }
}

/** A deposit on its way: not arrived, not failed. */
export const underWay = (op: Operation) => op.state !== 'done' && op.state !== 'failure';

/** The source transaction on its chain's explorer: a Bitcoin output «txid:vout», an EVM «hash:trace», a Solana «sig:dest». */
export function txLink(op: Operation, network: Network): string | null {
  const hash = op.sourceTx.split(':')[0] ?? '';
  if (!/^[0-9A-Za-z]+$/.test(hash)) return null;
  return UNIT_CHAINS[op.chain].tx[network].replace('{tx}', hash);
}

/* ----------------------------------------------------------------- fees -- */

/** A chain's deposit time and network fee in, and Unit's network fee back (`feeOut`) — each in the chain's own coin. */
export type ChainFee = Readonly<{ eta: string | null; fee: number | null; feeOut?: number | null; etaOut?: string | null }>;

/**
 * `/v2/estimate-fees`: each chain's deposit time and network fee in its own coin — a token's (SPL, ERC-20) fee is not in
 * its own units, so the page names the fee for a chain's own coin only.
 */
export function parseFees(body: unknown): Readonly<Partial<Record<UnitChain, ChainFee>>> {
  const all = body && typeof body === 'object' ? (body as Record<string, Record<string, unknown> | undefined>) : {};
  const out: Partial<Record<UnitChain, ChainFee>> = {};
  for (const chain of Object.keys(UNIT_CHAINS) as UnitChain[]) {
    const entry = all[chain];
    if (!entry || typeof entry !== 'object') continue;
    const eta = typeof entry.depositEta === 'string' && /^\d+[smh]$/.test(entry.depositEta) ? entry.depositEta : null;
    const fee = typeof entry['deposit-fee-in-units'] === 'number' && Number.isFinite(entry['deposit-fee-in-units']) && entry['deposit-fee-in-units'] >= 0 ? entry['deposit-fee-in-units'] : null;
    const etaOut = typeof entry.withdrawalEta === 'string' && /^\d+[smh]$/.test(entry.withdrawalEta) ? entry.withdrawalEta : null;
    const feeOut = typeof entry['withdrawal-fee-in-units'] === 'number' && Number.isFinite(entry['withdrawal-fee-in-units']) && entry['withdrawal-fee-in-units'] >= 0 ? entry['withdrawal-fee-in-units'] : null;
    out[chain] = { eta, fee, feeOut, etaOut };
  }
  return out;
}

export async function readFees(network: Network, fetchImpl: Fetch = fetch, signal?: AbortSignal): Promise<Readonly<Partial<Record<UnitChain, ChainFee>>>> {
  return parseFees(await getJson(`${UNIT_API[network]}/v2/estimate-fees`, fetchImpl, signal));
}

/** Unit's «31m» as the values of the page's words (`deposit.eta`: «≈ 31 min»): the number as Unit wrote it, its unit. */
export function etaParts(eta: string | null): Readonly<{ n: string; unit: 's' | 'm' | 'h' }> | null {
  const m = eta?.match(/^(\d+)([smh])$/);
  if (!m) return null;
  return { n: m[1]!, unit: m[2] as 's' | 'm' | 'h' };
}
