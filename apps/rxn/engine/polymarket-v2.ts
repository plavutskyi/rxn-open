/**
 * Direct Polymarket Protocol V2 financial math, DepositWallet CREATE2 derivation,
 * EIP-712 order / batch builders, and strict client-side guardrails.
 *
 * Pure engine module: imports only `viem`. Zero React, zero Next, zero network calls.
 * Matches Polymarket Protocol V2 (`pUSD`, `ExchangeV2` / `ExchangeV3`, `DepositWallet`
 * `SignatureType.POLY_1271 = 3` with ERC-7739 `TypedDataSign`) byte-for-byte.
 */

import {
  concat,
  encodeAbiParameters,
  encodeFunctionData,
  getCreate2Address,
  keccak256,
  maxUint256,
  pad,
  parseAbi,
  toHex,
  type Address,
  type Hex,
} from 'viem';
import {
  normalizeBuilderCode,
  PM_V2_CONTRACTS,
  PM_ZERO_BYTES32,
  POLYGON_CHAIN_ID,
  type PmOrderSide,
  type PmProtocolVersion,
} from './polymarket-quote.ts';

export {
  clampBuilderMakerBps,
  clampBuilderTakerBps,
  normalizeBuilderCode,
  PM_DEFAULT_MIN_SHARES,
  PM_MAX_BUILDER_MAKER_BPS,
  PM_MAX_BUILDER_TAKER_BPS,
  PM_MIN_MARKET_USD,
  PM_TOKEN_DECIMALS,
  PM_UNIT,
  PM_V2_CONTRACTS,
  PM_ZERO_BYTES32,
  pmBuilderFeeUsd,
  pmProtocolFeeUsd,
  POLYGON_CHAIN_ID,
  quotePolymarketOrder,
  RXN_PM_DEFAULT_MAKER_BPS,
  RXN_PM_DEFAULT_TAKER_BPS,
  snapPriceToTick,
  type PmOrderKind,
  type PmOrderSide,
  type PmProtocolVersion,
  type PmQuote,
  type PmQuoteInput,
} from './polymarket-quote.ts';

export const PM_SIGNATURE_TYPE = {
  EOA: 0,
  POLY_PROXY: 1,
  POLY_GNOSIS_SAFE: 2,
  POLY_1271: 3,
} as const;

export type PmSignatureType = (typeof PM_SIGNATURE_TYPE)[keyof typeof PM_SIGNATURE_TYPE];

/* -------------------------------------------------------------------------- */
/*  Deterministic DepositWallet CREATE2 derivation (Solady LibClone ERC1967)  */
/* -------------------------------------------------------------------------- */

const ERC1967_CONST1: Hex = '0xcc3735a920a3ca505d382bbc545af43d6000803e6038573d6000fd5b3d6000f3';
const ERC1967_CONST2: Hex = '0x5155f3363d3d373d3d363d7f360894a13ba1a3210667c828492db98dca3e2076';
const ERC1967_PREFIX = 0x61003d3d8160233d3973n;

const ERC1967_BEACON_CONST1: Hex = '0xb3582b35133d50545afa5036515af43d6000803e604d573d6000fd5b3d6000f3';
const ERC1967_BEACON_CONST2: Hex = '0x1b60e01b36527fa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6c';
const ERC1967_BEACON_CONST3: Hex = '0x60195155f3363d3d373d3d363d602036600436635c60da';
const ERC1967_BEACON_PREFIX = 0x6100523d8160233d3973n;

function depositWalletArgs(owner: Address, factory: Address): Hex {
  const walletId = pad(owner, { dir: 'left', size: 32 });
  return encodeAbiParameters([{ type: 'address' }, { type: 'bytes32' }], [factory, walletId]);
}

function initCodeHashErc1967(implementation: Address, args: Hex): Hex {
  const n = BigInt((args.length - 2) / 2);
  const combined = ERC1967_PREFIX + (n << 56n);
  return keccak256(concat([toHex(combined, { size: 10 }), implementation, '0x6009', ERC1967_CONST2, ERC1967_CONST1, args]));
}

function initCodeHashErc1967Beacon(beacon: Address, args: Hex): Hex {
  const n = BigInt((args.length - 2) / 2);
  const combined = ERC1967_BEACON_PREFIX + (n << 56n);
  return keccak256(
    concat([toHex(combined, { size: 10 }), beacon, ERC1967_BEACON_CONST3, ERC1967_BEACON_CONST2, ERC1967_BEACON_CONST1, args]),
  );
}

/** Deterministic UUPS DepositWallet address for an EVM owner address on Polygon. */
export function deriveUupsDepositWallet(
  owner: Address,
  factory: Address = PM_V2_CONTRACTS.depositWalletFactory,
  implementation: Address = PM_V2_CONTRACTS.depositWalletImplementation,
): Address {
  const args = depositWalletArgs(owner, factory);
  const salt = keccak256(args);
  return getCreate2Address({ from: factory, salt, bytecodeHash: initCodeHashErc1967(implementation, args) });
}

/** Deterministic Beacon DepositWallet address for an EVM owner address on Polygon. */
export function deriveBeaconDepositWallet(
  owner: Address,
  factory: Address = PM_V2_CONTRACTS.depositWalletFactory,
  beacon: Address = PM_V2_CONTRACTS.depositWalletBeacon,
): Address {
  const args = depositWalletArgs(owner, factory);
  const salt = keccak256(args);
  return getCreate2Address({ from: factory, salt, bytecodeHash: initCodeHashErc1967Beacon(beacon, args) });
}

/* -------------------------------------------------------------------------- */
/*  EIP-712 Builders (L1 ClobAuth, V2/V3 Orders w/ ERC-7739, DepositWallet)   */
/* -------------------------------------------------------------------------- */

const ORDER_TYPE_STRING =
  'Order(uint256 salt,address maker,address signer,uint256 tokenId,uint256 makerAmount,uint256 takerAmount,uint8 side,uint8 signatureType,uint256 timestamp,bytes32 metadata,bytes32 builder)';
const ORDER_TYPE_HASH = keccak256(toHex(ORDER_TYPE_STRING));
const DOMAIN_TYPE_HASH = keccak256(toHex('EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)'));
const CTF_EXCHANGE_NAME = 'Polymarket CTF Exchange';
const CTF_EXCHANGE_NAME_HASH = keccak256(toHex(CTF_EXCHANGE_NAME));

export const PM_ORDER_EIP712_TYPES = [
  { name: 'salt', type: 'uint256' },
  { name: 'maker', type: 'address' },
  { name: 'signer', type: 'address' },
  { name: 'tokenId', type: 'uint256' },
  { name: 'makerAmount', type: 'uint256' },
  { name: 'takerAmount', type: 'uint256' },
  { name: 'side', type: 'uint8' },
  { name: 'signatureType', type: 'uint8' },
  { name: 'timestamp', type: 'uint256' },
  { name: 'metadata', type: 'bytes32' },
  { name: 'builder', type: 'bytes32' },
] as const;

export const PM_TYPED_DATA_SIGN_TYPES = [
  { name: 'contents', type: 'Order' },
  { name: 'name', type: 'string' },
  { name: 'version', type: 'string' },
  { name: 'chainId', type: 'uint256' },
  { name: 'verifyingContract', type: 'address' },
  { name: 'salt', type: 'bytes32' },
] as const;

/** Resolve verifying exchange contract & EIP-712 domain version by protocol & negRisk flag. */
export function resolvePolymarketExchange(
  protocol: PmProtocolVersion,
  negRisk: boolean,
): Readonly<{ verifyingContract: Address; domainVersion: '2' | '3' }> {
  if (protocol === 'v2') {
    return { verifyingContract: PM_V2_CONTRACTS.exchangeV3, domainVersion: '3' };
  }
  return {
    verifyingContract: negRisk ? PM_V2_CONTRACTS.negRiskExchange : PM_V2_CONTRACTS.standardExchange,
    domainVersion: '2',
  };
}

/** Build L1 ClobAuth EIP-712 typed data payload for deriving Polymarket API credentials. */
export function buildClobAuthTypedData(signerAddress: Address, timestampSec: number, nonce = 0) {
  return {
    domain: {
      name: 'ClobAuthDomain',
      version: '1',
      chainId: POLYGON_CHAIN_ID,
    },
    types: {
      ClobAuth: [
        { name: 'address', type: 'address' },
        { name: 'timestamp', type: 'string' },
        { name: 'nonce', type: 'uint256' },
        { name: 'message', type: 'string' },
      ],
    },
    primaryType: 'ClobAuth' as const,
    message: {
      address: signerAddress,
      timestamp: String(timestampSec),
      nonce: BigInt(nonce),
      message: 'This message attests that I control the given wallet',
    },
  };
}

export type BuildOrderArgs = Readonly<{
  salt: string;
  maker: Address;
  tokenId: string;
  makerAmount: string;
  takerAmount: string;
  side: PmOrderSide;
  protocol: PmProtocolVersion;
  negRisk: boolean;
  signatureType?: PmSignatureType;
  timestampMs?: number;
  builderCode?: string | null;
  metadata?: Hex;
}>;

/**
 * Build EIP-712 typed data for a Polymarket V2/V3 order.
 * For DepositWallet (`POLY_1271 = 3`), automatically constructs ERC-7739 nested `TypedDataSign`
 * and returns `appDomainSep` + `contentsHash` so `wrapErc7739OrderSignature` produces the exact
 * wire signature expected by Polymarket Exchange V2/V3.
 */
export function buildPolymarketOrderSigningPayload(args: BuildOrderArgs) {
  const signatureType = args.signatureType ?? PM_SIGNATURE_TYPE.POLY_1271;
  const { verifyingContract, domainVersion } = resolvePolymarketExchange(args.protocol, args.negRisk);
  const sideNum = args.side === 'BUY' ? 0 : 1;
  const timestamp = String(args.timestampMs ?? Date.now());
  const builder = normalizeBuilderCode(args.builderCode);
  const metadata = args.metadata ?? PM_ZERO_BYTES32;
  const signer = args.maker; // For POLY_1271 and EOA, order.signer == order.maker.

  const orderMsg = {
    salt: BigInt(args.salt),
    maker: args.maker,
    signer,
    tokenId: BigInt(args.tokenId),
    makerAmount: BigInt(args.makerAmount),
    takerAmount: BigInt(args.takerAmount),
    side: sideNum,
    signatureType,
    timestamp: BigInt(timestamp),
    metadata,
    builder,
  };

  const appDomainSep = keccak256(
    encodeAbiParameters(
      [{ type: 'bytes32' }, { type: 'bytes32' }, { type: 'bytes32' }, { type: 'uint256' }, { type: 'address' }],
      [DOMAIN_TYPE_HASH, CTF_EXCHANGE_NAME_HASH, keccak256(toHex(domainVersion)), BigInt(POLYGON_CHAIN_ID), verifyingContract],
    ),
  );

  const contentsHash = keccak256(
    encodeAbiParameters(
      [
        { type: 'bytes32' },
        { type: 'uint256' },
        { type: 'address' },
        { type: 'address' },
        { type: 'uint256' },
        { type: 'uint256' },
        { type: 'uint256' },
        { type: 'uint8' },
        { type: 'uint8' },
        { type: 'uint256' },
        { type: 'bytes32' },
        { type: 'bytes32' },
      ],
      [
        ORDER_TYPE_HASH,
        orderMsg.salt,
        orderMsg.maker,
        orderMsg.signer,
        orderMsg.tokenId,
        orderMsg.makerAmount,
        orderMsg.takerAmount,
        orderMsg.side,
        orderMsg.signatureType,
        orderMsg.timestamp,
        orderMsg.metadata,
        orderMsg.builder,
      ],
    ),
  );

  const domain = {
    name: CTF_EXCHANGE_NAME,
    version: domainVersion,
    chainId: POLYGON_CHAIN_ID,
    verifyingContract,
  };

  const typedData =
    signatureType === PM_SIGNATURE_TYPE.POLY_1271
      ? {
          domain,
          types: {
            TypedDataSign: PM_TYPED_DATA_SIGN_TYPES,
            Order: PM_ORDER_EIP712_TYPES,
          },
          primaryType: 'TypedDataSign' as const,
          message: {
            contents: orderMsg,
            name: 'DepositWallet',
            version: '1',
            chainId: BigInt(POLYGON_CHAIN_ID),
            verifyingContract: signer,
            salt: PM_ZERO_BYTES32,
          },
        }
      : {
          domain,
          types: { Order: PM_ORDER_EIP712_TYPES },
          primaryType: 'Order' as const,
          message: orderMsg,
        };

  return {
    typedData,
    orderWire: {
      salt: args.salt,
      maker: args.maker,
      signer,
      tokenId: args.tokenId,
      makerAmount: args.makerAmount,
      takerAmount: args.takerAmount,
      side: args.side,
      signatureType,
      timestamp,
      metadata,
      builder,
    },
    appDomainSep,
    contentsHash,
    verifyingContract,
    domainVersion,
  };
}

/** Wrap inner EOA signature over `TypedDataSign` into Polymarket ERC-7739 DepositWallet order signature. */
export function wrapErc7739OrderSignature(innerSig: Hex, appDomainSep: Hex, contentsHash: Hex): Hex {
  const typeBytes = toHex(ORDER_TYPE_STRING);
  const lenHex = ((typeBytes.length - 2) / 2).toString(16).padStart(4, '0');
  return `0x${innerSig.slice(2)}${appDomainSep.slice(2)}${contentsHash.slice(2)}${typeBytes.slice(2)}${lenHex}` as Hex;
}

/* -------------------------------------------------------------------------- */
/*  DepositWallet Gasless Batch Call Encoders (Setup, Redeem, 0-POL Relay)    */
/* -------------------------------------------------------------------------- */

export type DepositWalletCall = Readonly<{ target: Address; value: string; data: Hex }>;

const ERC20_ABI = parseAbi([
  'function approve(address spender, uint256 amount) returns (bool)',
  'function transfer(address to, uint256 amount) returns (bool)',
]);
const ERC1155_ABI = parseAbi(['function setApprovalForAll(address operator, bool approved)']);
const RAMP_ABI = parseAbi([
  'function wrap(address asset, address to, uint256 amount)',
  'function unwrap(address asset, address to, uint256 amount)',
]);
const ROUTER_ABI = parseAbi(['function redeem(bytes31 conditionId, uint256 outcomeIndex, uint256 amount)']);
const CTF_ABI = parseAbi([
  'function redeemPositions(address collateralToken, bytes32 parentCollectionId, bytes32 conditionId, uint256[] indexSets)',
]);

/** Build DepositWallet EIP-712 Batch typed data for submission to `relayer-v2.polymarket.com/submit`. */
export function buildDepositWalletBatchTypedData(args: Readonly<{
  wallet: Address;
  nonce: string | number | bigint;
  deadlineSec: number;
  calls: readonly DepositWalletCall[];
}>) {
  return {
    domain: {
      name: 'DepositWallet',
      version: '1',
      chainId: POLYGON_CHAIN_ID,
      verifyingContract: args.wallet,
    },
    types: {
      Call: [
        { name: 'target', type: 'address' },
        { name: 'value', type: 'uint256' },
        { name: 'data', type: 'bytes' },
      ],
      Batch: [
        { name: 'wallet', type: 'address' },
        { name: 'nonce', type: 'uint256' },
        { name: 'deadline', type: 'uint256' },
        { name: 'calls', type: 'Call[]' },
      ],
    },
    primaryType: 'Batch' as const,
    message: {
      wallet: args.wallet,
      nonce: BigInt(args.nonce),
      deadline: BigInt(args.deadlineSec),
      calls: args.calls.map((c) => ({ target: c.target, value: BigInt(c.value), data: c.data })),
    },
  };
}

/**
 * Build one atomic gasless setup batch for a DepositWallet:
 * - Optionally wraps pending USDC.e into pUSD 1:1 via CollateralOnramp
 * - Grants pUSD & PositionManager approvals to ExchangeV3 + Router
 * - Optionally grants legacy CTF/NegRisk approvals + AutoRedeemer for automatic winning claim
 */
export function buildDepositWalletSetupCalls(args: Readonly<{
  wallet: Address;
  wrapUsdceRaw?: bigint;
  includeLegacy?: boolean;
  includeAutoRedeem?: boolean;
}>): readonly DepositWalletCall[] {
  const calls: DepositWalletCall[] = [];
  const wrapAmt = args.wrapUsdceRaw ?? 0n;
  if (wrapAmt > 0n) {
    calls.push({
      target: PM_V2_CONTRACTS.usdce,
      value: '0',
      data: encodeFunctionData({ abi: ERC20_ABI, functionName: 'approve', args: [PM_V2_CONTRACTS.onramp, wrapAmt] }),
    });
    calls.push({
      target: PM_V2_CONTRACTS.onramp,
      value: '0',
      data: encodeFunctionData({
        abi: RAMP_ABI,
        functionName: 'wrap',
        args: [PM_V2_CONTRACTS.usdce, args.wallet, wrapAmt],
      }),
    });
  }

  // Protocol V2 core approvals
  calls.push(
    {
      target: PM_V2_CONTRACTS.pusd,
      value: '0',
      data: encodeFunctionData({ abi: ERC20_ABI, functionName: 'approve', args: [PM_V2_CONTRACTS.exchangeV3, maxUint256] }),
    },
    {
      target: PM_V2_CONTRACTS.positionManager,
      value: '0',
      data: encodeFunctionData({ abi: ERC1155_ABI, functionName: 'setApprovalForAll', args: [PM_V2_CONTRACTS.exchangeV3, true] }),
    },
    {
      target: PM_V2_CONTRACTS.pusd,
      value: '0',
      data: encodeFunctionData({ abi: ERC20_ABI, functionName: 'approve', args: [PM_V2_CONTRACTS.protocolV2Router, maxUint256] }),
    },
    {
      target: PM_V2_CONTRACTS.positionManager,
      value: '0',
      data: encodeFunctionData({ abi: ERC1155_ABI, functionName: 'setApprovalForAll', args: [PM_V2_CONTRACTS.protocolV2Router, true] }),
    },
  );

  if (args.includeLegacy !== false) {
    calls.push(
      {
        target: PM_V2_CONTRACTS.pusd,
        value: '0',
        data: encodeFunctionData({ abi: ERC20_ABI, functionName: 'approve', args: [PM_V2_CONTRACTS.standardExchange, maxUint256] }),
      },
      {
        target: PM_V2_CONTRACTS.pusd,
        value: '0',
        data: encodeFunctionData({ abi: ERC20_ABI, functionName: 'approve', args: [PM_V2_CONTRACTS.negRiskExchange, maxUint256] }),
      },
      {
        target: PM_V2_CONTRACTS.pusd,
        value: '0',
        data: encodeFunctionData({ abi: ERC20_ABI, functionName: 'approve', args: [PM_V2_CONTRACTS.negRiskAdapter, maxUint256] }),
      },
      {
        target: PM_V2_CONTRACTS.ctf,
        value: '0',
        data: encodeFunctionData({ abi: ERC1155_ABI, functionName: 'setApprovalForAll', args: [PM_V2_CONTRACTS.standardExchange, true] }),
      },
      {
        target: PM_V2_CONTRACTS.ctf,
        value: '0',
        data: encodeFunctionData({ abi: ERC1155_ABI, functionName: 'setApprovalForAll', args: [PM_V2_CONTRACTS.negRiskExchange, true] }),
      },
      {
        target: PM_V2_CONTRACTS.ctf,
        value: '0',
        data: encodeFunctionData({ abi: ERC1155_ABI, functionName: 'setApprovalForAll', args: [PM_V2_CONTRACTS.negRiskAdapter, true] }),
      },
    );
  }

  if (args.includeAutoRedeem) {
    calls.push({
      target: PM_V2_CONTRACTS.positionManager,
      value: '0',
      data: encodeFunctionData({ abi: ERC1155_ABI, functionName: 'setApprovalForAll', args: [PM_V2_CONTRACTS.autoRedeemOperator, true] }),
    });
  }

  return calls;
}

/**
 * Build one atomic zero-POL exit batch:
 * Unwraps pUSD -> USDC.e directly into `recipient` (either the user's EOA or a Relay deposit address
 * for 1-click ~1s arrival on Hyperliquid HyperCore) and transfers any unwrapped USDC.e balance.
 */
export function buildDepositWalletWithdrawCalls(args: Readonly<{
  pusdRaw: bigint;
  usdceRaw?: bigint;
  recipient: Address;
}>): readonly DepositWalletCall[] {
  const calls: DepositWalletCall[] = [];
  if (args.pusdRaw > 0n) {
    calls.push({
      target: PM_V2_CONTRACTS.pusd,
      value: '0',
      data: encodeFunctionData({ abi: ERC20_ABI, functionName: 'approve', args: [PM_V2_CONTRACTS.offramp, args.pusdRaw] }),
    });
    calls.push({
      target: PM_V2_CONTRACTS.offramp,
      value: '0',
      data: encodeFunctionData({
        abi: RAMP_ABI,
        functionName: 'unwrap',
        args: [PM_V2_CONTRACTS.usdce, args.recipient, args.pusdRaw],
      }),
    });
  }
  const extraUsdce = args.usdceRaw ?? 0n;
  if (extraUsdce > 0n) {
    calls.push({
      target: PM_V2_CONTRACTS.usdce,
      value: '0',
      data: encodeFunctionData({ abi: ERC20_ABI, functionName: 'transfer', args: [args.recipient, extraUsdce] }),
    });
  }
  return calls;
}

/** Build gasless position redemption call for either Protocol V2 Router or legacy CTF. */
export function buildDepositWalletRedeemCall(args: Readonly<
  | { protocol: 'v2'; conditionId31: Hex; outcomeIndex: number; amountRaw: bigint }
  | { protocol: 'ctf'; conditionId32: Hex }
>): DepositWalletCall {
  if (args.protocol === 'v2') {
    return {
      target: PM_V2_CONTRACTS.protocolV2Router,
      value: '0',
      data: encodeFunctionData({
        abi: ROUTER_ABI,
        functionName: 'redeem',
        args: [args.conditionId31, BigInt(args.outcomeIndex), args.amountRaw],
      }),
    };
  }
  return {
    target: PM_V2_CONTRACTS.ctf,
    value: '0',
    data: encodeFunctionData({
      abi: CTF_ABI,
      functionName: 'redeemPositions',
      args: [PM_V2_CONTRACTS.pusd, PM_ZERO_BYTES32, args.conditionId32, [1n, 2n]],
    }),
  };
}
