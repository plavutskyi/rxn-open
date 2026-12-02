/**
 * Solana and EVM chains into Hyperliquid through Relay (relay.link) — the router the research picked (Relay, LI.FI,
 * deBridge, Mayan and Across compared): USDC lands straight on the person's
 * Hyperliquid account (HyperCore chain 1337), at any recipient, from Solana (SOL, USDC) and EVM chains, about 0.03 % on
 * USDC, no fee of the app unless one is asked for — RXN asks for none.
 *
 * How the money moves: the person's funds go into Relay's depository on the source chain; a solver pays the USDC on
 * Hyperliquid from its own money and is repaid from the depository once Relay's chain proves the fill. A failed order
 * is refunded on the source chain to `refundTo` — always the sender here.
 *
 * The server asks Relay (`app/api/deposit/route.ts`), so a Relay key stays on the server and the page's policy names no
 * new site. Relay's answer is checked before the page sees it (`checkQuote`) — its summary (the recipient is the person's
 * account, USDC on Hyperliquid, the amount in, no app fee, a slippage floor) and, above all, what the person actually
 * signs: each EVM transaction decoded — Relay's depository (`depositNative` / `depositErc20`, the person as depositor,
 * exactly the amount) or the token's `approve` to Relay's own contracts for no more than the amount; each permit Circle's
 * USDC `ReceiveWithAuthorization` on the chain asked, from the person to Relay's approval proxy, exactly the amount; each
 * Solana instruction Relay's depository program alone (`deposit_native` / `deposit_token`), the person its only signer and
 * depositor, exactly the amount, the right mint and vault. Relay's contracts are pinned here, never read from Relay. An
 * answer that fails any of it is refused, never shown — the most a wrong Relay could take is the amount asked, into
 * Relay's own depository.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { decodeFunctionData, erc20Abi, type Hex } from 'viem';
import { isEvmAddress } from '../../engine/address.ts';
import { RELAY_REFERRER } from '../bridge/fees.ts';
import { isSolanaAddress, type SolanaInstruction } from './solana-tx.ts';

export const RELAY_API = 'https://api.relay.link';
export const HYPERLIQUID_CHAIN = 1337;
export const SOLANA_CHAIN = 792703809;
/** Relay's names for USDC on Hyperliquid: the perps balance, and spot's USDC by its token id. */
export const PERPS_USDC = '0x00000000000000000000000000000000';
export const SPOT_USDC = '0x6d1e7cde53ba9467b783cb7c530ce054';
const EVM_NATIVE = '0x0000000000000000000000000000000000000000';
const SOL_NATIVE = '11111111111111111111111111111111';

/**
 * Relay's own contracts on each EVM chain offered (Relay's `/chains` and «Contract Addresses», 1.11 — today the same
 * addresses on all of them): the v2 depository the person deposits into, and the approval proxies — v3, and v3.2 since
 * Relay's switch on 26.10 — a USDC permit names. Pinned by chain: an answer naming any other contract is refused.
 */
const DEPOSITORY_V2 = '0x4cd00e387622c35bddb9b4c962c136462338bc31';
const PROXIES_V3 = ['0xccc88a9d1b4ed6b0eaba998850414b24f1c315be', '0x5567954cd026cebfe486062cb75848e0f1c12e58'] as const;
export const RELAY_EVM: Readonly<Record<number, Readonly<{ depository: string; proxies: readonly string[] }>>> = {
  1: { depository: DEPOSITORY_V2, proxies: PROXIES_V3 },
  10: { depository: DEPOSITORY_V2, proxies: PROXIES_V3 },
  56: { depository: DEPOSITORY_V2, proxies: PROXIES_V3 },
  137: { depository: DEPOSITORY_V2, proxies: PROXIES_V3 },
  8453: { depository: DEPOSITORY_V2, proxies: PROXIES_V3 },
  42161: { depository: DEPOSITORY_V2, proxies: PROXIES_V3 },
};
/** Relay's Solana depository: its program, its config account and its vault (`/chains`, «SVM Depository Reference», 1.11). */
export const RELAY_SOLANA_PROGRAM = '99vQwtBwYtrqqD9YSXbdum3KBdxPAVxYTaQ3cfnJSrN2';
export const RELAY_SOLANA_DEPOSITORY = 'Dodg2HifwU8rmaVVyMyUZDGTRbqAJTyVYxXPwcbNpBKc';
export const RELAY_SOLANA_VAULT = '7uTT8Xi5RWXzy7h9XL244GRgEycDYDhLjr3ZyNdXi8pZ';
const SOLANA_PROGRAMS = { system: '11111111111111111111111111111111', token: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', ata: 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL' } as const;

/**
 * The only sets of steps RXN takes, in order — each moves the amount asked once: a chain's own coin — its deposit; a
 * token — its permit, or its deposit (an allowance already there), or an approval and then the deposit; Solana — its
 * deposit. A step repeated, or out of order, is refused.
 */
const SHAPES: Readonly<Record<'native' | 'token' | 'solana', readonly string[]>> = {
  native: ['deposit'],
  token: ['authorize1', 'deposit', 'approve,deposit', 'approval,deposit'],
  solana: ['deposit'],
};

/**
 * Whether Relay's answer asks for a signature — a refused permit quote of this kind is asked again as an approval and a
 * deposit, whatever the signature's shape was (Relay's newer proxy adds a second one RXN cannot read).
 */
export function asksSignature(body: unknown): boolean {
  const steps = record(body)?.steps;
  return Array.isArray(steps) && steps.some((st) => record(st)?.kind === 'signature');
}
/** Anchor's discriminators: the first 8 bytes of sha256(«global:deposit_native») and (…deposit_token). */
const SOLANA_DEPOSIT = { native: '0d9e0ddf5fd51c06', token: '0b9c60da27a3b413' } as const;

const DEPOSITORY_ABI = [
  { type: 'function', name: 'depositNative', stateMutability: 'payable', inputs: [{ name: 'depositor', type: 'address' }, { name: 'id', type: 'bytes32' }], outputs: [] },
  { type: 'function', name: 'depositErc20', stateMutability: 'nonpayable', inputs: [{ name: 'depositor', type: 'address' }, { name: 'token', type: 'address' }, { name: 'amount', type: 'uint256' }, { name: 'id', type: 'bytes32' }], outputs: [] },
] as const;

/** USDC's EIP-3009 `ReceiveWithAuthorization`, field for field: a permit with anything else in it is refused. */
const RECEIVE_WITH_AUTHORIZATION = [
  { name: 'from', type: 'address' },
  { name: 'to', type: 'address' },
  { name: 'value', type: 'uint256' },
  { name: 'validAfter', type: 'uint256' },
  { name: 'validBefore', type: 'uint256' },
  { name: 'nonce', type: 'bytes32' },
];
/** The longest a permit may stay valid. */
const PERMIT_LIFE_S = 86_400;
/** The least Relay's slippage may leave of what it says arrives. */
const MIN_FILL = 0.95;

export type RouteChain = Readonly<{ chainId: number; name: string; native: string; rpc: string; rpcs?: readonly string[]; explorer: string; vm: 'evm' | 'svm' }>;

/** The chains the window offers, with what a wallet needs to move to one it does not know (it talks to the node, never the page). */
export const ROUTE_CHAINS: readonly RouteChain[] = [
  { chainId: SOLANA_CHAIN, name: 'Solana', native: 'SOL', rpc: '', explorer: 'https://solscan.io', vm: 'svm' },
  { chainId: 8453, name: 'Base', native: 'ETH', rpc: 'https://mainnet.base.org', explorer: 'https://basescan.org', vm: 'evm' },
  { chainId: 1, name: 'Ethereum', native: 'ETH', rpc: 'https://ethereum-rpc.publicnode.com', explorer: 'https://etherscan.io', vm: 'evm' },
  { chainId: 42161, name: 'Arbitrum', native: 'ETH', rpc: 'https://arb1.arbitrum.io/rpc', explorer: 'https://arbiscan.io', vm: 'evm' },
  { chainId: 10, name: 'Optimism', native: 'ETH', rpc: 'https://mainnet.optimism.io', explorer: 'https://optimistic.etherscan.io', vm: 'evm' },
  /* polygon-rpc.com answered 401 on 20.11.2026 (its key disabled): the node Polymarket's own client names, then publicnode. */
  { chainId: 137, name: 'Polygon', native: 'POL', rpc: 'https://polygon.drpc.org', rpcs: ['https://polygon-bor-rpc.publicnode.com'], explorer: 'https://polygonscan.com', vm: 'evm' },
  { chainId: 56, name: 'BNB Chain', native: 'BNB', rpc: 'https://bsc-dataseed.bnbchain.org', explorer: 'https://bscscan.com', vm: 'evm' },
];

export type RouteSource = Readonly<{ id: string; chainId: number; symbol: string; currency: string; decimals: number; native: boolean }>;

/**
 * What the window sends from: each chain's own coin and Circle's USDC (whose permit lets one signature move it). A token
 * is named by its contract — the person picks a symbol, Relay is asked for this address and nothing else.
 */
export const ROUTE_SOURCES: readonly RouteSource[] = [
  { id: 'solana-usdc', chainId: SOLANA_CHAIN, symbol: 'USDC', currency: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', decimals: 6, native: false },
  { id: 'solana-sol', chainId: SOLANA_CHAIN, symbol: 'SOL', currency: SOL_NATIVE, decimals: 9, native: true },
  { id: 'base-usdc', chainId: 8453, symbol: 'USDC', currency: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', decimals: 6, native: false },
  { id: 'base-eth', chainId: 8453, symbol: 'ETH', currency: EVM_NATIVE, decimals: 18, native: true },
  { id: 'ethereum-usdc', chainId: 1, symbol: 'USDC', currency: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', decimals: 6, native: false },
  { id: 'ethereum-eth', chainId: 1, symbol: 'ETH', currency: EVM_NATIVE, decimals: 18, native: true },
  { id: 'arbitrum-eth', chainId: 42161, symbol: 'ETH', currency: EVM_NATIVE, decimals: 18, native: true },
  { id: 'optimism-usdc', chainId: 10, symbol: 'USDC', currency: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85', decimals: 6, native: false },
  { id: 'optimism-eth', chainId: 10, symbol: 'ETH', currency: EVM_NATIVE, decimals: 18, native: true },
  { id: 'polygon-usdc', chainId: 137, symbol: 'USDC', currency: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', decimals: 6, native: false },
  { id: 'bnb-bnb', chainId: 56, symbol: 'BNB', currency: EVM_NATIVE, decimals: 18, native: true },
];

export const chainOf = (chainId: number): RouteChain | null => ROUTE_CHAINS.find((c) => c.chainId === chainId) ?? null;
/**
 * What a card provider sells into the person's wallet: Circle's USDC on Arbitrum, moved on by its permit — one
 * signature, no gas, so a wallet that holds no ETH can send it. Not among the window's sources (`ROUTE_SOURCES`): USDC
 * on Arbitrum a wallet pays gas for goes by Hyperliquid's own bridge. A source only in a build with `RXN_PRIVY`.
 */
export const CARD_SOURCE: RouteSource = { id: 'arbitrum-usdc', chainId: 42161, symbol: 'USDC', currency: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', decimals: 6, native: false };
const CARD_ON: boolean = process.env.NEXT_PUBLIC_RXN_PRIVY === 'on';

/** The source a quote is asked for by its id; `card` — whether the build has the card way, the build's own word unless a test gives its own. */
export const sourceOf = (id: unknown, card: boolean = CARD_ON): RouteSource | null => ROUTE_SOURCES.find((s) => s.id === id) ?? (card && id === CARD_SOURCE.id ? CARD_SOURCE : null);

/** A typed amount in the source's smallest units, or null when it is not a plain positive amount within its decimals. */
export function baseUnits(text: unknown, decimals: number): bigint | null {
  if (typeof text !== 'string') return null;
  const m = text.trim().match(/^(0|[1-9]\d{0,15})(?:\.(\d+))?$/);
  if (!m || (m[2]?.length ?? 0) > decimals) return null;
  const units = BigInt(m[1]!) * 10n ** BigInt(decimals) + BigInt((m[2] ?? '').padEnd(decimals, '0') || '0');
  return units > 0n ? units : null;
}

export type QuoteAsk = Readonly<{ source: RouteSource; units: bigint; owner: string; sender: string; unified: boolean }>;

/** Why an ask is refused before Relay is asked — or the ask. EVM: the sender is the account itself (refunds come back to it). */
export function askOf(body: unknown): QuoteAsk | string {
  const b = body as { source?: unknown; amount?: unknown; owner?: unknown; sender?: unknown; unified?: unknown } | null;
  const source = sourceOf(b?.source);
  if (!source) return 'Unknown source.';
  const units = baseUnits(b?.amount, source.decimals);
  if (units === null) return 'Not an amount.';
  if (!isEvmAddress(b?.owner)) return 'Not an account.';
  const vm = chainOf(source.chainId)?.vm;
  if (vm === 'svm' ? !isSolanaAddress(b?.sender) : !isEvmAddress(b?.sender) || (b?.sender as string).toLowerCase() !== (b?.owner as string).toLowerCase()) return 'Not a sender.';
  return { source, units, owner: (b!.owner as string).toLowerCase(), sender: vm === 'svm' ? (b!.sender as string) : (b!.sender as string).toLowerCase(), unified: b?.unified === true };
}

/**
 * Relay's quote request: USDC on Hyperliquid for the account — spot's for a unified account (its margin), perps' otherwise.
 * An EVM token goes by its permit (one signature, no gas) unless `permit` is false: an approval and a deposit then.
 * RXN's mark (`referrer`) as on the bridge's quotes — a label, no fee (`checkQuote` refuses any).
 */
export function quoteRequest(ask: QuoteAsk, permit = true): Record<string, unknown> {
  const evmUsdc = permit && chainOf(ask.source.chainId)?.vm === 'evm' && !ask.source.native;
  return {
    user: ask.sender,
    recipient: ask.owner,
    originChainId: ask.source.chainId,
    destinationChainId: HYPERLIQUID_CHAIN,
    originCurrency: ask.source.currency,
    destinationCurrency: ask.unified ? SPOT_USDC : PERPS_USDC,
    amount: ask.units.toString(),
    tradeType: 'EXACT_INPUT',
    refundTo: ask.sender,
    ...(evmUsdc ? { usePermit: true } : {}),
    referrer: RELAY_REFERRER,
  };
}

export type EvmTx = Readonly<{ from: string; to: string; data: string; value: string; chainId: number }>;
export type TypedData = Readonly<{ domain: Record<string, unknown>; types: Record<string, unknown>; primaryType: string; message: Record<string, unknown> }>;
export type PermitPost = Readonly<{ kind: string; requestId: string; api: string | null }>;

export type RouteStep =
  | Readonly<{ kind: 'evm-tx'; id: string; tx: EvmTx }>
  | Readonly<{ kind: 'evm-sign'; id: string; typed: TypedData; post: PermitPost }>
  | Readonly<{ kind: 'solana'; id: string; instructions: readonly SolanaInstruction[]; lookupTables: readonly string[] }>;

/**
 * A step as the page gets it: a Solana step already compiled by the server into one unsigned transaction (base64), with
 * the slot its blockhash was read at (`minContextSlot`, for the wallet's node) once compiled for the press.
 */
export type ReadyStep = Exclude<RouteStep, { kind: 'solana' }> | Readonly<{ kind: 'solana-tx'; id: string; transaction: string | null; minContextSlot?: number }>;

export type RouteQuote = Readonly<{
  requestId: string;
  source: string;
  /** What arrives on Hyperliquid, in USDC, and the least the solver may fill (Relay's slippage). */
  receive: number;
  receiveMin: number;
  /** Relay's own fee, and the networks' — the source chain's gas and the gas Relay pays on Hyperliquid — in dollars; null when Relay did not say. */
  relayFeeUsd: number | null;
  gasUsd: number | null;
  seconds: number | null;
  steps: readonly RouteStep[];
}>;

const HEX32 = /^0x[0-9a-fA-F]{64}$/;
const STEP_IDS = new Set(['approve', 'approval', 'deposit', 'authorize1']);
const PERMIT_KINDS = new Set(['eip3009']);
const PERMIT_APIS = new Set(['bridge', 'swap', 'user-swap']);

const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const same = (a: unknown, b: string) => typeof a === 'string' && a.toLowerCase() === b.toLowerCase();
/** A wei amount as Relay writes it — decimal digits — or a 0x hex one; anything else is not an amount. */
const units = (v: unknown): bigint | null => {
  if (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0) return BigInt(v);
  if (typeof v !== 'string' || !/^(\d+|0x[0-9a-fA-F]+)$/.test(v)) return null;
  return BigInt(v);
};

/**
 * Relay's answer checked against the ask and cut to what the page needs. A string — why it is refused; the page shows
 * nothing of a refused quote.
 */
export function checkQuote(ask: QuoteAsk, body: unknown, nowS: number = Math.floor(Date.now() / 1000)): RouteQuote | string {
  const b = record(body);
  if (!b) return 'Relay’s answer is not a quote.';
  if (typeof b.message === 'string' && !Array.isArray(b.steps)) return b.message.slice(0, 160);
  const details = record(b.details);
  const out = record(record(details?.currencyOut)?.currency);
  const inn = record(details?.currencyIn);
  if (!details || !out || !inn) return 'Relay’s quote has no details.';
  if (!same(details.recipient, ask.owner)) return 'Relay’s quote pays another account.';
  if (out.chainId !== HYPERLIQUID_CHAIN || !same(out.address, ask.unified ? SPOT_USDC : PERPS_USDC)) return 'Relay’s quote does not pay USDC on Hyperliquid.';
  const inCurrency = record(inn.currency);
  if (inCurrency?.chainId !== ask.source.chainId || !same(inCurrency.address, ask.source.currency) || units(inn.amount) !== ask.units) return 'Relay’s quote takes something else.';
  const appFee = record(record(b.fees)?.app);
  if (appFee && units(appFee.amount) !== 0n) return 'Relay’s quote carries an app fee.';
  const outAmount = record(details.currencyOut);
  const receive = num(outAmount?.amountFormatted);
  const minUnits = units(outAmount?.minimumAmount);
  const outDecimals = num(out.decimals);
  if (receive === null || receive <= 0 || minUnits === null || outDecimals === null) return 'Relay’s quote has no amount out.';
  const receiveMin = Number(minUnits) / 10 ** outDecimals;
  if (receiveMin < receive * MIN_FILL || receiveMin > receive) return 'Relay’s quote leaves too much to slippage.';
  const vm = chainOf(ask.source.chainId)!.vm;

  const steps: RouteStep[] = [];
  let requestId: string | null = null;
  for (const raw of Array.isArray(b.steps) ? b.steps : []) {
    const step = record(raw);
    const id = typeof step?.id === 'string' ? step.id : '';
    if (!step || !STEP_IDS.has(id)) return `Relay asks for a step RXN does not take («${id}»).`;
    if (typeof step.requestId !== 'string' || !HEX32.test(step.requestId)) return 'Relay’s step names no order.';
    /* Every step belongs to the one order the page follows. */
    if ((requestId ??= step.requestId.toLowerCase()) !== step.requestId.toLowerCase()) return 'Relay’s steps belong to different orders.';
    const items = Array.isArray(step.items) ? step.items : [];
    if (items.length !== 1) return 'Relay’s step is not one action.';
    const data = record(record(items[0])?.data);
    if (!data) return 'Relay’s step has no data.';
    const checked = step.kind === 'transaction' && vm === 'evm' ? evmTx(ask, id, data) : step.kind === 'transaction' && vm === 'svm' ? solanaTx(ask, id, data) : step.kind === 'signature' && vm === 'evm' ? permit(ask, id, data, requestId, nowS) : 'Relay asks for a step RXN does not take.';
    if (typeof checked === 'string') return checked;
    steps.push(checked);
  }
  /* The set of steps, not only each step: the amount moves once. */
  const shape = SHAPES[vm === 'svm' ? 'solana' : ask.source.native ? 'native' : 'token'];
  if (!requestId || !shape.includes(steps.map((st) => st.id).join(','))) return 'Relay’s steps are not one deposit.';
  /* Relay's own fee is its service; the gas it pays on Hyperliquid (with Hyperliquid's $1 activation of a new account)
     and the source chain's gas are the networks'. What Relay does not say is left unsaid. */
  const fees = record(b.fees);
  const usd = (name: string) => num(record(fees?.[name])?.amountUsd);
  const gas = usd('gas');
  const relayerGas = usd('relayerGas');
  const seconds = num(details.timeEstimate);
  return {
    requestId: requestId!,
    source: ask.source.id,
    receive,
    receiveMin,
    relayFeeUsd: usd('relayerService'),
    gasUsd: gas !== null && relayerGas !== null ? gas + relayerGas : null,
    seconds: seconds !== null && seconds > 0 ? seconds : null,
    steps,
  };
}

type StepData = Record<string, unknown>;

function decode(abi: readonly unknown[], data: Hex): Readonly<{ functionName: string; args: readonly unknown[] }> | null {
  try {
    const call = decodeFunctionData({ abi: abi as never, data }) as unknown as { functionName: string; args?: readonly unknown[] };
    return { functionName: call.functionName, args: call.args ?? [] };
  } catch {
    return null;
  }
}

/** An EVM transaction, decoded: Relay's depository with the person as depositor and exactly the amount, or the token's approval to Relay for no more than it. */
function evmTx(ask: QuoteAsk, id: string, data: StepData): RouteStep | string {
  const value = units(data.value ?? '0');
  const to = typeof data.to === 'string' ? data.to.toLowerCase() : '';
  if (!same(data.from, ask.sender) || data.chainId !== ask.source.chainId || !isEvmAddress(to) || typeof data.data !== 'string' || !/^0x[0-9a-fA-F]*$/.test(data.data) || value === null) return 'Relay’s transaction is not the one asked for.';
  const calldata = data.data as Hex;
  const relay = RELAY_EVM[ask.source.chainId];
  if (!relay) return 'Relay’s transaction is on a chain RXN does not send from.';
  const step: RouteStep = { kind: 'evm-tx', id, tx: { from: ask.sender, to, data: calldata, value: `0x${value.toString(16)}`, chainId: ask.source.chainId } };
  if (ask.source.native) {
    if (id !== 'deposit' || to !== relay.depository) return 'Relay’s transaction goes somewhere RXN does not send.';
    const call = decode(DEPOSITORY_ABI, calldata);
    if (call?.functionName !== 'depositNative' || !same(call.args[0], ask.sender)) return 'Relay’s deposit is not the person’s.';
    if (value !== ask.units) return 'Relay’s transaction sends another amount.';
    return step;
  }
  if (value !== 0n) return 'Relay’s transaction sends more than asked.';
  if (id === 'approve' || id === 'approval') {
    if (!same(to, ask.source.currency)) return 'Relay’s approval is not for the coin asked.';
    const call = decode(erc20Abi, calldata);
    const [spender, amount] = (call?.args ?? []) as readonly [unknown, unknown];
    if (call?.functionName !== 'approve' || typeof amount !== 'bigint') return 'Relay’s approval is not an approval.';
    /* The deposit that follows pulls the tokens through the depository: the approval is the depository's alone. */
    if (!same(spender, relay.depository) || amount > ask.units) return 'Relay’s approval goes beyond the deposit.';
    return step;
  }
  if (id !== 'deposit' || to !== relay.depository) return 'Relay’s transaction goes somewhere RXN does not send.';
  const call = decode(DEPOSITORY_ABI, calldata);
  const [depositor, token, amount] = (call?.args ?? []) as readonly [unknown, unknown, unknown];
  if (call?.functionName !== 'depositErc20' || !same(depositor, ask.sender) || !same(token, ask.source.currency) || amount !== ask.units) return 'Relay’s deposit is not the person’s.';
  return step;
}

/** A permit: Circle's USDC `ReceiveWithAuthorization` on the chain asked, from the person to Relay's approval proxy, exactly the amount, for a day at most. */
function permit(ask: QuoteAsk, id: string, data: StepData, requestId: string, nowS: number): RouteStep | string {
  const sign = record(data.sign);
  const post = record(data.post);
  const body = record(post?.body);
  const domain = record(sign?.domain);
  const message = record(sign?.value);
  const types = record(sign?.types);
  if (id !== 'authorize1' || ask.source.native || sign?.signatureKind !== 'eip712' || !domain || !message || !types || sign.primaryType !== 'ReceiveWithAuthorization') return 'Relay asks for a signature RXN does not take.';
  if (Object.keys(types).some((name) => name !== 'ReceiveWithAuthorization' && name !== 'EIP712Domain') || JSON.stringify(types.ReceiveWithAuthorization) !== JSON.stringify(RECEIVE_WITH_AUTHORIZATION)) return 'Relay’s permit is not USDC’s.';
  if (num(domain.chainId) !== ask.source.chainId || !same(domain.verifyingContract, ask.source.currency) || typeof domain.name !== 'string' || typeof domain.version !== 'string') return 'Relay’s permit is for another chain or coin.';
  if (!same(message.from, ask.sender)) return 'Relay’s permit is from another address.';
  if (!(RELAY_EVM[ask.source.chainId]?.proxies ?? []).some((a) => same(message.to, a))) return 'Relay’s permit pays someone RXN does not know.';
  if (units(message.value) !== ask.units) return 'Relay’s permit moves another amount.';
  const before = num(message.validBefore);
  if (before === null || before > nowS + PERMIT_LIFE_S || typeof message.nonce !== 'string' || !HEX32.test(message.nonce)) return 'Relay’s permit lasts too long.';
  if (post?.endpoint !== '/execute/permits' || post.method !== 'POST' || !body || body.kind !== 'eip3009' || !same(body.requestId, requestId)) return 'Relay’s signature goes somewhere RXN does not send.';
  const api = typeof body.api === 'string' && PERMIT_APIS.has(body.api) ? body.api : null;
  /* What the wallet signs is rebuilt from the checked fields alone. */
  const signed = { from: message.from, to: message.to, value: message.value, validAfter: message.validAfter, validBefore: message.validBefore, nonce: message.nonce };
  const signedDomain = { name: domain.name, version: domain.version, chainId: domain.chainId, verifyingContract: domain.verifyingContract };
  return { kind: 'evm-sign', id, typed: { domain: signedDomain, types: { ReceiveWithAuthorization: RECEIVE_WITH_AUTHORIZATION }, primaryType: 'ReceiveWithAuthorization', message: signed }, post: { kind: 'eip3009', requestId, api } };
}

const hexBytes = (hex: string): Uint8Array => Uint8Array.from({ length: hex.length / 2 }, (_, i) => Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16));

/** A Solana transaction: one instruction of Relay's depository program — the person signs and deposits, exactly the amount, the right mint and vault. */
function solanaTx(ask: QuoteAsk, id: string, data: StepData): RouteStep | string {
  const instructions = Array.isArray(data.instructions) ? data.instructions : null;
  const tables = Array.isArray(data.addressLookupTableAddresses) ? data.addressLookupTableAddresses : [];
  if (id !== 'deposit' || !instructions || instructions.length !== 1 || !tables.every(isSolanaAddress)) return 'Relay’s Solana transaction is not one deposit.';
  const ix = record(instructions[0]);
  const keys = Array.isArray(ix?.keys) ? ix.keys.map(record) : null;
  if (!ix || typeof ix.data !== 'string' || !/^(?:[0-9a-fA-F]{2})*$/.test(ix.data) || !keys || keys.some((k) => !k || !isSolanaAddress(k.pubkey))) return 'Relay’s Solana instruction is not readable.';
  if (ix.programId !== RELAY_SOLANA_PROGRAM) return 'Relay’s Solana transaction calls a program RXN does not know.';
  if (keys.some((k) => k!.isSigner === true && k!.pubkey !== ask.sender)) return 'Relay’s Solana transaction asks another signer.';
  const bytes = hexBytes(ix.data);
  if (bytes.length !== 48 || ix.data.slice(0, 16).toLowerCase() !== (ask.source.native ? SOLANA_DEPOSIT.native : SOLANA_DEPOSIT.token)) return 'Relay’s Solana instruction is not a deposit.';
  let amount = 0n;
  for (let i = 15; i >= 8; i -= 1) amount = (amount << 8n) | BigInt(bytes[i]!);
  if (amount !== ask.units) return 'Relay’s Solana deposit moves another amount.';
  /* Relay's layout: native [depository, sender (signs), depositor, vault, system]; token [depository, sender, depositor,
     vault, mint, sender's token account, vault's token account, token program, associated token program, system]. */
  const at = (i: number) => keys[i]?.pubkey;
  const programsOk = ask.source.native ? keys.length === 5 && at(4) === SOLANA_PROGRAMS.system : keys.length === 10 && at(7) === SOLANA_PROGRAMS.token && at(8) === SOLANA_PROGRAMS.ata && at(9) === SOLANA_PROGRAMS.system;
  if (at(0) !== RELAY_SOLANA_DEPOSITORY || at(1) !== ask.sender || keys[1]?.isSigner !== true || at(2) !== ask.sender || at(3) !== RELAY_SOLANA_VAULT || (!ask.source.native && at(4) !== ask.source.currency) || !programsOk) return 'Relay’s Solana deposit is not the person’s.';
  return { kind: 'solana', id, instructions: [{ programId: RELAY_SOLANA_PROGRAM, data: ix.data, keys: keys.map((k) => ({ pubkey: k!.pubkey as string, isSigner: k!.isSigner === true, isWritable: k!.isWritable === true })) }], lookupTables: tables as string[] };
}

export type RouteStatus = Readonly<{ status: 'waiting' | 'depositing' | 'pending' | 'submitted' | 'success' | 'failure' | 'refund' | 'unknown'; inTxs: readonly string[]; outTx: string | null; reason: string | null }>;

const STATUSES = new Set(['waiting', 'depositing', 'pending', 'submitted', 'success', 'failure', 'refund']);

/** Relay's `/intents/status/v3`. */
export function parseStatus(body: unknown): RouteStatus {
  const b = record(body);
  const status = typeof b?.status === 'string' && STATUSES.has(b.status) ? (b.status as RouteStatus['status']) : 'unknown';
  const all = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  return { status, inTxs: all(b?.inTxHashes), outTx: all(b?.txHashes)[0] ?? null, reason: typeof b?.failReason === 'string' ? b.failReason : null };
}

export const isRequestId = (v: unknown): v is string => typeof v === 'string' && HEX32.test(v);
export const isPermitPost = (v: unknown): v is PermitPost => {
  const p = record(v);
  return !!p && typeof p.kind === 'string' && PERMIT_KINDS.has(p.kind) && isRequestId(p.requestId) && (p.api === null || p.api === undefined || (typeof p.api === 'string' && PERMIT_APIS.has(p.api)));
};
