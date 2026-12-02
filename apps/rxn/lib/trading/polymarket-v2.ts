'use client';

/**
 * Browser-side direct Polymarket Protocol V2 client (non-custodial, zero geo-bypass).
 *
 * Uses the user's already-connected RXN EVM wallet (`Eip1193`) to:
 * 1. Deterministically derive the user's DepositWallet (UUPS / Beacon CREATE2 — matches AGG wallets 1:1).
 * 2. Read live Polygon pUSD & USDC.e balances via public Polygon RPC.
 * 3. Execute gasless DepositWallet operations (deploy, setup approvals, Auto-Redeem, manual redeem,
 *    and 0-POL exit straight to a Relay HyperCore deposit address) via `relayer-v2.polymarket.com`
 *    with server-signed Builder headers (`/api/predictions/polymarket/sign`).
 * 4. Derive L1/L2 CLOB credentials and submit EIP-712 ERC-7739 signed orders with RXN `builderCode`
 *    directly to `clob.polymarket.com`.
 */

import { encodeFunctionData, parseAbi, type Address, type Hex } from 'viem';
import {
  buildClobAuthTypedData,
  buildDepositWalletBatchTypedData,
  buildDepositWalletRedeemCall,
  buildDepositWalletSetupCalls,
  buildDepositWalletWithdrawCalls,
  buildPolymarketOrderSigningPayload,
  deriveBeaconDepositWallet,
  deriveUupsDepositWallet,
  PM_SIGNATURE_TYPE,
  PM_V2_CONTRACTS,
  wrapErc7739OrderSignature,
  type DepositWalletCall,
  type PmOrderSide,
  type PmProtocolVersion,
} from '@/engine/polymarket-v2';
import type { Eip1193 } from '@/lib/wallet/providers';

const POLYGON_RPCS = ['https://polygon-bor-rpc.publicnode.com', 'https://polygon.drpc.org'] as const;
const CLOB_BASE = 'https://clob.polymarket.com';
const RELAYER_BASE = 'https://relayer-v2.polymarket.com';
const DATA_BASE = 'https://data-api.polymarket.com';

const BALANCE_OF_ABI = parseAbi(['function balanceOf(address owner) view returns (uint256)']);

export type PmWalletBalances = Readonly<{
  depositWallet: Address;
  deployed: boolean;
  pusdRaw: bigint;
  usdceRaw: bigint;
  pusdUsd: number;
  usdceUsd: number;
  totalUsd: number;
}>;

export type PmPosition = Readonly<{
  conditionId: string;
  assetId: string;
  title: string;
  outcome: string;
  size: number;
  avgPrice: number;
  curPrice: number;
  valueUsd: number;
  pnlUsd: number;
  redeemable: boolean;
}>;

type ClobApiCreds = Readonly<{ apiKey: string; secret: string; passphrase: string }>;

const sessionCreds = new Map<string, ClobApiCreds>();

async function polygonRpc(method: string, params: readonly unknown[]): Promise<unknown> {
  let lastErr: unknown = null;
  for (const rpc of POLYGON_RPCS) {
    try {
      const res = await fetch(rpc, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: AbortSignal.timeout(6_000),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as { result?: unknown; error?: { message?: string } };
      if (json.error) {
        lastErr = new Error(json.error.message || 'rpc_error');
        continue;
      }
      return json.result;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr ?? new Error('polygon_rpc_unavailable');
}

async function isContractDeployed(addr: Address): Promise<boolean> {
  const code = await polygonRpc('eth_getCode', [addr, 'latest']);
  return typeof code === 'string' && code.length > 4 && code !== '0x';
}

async function readErc20Balance(token: Address, holder: Address): Promise<bigint> {
  const data = encodeFunctionData({ abi: BALANCE_OF_ABI, functionName: 'balanceOf', args: [holder] });
  const raw = await polygonRpc('eth_call', [{ to: token, data }, 'latest']);
  if (typeof raw !== 'string' || !raw.startsWith('0x') || raw.length < 4) return 0n;
  try {
    return BigInt(raw);
  } catch {
    return 0n;
  }
}

/**
 * Resolve the user's DepositWallet address on Polygon:
 * Checks legacy UUPS deployment first (preserving existing wallets created via AGG), then defaults
 * to the current Beacon proxy derivation.
 */
export async function resolveUserDepositWallet(eoa: Address): Promise<{ address: Address; deployed: boolean }> {
  const uups = deriveUupsDepositWallet(eoa);
  const beacon = deriveBeaconDepositWallet(eoa);
  try {
    const [uupsLive, beaconLive] = await Promise.all([isContractDeployed(uups), isContractDeployed(beacon)]);
    if (uupsLive) return { address: uups, deployed: true };
    if (beaconLive) return { address: beacon, deployed: true };
    return { address: beacon, deployed: false };
  } catch {
    return { address: beacon, deployed: false };
  }
}

/** Read DepositWallet deployment status and live pUSD + USDC.e balances on Polygon. */
export async function readDepositWalletBalances(eoa: Address): Promise<PmWalletBalances> {
  const { address: depositWallet, deployed } = await resolveUserDepositWallet(eoa);
  const [pusdRaw, usdceRaw] = await Promise.all([
    readErc20Balance(PM_V2_CONTRACTS.pusd, depositWallet).catch(() => 0n),
    readErc20Balance(PM_V2_CONTRACTS.usdce, depositWallet).catch(() => 0n),
  ]);
  const pusdUsd = Number(pusdRaw) / 1e6;
  const usdceUsd = Number(usdceRaw) / 1e6;
  return {
    depositWallet,
    deployed,
    pusdRaw,
    usdceRaw,
    pusdUsd,
    usdceUsd,
    totalUsd: pusdUsd + usdceUsd,
  };
}

/** Read user's live Polymarket positions directly from Polymarket public Data API. */
export async function readPolymarketPositions(depositWallet: Address): Promise<readonly PmPosition[]> {
  try {
    const res = await fetch(`${DATA_BASE}/v2/positions?user=${encodeURIComponent(depositWallet)}&limit=50`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(7_000),
    });
    if (!res.ok) return [];
    const body = (await res.json()) as unknown;
    const rows = Array.isArray(body) ? body : Array.isArray((body as { positions?: unknown })?.positions) ? ((body as { positions: unknown[] }).positions) : [];
    const out: PmPosition[] = [];
    for (const r of rows) {
      if (!r || typeof r !== 'object') continue;
      const x = r as Record<string, unknown>;
      const size = Number(x.size ?? x.balance ?? 0);
      if (!Number.isFinite(size) || size <= 0.0001) continue;
      const avgPrice = Number(x.avgPrice ?? x.avg_price ?? 0);
      const curPrice = Number(x.curPrice ?? x.current_price ?? avgPrice);
      out.push({
        conditionId: String(x.conditionId ?? x.condition ?? ''),
        assetId: String(x.asset ?? x.assetId ?? x.token_id ?? ''),
        title: String(x.title ?? x.market_title ?? 'Polymarket position'),
        outcome: String(x.outcome ?? 'Yes'),
        size,
        avgPrice: Number.isFinite(avgPrice) ? avgPrice : 0,
        curPrice: Number.isFinite(curPrice) ? curPrice : 0,
        valueUsd: size * (Number.isFinite(curPrice) ? curPrice : 0),
        pnlUsd: Number(x.cashPnl ?? x.total_pnl ?? size * (curPrice - avgPrice)),
        redeemable: Boolean(x.redeemable),
      });
    }
    return out;
  } catch {
    return [];
  }
}

function serializeTypedData(typedData: Record<string, unknown>): string {
  const withDomain = {
    ...typedData,
    types: {
      EIP712Domain: [
        { name: 'name', type: 'string' },
        { name: 'version', type: 'string' },
        { name: 'chainId', type: 'uint256' },
        ...('verifyingContract' in ((typedData.domain as Record<string, unknown>) ?? {})
          ? [{ name: 'verifyingContract', type: 'address' }]
          : []),
      ],
      ...(typedData.types as Record<string, unknown>),
    },
  };
  return JSON.stringify(withDomain, (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
}

async function signTypedDataEip1193(provider: Eip1193, eoa: Address, typedData: Record<string, unknown>): Promise<Hex> {
  const sig = await provider.request({
    method: 'eth_signTypedData_v4',
    params: [eoa, serializeTypedData(typedData)],
  });
  if (typeof sig !== 'string' || !sig.startsWith('0x')) throw new Error('signature_rejected');
  return sig as Hex;
}

async function fetchRemoteBuilderHeaders(method: string, path: string, body = ''): Promise<Record<string, string>> {
  const res = await fetch('/api/predictions/polymarket/sign', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ method, path, body }),
  });
  const json = (await res.json().catch(() => null)) as { ok?: boolean; headers?: Record<string, string>; error?: string } | null;
  if (!res.ok || !json?.ok || !json.headers) {
    throw new Error(json?.error ?? 'builder_sign_failed');
  }
  return json.headers;
}

async function hmacSha256Base64Url(secretBase64: string, payload: string): Promise<string> {
  const normalized = secretBase64.replace(/-/g, '+').replace(/_/g, '/');
  const rawKey = Uint8Array.from(atob(normalized), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', rawKey, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  const bin = String.fromCharCode(...new Uint8Array(sigBuf));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_');
}

async function ensureClobApiCreds(provider: Eip1193, eoa: Address): Promise<ClobApiCreds> {
  const cached = sessionCreds.get(eoa.toLowerCase());
  if (cached) return cached;

  const ts = Math.floor(Date.now() / 1000);
  const authTyped = buildClobAuthTypedData(eoa, ts, 0);
  const sig = await signTypedDataEip1193(provider, eoa, authTyped);
  const l1Headers = {
    POLY_ADDRESS: eoa,
    POLY_SIGNATURE: sig,
    POLY_TIMESTAMP: String(ts),
    POLY_NONCE: '0',
  };

  // Try derive first, then create if new account.
  let res = await fetch(`${CLOB_BASE}/auth/derive-api-key`, { method: 'GET', headers: l1Headers });
  if (!res.ok) {
    res = await fetch(`${CLOB_BASE}/auth/api-key`, { method: 'POST', headers: l1Headers });
  }
  const data = (await res.json().catch(() => null)) as { apiKey?: string; secret?: string; passphrase?: string; error?: string } | null;
  if (!res.ok || !data?.apiKey || !data.secret || !data.passphrase) {
    throw new Error(data?.error ?? `clob_auth_${res.status}`);
  }
  const creds: ClobApiCreds = { apiKey: data.apiKey, secret: data.secret, passphrase: data.passphrase };
  sessionCreds.set(eoa.toLowerCase(), creds);
  return creds;
}

async function submitDepositWalletBatch(
  provider: Eip1193,
  eoa: Address,
  wallet: Address,
  calls: readonly DepositWalletCall[],
): Promise<{ transactionId: string; txHash: string | null }> {
  const nonceRes = await fetch(`${RELAYER_BASE}/nonce?address=${encodeURIComponent(eoa)}&type=WALLET`);
  const nonceJson = (await nonceRes.json().catch(() => null)) as { nonce?: string | number } | null;
  const nonce = String(nonceJson?.nonce ?? '0');
  const deadlineSec = Math.floor(Date.now() / 1000) + 600;

  const batchTyped = buildDepositWalletBatchTypedData({ wallet, nonce, deadlineSec, calls });
  const signature = await signTypedDataEip1193(provider, eoa, batchTyped);
  const body = JSON.stringify({
    type: 'WALLET',
    from: eoa,
    to: PM_V2_CONTRACTS.depositWalletFactory,
    nonce,
    signature,
    depositWalletParams: {
      depositWallet: wallet,
      deadline: String(deadlineSec),
      calls,
    },
  });

  const builderHeaders = await fetchRemoteBuilderHeaders('POST', '/submit', body);
  const submitRes = await fetch(`${RELAYER_BASE}/submit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...builderHeaders },
    body,
  });
  const submitJson = (await submitRes.json().catch(() => null)) as {
    transactionID?: string;
    transactionHash?: string;
    error?: string;
    message?: string;
  } | null;
  if (!submitRes.ok || !submitJson?.transactionID) {
    throw new Error(submitJson?.error ?? submitJson?.message ?? `relayer_${submitRes.status}`);
  }
  return { transactionId: submitJson.transactionID, txHash: submitJson.transactionHash ?? null };
}

/** Deploy DepositWallet (if needed) + grant V2/V3 & optional Auto-Redeem approvals with 0 POL. */
export async function setupDepositWalletGasless(
  provider: Eip1193,
  eoa: Address,
  balances: PmWalletBalances,
  includeAutoRedeem = true,
): Promise<{ transactionId: string }> {
  if (!balances.deployed) {
    const createBody = JSON.stringify({
      type: 'WALLET_CREATE',
      from: eoa,
      to: PM_V2_CONTRACTS.depositWalletFactory,
    });
    const builderHeaders = await fetchRemoteBuilderHeaders('POST', '/submit', createBody);
    const createRes = await fetch(`${RELAYER_BASE}/submit`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...builderHeaders },
      body: createBody,
    });
    if (!createRes.ok) {
      const err = (await createRes.json().catch(() => null)) as { error?: string; message?: string } | null;
      throw new Error(err?.error ?? err?.message ?? `wallet_deploy_${createRes.status}`);
    }
  }

  const calls = buildDepositWalletSetupCalls({
    wallet: balances.depositWallet,
    wrapUsdceRaw: balances.usdceRaw,
    includeLegacy: true,
    includeAutoRedeem,
  });
  return submitDepositWalletBatch(provider, eoa, balances.depositWallet, calls);
}

/** Submit a direct EIP-712 ERC-7739 Polymarket V2/V3 order carrying RXN's builderCode. */
export async function submitPolymarketOrderDirect(args: Readonly<{
  provider: Eip1193;
  eoa: Address;
  depositWallet: Address;
  tokenId: string;
  makerAmountRaw: string;
  takerAmountRaw: string;
  side: PmOrderSide;
  orderType: 'GTC' | 'FOK' | 'FAK';
  postOnly?: boolean;
  protocol: PmProtocolVersion;
  negRisk: boolean;
  builderCode: string | null;
}>): Promise<{ orderId: string; status: string }> {
  const creds = await ensureClobApiCreds(args.provider, args.eoa);
  const salt = String(Math.floor(Math.random() * 900_000_000_000) + 1);
  const built = buildPolymarketOrderSigningPayload({
    salt,
    maker: args.depositWallet,
    tokenId: args.tokenId,
    makerAmount: args.makerAmountRaw,
    takerAmount: args.takerAmountRaw,
    side: args.side,
    protocol: args.protocol,
    negRisk: args.negRisk,
    signatureType: PM_SIGNATURE_TYPE.POLY_1271,
    builderCode: args.builderCode,
  });

  const innerSig = await signTypedDataEip1193(args.provider, args.eoa, built.typedData);
  const signature = wrapErc7739OrderSignature(innerSig, built.appDomainSep, built.contentsHash);

  const payload = JSON.stringify({
    deferExec: false,
    order: { ...built.orderWire, signature },
    owner: creds.apiKey,
    orderType: args.orderType,
    ...(args.postOnly ? { postOnly: true } : {}),
  });

  const ts = String(Math.floor(Date.now() / 1000));
  const l2Sig = await hmacSha256Base64Url(creds.secret, `${ts}POST/order${payload}`);
  const builderHeaders = await fetchRemoteBuilderHeaders('POST', '/order', payload);

  const res = await fetch(`${CLOB_BASE}/order`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      POLY_ADDRESS: args.eoa,
      POLY_SIGNATURE: l2Sig,
      POLY_TIMESTAMP: ts,
      POLY_API_KEY: creds.apiKey,
      POLY_PASSPHRASE: creds.passphrase,
      ...builderHeaders,
    },
    body: payload,
  });

  const json = (await res.json().catch(() => null)) as { orderID?: string; status?: string; errorMsg?: string; error?: string } | null;
  if (!res.ok || !json?.orderID) {
    throw new Error(json?.errorMsg ?? json?.error ?? `clob_order_${res.status}`);
  }
  return { orderId: json.orderID, status: json.status ?? 'matched' };
}

/**
 * 1-click zero-POL withdrawal from Polymarket DepositWallet straight back to Hyperliquid HyperCore:
 * 1. Requests a fresh Relay deposit address (`Polygon USDC.e -> HyperCore USDC`, ~1s, ~$0.03).
 * 2. Executes gasless `CollateralOfframp.unwrap(USDC.e, depositAddress, raw)` via `relayer-v2`.
 */
export async function withdrawToHyperliquidZeroPol(
  provider: Eip1193,
  eoa: Address,
  balances: PmWalletBalances,
  amountUsd: number,
): Promise<{ transactionId: string; expectedOutUsd: number; feeUsd: number }> {
  const quoteRes = await fetch('/api/predictions/polymarket/bridge', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      direction: 'to-hl',
      user: eoa,
      depositWallet: balances.depositWallet,
      amountUsd,
    }),
  });
  const quote = (await quoteRes.json().catch(() => null)) as {
    ok?: boolean;
    depositAddress?: string;
    expectedOutUsd?: number;
    feeUsd?: number;
    error?: string;
  } | null;
  if (!quoteRes.ok || !quote?.ok || !quote.depositAddress) {
    throw new Error(quote?.error ?? 'relay_quote_failed');
  }

  const wantRaw = BigInt(Math.round(amountUsd * 1_000_000));
  const useUsdce = balances.usdceRaw >= wantRaw ? wantRaw : balances.usdceRaw;
  const needPusd = wantRaw - useUsdce;
  if (needPusd > balances.pusdRaw) throw new Error('insufficient_balance');

  const calls = buildDepositWalletWithdrawCalls({
    pusdRaw: needPusd,
    usdceRaw: useUsdce,
    recipient: quote.depositAddress as Address,
  });
  const tx = await submitDepositWalletBatch(provider, eoa, balances.depositWallet, calls);
  return {
    transactionId: tx.transactionId,
    expectedOutUsd: quote.expectedOutUsd ?? amountUsd,
    feeUsd: quote.feeUsd ?? 0.03,
  };
}

/** Gasless winning position redemption via Polymarket relayer-v2 (0 POL). */
export async function redeemPolymarketPositionGasless(
  provider: Eip1193,
  eoa: Address,
  depositWallet: Address,
  args: Readonly<
    | { protocol: 'v2'; conditionId31: Hex; outcomeIndex: number; amountRaw: bigint }
    | { protocol: 'ctf'; conditionId32: Hex }
  >,
): Promise<{ transactionId: string }> {
  const call = buildDepositWalletRedeemCall(args);
  return submitDepositWalletBatch(provider, eoa, depositWallet, [call]);
}
