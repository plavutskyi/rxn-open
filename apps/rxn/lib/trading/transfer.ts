/**
 * The person's money between the account's own balances, and the account's mode: only the person's wallet signs them.
 *
 * - **To spot** (`usdClassTransfer`): an outcome share is paid for from spot, and a standard account keeps its USDC
 *   on its perps — so «Buy» there stops on «Not enough USDC in your spot balance». The Predictions ticket offers one move
 *   of what the buy lacks. A unified account (or portfolio margin) keeps its USDC in spot already: nothing is offered.
 * - **To a market** (`sendAsset`): a standard account keeps a balance per dex, so a market can read «$0 free» with
 *   the money a step away. The ticket offers the move (`moveBetween`); what is offered is the engine's
 *   (`engine/dex-money.ts`).
 * - **One balance** (`userSetAbstraction`): the whole account to unified, on the person's word (`setOneBalance`).
 *
 * The actions and their typed data are the SDKs', kept out of the engine's list of user-signed actions
 * (`engine/signing.ts`), which is the original's byte for byte. As for an approval, the signature is proven the wallet's
 * own before anything is sent (`approvals.ts`): the RXN key signs none of these.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { recoverTypedDataAddress, type Hex } from 'viem';

import { oneBalanceAction, SEND_ASSET_FIELDS, SEND_ASSET_TYPE, sendAssetAction, SET_ABSTRACTION_FIELDS, SET_ABSTRACTION_TYPE } from '../../engine/dex-money.ts';
import { readDefaultOutcome } from '../../engine/market.ts';
import { joinSignature, walletSignature, ZERO_ADDRESS, type HlSignature, type HyperliquidChain } from '../../engine/signing.ts';
import { HL } from '../network.ts';
import type { Eip1193 } from '../wallet/providers.ts';
import { nextNonce, walletChainId, walletRefusal, type Outcome } from './approvals.ts';
import { postExchange, VenueSilentError } from './venue.ts';

export const USD_CLASS_TRANSFER_TYPE = 'HyperliquidTransaction:UsdClassTransfer';
const FIELDS = [
  { name: 'hyperliquidChain', type: 'string' },
  { name: 'amount', type: 'string' },
  { name: 'toPerp', type: 'bool' },
  { name: 'nonce', type: 'uint64' },
] as const;
const DOMAIN_TYPE = [
  { name: 'name', type: 'string' },
  { name: 'version', type: 'string' },
  { name: 'chainId', type: 'uint256' },
  { name: 'verifyingContract', type: 'address' },
] as const;

export type UsdClassTransfer = Readonly<{ type: 'usdClassTransfer'; signatureChainId: Hex; hyperliquidChain: HyperliquidChain; amount: string; toPerp: boolean; nonce: number }>;

/** Dollars as the wire takes them: cents, no trailing zeros. */
export function transferAmount(usd: number): string {
  return (Math.round(usd * 100) / 100).toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

export function usdClassTransferAction(input: Readonly<{ usd: number; toPerp: boolean; signatureChainId: number; nonce: number; chain?: HyperliquidChain }>): UsdClassTransfer {
  return { type: 'usdClassTransfer', signatureChainId: `0x${input.signatureChainId.toString(16)}` as Hex, hyperliquidChain: input.chain ?? 'Mainnet', amount: transferAmount(input.usd), toPerp: input.toPerp, nonce: input.nonce };
}

/** The typed data the wallet signs: the domain on the wallet's own chain, only the fields the type names. */
export function transferTypedData(action: UsdClassTransfer) {
  return {
    domain: { name: 'HyperliquidSignTransaction', version: '1', chainId: Number.parseInt(action.signatureChainId, 16), verifyingContract: ZERO_ADDRESS },
    types: { [USD_CLASS_TRANSFER_TYPE]: FIELDS.map((field) => ({ ...field })) },
    primaryType: USD_CLASS_TRANSFER_TYPE,
    message: { hyperliquidChain: action.hyperliquidChain, amount: action.amount, toPerp: action.toPerp, nonce: BigInt(action.nonce) },
  } as const;
}

/** The same as `eth_signTypedData_v4` takes it: the domain's type spelled out, the nonce as a decimal string. */
export function transferTypedDataJson(action: UsdClassTransfer): string {
  const data = transferTypedData(action);
  return JSON.stringify({ ...data, types: { EIP712Domain: DOMAIN_TYPE, ...data.types } }, (_key, value) => (typeof value === 'bigint' ? value.toString() : value));
}

export async function recoverTransferSigner(action: UsdClassTransfer, signature: HlSignature): Promise<string> {
  const address = await recoverTypedDataAddress({ ...transferTypedData(action), signature: joinSignature(signature) } as Parameters<typeof recoverTypedDataAddress>[0]);
  return address.toLowerCase();
}

/**
 * What a buy of `usd` lacks in spot, as one move from the perps: the dollars typed less the spot free, up to the cent —
 * a buy's shares are cut so that all of it, fees in, stays within the dollars typed, so the move still covers the order
 * however the book moves. Null when nothing is lacking, when the perps cannot cover it all (one signature that still
 * leaves the buy short is not offered), for a unified account, and for a market priced in any token but USDC — the only
 * one `usdClassTransfer` moves.
 */
export function spotShortfall(input: Readonly<{ usd: number; quote: string; spot: number | null; perpsFree: number | null; unified: boolean }>): number | null {
  const { usd, spot, perpsFree } = input;
  if (input.quote !== 'USDC' || input.unified || spot === null || perpsFree === null || !(usd > 0)) return null;
  /* Spot USDC has eight decimals: a lack of a hundred-millionth still rounds up to a cent. */
  const lack = Math.ceil((usd - spot) * 100 - 1e-7) / 100;
  if (!(lack > 0)) return null;
  return lack <= Math.floor(perpsFree * 100 + 1e-6) / 100 ? lack : null;
}

/** How long after a move the ticket offers no other: Hyperliquid's reads catch up well within it. */
export const MOVE_SETTLE_MS = 30_000;

/**
 * How long a signature may keep a second ask waiting: some wallets close without a word. Past it the page lets go, and a
 * signature that comes later is dropped, never sent.
 */
export const WALLET_WAIT_MS = 120_000;

function inTime<T>(asked: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error('The wallet did not answer.'), { code: 'WALLET' })), ms);
  });
  return Promise.race([asked, late]).finally(() => clearTimeout(timer));
}

/** Whether what was asked may have happened: taken, or not answered. Declined, refused or not sent, nothing changed. */
export const moveLanded = (outcome: Outcome | null): boolean => outcome !== null && (outcome.ok || outcome.reason === 'SILENT');

/** A user-signed action's type, as the SDK writes it. */
type ActionType = Readonly<{ primaryType: string; fields: readonly Readonly<{ name: string; type: string }>[] }>;
type Fields = Readonly<Record<string, unknown>>;

/** An action's typed data: the domain on the chain the wallet signs on, only the fields the type names. */
export function actionTypedData(spec: ActionType, action: Fields, signatureChainId: number) {
  const message: Record<string, unknown> = {};
  for (const field of spec.fields) {
    const value = action[field.name];
    if (value === undefined) throw new Error(`«${spec.primaryType}» has no «${field.name}».`);
    message[field.name] = field.type === 'uint64' ? BigInt(value as number) : value;
  }
  return {
    domain: { name: 'HyperliquidSignTransaction', version: '1', chainId: signatureChainId, verifyingContract: ZERO_ADDRESS },
    types: { [spec.primaryType]: spec.fields.map((field) => ({ ...field })) },
    primaryType: spec.primaryType,
    message,
  };
}

/** The same as `eth_signTypedData_v4` takes it: the domain's type spelled out, the nonce as a decimal string. */
export function actionTypedDataJson(spec: ActionType, action: Fields, signatureChainId: number): string {
  const data = actionTypedData(spec, action, signatureChainId);
  return JSON.stringify({ ...data, types: { EIP712Domain: DOMAIN_TYPE, ...data.types } }, (_key, value) => (typeof value === 'bigint' ? value.toString() : value));
}

/** What the wallet is asked: the action as `/exchange` takes it, its typed data, and who signed it read back. */
type Asked = Readonly<{ action: Fields & Readonly<{ nonce: number }>; json: string; recover: (signature: HlSignature) => Promise<string> }>;

/**
 * Ask the wallet, prove the signature its own, send, read Hyperliquid's answer. Hyperliquid acts for whoever signed: a
 * contract wallet's signature would act for an address that holds nothing, so it is refused here and never sent.
 */
async function byOwnWallet(provider: Eip1193, owner: string, ask: (signatureChainId: number) => Asked, walletMs: number = WALLET_WAIT_MS): Promise<Outcome> {
  let asked: Asked;
  let signature: HlSignature;
  try {
    asked = ask(await walletChainId(provider));
    const accounts = (await provider.request({ method: 'eth_accounts' })) as string[];
    if (accounts?.[0]?.toLowerCase() !== owner) throw Object.assign(new Error('Another account is connected.'), { code: 'ACCOUNT' });
    const raw = await inTime(provider.request({ method: 'eth_signTypedData_v4', params: [owner, asked.json] }), walletMs);
    try {
      signature = walletSignature(String(raw));
    } catch {
      throw Object.assign(new Error('The wallet signed as a contract.'), { code: 'CONTRACT_SIGNER' });
    }
    if ((await asked.recover(signature).catch(() => null)) !== owner) throw Object.assign(new Error('The wallet signed as a contract.'), { code: 'CONTRACT_SIGNER' });
  } catch (error) {
    return { ok: false, reason: walletRefusal(error) };
  }
  try {
    const answer = readDefaultOutcome(await postExchange({ action: asked.action, nonce: asked.action.nonce, signature }));
    return answer.ok ? { ok: true, value: undefined } : { ok: false, reason: 'REFUSED', detail: answer.detail };
  } catch (error) {
    if (error instanceof VenueSilentError) return { ok: false, reason: 'SILENT' };
    throw error;
  }
}

/** Move `usd` from the perps to spot: the wallet signs as itself, Hyperliquid's answer is read. */
export function moveToSpot(input: Readonly<{ provider: Eip1193; owner: string; usd: number }>): Promise<Outcome> {
  return byOwnWallet(input.provider, input.owner.toLowerCase(), (signatureChainId) => {
    const action = usdClassTransferAction({ usd: input.usd, toPerp: false, signatureChainId, nonce: nextNonce(), chain: HL.chain });
    return { action, json: transferTypedDataJson(action), recover: (signature) => recoverTransferSigner(action, signature) };
  });
}

/** What the wallet is asked for an action of a type the engine's list does not name. */
function askOf(spec: ActionType, action: Asked['action'], signatureChainId: number): Asked {
  const recover = async (signature: HlSignature): Promise<string> => {
    const data = actionTypedData(spec, action, signatureChainId);
    const signer = await recoverTypedDataAddress({ ...data, signature: joinSignature(signature) } as Parameters<typeof recoverTypedDataAddress>[0]);
    return signer.toLowerCase();
  };
  return { action, json: actionTypedDataJson(spec, action, signatureChainId), recover };
}

const SEND_ASSET = { primaryType: SEND_ASSET_TYPE, fields: SEND_ASSET_FIELDS };
const SET_ABSTRACTION = { primaryType: SET_ABSTRACTION_TYPE, fields: SET_ABSTRACTION_FIELDS };

/** Move money between two of the account's balances (`""`, `spot`, a dex): to the account itself, signed by its wallet. */
export function moveBetween(input: Readonly<{ provider: Eip1193; owner: string; from: string; to: string; token: string; cents: number; walletMs?: number }>): Promise<Outcome> {
  const owner = input.owner.toLowerCase();
  return byOwnWallet(input.provider, owner, (signatureChainId) => askOf(SEND_ASSET, sendAssetAction({ owner, from: input.from, to: input.to, token: input.token, cents: input.cents, signatureChainId, nonce: nextNonce(), chain: HL.chain }), signatureChainId), input.walletMs);
}

/** The whole account to one balance, on the person's word: signed by its wallet, never an address that collects builder fees. */
export function setOneBalance(input: Readonly<{ provider: Eip1193; owner: string; builders: readonly (string | null | undefined)[]; walletMs?: number }>): Promise<Outcome> {
  const owner = input.owner.toLowerCase();
  return byOwnWallet(input.provider, owner, (signatureChainId) => askOf(SET_ABSTRACTION, oneBalanceAction({ owner, builders: input.builders, signatureChainId, nonce: nextNonce(), chain: HL.chain }), signatureChainId), input.walletMs);
}
