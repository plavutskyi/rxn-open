/**
 * The wallet's side of an AGG fill from the person's own wallet: each request AGG parks, answered as its plan
 * says (`lib/predictions/agg-custody.ts` `planOf`) — typed data and messages signed by the wallet, on the chain its
 * domain names; transactions sent by the wallet itself; Hyperliquid orders signed by the `agg` agent this browser holds.
 * The agent is approved once by the wallet, on its own chain, for 90 days, and kept in this browser sealed — the RXN key's
 * own vault (`engine/key-vault.ts`: IndexedDB, under a WebCrypto key that cannot be exported), in a place of its own, so
 * no script on the page reads it in the open. It can trade the whole Hyperliquid account, perps too, and cannot move its
 * money; «Turn off» (`turnOffAgent`) ends it on Hyperliquid at once. Nothing here talks to RXN's server; the page hands
 * the answers back.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { hashTypedData, parseSignature, type Hex } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { dropAgent, indexedDbVault, openAgent, sealAgent, type VaultStore } from '../../engine/key-vault.ts';
import { AGG_AGENT_VALIDITY_MS, aggAgentApproval, aggAgentStoreKey, isAggAgentName, needsAggAgent, type SignPlan } from '../../lib/predictions/agg-custody.ts';
import { switchChain } from '../../lib/deposit/evm.ts';
import { ROUTE_CHAINS } from '../../lib/deposit/relay.ts';

export type Eip1193 = Readonly<{ request: (args: Readonly<{ method: string; params?: readonly unknown[] }>) => Promise<unknown> }>;
type Typed = Extract<SignPlan, { kind: 'typed' }>['typedData'];
export type Agent = Readonly<{ address: string; privateKey: Hex }>;
type Network = 'mainnet' | 'testnet';

/**
 * Where this browser keeps the agent: `vault` — sealed, the only place it is written; `legacy` — the entry an earlier
 * version kept in the open under AGG's own key, read once to be sealed and wiped.
 */
export type AggKeyHome = Readonly<{ vault: VaultStore | null; legacy: Pick<Storage, 'getItem' | 'removeItem'> | null }>;

export function aggKeyHome(): AggKeyHome {
  let vault: VaultStore | null = null;
  let legacy: AggKeyHome['legacy'] = null;
  try {
    vault = indexedDbVault();
  } catch {
    vault = null;
  }
  try {
    legacy = globalThis.localStorage ?? null;
  } catch {
    legacy = null;
  }
  return { vault, legacy };
}

/** The agent's place in the vault: apart from the RXN key of the same wallet. */
const vaultOwner = (wallet: string, network: Network) => `agg:${network}:${wallet.toLowerCase()}`;

function legacyAgent(legacy: AggKeyHome['legacy'], wallet: string, network: Network): Agent | null {
  try {
    const raw = legacy?.getItem(aggAgentStoreKey(wallet, network));
    const a = raw ? (JSON.parse(raw) as Partial<Agent>) : null;
    return a && typeof a.address === 'string' && /^0x[0-9a-fA-F]{40}$/.test(a.address) && typeof a.privateKey === 'string' && /^0x[0-9a-fA-F]{64}$/.test(a.privateKey) ? { address: a.address, privateKey: a.privateKey as Hex } : null;
  } catch {
    return null;
  }
}

const wipeLegacy = (legacy: AggKeyHome['legacy'], wallet: string, network: Network) => {
  try {
    legacy?.removeItem(aggAgentStoreKey(wallet, network));
  } catch {
    /* Nothing kept. */
  }
};

/** A typed-data payload as JSON-RPC takes it: its domain's type spelled out, numbers as strings. */
export function rpcTyped(typed: Typed): string {
  const domain = (typed.domain ?? {}) as Record<string, unknown>;
  const fields: [string, string][] = [['name', 'string'], ['version', 'string'], ['chainId', 'uint256'], ['verifyingContract', 'address'], ['salt', 'bytes32']];
  const types = { EIP712Domain: fields.filter(([k]) => domain[k] !== undefined).map(([name, type]) => ({ name, type })), ...(typed.types as Record<string, unknown>) };
  return JSON.stringify({ domain, types, primaryType: typed.primaryType, message: typed.message }, (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
}

/** The same payload as viem signs and hashes it: integers as bigints, the domain's type left to viem. */
export function viemTyped(typed: Typed) {
  const types = { ...(typed.types as Record<string, readonly { name: string; type: string }[]>) };
  delete types.EIP712Domain;
  const fix = (value: unknown, type: string): unknown => {
    if (type.endsWith('[]')) return Array.isArray(value) ? value.map((v) => fix(v, type.slice(0, -2))) : value;
    if (/^u?int\d*$/.test(type)) return typeof value === 'bigint' ? value : BigInt(value as string | number);
    const fieldsOf = types[type];
    if (fieldsOf && value && typeof value === 'object') return Object.fromEntries(fieldsOf.map((f) => [f.name, fix((value as Record<string, unknown>)[f.name], f.type)]));
    return value;
  };
  const domain = { ...((typed.domain ?? {}) as Record<string, unknown>) };
  if (domain.chainId !== undefined) domain.chainId = Number(domain.chainId);
  return { domain, types, primaryType: typed.primaryType, message: fix(typed.message, typed.primaryType) as Record<string, unknown> } as never;
}

const hexOfChain = (id: number) => `0x${id.toString(16)}`;

export async function walletChain(provider: Eip1193): Promise<number> {
  return Number(await provider.request({ method: 'eth_chainId' }));
}

/**
 * The wallet to a chain before it signs or sends there. A wallet that does not know the chain yet (4902) is offered it —
 * one of the chains a route deposit names (`lib/deposit/relay.ts`), with its public node and explorer, as a deposit does
 * (`lib/deposit/evm.ts`); the wallet asks the person, and talks to the chain itself. Any other chain it does not know is
 * said, never added.
 */
export async function toChain(provider: Eip1193, chainId: number): Promise<void> {
  if ((await walletChain(provider)) === chainId) return;
  const known = ROUTE_CHAINS.find((c) => c.chainId === chainId && c.vm === 'evm');
  if (known) return switchChain(provider, known);
  await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hexOfChain(chainId) }] });
}

/** The `agg` agent this browser holds for a wallet, if any: opened from the vault; an older entry in the open is sealed and wiped. */
export async function heldAgent(wallet: string, network: Network, home: AggKeyHome = aggKeyHome(), now: number = Date.now()): Promise<Agent | null> {
  const owner = vaultOwner(wallet, network);
  if (home.vault) {
    try {
      const sealed = await openAgent(home.vault, owner);
      if (sealed) return { address: sealed.address, privateKey: sealed.key };
    } catch {
      /* A vault that cannot be read: an older entry, if any, still signs. */
    }
  }
  const open = legacyAgent(home.legacy, wallet, network);
  if (!open) return null;
  if (home.vault && (await sealAgent(home.vault, { owner, key: open.privateKey, address: open.address, validUntil: now + AGG_AGENT_VALIDITY_MS }))) wipeLegacy(home.legacy, wallet, network);
  return open;
}

/**
 * The wallet's one-time approval of the `agg` agent, before a fill that may trade on Hyperliquid: none held, not on the
 * account's list, or ending within a day — a new key, kept before the approval goes (an approval that lands with its
 * answer lost still has its key), approved on the wallet's own chain, sent to Hyperliquid.
 */
export async function ensureAgent(
  provider: Eip1193,
  wallet: string,
  where: Readonly<{ api: string; network: 'mainnet' | 'testnet' }>,
  io: Readonly<{ fetch: typeof fetch; home: AggKeyHome; now: () => number }> = { fetch: (...a) => fetch(...a), home: aggKeyHome(), now: Date.now },
): Promise<Agent> {
  const { network, api } = where;
  const held = await heldAgent(wallet, network, io.home, io.now());
  let agents: { address: string; name: string; validUntil: number | null }[] = [];
  try {
    const r = await io.fetch(`${api}/info`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'extraAgents', user: wallet }) });
    agents = r.ok ? ((await r.json()) as typeof agents) : [];
  } catch {
    if (held) return held;
  }
  if (held && !needsAggAgent(held.address, agents, io.now())) return held;
  const privateKey = generatePrivateKey();
  const agent: Agent = { address: privateKeyToAccount(privateKey).address, privateKey };
  const nonce = io.now();
  const { action, typedData } = aggAgentApproval({ agentAddress: agent.address, chainId: await walletChain(provider), nonce, network });
  const signature = (await provider.request({ method: 'eth_signTypedData_v4', params: [wallet, rpcTyped(typedData as never)] })) as Hex;
  /* Sealed before the approval goes, so an approval whose answer is lost still has its key; a browser that keeps
     nothing signs this fill with the key in hand and asks again next time. Never written in the open. */
  if (io.home.vault) await sealAgent(io.home.vault, { owner: vaultOwner(wallet, network), key: privateKey, address: agent.address, validUntil: nonce + AGG_AGENT_VALIDITY_MS });
  const { r, s, v, yParity } = parseSignature(signature);
  const sent = await io.fetch(`${api}/exchange`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, nonce, signature: { r, s, v: v === undefined ? 27 + (yParity ?? 0) : Number(v) } }) });
  const body = (await sent.json().catch(() => null)) as { status?: unknown } | null;
  if (body?.status !== 'ok') throw Object.assign(new Error('agent'), { code: 'AGENT_REFUSED' });
  return agent;
}

/**
 * «Turn off»: for each `agg` agent on the account, the wallet approves under the same name a key nobody keeps —
 * Hyperliquid drops the working one at once, in every browser — and this browser forgets its own. Declined or refused,
 * nothing here is forgotten: the page never says «off» while the key still trades. Resolves with how many were ended.
 */
export async function turnOffAgent(
  provider: Eip1193,
  wallet: string,
  where: Readonly<{ api: string; network: Network }>,
  io: Readonly<{ fetch: typeof fetch; home: AggKeyHome; now: () => number }> = { fetch: (...a) => fetch(...a), home: aggKeyHome(), now: Date.now },
): Promise<number> {
  const { network, api } = where;
  const read = await io.fetch(`${api}/info`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'extraAgents', user: wallet }) });
  const agents = read.ok ? ((await read.json()) as { address: string; name: string; validUntil: number | null }[]) : null;
  if (!agents) throw Object.assign(new Error('agents'), { code: 'UNREAD' });
  const names = [...new Set(agents.filter((a) => isAggAgentName(a.name) && (a.validUntil === null || a.validUntil > io.now())).map((a) => a.name))];
  const chainId = await walletChain(provider);
  for (const name of names) {
    const nobody = privateKeyToAccount(generatePrivateKey()).address;
    const nonce = io.now();
    const { action, typedData } = aggAgentApproval({ agentAddress: nobody, chainId, nonce, network, name });
    const signature = (await provider.request({ method: 'eth_signTypedData_v4', params: [wallet, rpcTyped(typedData as never)] })) as Hex;
    const { r, s, v, yParity } = parseSignature(signature);
    const sent = await io.fetch(`${api}/exchange`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, nonce, signature: { r, s, v: v === undefined ? 27 + (yParity ?? 0) : Number(v) } }) });
    const body = (await sent.json().catch(() => null)) as { status?: unknown } | null;
    if (body?.status !== 'ok') throw Object.assign(new Error('agent'), { code: 'AGENT_REFUSED' });
  }
  if (io.home.vault) await dropAgent(io.home.vault, vaultOwner(wallet, network));
  wipeLegacy(io.home.legacy, wallet, network);
  return names.length;
}

/** Whether a fill now asks the wallet to approve the `agg` key first — none here, not on the account's list, or ending within a day. */
export async function agentNeeded(wallet: string, where: Readonly<{ api: string; network: Network }>, io: Readonly<{ fetch: typeof fetch; home: AggKeyHome; now: () => number }> = { fetch: (...a) => fetch(...a), home: aggKeyHome(), now: Date.now }): Promise<boolean> {
  const held = await heldAgent(wallet, where.network, io.home, io.now());
  if (!held) return true;
  try {
    const r = await io.fetch(`${where.api}/info`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'extraAgents', user: wallet }) });
    const agents = r.ok ? ((await r.json()) as { address: string; name: string; validUntil: number | null }[]) : null;
    /* The account's list unread: said as asked — the explanation stands rather than a key approved unexplained. */
    return agents ? needsAggAgent(held.address, agents, io.now()) : true;
  } catch {
    return true;
  }
}

/** One request answered as its plan says: a signature, or a transaction's hash. */
export async function answer(provider: Eip1193, wallet: string, agent: Agent | null, plan: SignPlan, hexOf: (text: string) => string): Promise<Readonly<{ signature: string } | { txHash: string }>> {
  switch (plan.kind) {
    case 'typed':
      if (plan.by === 'agent') {
        if (!agent) throw Object.assign(new Error('agent'), { code: 'NO_AGENT' });
        return { signature: await privateKeyToAccount(agent.privateKey).signTypedData(viemTyped(plan.typedData)) };
      }
      if (plan.chainId !== null) await toChain(provider, plan.chainId);
      return { signature: (await provider.request({ method: 'eth_signTypedData_v4', params: [wallet, rpcTyped(plan.typedData)] })) as string };
    case 'message': {
      const message = typeof plan.message === 'string' ? hexOf(plan.message) : plan.message.raw;
      return { signature: (await provider.request({ method: 'personal_sign', params: [message, wallet] })) as string };
    }
    case 'safe':
      return { signature: (await provider.request({ method: 'personal_sign', params: [hashTypedData(viemTyped(plan.typedData)), wallet] })) as string };
    case 'send':
      await toChain(provider, plan.chainId);
      return { txHash: (await provider.request({ method: 'eth_sendTransaction', params: [{ from: wallet, to: plan.to, value: `0x${BigInt(plan.value).toString(16)}`, ...(plan.data ? { data: plan.data } : {}) }] })) as string };
    default:
      throw Object.assign(new Error('cannot'), { code: 'CANNOT' });
  }
}

export const declined = (error: unknown) => {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 4001 || code === 'ACTION_REJECTED';
};
