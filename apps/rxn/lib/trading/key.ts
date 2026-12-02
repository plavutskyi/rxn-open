/**
 * The RXN key in this browser: made here, kept here — sealed in IndexedDB under a WebCrypto key that cannot be exported
 * (the engine's `key-vault.ts`, its labels unchanged) — and never sent anywhere. The person's wallet approves it on
 * Hyperliquid as the agent «RXN» for seven days, or a day or three (the engine's `agent-key.ts`); it signs trading actions only
 * (`signAgentAction` refuses anything else) — and, beyond trading, the build's own Hyperliquid referral code on the
 * person's press (`signReferrerAction`) — only in the main window, one signature at a time for every tab.
 * Hyperliquid itself refuses a withdrawal it signs: the key can place orders and can never move money out.
 *
 * The key is handled as the futures client the engine was copied with handles it, on RXN's network and under RXN's
 * own names for what the page keeps beside the vault (`rxn.key.*`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

import { AGENT_DAYS, AGENT_DAY_CHOICES, AGENT_END_MARGIN_MS, AGENT_MAX_DAYS, AGENT_NAME, AGENT_RENEW_MS, AGENT_WARN_MS, agentDays, agentNameUntil } from '../../engine/agent-key.ts';
import type { ApprovedAgent } from '../../engine/info.ts';
import { forgetSealedAgent, indexedDbVault, loadSealedAgent, sealAgent, sealingKey, type AgentKey, type VaultStore } from '../../engine/key-vault.ts';
import { signReferrerWithKey } from '../../engine/hl-referral-sign.ts';
import { signAgentAction, type AgentSignOptions, type HlSignature, type L1Action } from '../../engine/signing.ts';
import { desktopVaultOf, osVault } from './desktop-vault.ts';
import { HL, HL_REFERRAL_CODE } from '../network.ts';

export type StoredAgent = AgentKey;
export type KeyDays = (typeof AGENT_DAY_CHOICES)[number];
export { AGENT_DAY_CHOICES, AGENT_NAME };

type KeyStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * Windows that never hold the key: a block the desk opened on another monitor as a page of its own (`rxn-window-…`,
 * `lib/window/out.ts`) and any page inside a frame. Only the main window signs. A block in Picture-in-Picture runs in
 * the main window's own code.
 */
export const BLOCK_WINDOW_PREFIX = 'rxn-window-';

export type SignerWindowLike = Readonly<{ name: string; top: unknown; self: unknown }>;

export function isSignerWindow(win: SignerWindowLike | null | undefined): boolean {
  if (!win) return false;
  try {
    return !String(win.name ?? '').startsWith(BLOCK_WINDOW_PREFIX) && win.top === win.self;
  } catch {
    return false;
  }
}

/** Where this page keeps the key: the sealed vault; `localStorage` (the nonce counter, the chosen lifetime); the window asking. */
export type KeyHome = Readonly<{ vault: VaultStore | null; local: KeyStore | null; window: SignerWindowLike | null }>;

export function browserKeyHome(): KeyHome {
  if (typeof window === 'undefined') return { vault: null, local: null, window: null };
  let local: KeyStore | null = null;
  let vault: VaultStore | null = null;
  try {
    local = window.localStorage;
  } catch {
    local = null;
  }
  try {
    vault = indexedDbVault();
  } catch {
    /* A frame of an opaque origin: no storage at all. */
    vault = null;
  }
  /* In the desktop app with the OS vault on, the sealed record lives in the system's key store. */
  const desktop = desktopVaultOf(window);
  if (desktop) vault = osVault(desktop, vault);
  return { vault, local, window };
}

/** This wallet's key, opened from the vault — never in a block's own window. Throws `VaultReadError` when the vault could not be read. */
export async function loadAgent(owner: string, home: KeyHome = browserKeyHome()): Promise<StoredAgent | null> {
  if (!isSignerWindow(home.window)) return null;
  return loadSealedAgent(home.vault, home.local, owner);
}

/** A new key for this wallet, for the days the person chose (seven unless they chose a day or three); nothing approves it yet. */
export function makeAgent(owner: string, now: number = Date.now(), days: number = AGENT_DAYS): StoredAgent {
  const key = generatePrivateKey();
  return { owner: owner.toLowerCase(), key, address: privateKeyToAccount(key).address.toLowerCase(), validUntil: now + agentDays(days) * 86_400_000 };
}

/** Seal a key into this browser's vault; false where it cannot be kept sealed — never written in the open. */
export async function saveAgent(agent: StoredAgent, home: KeyHome = browserKeyHome()): Promise<boolean> {
  if (!isSignerWindow(home.window) || !home.vault) return false;
  return sealAgent(home.vault, agent);
}

/** Forget the key — from the main window only, like everything else about it. */
export async function forgetAgent(owner: string, home: KeyHome = browserKeyHome()): Promise<void> {
  if (!isSignerWindow(home.window)) return;
  await forgetSealedAgent(home.vault, home.local, owner);
}

/** Whether this window can keep a key sealed — asked before a key is made, so no signature is spent on one it would lose. */
export async function keyVaultReady(home: KeyHome = browserKeyHome()): Promise<boolean> {
  if (!isSignerWindow(home.window) || !home.vault) return false;
  try {
    await sealingKey(home.vault);
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------- the lifetime -- */

const KEY_DAYS_STORE = 'rxn.key.days.v1';

function keyDaysOf(value: unknown): KeyDays {
  const days = agentDays(value);
  return (AGENT_DAY_CHOICES as readonly number[]).includes(days) ? (days as KeyDays) : (AGENT_DAYS as KeyDays);
}

/** How long the next key lives, as the person chose in this browser: seven days until they choose otherwise. */
export function keyDaysChosen(storage: Pick<Storage, 'getItem'> | null): KeyDays {
  try {
    return keyDaysOf(storage?.getItem(KEY_DAYS_STORE) ?? null);
  } catch {
    return AGENT_DAYS as KeyDays;
  }
}

export function rememberKeyDays(storage: Pick<Storage, 'setItem'> | null, days: number): void {
  try {
    storage?.setItem(KEY_DAYS_STORE, String(keyDaysOf(days)));
  } catch {
    /* The choice holds for this page; the next visit starts at seven days. */
  }
}

/* --------------------------------------------- the key and the account -- */

/** When the key in this browser stops working, as the account approved it — null when the account did not approve it as «RXN». */
export function agentEndsAt(stored: StoredAgent | null, approved: readonly ApprovedAgent[]): number | null {
  if (!stored) return null;
  const found = approved.find((agent) => agent.address === stored.address);
  if (!found || !found.name.startsWith(AGENT_NAME)) return null;
  return found.validUntil ?? stored.validUntil;
}

/** The key here is the one the account approved, it has more than its last two minutes left, and no more than seven days. */
export function agentReady(stored: StoredAgent | null, approved: readonly ApprovedAgent[], now: number = Date.now()): boolean {
  const until = agentEndsAt(stored, approved);
  if (until === null) return false;
  return until - now > AGENT_END_MARGIN_MS && until - now <= AGENT_MAX_DAYS * 86_400_000 + AGENT_WARN_MS;
}

/**
 * A working key in its last day: a quiet line under the ticket says when it ends, and «Renew» approves a new one for the
 * days chosen — never a window over the work, and never on its own: a key with time left is renewed only by that press.
 */
export function agentEndingSoon(stored: StoredAgent | null, approved: readonly ApprovedAgent[], now: number = Date.now()): boolean {
  const until = agentEndsAt(stored, approved);
  return until !== null && agentReady(stored, approved, now) && until - now <= AGENT_RENEW_MS;
}

/**
 * The key here is no longer the account's, and the account approved another «RXN» with time left: trading was turned on
 * in another browser, and Hyperliquid let that approval take this one's place. A key that simply ran out is not this.
 */
export function agentReplaced(stored: StoredAgent | null, approved: readonly ApprovedAgent[], now: number = Date.now()): boolean {
  if (!stored || stored.validUntil - now <= AGENT_END_MARGIN_MS) return false;
  if (approved.some((agent) => agent.address === stored.address)) return false;
  /* «Turn off» approves, under the same name, a key nobody keeps that lives two minutes: off, not trading elsewhere. */
  return approved.some((agent) => (agent.name === AGENT_NAME || agentNameUntil(agent.name) !== null) && (agent.validUntil === null || agent.validUntil - now > AGENT_WARN_MS));
}

/* ---------------------------------------------------------- signing -- */

const AGENT_NONCE_STORE = 'rxn.key.nonce.v1';
const agentNonces = new Map<string, number>();

/**
 * The key's nonce: one counter per key for every tab of this browser (Hyperliquid refuses a nonce a signer already
 * used), kept beside the page and read under the signer's lock.
 */
export function agentNonce(storage: KeyStore | null, address: string, now: number = Date.now()): number {
  const signer = address.toLowerCase();
  let shared: Record<string, number> = {};
  try {
    const raw = storage?.getItem(AGENT_NONCE_STORE);
    const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    if (parsed && typeof parsed === 'object') shared = parsed;
  } catch {
    shared = {};
  }
  const before = Math.max(agentNonces.get(signer) ?? 0, Number.isSafeInteger(shared[signer]) ? shared[signer] : 0);
  const nonce = Math.max(now, before + 1);
  agentNonces.set(signer, nonce);
  try {
    /* Only this key's counter, and none for a key gone more than a day (Hyperliquid's window is two). */
    const kept = Object.fromEntries(Object.entries(shared).filter(([key, value]) => key !== signer && Number.isSafeInteger(value) && now - value < 86_400_000));
    storage?.setItem(AGENT_NONCE_STORE, JSON.stringify({ ...kept, [signer]: nonce }));
  } catch {
    /* This tab's own counter still holds. */
  }
  return nonce;
}

const SIGNER_LOCK = 'rxn.key.signer';

type LockManagerLike = Readonly<{ request<T>(name: string, options: { mode: 'exclusive' }, work: () => Promise<T>): Promise<T> }>;

/** One signer for every tab: each signature is made under one browser-wide lock, where the browser has locks. */
function oneSigner<T>(work: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : (navigator as { locks?: LockManagerLike }).locks;
  return locks ? locks.request(SIGNER_LOCK, { mode: 'exclusive' }, work) : work();
}

/**
 * Sign a trading action with the key on the build's network — only in the main window, under the one lock, with the one
 * counter. `expiresAfter` — Hyperliquid's time after which it refuses the action (the engine's, once its clock is known);
 * `options` — what the build lets the key sign beyond plain trading (an order's sub-builders under its ceiling).
 */
export async function signTradingAction(agent: StoredAgent, action: L1Action, home: KeyHome = browserKeyHome(), expiresAfter: number | null = null, options: AgentSignOptions = {}): Promise<Readonly<{ nonce: number; signature: HlSignature }>> {
  if (!isSignerWindow(home.window)) throw new Error('Only the main window signs.');
  return oneSigner(async () => {
    const nonce = agentNonce(home.local, agent.address);
    return { nonce, signature: await signAgentAction(agent.key, action, nonce, HL.chain, expiresAfter, options) };
  });
}

/**
 * Sign Hyperliquid's `setReferrer` with the key — only with the build's own referral code (`HL_REFERRAL_CODE`;
 * the engine refuses any other, and a build without one), under the same window, lock and counter as a trade. The step
 * calls this on the person's press alone (`hl-referral.ts`).
 */
export async function signReferrerAction(agent: StoredAgent, code: string, home: KeyHome = browserKeyHome()): Promise<Readonly<{ nonce: number; signature: HlSignature }>> {
  if (!isSignerWindow(home.window)) throw new Error('Only the main window signs.');
  return oneSigner(async () => {
    const nonce = agentNonce(home.local, agent.address);
    return { nonce, signature: await signReferrerWithKey(agent.key, code, HL_REFERRAL_CODE, nonce, HL.chain) };
  });
}
