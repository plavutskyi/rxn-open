/**
 * What the person's own wallet signs on Hyperliquid before RXN trades for them — and only the wallet:
 *
 * - **the RXN key** (`approveAgent`): a key made and sealed in this browser, approved as «RXN» for the days chosen;
 * - **the builder's ceiling** (`approveBuilderFee`): at most 0.05 % for RXN's builder address; each order then carries
 *   0.02 % (market) or nothing (post-only) — the engine's rates, unchanged;
 * - **«Turn off»**: an approval, under the same name, of a key nobody keeps that lives two minutes — Hyperliquid drops
 *   the working one at once.
 *
 * The actions, their typed data and the proof that the wallet signed as itself are the engine's (`agent-key.ts`,
 * `signing.ts`); the order of steps is the futures client's (`futures-client.ts`): the key is sealed before the wallet is
 * asked, so an approval is never spent on a key this browser could not keep, and forgotten again if Hyperliquid refuses it.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

import { approveAgentAction, approveBuilderFeeAction } from '../../engine/agent-key.ts';
import { RYNTRA_PERP_MAX_FEE_RATE, readDefaultOutcome } from '../../engine/market.ts';
import { recoverUserSigner, walletSignature, walletTypedDataJson, type HlSignature, type UserSignedAction, type UserSignedKind } from '../../engine/signing.ts';
import { HL } from '../network.ts';
import type { Eip1193 } from '../wallet/providers.ts';
import { browserKeyHome, forgetAgent, keyVaultReady, makeAgent, saveAgent, type KeyHome, type StoredAgent } from './key.ts';
import { postExchange, VenueSilentError } from './venue.ts';

/** How long «Turn off»'s key lives: long enough for Hyperliquid to take it, too short to matter — nobody holds it. */
export const OFF_KEY_MS = 120_000;

/**
 * Hyperliquid takes one key change at a time: for some seconds after an approval that replaced a key it refuses the
 * next with «User has pending agent removal» (testnet, 31.10: refused at 7 s, taken at 13 s) — and the refused nonce is
 * spent: the same signed approval sent again is «duplicate nonce». So before asking the wallet for a key change, the page
 * waits out fifteen seconds from this browser's last one for the account; one made elsewhere meanwhile is said plainly.
 */
export const KEY_SETTLE_MS = 15_000;
/** When this browser last changed each account's key — also how its other tabs hear of the change (`storage`). */
export const KEY_CHANGED_STORE = 'rxn.key.changed.v1';

export type Wait = (ms: number) => Promise<void>;
const pause: Wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

type Local = KeyHome['local'];

function keyChanges(local: Local): Record<string, number> {
  try {
    const parsed = JSON.parse(local?.getItem(KEY_CHANGED_STORE) ?? '{}') as Record<string, number>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function rememberKeyChange(local: Local, owner: string, at: number): void {
  try {
    /* Only the accounts changed in the last minute: the wait is fifteen seconds. */
    const kept = Object.fromEntries(Object.entries(keyChanges(local)).filter(([, when]) => Number.isSafeInteger(when) && at - when < 60_000));
    local?.setItem(KEY_CHANGED_STORE, JSON.stringify({ ...kept, [owner]: at }));
  } catch {
    /* This page waits less next time; Hyperliquid's own word still reaches the person. */
  }
}

/** Wait out Hyperliquid's settling after this browser's last key change for this account; `onWait` hears that it waits. */
async function settle(home: KeyHome, owner: string, wait: Wait, onWait?: () => void): Promise<void> {
  const last = keyChanges(home.local)[owner];
  const left = Number.isSafeInteger(last) ? KEY_SETTLE_MS - (Date.now() - last) : 0;
  if (left <= 0) return;
  onWait?.();
  await wait(Math.min(left, KEY_SETTLE_MS));
}

type Settling = Readonly<{ wait?: Wait; onWait?: () => void }>;

export type Refusal = 'DECLINED' | 'ACCOUNT' | 'CONTRACT_SIGNER' | 'VAULT' | 'REFUSED' | 'SILENT' | 'WALLET';

export type Outcome<T = undefined> = Readonly<{ ok: true; value: T }> | Readonly<{ ok: false; reason: Refusal; detail?: string }>;

let lastNonce = 0;

/** Hyperliquid's nonce for the wallet's own actions: the time in milliseconds, never twice the same from this page. */
export function nextNonce(now: number = Date.now()): number {
  lastNonce = Math.max(now, lastNonce + 1);
  return lastNonce;
}

/** The chain the wallet is on, as Hyperliquid's `signatureChainId` wants it: Hyperliquid takes any, a wallet signs only its own. */
export async function walletChainId(provider: Eip1193): Promise<number> {
  const id = Number.parseInt(String(await provider.request({ method: 'eth_chainId' })), 16);
  if (!Number.isSafeInteger(id) || id <= 0) throw Object.assign(new Error('The wallet named no network.'), { code: 'WALLET' });
  return id;
}

/**
 * Ask the person's wallet to sign a user-signed action, and prove the signature is the wallet's own before anything is
 * sent: Hyperliquid credits a user-signed action to whoever signed it, so a wallet that signs as a contract (a Safe, a
 * smart account) would act for an address that holds nothing. Refused here («CONTRACT_SIGNER»), never sent.
 */
export async function signWalletAction(provider: Eip1193, from: string, kind: UserSignedKind, action: UserSignedAction): Promise<HlSignature> {
  const accounts = (await provider.request({ method: 'eth_accounts' })) as string[];
  if (accounts?.[0]?.toLowerCase() !== from.toLowerCase()) throw Object.assign(new Error('Another account is connected.'), { code: 'ACCOUNT' });
  const raw = await provider.request({ method: 'eth_signTypedData_v4', params: [from.toLowerCase(), walletTypedDataJson(kind, action)] });
  let signature: HlSignature;
  try {
    signature = walletSignature(String(raw));
  } catch {
    throw Object.assign(new Error('The wallet signed as a contract.'), { code: 'CONTRACT_SIGNER' });
  }
  const signer = await recoverUserSigner(kind, action, signature).catch(() => null);
  if (signer !== from.toLowerCase()) throw Object.assign(new Error('The wallet signed as a contract.'), { code: 'CONTRACT_SIGNER' });
  return signature;
}

/** A failure of the wallet's part in the page's words. */
export function walletRefusal(error: unknown): Refusal {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 4001 || code === 'ACTION_REJECTED') return 'DECLINED';
  if (code === 'ACCOUNT' || code === 'CONTRACT_SIGNER' || code === 'WALLET') return code;
  return 'WALLET';
}

/** Sign with the wallet, send, and read Hyperliquid's answer to an action with no order in it. */
async function signAndSend(provider: Eip1193, owner: string, kind: UserSignedKind, action: UserSignedAction): Promise<Outcome> {
  let signature: HlSignature;
  try {
    signature = await signWalletAction(provider, owner, kind, action);
  } catch (error) {
    return { ok: false, reason: walletRefusal(error) };
  }
  try {
    const answer = readDefaultOutcome(await postExchange({ action, nonce: Number(action.nonce), signature }));
    return answer.ok ? { ok: true, value: undefined } : { ok: false, reason: 'REFUSED', detail: answer.detail };
  } catch (error) {
    if (error instanceof VenueSilentError) return { ok: false, reason: 'SILENT' };
    throw error;
  }
}

/**
 * Turn trading on: a new key for the days chosen, sealed in this browser, then approved by the wallet as «RXN». The key is
 * forgotten again if the wallet declines or Hyperliquid refuses; kept when Hyperliquid did not answer (the approval may
 * have arrived — the account's list says).
 *
 * «Renew» passes the working key as `keep`: the new one takes its place in the vault only once Hyperliquid took it.
 * Declined or refused, the working key is sealed back as it was and goes on trading until its own end.
 */
export async function approveKey(input: Readonly<{ provider: Eip1193; owner: string; days: number; keep?: StoredAgent | null; home?: KeyHome; now?: number } & Settling>): Promise<Outcome<StoredAgent>> {
  const home = input.home ?? browserKeyHome();
  const owner = input.owner.toLowerCase();
  const keep = input.keep && input.keep.owner === owner ? input.keep : null;
  /* What the vault holds once the new key was not taken: the working key back, or none. */
  const undo = async () => {
    if (!(keep && (await saveAgent(keep, home)))) await forgetAgent(owner, home);
  };
  if (!(await keyVaultReady(home))) return { ok: false, reason: 'VAULT' };
  const agent = makeAgent(owner, input.now ?? Date.now(), input.days);
  if (!(await saveAgent(agent, home))) return { ok: false, reason: 'VAULT' };
  await settle(home, owner, input.wait ?? pause, input.onWait);
  // The wallet's network after the wait: the person may have switched it meanwhile, and a wallet signs only its own.
  let signatureChainId: number;
  try {
    signatureChainId = await walletChainId(input.provider);
  } catch (error) {
    await undo();
    return { ok: false, reason: walletRefusal(error) };
  }
  const action = approveAgentAction({ agent: agent.address, signatureChainId, nonce: nextNonce(), validUntil: agent.validUntil, chain: HL.chain });
  const outcome = await signAndSend(input.provider, owner, 'approveAgent', action);
  if (outcome.ok) {
    rememberKeyChange(home.local, owner, Date.now());
    return { ok: true, value: agent };
  }
  if (outcome.reason !== 'SILENT') await undo();
  return outcome;
}

/** Approve RXN's builder: a ceiling of 0.05 %, the engine's own; each order says what it carries, and never more. */
export async function approveBuilder(input: Readonly<{ provider: Eip1193; owner: string; builder: string }>): Promise<Outcome> {
  let signatureChainId: number;
  try {
    signatureChainId = await walletChainId(input.provider);
  } catch (error) {
    return { ok: false, reason: walletRefusal(error) };
  }
  const action = approveBuilderFeeAction({ builder: input.builder, maxFeeRate: RYNTRA_PERP_MAX_FEE_RATE, signatureChainId, nonce: nextNonce(), chain: HL.chain });
  return signAndSend(input.provider, input.owner.toLowerCase(), 'approveBuilderFee', action);
}

/**
 * «Turn off»: the wallet approves, as «RXN», a key nobody keeps that lives two minutes — Hyperliquid drops the working
 * key at once, in every tab and browser that holds it — and this browser then forgets its own. Declined or refused, the
 * key stays as it was, on Hyperliquid and here: the page never says «off» while the key still trades.
 */
export async function turnOff(input: Readonly<{ provider: Eip1193; owner: string; home?: KeyHome; now?: number } & Settling>): Promise<Outcome> {
  const home = input.home ?? browserKeyHome();
  const owner = input.owner.toLowerCase();
  await settle(home, owner, input.wait ?? pause, input.onWait);
  let signatureChainId: number;
  try {
    signatureChainId = await walletChainId(input.provider);
  } catch (error) {
    return { ok: false, reason: walletRefusal(error) };
  }
  const nobody = privateKeyToAccount(generatePrivateKey()).address.toLowerCase();
  const action = approveAgentAction({ agent: nobody, signatureChainId, nonce: nextNonce(), validUntil: (input.now ?? Date.now()) + OFF_KEY_MS, chain: HL.chain });
  const outcome = await signAndSend(input.provider, owner, 'approveAgent', action);
  if (outcome.ok) {
    await forgetAgent(owner, home);
    rememberKeyChange(home.local, owner, Date.now());
  }
  return outcome;
}
