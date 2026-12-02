/**
 * Unit's way back from the page: a Unit token on the account's spot (USOL…) to the person's own address on its
 * native chain — through Unit's withdrawal address for that very address (`unit.ts` `withdrawalAddress`, 2 of 3
 * guardians), as a transfer the account's own wallet signs: `spotSend` from a standard account, `sendAsset` from the spot
 * of a unified one, where Hyperliquid refuses `spotSend`. For an account opened with a Solana wallet that is a fresh
 * signature of the account's text on the phone (`lib/wallet/solana/account.ts`): money moving is never the held key.
 * The first transfer to Unit's address also costs the account 1 USDC of Hyperliquid's (`ACTIVATION_USDC`): what the page
 * reads for it is here too. What may go and the actions are the engine's (`engine/unit-money.ts`); here only the reads
 * and the one send.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { readDefaultOutcome } from '../../engine/market.ts';
import { walletSignature, type HlSignature } from '../../engine/signing.ts';
import type { SpotRead } from '../../engine/spot.ts';
import { recoverUnitSendSigner, unitSendAction, unitSendNonce, unitSendTypedDataJson, unitsFrom, type UnitSendAction } from '../../engine/unit-money.ts';
import { HL } from '../network.ts';
import { readAccountAt, readSpot, USDC_TOKEN } from '../trading/account.ts';
import { nextNonce, walletChainId, walletRefusal, type Outcome } from '../trading/approvals.ts';
import { info, postExchange, VenueSilentError } from '../trading/venue.ts';
import type { Eip1193 } from '../wallet/providers.ts';
import type { UnitAsset, WithdrawalAddress } from './unit.ts';

/** The token an asset arrives as on this network, from the spot meta: its index, its wire name and its places. */
export type UnitToken = Readonly<{ index: number; wire: string; decimals: number }>;

export function unitTokenOf(meta: SpotRead | null, asset: UnitAsset): UnitToken | null {
  const id = asset.tokenId[HL.network];
  const token = id ? meta?.tokens.find((t) => t.tokenId?.toLowerCase() === id) : null;
  if (!token || !token.tokenId) return null;
  return { index: token.index, wire: `${token.name}:${token.tokenId}`, decimals: token.weiDecimals };
}

/** What of the token is free on the account's spot now, in whole units; null when Hyperliquid did not answer. */
export async function readFreeUnits(owner: string, token: UnitToken): Promise<bigint | null> {
  try {
    const spot = await readSpot(owner);
    const balance = spot.balances.get(token.index);
    if (!balance) return 0n;
    const total = unitsFrom(balance.total, token.decimals) ?? 0n;
    const hold = unitsFrom(balance.hold, token.decimals) ?? 0n;
    return total > hold ? total - hold : 0n;
  } catch {
    return null;
  }
}

/** Whether Hyperliquid has not seen this account yet (`userRole` «missing») — the first transfer to it pays the fee; null when unread. */
export async function isNewAccount(address: string, read: (body: unknown) => Promise<unknown> = info): Promise<boolean | null> {
  try {
    const role = ((await read({ type: 'userRole', user: address.toLowerCase() })) as { role?: unknown } | null)?.role;
    return typeof role === 'string' ? role === 'missing' : null;
  } catch {
    return null;
  }
}

/**
 * The USDC the account can pay that fee from, as Hyperliquid takes it (seen on testnet): its spot USDC not held — and a
 * standard account's perps, what may leave them, when spot has none. Null when Hyperliquid did not answer.
 */
export async function readFeeUsdc(owner: string, merged: boolean): Promise<number | null> {
  try {
    const usdc = (await readSpot(owner)).balances.get(USDC_TOKEN);
    const spot = usdc ? Math.max(0, usdc.total - usdc.hold) : 0;
    if (merged) return spot;
    const { account } = await readAccountAt(owner, '');
    const perps = typeof account.withdrawable === 'number' && Number.isFinite(account.withdrawable) ? Math.max(0, account.withdrawable) : 0;
    return spot + perps;
  } catch {
    return null;
  }
}

/**
 * The account's own wallet signs the transfer — the checks of every action that moves money (`approvals.ts`
 * `signWalletAction`): the account connected is the one asked, and the signature recovers to it, never a contract's.
 */
async function signUnitSend(provider: Eip1193, from: string, action: UnitSendAction): Promise<HlSignature> {
  const accounts = (await provider.request({ method: 'eth_accounts' })) as string[];
  if (accounts?.[0]?.toLowerCase() !== from) throw Object.assign(new Error('Another account is connected.'), { code: 'ACCOUNT' });
  const raw = await provider.request({ method: 'eth_signTypedData_v4', params: [from, unitSendTypedDataJson(action)] });
  let signature: HlSignature;
  try {
    signature = walletSignature(String(raw));
  } catch {
    throw Object.assign(new Error('The wallet signed as a contract.'), { code: 'CONTRACT_SIGNER' });
  }
  const signer = await recoverUnitSendSigner(action, signature).catch(() => null);
  if (signer !== from) throw Object.assign(new Error('The wallet signed as a contract.'), { code: 'CONTRACT_SIGNER' });
  return signature;
}

/**
 * `units` of the token to Unit's withdrawal address: the account's own wallet signs, Hyperliquid answers. The address is
 * the one the guardians signed for the person's own destination — this function takes nothing else. `merged`: the
 * account is unified (or portfolio margin), so the transfer is a `sendAsset` from its spot.
 */
export async function sendToUnit(
  input: Readonly<{ provider: Eip1193; owner: string; to: WithdrawalAddress; token: UnitToken; units: bigint; merged: boolean }>,
  post: (body: unknown) => Promise<unknown> = postExchange,
): Promise<Outcome> {
  const owner = input.owner.toLowerCase();
  if (!input.to.verified.ok) return { ok: false, reason: 'REFUSED', detail: 'Not an address Unit’s guardians signed.' };
  let action: UnitSendAction;
  let signature: HlSignature;
  try {
    action = unitSendAction({ destination: input.to.address, token: input.token.wire, units: input.units, decimals: input.token.decimals, signatureChainId: await walletChainId(input.provider), nonce: nextNonce(), chain: HL.chain, merged: input.merged });
    signature = await signUnitSend(input.provider, owner, action);
  } catch (error) {
    return { ok: false, reason: walletRefusal(error) };
  }
  try {
    const answer = readDefaultOutcome(await post({ action, nonce: unitSendNonce(action), signature }));
    return answer.ok ? { ok: true, value: undefined } : { ok: false, reason: 'REFUSED', detail: answer.detail };
  } catch (error) {
    if (error instanceof VenueSilentError) return { ok: false, reason: 'SILENT' };
    throw error;
  }
}
