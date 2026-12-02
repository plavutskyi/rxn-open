/**
 * What must hold before the agent's key signs anything, read fresh (a minute at most):
 *
 * - **RXN's switches.** On mainnet the server asks rxn.gg (`/api/trading?op=config`) whether trading is open — the same
 *   `RXN_PAUSED` the terminal obeys — and whether agents are let in (`agents`, the deployment's `RXN_AGENTS=open`: off
 *   unless it says so). Closed, paused, agents not let in or not answering: nothing new opens; a close, a cancel and a
 *   stop still go (a way out is never stopped). Testnet has no site: open.
 * - **RXN's builder**: the address rxn.gg names, pinned to `0x4480…02e2` — any other answer is taken as no
 *   builder, so an order never pays a fee to an address RXN did not decide; it rides only when Hyperliquid pays it and
 *   the person approved a ceiling that covers it (the trade tools' own rule). On mainnet an order that opens without it
 *   is refused (`tools.ts`, `feeProblem`). Testnet — `RXN_BUILDER` if given, and then the same rule.
 * - **The key's approval** on Hyperliquid (`extraAgents`): the key is the account's approved agent and its approval does
 *   not end within two minutes (`AGENT_END_MARGIN_MS`, the terminal's own margin).
 * - **OFAC:** an account on the SDN list is not served (`engine/config.ts`).
 *
 * These few reads (a minute apart) come out of the weight kept for protection: an agent's own reads never stop a way out at them.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { AGENT_END_MARGIN_MS } from '../../../rxn/engine/agent-key.ts';
import { builderReady, screenAddress } from '../../../rxn/engine/config.ts';
import { parseAgents, parseMakerRate, parseMaxBuilderFee, parseTakerRate } from '../../../rxn/engine/info.ts';
import type { BuilderStanding } from '../../../rxn/lib/trading/tools/tools.ts';
import type { Hl } from '../hl.ts';

/** RXN's one builder address. */
export const RXN_BUILDER = '0x4480dcf81d177a4295b4ff32393ebeda35bb02e2';
export const RXN_SITE = 'https://rxn.gg';

const KEEP_MS = 60_000;

export type SiteState = Readonly<{ open: boolean; builder: string | null; reason: string | null }>;

export type StandingOptions = Readonly<{
  hl: Hl;
  account: string;
  agent: string | null;
  fetch?: typeof fetch;
  now?: () => number;
  site?: string;
  /** Testnet's builder (RXN_BUILDER), checked with Hyperliquid's own rules before it rides. */
  testnetBuilder?: string | null;
}>;

function memo<T>(read: () => Promise<T>, now: () => number): () => Promise<T> {
  let kept: { at: number; value: Promise<T> } | null = null;
  return () => {
    if (kept && now() - kept.at < KEEP_MS) return kept.value;
    const value = read();
    kept = { at: now(), value };
    value.catch(() => {
      if (kept?.value === value) kept = null;
    });
    return value;
  };
}

export function createStanding(options: StandingOptions) {
  const { hl } = options;
  const now = options.now ?? Date.now;
  const fetchImpl = options.fetch ?? fetch;
  const account = options.account.toLowerCase();
  const site = (options.site ?? RXN_SITE).replace(/\/$/, '');

  const siteState = memo(async (): Promise<SiteState> => {
    if (hl.network === 'testnet') {
      const builder = options.testnetBuilder?.toLowerCase() ?? null;
      if (!builder) return { open: true, builder: null, reason: null };
      return { open: true, builder: (await builderReady((body) => hl.info(body, undefined, true), builder)) === 'ACTIVE' ? builder : null, reason: null };
    }
    try {
      const response = await fetchImpl(`${site}/api/trading?op=config`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8_000) });
      if (response.status === 404) return { open: false, builder: null, reason: 'Trading is not open on rxn.gg right now: nothing new opens; closing still works.' };
      if (!response.ok) throw new Error(String(response.status));
      const body = (await response.json()) as { open?: unknown; agents?: unknown; network?: unknown; builder?: { address?: unknown } | null };
      const named = typeof body.builder?.address === 'string' ? body.builder.address.toLowerCase() : null;
      const trading = body.open === true && body.network === 'mainnet';
      /* A site that does not say `agents: true` — an older one included — lets no agent open anything. */
      const open = trading && body.agents === true;
      const reason = !trading ? 'RXN has paused new trades: nothing new opens; closing still works.' : open ? null : 'RXN has not opened trading through agents on mainnet yet: nothing new opens; closing still works.';
      return { open, builder: named === RXN_BUILDER ? RXN_BUILDER : null, reason };
    } catch {
      return { open: false, builder: null, reason: 'rxn.gg did not answer: nothing new opens until it does; closing still works.' };
    }
  }, now);

  const approvedTenths = memo(async (): Promise<number | null> => {
    const { builder } = await siteState();
    if (!builder) return null;
    return parseMaxBuilderFee(await hl.info({ type: 'maxBuilderFee', user: account, builder }, undefined, true));
  }, now);

  const rates = memo(async () => {
    const fees = await hl.info({ type: 'userFees', user: account }, undefined, true).catch(() => null);
    return { taker: parseTakerRate(fees), maker: parseMakerRate(fees) };
  }, now);

  let lastAgents: ReturnType<typeof parseAgents> = null;
  const agents = memo(async () => {
    const list = parseAgents(await hl.info({ type: 'extraAgents', user: account }, undefined, true));
    if (!list) throw new Error('agents');
    lastAgents = list;
    return list;
  }, now);

  return {
    site: siteState,
    rates,
    /** The trade tools' builder: RXN's, with the ceiling the person approved — or null when it does not ride. */
    async builder(): Promise<BuilderStanding> {
      const { builder } = await siteState();
      const tenths = builder ? await approvedTenths().catch(() => null) : null;
      return builder && tenths !== null ? { address: builder, approvedTenths: tenths } : null;
    },
    /** Why the key may not sign now — or null. `wayOut` — a read that fails stops nothing: the list as Hyperliquid last gave it stands. */
    async keyProblem(wayOut = false): Promise<string | null> {
      if (!screenAddress(account).clear) return 'This account is not served by RXN.';
      if (!options.agent) return 'No agent key in this environment.';
      const list = await agents().catch(() => (wayOut ? lastAgents : null));
      if (!list) return 'Hyperliquid did not say which keys this account approved; try again.';
      const mine = list.find((a) => a.address === options.agent!.toLowerCase());
      if (!mine) return 'This key is not an approved agent of the account on Hyperliquid (or its approval was replaced). Approve it again in the account’s wallet.';
      if (mine.validUntil !== null && mine.validUntil - AGENT_END_MARGIN_MS <= now()) return 'This key’s approval on Hyperliquid has ended (or ends within two minutes). Approve a new one in the account’s wallet.';
      return null;
    },
    /** When the key's approval ends, if Hyperliquid says. */
    async keyEndsAt(): Promise<number | null> {
      const list = await agents().catch(() => null);
      return list?.find((a) => a.address === options.agent?.toLowerCase())?.validUntil ?? null;
    },
  };
}

export type Standing = ReturnType<typeof createStanding>;
