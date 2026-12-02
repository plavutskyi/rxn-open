import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClobAuthTypedData,
  buildDepositWalletBatchTypedData,
  buildDepositWalletRedeemCall,
  buildDepositWalletSetupCalls,
  buildDepositWalletWithdrawCalls,
  buildPolymarketOrderSigningPayload,
  clampBuilderMakerBps,
  clampBuilderTakerBps,
  deriveBeaconDepositWallet,
  deriveUupsDepositWallet,
  normalizeBuilderCode,
  PM_MAX_BUILDER_MAKER_BPS,
  PM_MAX_BUILDER_TAKER_BPS,
  PM_SIGNATURE_TYPE,
  PM_V2_CONTRACTS,
  PM_ZERO_BYTES32,
  pmBuilderFeeUsd,
  pmProtocolFeeUsd,
  POLYGON_CHAIN_ID,
  quotePolymarketOrder,
  resolvePolymarketExchange,
  RXN_PM_DEFAULT_MAKER_BPS,
  RXN_PM_DEFAULT_TAKER_BPS,
  snapPriceToTick,
  wrapErc7739OrderSignature,
} from './polymarket-v2.ts';

const OWNER = '0x7e57000000000000000000000000000000000a11';
const RELAY_ADDR = '0x2222222222222222222222222222222222222222';
const BUILDER_CODE = `0x${'ab'.repeat(32)}`;

test('DepositWallet CREATE2 derivation is deterministic and distinct for UUPS vs Beacon', () => {
  const uups1 = deriveUupsDepositWallet(OWNER);
  const uups2 = deriveUupsDepositWallet(OWNER);
  const beacon = deriveBeaconDepositWallet(OWNER);
  assert.equal(uups1, uups2);
  assert.match(uups1, /^0x[0-9a-fA-F]{40}$/);
  assert.match(beacon, /^0x[0-9a-fA-F]{40}$/);
  assert.notEqual(uups1.toLowerCase(), beacon.toLowerCase());
  assert.notEqual(uups1.toLowerCase(), OWNER.toLowerCase());
});

test('RXN Golden Middle builder fee clamps respect Polymarket protocol ceilings (100 taker / 50 maker)', () => {
  assert.equal(RXN_PM_DEFAULT_TAKER_BPS, 50);
  assert.equal(RXN_PM_DEFAULT_MAKER_BPS, 10);
  assert.equal(clampBuilderTakerBps(undefined), 50);
  assert.equal(clampBuilderTakerBps(250), PM_MAX_BUILDER_TAKER_BPS);
  assert.equal(clampBuilderMakerBps(undefined), 10);
  assert.equal(clampBuilderMakerBps(80), PM_MAX_BUILDER_MAKER_BPS);
  assert.equal(clampBuilderMakerBps(0), 0);
});

test('protocol fee curve peaks at 50c for takers and is strictly 0 for makers', () => {
  const at50 = pmProtocolFeeUsd(100, 0.5, 0.05, 1, 'market');
  const at10 = pmProtocolFeeUsd(100, 0.1, 0.05, 1, 'market');
  assert.equal(Number(at50.toFixed(4)), 1.25);
  assert.ok(at10 < at50);
  assert.equal(pmProtocolFeeUsd(100, 0.5, 0.05, 1, 'limit'), 0);
  assert.equal(pmBuilderFeeUsd(100, 50), 0.5);
  assert.equal(pmBuilderFeeUsd(100, 10), 0.1);
});

test('quotePolymarketOrder computes exact taker/maker quotes, savings, and base amounts', () => {
  const marketBuy = quotePolymarketOrder({
    side: 'BUY',
    orderKind: 'market',
    price: 0.5,
    stakeUsd: 100,
    protocolFeeRate: 0.05,
    protocolFeeExponent: 1,
    builderTakerBps: 50,
    builderMakerBps: 10,
  });
  assert.equal(marketBuy.ok, true);
  if (!marketBuy.ok) return;
  assert.equal(marketBuy.shares, 200);
  assert.equal(marketBuy.notionalUsd, 100);
  assert.equal(marketBuy.protocolFeeUsd, 2.5);
  assert.equal(marketBuy.builderFeeUsd, 0.5);
  assert.equal(marketBuy.totalFeeUsd, 3);
  assert.equal(marketBuy.netUsd, 103);
  assert.equal(marketBuy.payoutIfWinUsd, 200);
  assert.equal(marketBuy.makerAmountRaw, '100000000');
  assert.equal(marketBuy.takerAmountRaw, '200000000');
  assert.equal(marketBuy.makerSavingsUsd, 2.9);

  const limitBuy = quotePolymarketOrder({
    side: 'BUY',
    orderKind: 'limit',
    price: 0.5,
    stakeUsd: 100,
    protocolFeeRate: 0.05,
    builderTakerBps: 50,
    builderMakerBps: 10,
  });
  assert.equal(limitBuy.ok, true);
  if (!limitBuy.ok) return;
  assert.equal(limitBuy.protocolFeeUsd, 0);
  assert.equal(limitBuy.builderFeeBps, 10);
  assert.equal(limitBuy.builderFeeUsd, 0.1);
  assert.equal(limitBuy.netUsd, 100.1);

  const tooSmallMarket = quotePolymarketOrder({ side: 'BUY', orderKind: 'market', price: 0.5, stakeUsd: 0.5 });
  assert.equal(tooSmallMarket.ok, false);
  if (!tooSmallMarket.ok) assert.equal(tooSmallMarket.reason, 'min_notional');

  const tooFewLimit = quotePolymarketOrder({ side: 'BUY', orderKind: 'limit', price: 0.5, stakeUsd: 1.5, minOrderShares: 5 });
  assert.equal(tooFewLimit.ok, false);
  if (!tooFewLimit.ok) assert.equal(tooFewLimit.reason, 'min_shares');
});

test('snapPriceToTick respects tick grid and never produces 0 or 1', () => {
  assert.equal(snapPriceToTick(0.504, 0.01), 0.5);
  assert.equal(snapPriceToTick(0.0001, 0.01), 0.01);
  assert.equal(snapPriceToTick(0.9999, 0.01), 0.99);
  assert.equal(snapPriceToTick(0.4525, 0.005), 0.455);
  assert.equal(snapPriceToTick(NaN, 0.01), null);
});

test('EIP-712 builders produce V2/V3 TypedDataSign payloads with ERC-7739 wrapping and builder code', () => {
  const wallet = deriveBeaconDepositWallet(OWNER);
  assert.deepEqual(resolvePolymarketExchange('v2', false), { verifyingContract: PM_V2_CONTRACTS.exchangeV3, domainVersion: '3' });
  assert.deepEqual(resolvePolymarketExchange('ctf', true), { verifyingContract: PM_V2_CONTRACTS.negRiskExchange, domainVersion: '2' });

  const built = buildPolymarketOrderSigningPayload({
    salt: '123456',
    maker: wallet,
    tokenId: '987654321',
    makerAmount: '10000000',
    takerAmount: '20000000',
    side: 'BUY',
    protocol: 'v2',
    negRisk: false,
    signatureType: PM_SIGNATURE_TYPE.POLY_1271,
    timestampMs: 1_796_000_000_000,
    builderCode: BUILDER_CODE,
  });
  assert.equal(built.typedData.primaryType, 'TypedDataSign');
  assert.equal(built.typedData.domain.chainId, POLYGON_CHAIN_ID);
  assert.equal(built.typedData.domain.version, '3');
  assert.equal(built.orderWire.builder, BUILDER_CODE);
  assert.equal(built.orderWire.signatureType, 3);

  const innerSig = `0x${'11'.repeat(65)}`;
  const wrapped = wrapErc7739OrderSignature(innerSig, built.appDomainSep, built.contentsHash);
  assert.ok(wrapped.startsWith(innerSig));
  assert.ok(wrapped.endsWith('00ba')); // 186 bytes ORDER_TYPE_STRING length

  assert.equal(normalizeBuilderCode('not-hex'), PM_ZERO_BYTES32);
  const auth = buildClobAuthTypedData(OWNER, 1_796_000_000, 0);
  assert.equal(auth.domain.name, 'ClobAuthDomain');
  assert.equal(auth.domain.chainId, 137);
});

test('DepositWallet gasless batches encode setup, auto-redeem, redeem, and 0-POL Relay unwrap cleanly', () => {
  const wallet = deriveBeaconDepositWallet(OWNER);
  const setup = buildDepositWalletSetupCalls({
    wallet,
    wrapUsdceRaw: 25_000_000n,
    includeLegacy: true,
    includeAutoRedeem: true,
  });
  // 2 wrap + 4 V2 + 6 legacy + 1 autoRedeem = 13 calls
  assert.equal(setup.length, 13);
  assert.equal(setup[0].target, PM_V2_CONTRACTS.usdce);
  assert.equal(setup[1].target, PM_V2_CONTRACTS.onramp);

  const withdraw = buildDepositWalletWithdrawCalls({
    pusdRaw: 10_000_000n,
    usdceRaw: 2_000_000n,
    recipient: RELAY_ADDR,
  });
  assert.equal(withdraw.length, 3);
  assert.equal(withdraw[0].target, PM_V2_CONTRACTS.pusd);
  assert.equal(withdraw[1].target, PM_V2_CONTRACTS.offramp);
  assert.equal(withdraw[2].target, PM_V2_CONTRACTS.usdce);

  const batch = buildDepositWalletBatchTypedData({ wallet, nonce: 1, deadlineSec: 1_800_000_000, calls: withdraw });
  assert.equal(batch.domain.name, 'DepositWallet');
  assert.equal(batch.primaryType, 'Batch');
  assert.equal(batch.message.calls.length, 3);

  const v2Redeem = buildDepositWalletRedeemCall({
    protocol: 'v2',
    conditionId31: `0x${'22'.repeat(31)}`,
    outcomeIndex: 0,
    amountRaw: 5_000_000n,
  });
  assert.equal(v2Redeem.target, PM_V2_CONTRACTS.protocolV2Router);

  const ctfRedeem = buildDepositWalletRedeemCall({
    protocol: 'ctf',
    conditionId32: `0x${'33'.repeat(32)}`,
  });
  assert.equal(ctfRedeem.target, PM_V2_CONTRACTS.ctf);
});
