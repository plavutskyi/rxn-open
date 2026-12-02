/**
 * The wallet's part of RXN's bots on RXN's server: every request to the server signed by the
 * account's own wallet (`engine/server-bots.ts` `serverRequestTypedData`, EIP-712 «RXN Bots»), the server's key approved
 * on Hyperliquid as «RXN 24/7» for the days chosen (`serverApproveAgentAction`) and, on the way out, turned off there —
 * the same action naming an address nobody keeps, as the browser key's «Turn off» (`approvals.ts`).
 *
 * - **A start** (`startOnServer`): the server makes its key and answers its address — skipped when it holds one; the
 *   wallet approves it on Hyperliquid — skipped while the approval lasts past the server's margin and an hour
 *   (`lib/bots/server.ts` `keyReady`); the page waits until Hyperliquid lists it (the server reads it there before it
 *   starts anything); then the wallet signs the grid's words and the server starts it. A change of a bot — its words alone.
 * - **The way out** (`turnOffOnServer`): each live bot stopped first — the server's key still signs their cancels — then
 *   the key deleted on the server (`revoke`), then turned off on Hyperliquid by the wallet: after that the server could
 *   not take a line off, and Hyperliquid leaves an agent's orders where they are (testnet, 18.11).
 * - A signature is proved the account's own before anything is sent (a contract wallet signs for an address that holds
 *   nothing); Hyperliquid's settling after a key change (≈ 15 s) is waited out as the browser key's is.
 *
 * Trading code (`tests/door.test.mjs`): reached only through `components/trading/door.tsx`. Relative imports only:
 * `node --test` imports this module directly.
 */

import { recoverTypedDataAddress, type Hex } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { readDefaultOutcome } from '../../engine/market.ts';
import { isServerAgentName, serverApproveAgentAction, serverRequestTypedData, serverRequestTypedDataJson, type ServerDcaTerms, type ServerGridTerms, type ServerMmTerms, type ServerRequestOp } from '../../engine/server-bots.ts';
import { approvalEnd, approvalSaid, keyReady, saidOf, serverBodyOf, serverReadOf, serverRequestOf, type ServerBotView, type ServerRead } from '../bots/server.ts';
import type { ServerHands, ServerOff, ServerOutcome, ServerStart } from '../bots/server-state.ts';
import { HL } from '../network.ts';
import type { Eip1193 } from '../wallet/providers.ts';
import { readApprovals } from './account.ts';
import { KEY_CHANGED_STORE, KEY_SETTLE_MS, nextNonce, OFF_KEY_MS, signWalletAction, walletChainId, walletRefusal } from './approvals.ts';
import { postExchange, VenueSilentError } from './venue.ts';

export type Wallet = Readonly<{ provider: Eip1193; owner: string }>;

/** What the page needs beyond the wallet: where it is, its clock, its pauses, its reads — a test's own. */
export type ServerIo = Readonly<{
  host: string;
  fetch: typeof fetch;
  now: () => number;
  wait: (ms: number) => Promise<void>;
  /** The account's named agents on Hyperliquid (`extraAgents`). */
  agents: (owner: string) => Promise<readonly Readonly<{ name: string; address: string; validUntil: number | null }>[] | null>;
  /** A user-signed action sent to Hyperliquid: its answer, or `silent`. */
  exchange: (body: unknown) => Promise<unknown>;
  local: Pick<Storage, 'getItem' | 'setItem'> | null;
}>;

const refused = (code: string, words: string | null = null): ServerOutcome<never> => ({ ok: false, said: { code: saidOf(code), words } });

function browserIo(): ServerIo {
  let local: ServerIo['local'] = null;
  try {
    local = window.localStorage;
  } catch {
    /* No storage: the settling is not waited out here — Hyperliquid's own word still reaches the person. */
  }
  return {
    host: location.host,
    fetch: (input, init) => fetch(input, init),
    now: Date.now,
    wait: (ms) => new Promise((done) => setTimeout(done, ms)),
    agents: async (owner) => (await readApprovals(owner, null).catch(() => null))?.agents ?? null,
    exchange: (body) => postExchange(body),
    local,
  };
}

/** 32 random bytes as a request's nonce: taken once by the server. */
function nonceOf(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return `0x${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * One request to the server, signed by the account's own wallet and sent: the server's answer as JSON, or why not. The
 * wallet must still be the account's; its signature must recover to the account itself.
 */
export async function signedRequest(wallet: Wallet, io: ServerIo, op: ServerRequestOp, extras: Readonly<{ bot?: string; grid?: ServerGridTerms | null; dca?: ServerDcaTerms | null; mm?: ServerMmTerms | null; close?: boolean; replace?: boolean }> = {}): Promise<ServerOutcome<Record<string, unknown>>> {
  const owner = wallet.owner.toLowerCase();
  let signature: string;
  let request: ReturnType<typeof serverRequestOf>;
  try {
    const accounts = (await wallet.provider.request({ method: 'eth_accounts' })) as string[];
    if (accounts?.[0]?.toLowerCase() !== owner) return refused('ACCOUNT');
    const chainId = await walletChainId(wallet.provider);
    request = serverRequestOf({ account: owner, network: HL.network, host: io.host, op, bot: extras.bot, grid: extras.grid, dca: extras.dca, mm: extras.mm, close: extras.close, replace: extras.replace, nonce: nonceOf(), now: io.now(), chainId });
    signature = String(await wallet.provider.request({ method: 'eth_signTypedData_v4', params: [owner, serverRequestTypedDataJson(request)] }));
  } catch (error) {
    return refused(walletRefusal(error));
  }
  if (!/^0x[0-9a-fA-F]{130}$/.test(signature)) return refused('CONTRACT_SIGNER');
  const signer = await recoverTypedDataAddress({ ...serverRequestTypedData(request), signature: signature as Hex }).catch(() => null);
  if (signer?.toLowerCase() !== owner) return refused('CONTRACT_SIGNER');
  let response: Response;
  try {
    response = await io.fetch('/api/bots', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(serverBodyOf(request, signature, extras)) });
  } catch {
    return refused('VENUE');
  }
  const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!response.ok || !body) return refused(typeof body?.code === 'string' ? body.code : 'OTHER', typeof body?.error === 'string' ? body.error : null);
  return { ok: true, value: body };
}

/* ------------------------------------------------- Hyperliquid's settling -- */

function lastChange(local: ServerIo['local'], owner: string): number | null {
  try {
    const at = (JSON.parse(local?.getItem(KEY_CHANGED_STORE) ?? '{}') as Record<string, number>)[owner];
    return Number.isSafeInteger(at) ? at : null;
  } catch {
    return null;
  }
}

function noteChange(local: ServerIo['local'], owner: string, at: number): void {
  try {
    const kept = Object.fromEntries(Object.entries(JSON.parse(local?.getItem(KEY_CHANGED_STORE) ?? '{}') as Record<string, number>).filter(([, when]) => Number.isSafeInteger(when) && at - when < 60_000));
    local?.setItem(KEY_CHANGED_STORE, JSON.stringify({ ...kept, [owner]: at }));
  } catch {
    /* The next change waits less; Hyperliquid's own word still reaches the person. */
  }
}

/** The settling after this browser's last key change for the account waited out: Hyperliquid takes one at a time. */
async function settle(io: ServerIo, owner: string): Promise<void> {
  const last = lastChange(io.local, owner);
  const left = last === null ? 0 : KEY_SETTLE_MS - (io.now() - last);
  if (left > 0) await io.wait(Math.min(left, KEY_SETTLE_MS));
}

/** An approval of the server's name signed by the wallet and sent to Hyperliquid: `agent` for `validUntil`. */
async function approve(wallet: Wallet, io: ServerIo, agent: string, validUntil: number): Promise<ServerOutcome> {
  const owner = wallet.owner.toLowerCase();
  await settle(io, owner);
  let signature;
  let action;
  try {
    const signatureChainId = await walletChainId(wallet.provider);
    action = serverApproveAgentAction({ agent, signatureChainId, nonce: nextNonce(io.now()), validUntil, chain: HL.chain });
    signature = await signWalletAction(wallet.provider, owner, 'approveAgent', action);
  } catch (error) {
    return refused(walletRefusal(error));
  }
  try {
    const answer = readDefaultOutcome(await io.exchange({ action, nonce: action.nonce, signature }));
    if (!answer.ok) return refused(approvalSaid(answer.detail), answer.detail);
  } catch (error) {
    if (error instanceof VenueSilentError) return refused('SILENT');
    return refused('VENUE');
  }
  noteChange(io.local, owner, io.now());
  return { ok: true, value: undefined };
}

/** How long the page waits for Hyperliquid to list a new approval before it asks for the start, and how often it looks. */
export const LISTED_MS = 30_000;
const LISTED_EVERY_MS = 2_500;

/** Hyperliquid lists the server's key under its name, ending past the server's margin: true — once it does. */
async function listed(io: ServerIo, owner: string, agent: string): Promise<boolean> {
  const until = io.now() + LISTED_MS;
  for (;;) {
    const agents = await io.agents(owner);
    const found = agents?.find((a) => a.address.toLowerCase() === agent.toLowerCase() && isServerAgentName(a.name));
    if (found && keyReady({ agent, validUntil: found.validUntil ?? null }, io.now())) return true;
    if (io.now() >= until) return false;
    await io.wait(LISTED_EVERY_MS);
  }
}

/**
 * A grid started on the server — or, with `bot`, that bot changed — its steps said as they go (`onStep`). Each step that
 * is not needed is skipped; a step refused ends the run with why, and a try again starts where it ended.
 */
export async function startOnServer(wallet: Wallet, input: ServerStart, io: ServerIo = browserIo()): Promise<ServerOutcome<ServerBotView | null>> {
  const owner = wallet.owner.toLowerCase();
  if (input.bot) {
    input.onStep('start', 'doing');
    const changed = await signedRequest(wallet, io, 'change', { bot: input.bot, grid: input.grid });
    input.onStep('start', changed.ok ? 'done' : 'failed');
    return changed.ok ? { ok: true, value: botOf(changed.value) } : changed;
  }
  /* The key as the server holds it now: the page's read may be a minute old. */
  const fresh = await readNow(io, owner);
  const read = fresh ?? input.read;
  let agent = read?.key?.agent ?? null;
  if (!agent) {
    input.onStep('key', 'doing');
    const made = await signedRequest(wallet, io, 'key');
    const address = made.ok && typeof made.value.agent === 'string' && /^0x[0-9a-fA-F]{40}$/.test(made.value.agent) ? made.value.agent.toLowerCase() : null;
    if (!address) {
      input.onStep('key', 'failed');
      return made.ok ? refused('OTHER') : made;
    }
    agent = address;
    input.onStep('key', 'done');
  }
  const known = read && read.key && read.key.agent.toLowerCase() === agent ? read.key : null;
  if (!keyReady(known, io.now())) {
    input.onStep('approve', 'doing');
    const approved = await approve(wallet, io, agent, approvalEnd(io.now(), input.days));
    if (!approved.ok) {
      input.onStep('approve', 'failed');
      return approved;
    }
    if (!(await listed(io, owner, agent))) {
      input.onStep('approve', 'failed');
      return refused('PENDING');
    }
    input.onStep('approve', 'done');
  }
  input.onStep('start', 'doing');
  const started = await signedRequest(wallet, io, 'start', input.dca ? { dca: input.dca } : input.mm ? { mm: input.mm } : { grid: input.grid });
  input.onStep('start', started.ok ? 'done' : 'failed');
  return started.ok ? { ok: true, value: botOf(started.value) } : started;
}

/** One bot's act — pause, resume, stop (its position closed at the market, or kept) — signed and sent. */
export async function actOnServer(wallet: Wallet, bot: string, op: 'pause' | 'resume' | 'stop', close = false, io: ServerIo = browserIo()): Promise<ServerOutcome<ServerBotView | null>> {
  const out = await signedRequest(wallet, io, op, { bot, close: op === 'stop' && close });
  return out.ok ? { ok: true, value: botOf(out.value) } : out;
}

/**
 * «Turn off 24/7»: each live bot stopped (its position closed at the market, or kept with its stop), then the key deleted
 * on the server, then turned off on Hyperliquid — an approval under the same name of an address nobody keeps, two
 * minutes long. A bot that will not stop ends the run before the key goes: the server could not take its lines off after.
 */
export async function turnOffOnServer(wallet: Wallet, input: ServerOff, io: ServerIo = browserIo()): Promise<ServerOutcome> {
  if (input.bots.length > 0) {
    input.onStep('stop', 'doing');
    for (const bot of input.bots) {
      const out = await signedRequest(wallet, io, 'stop', { bot, close: input.close });
      /* Already over (a pass ended it meanwhile): nothing left to stop. */
      if (!out.ok && out.said.code !== 'STATE') {
        input.onStep('stop', 'failed');
        return out;
      }
    }
    input.onStep('stop', 'done');
  }
  if (input.key) {
    input.onStep('revoke', 'doing');
    const out = await signedRequest(wallet, io, 'revoke');
    if (!out.ok) {
      input.onStep('revoke', 'failed');
      return out;
    }
    input.onStep('revoke', 'done');
  }
  input.onStep('hl', 'doing');
  const nobody = privateKeyToAccount(generatePrivateKey()).address.toLowerCase();
  const off = await approve(wallet, io, nobody, io.now() + OFF_KEY_MS);
  input.onStep('hl', off.ok ? 'done' : 'failed');
  return off;
}

async function readNow(io: ServerIo, owner: string): Promise<ServerRead | null> {
  try {
    const response = await io.fetch(`/api/bots?account=${owner}`, { cache: 'no-store' });
    return response.ok ? serverReadOf(await response.json()) : null;
  } catch {
    return null;
  }
}

function botOf(body: Record<string, unknown>): ServerBotView | null {
  const read = serverReadOf({ open: true, network: HL.network, bots: body.bot ? [body.bot] : [] });
  return read?.bots[0] ?? null;
}

/** The hands the bots' pages act with, the wallet read at each act: none connected — refused, nothing asked. */
export function serverHandsOf(wallet: () => Wallet | null): ServerHands {
  const need = (): Wallet | ServerOutcome<never> => wallet() ?? refused('WALLET');
  const isWallet = (w: Wallet | ServerOutcome<never>): w is Wallet => 'provider' in w;
  return {
    start: async (input) => {
      const w = need();
      return isWallet(w) ? startOnServer(w, input) : w;
    },
    act: async (bot, op, close) => {
      const w = need();
      return isWallet(w) ? actOnServer(w, bot, op, close) : w;
    },
    turnOff: async (input) => {
      const w = need();
      return isWallet(w) ? turnOffOnServer(w, input) : w;
    },
  };
}
