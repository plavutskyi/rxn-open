/**
 * «Connect an agent»: the person's own agent — RXN's MCP server, or any that speaks its mandate — made its key
 * on its own computer and printed a link to rxn.gg/agents/connect with the key's public address. Here the person:
 *
 * 1. **reads the address** from the link (`?agent=0x…`, `&network=testnet`) or pastes it — never a key: a private key
 *    pasted by mistake is refused without being kept, said or sent (`agentInputOf`); one in a link is taken out of the
 *    address bar and called exposed. A link is anyone's to send, so no address goes further until the person checks its
 *    last characters against what their own terminal printed and says the key is theirs: the limits are kept by the
 *    agent's program, not by Hyperliquid, and a stranger's key approved here trades without them;
 * 2. **approves the key on Hyperliquid** in their wallet — for now on Hyperliquid's own API page, under a name they give
 *    it — any name but «RXN», the terminal's own (`misnamed`): approving it from this page needs a key name of its own in
 *    the engine (`engine/agent-key.ts` approves only «RXN», which would replace the person's own key of the terminal),
 *    so for now this page does not approve one. The page reads the account's keys (`extraAgents`, `pollDelay`) and sees the
 *    approval land, its name and its end;
 * 3. **sets the limits and signs them** — the engine's agent mandate (`engine/agent-mandate.ts`), the format RXN's MCP
 *    server takes; the wallet signs it as itself (proved before anything is handed over), nothing is sent, nothing costs;
 * 4. **hands it to the agent** as a code (`rxn-mcp connect --mandate-code`) or the file the server reads.
 *
 * The list of the account's keys shows which are taken — Hyperliquid holds one unnamed and three named keys per account — with
 * «Remove on Hyperliquid» for each: it opens Hyperliquid's API page, where the wallet removes the key with one signature
 * (a removal is not signed from here either). RXN's own key of this browser is the terminal's to turn off.
 *
 * Trading code (`tests/door.test.mjs`): reached only through `components/trading/door.tsx`. Relative imports only:
 * `node --test` imports this module directly.
 */

import { AGENT_NAME, agentNameUntil } from '../../engine/agent-key.ts';
import { AGENT_CHOICES, agentAddressOf, agentMandateCode, agentMandateFile, agentMandateProblem, agentMandateTypedDataJson, type AgentMandate, type AgentNetwork, type SignedAgentMandate } from '../../engine/agent-mandate.ts';
import { signedAgentMandateProblem } from '../../engine/agent-mandate-sign.ts';
import type { ApprovedAgent } from '../../engine/info.ts';
import type { Eip1193 } from '../wallet/providers.ts';
import { limitsOfQuery, typedUsdOf, type LinkLimits } from '../agents/limits.ts';

/** Hyperliquid's own limit: named keys an account holds (and one unnamed). */
export const NAMED_KEYS = 3;

/** The page's choices are the engine's (`AGENT_CHOICES`): the same numbers rxn.gg/docs says. */
export const CONNECT_MARKETS = AGENT_CHOICES.markets;
export const LOSS_CHOICES = AGENT_CHOICES.lossUsd;
export const LEVERAGE_CHOICES = AGENT_CHOICES.leverage;
export const DAY_CHOICES = AGENT_CHOICES.days;
export const CONNECT_DEFAULTS = AGENT_CHOICES.start;

/**
 * When the page asks Hyperliquid's `extraAgents` again (weight 20) — only while it waits for an approval or a removal to
 * land, and only while the page is seen: 5 s, then twice as long each time, a minute at most. A press of «Check again»,
 * coming back to the tab, or a new step starts it over.
 */
export const POLL_FIRST_MS = 5_000;
export const POLL_MAX_MS = 60_000;
export const pollDelay = (attempt: number): number => Math.min(POLL_FIRST_MS * 2 ** Math.max(0, Math.floor(attempt)), POLL_MAX_MS);

/** The last characters of the address the page asks the person to check against what their agent printed. */
export const CHECK_TAIL = 6;

/** Hyperliquid's API page, where a key is approved under a name, or removed. */
export const apiPageOf = (app: string): string => `${app.replace(/\/$/, '')}/API`;

export type AgentInput = Readonly<{ ok: true; agent: string } | { ok: false; why: 'EMPTY' | 'KEY' | 'ADDRESS' }>;

/**
 * What the person pasted, or the link said: an address — or what it is not. 64 hex characters are a private key: the
 * page says so and never keeps it (nothing here stores what was typed; the caller clears the field).
 */
export function agentInputOf(raw: unknown): AgentInput {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return { ok: false, why: 'EMPTY' };
  if (/^(0x)?[0-9a-fA-F]{64}$/.test(text)) return { ok: false, why: 'KEY' };
  const fromLink = /[?&]agent=(0x[0-9a-fA-F]{40})(?:[&#]|$)/.exec(text)?.[1];
  const agent = agentAddressOf(fromLink ?? text);
  return agent ? { ok: true, agent } : { ok: false, why: 'ADDRESS' };
}

/**
 * The page's own address: the agent it names — never trusted as the person's until they check it (a link is anyone's to
 * send) — the network the agent said (none — mainnet), and why `agent=` holds no address: a private key there is exposed,
 * and the page takes it out of the address bar. And the limits it carries (`lib/agents/limits.ts`) — set on
 * rxn.gg/agents «Create agent» — only the page's own choices: the limits start from them, and the person signs what the
 * page shows.
 */
export function linkOf(search: string): Readonly<{ agent: string | null; network: AgentNetwork; why: Exclude<AgentInput, { ok: true }>['why'] | null; limits: LinkLimits }> {
  const params = new URLSearchParams(search);
  const raw = params.get('agent');
  const asked = agentInputOf(raw);
  return { agent: asked.ok ? asked.agent : null, network: params.get('network') === 'testnet' ? 'testnet' : 'mainnet', why: raw === null || asked.ok ? null : asked.why, limits: limitsOfQuery(params) };
}

/** The address split for checking by eye: all but its last characters, and those last ones — the ones the person compares. */
export function addressTail(address: string): Readonly<{ head: string; tail: string }> {
  return { head: address.slice(0, -CHECK_TAIL), tail: address.slice(-CHECK_TAIL) };
}

export type KeyRow = Readonly<{
  name: string;
  address: string;
  validUntil: number | null;
  /** RXN's own key of the terminal, in some browser. */
  rxn: boolean;
  /** The agent this page connects. */
  mine: boolean;
}>;

export type Slots = Readonly<{
  rows: readonly KeyRow[];
  /** Named keys taken, of `NAMED_KEYS`. */
  named: number;
  full: boolean;
  /** The agent's own approval, when Hyperliquid lists it, it has not ended, and it is not under RXN's name. */
  approval: KeyRow | null;
  /**
   * The agent's key approved under RXN's own name: it has replaced the terminal's key, and the terminal's next «Enable
   * trading» would replace it in turn. The page goes no further until it is approved again under another name.
   */
  misnamed: KeyRow | null;
}>;

/** The account's keys as the page lists them: the agent's first, RXN's own last; which are taken; the agent's approval. */
export function slotsOf(agents: readonly ApprovedAgent[], agent: string | null, now: number): Slots {
  const live = agents.filter((a) => a.validUntil === null || a.validUntil > now);
  const rows = live
    .map((a): KeyRow => ({ name: a.name, address: a.address.toLowerCase(), validUntil: a.validUntil, rxn: a.name === AGENT_NAME || agentNameUntil(a.name) !== null, mine: agent !== null && a.address.toLowerCase() === agent }))
    .sort((a, b) => Number(b.mine) - Number(a.mine) || Number(a.rxn) - Number(b.rxn) || a.name.localeCompare(b.name));
  const named = rows.filter((r) => r.name !== '').length;
  const mine = rows.find((r) => r.mine) ?? null;
  return { rows, named, full: named >= NAMED_KEYS, approval: mine && !mine.rxn ? mine : null, misnamed: mine?.rxn ? mine : null };
}

export type MandateChoice = Readonly<{ lossUsd: number; leverage: number; days: number; markets: readonly string[] }>;

/**
 * A loss the person typed, in dollars with cents — a phone's decimal comma read as one («50,5» is $50.50, never $505;
 * `typedUsdOf`); null when it is not a number.
 */
export const lossOf = (text: string): number | null => typedUsdOf(text);

export type SignRefusal = 'DECLINED' | 'ACCOUNT' | 'CONTRACT_SIGNER' | 'WALLET' | 'RULES';

/**
 * The wallet signs the mandate: words, no transaction — and the signature must recover to the account itself before the
 * page hands it over (a wallet that signs as a contract makes a mandate no server takes). The wallet signs on the chain
 * it is on: the chain is in what it signs, and the server recovers on it.
 */
export async function signMandate(provider: Eip1193, owner: string, unsigned: Omit<AgentMandate, 'chainId'>): Promise<Readonly<{ ok: true; signed: SignedAgentMandate } | { ok: false; reason: SignRefusal }>> {
  const from = owner.toLowerCase();
  let chainId: number;
  try {
    const accounts = (await provider.request({ method: 'eth_accounts' })) as string[];
    if (accounts?.[0]?.toLowerCase() !== from) return { ok: false, reason: 'ACCOUNT' };
    chainId = Number.parseInt(String(await provider.request({ method: 'eth_chainId' })), 16);
    if (!Number.isSafeInteger(chainId) || chainId <= 0) return { ok: false, reason: 'WALLET' };
  } catch (error) {
    return { ok: false, reason: refusalOf(error) };
  }
  const mandate: AgentMandate = { ...unsigned, chainId };
  if (agentMandateProblem(mandate)) return { ok: false, reason: 'RULES' };
  let signature: string;
  try {
    signature = String(await provider.request({ method: 'eth_signTypedData_v4', params: [from, agentMandateTypedDataJson(mandate)] }));
  } catch (error) {
    return { ok: false, reason: refusalOf(error) };
  }
  const signed: SignedAgentMandate = { ...mandate, signature };
  const problem = await signedAgentMandateProblem(signed);
  if (problem) return { ok: false, reason: problem.code === 'SIGNER' || problem.code === 'SIGNATURE' ? 'CONTRACT_SIGNER' : 'RULES' };
  return { ok: true, signed };
}

function refusalOf(error: unknown): SignRefusal {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 4001 || code === 'ACTION_REJECTED' ? 'DECLINED' : 'WALLET';
}

/** What goes back to the agent: the code to paste, and the file the server reads (`RXN_MANDATE`). */
export function handBack(signed: SignedAgentMandate): Readonly<{ code: string; file: string; fileName: string }> {
  return { code: agentMandateCode(signed), file: `${JSON.stringify(agentMandateFile(signed), null, 2)}\n`, fileName: 'mandate.json' };
}

/** The command that takes the code where the agent runs — only with a published package (`AGENTS.package`). */
export function codeCommandOf(pkg: string | null, network: AgentNetwork, code: string): string | null {
  return pkg ? `npx -y ${pkg} connect${network === 'testnet' ? ' --testnet' : ''} --mandate-code ${code}` : null;
}
