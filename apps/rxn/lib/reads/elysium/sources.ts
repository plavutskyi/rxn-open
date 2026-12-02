/**
 * The sources of RXN's Elysium reads, each read within a budget of its own — apart from Hyperliquid's weight
 * (`hl.ts`, `RXN_MCP_WEIGHT`): an agent asking about Elysium never spends what reads Hyperliquid, nor the other way.
 *
 * - **Budgets.** Requests a rolling minute per source (`ELYSIUM_BUDGETS`), under each source's own public limit:
 *   GeckoTerminal's free API takes about 30 calls a minute, DexScreener's pairs about 300; DefiLlama's open API and the
 *   RPC are counted as well (an RPC's calls one by one, a batch as many as it holds, a dearer call as more: `rpcWeightOf`). Past a budget a read is refused with
 *   when to ask again (`ElysiumSpentError`) — never queued, never sent on a guess.
 * - **Kept.** A successful answer is kept for its read's time (`keepMs`) and a read in flight is shared; a failure is
 *   never kept. Nothing about who asked is kept: the key is the request.
 * - **One budget for many machines** (`shared`): a server that runs as many instances — rxn.gg's functions — takes each
 *   request from a budget they all share (`lib/v1/elysium.ts`); a caller's own share is taken first (`reserve`,
 *   `share.ts`), by the caller whose miss sends the request.
 * - **A reader's part** (`pool`): a view may also take every request it sends — the reads for everyone included — from a
 *   part of each budget its reader keeps for itself (rxn.gg/elysium's section, `lib/v1/elysium.ts` `elysiumHubPart`), so
 *   one reader of these sources never spends what another — the agents' REST — is left. Refused there, it is that
 *   reader's refusal: whoever else waited on the same request asks again as themself.
 * - **A caller's refusal is that caller's**: a request in flight is shared, but when its asker's own share refused it,
 *   whoever waited on it asks again as themself — never handed another caller's «your share is spent»
 *   (`callersOwn`). A caller who joins a request in flight or kept is answered and charged nothing.
 * - **Sized**: an answer larger than its source's bound (`MAX_ANSWER_BYTES`) is not read — refused by its stated length
 *   before a byte is read, or cut where it passes the bound — and said as not read, never kept.
 * - **The RPC.** The deployment's own (`rpcUrl`, `RXN_ELYSIUM_RPC`) first; once it fails it rests `OWN_RPC_REST_MS`
 *   and is then asked again; the public one only to fall back on, with a
 *   smaller budget: every user shares it (Elysium's documentation, `chain.ts` `ELYSIUM_DOCS.connecting`) and it throttles
 *   past a few calls a second — a call it refuses inside a batch comes back null, never a zero. The address of the deployment's own is never said: it may hold the provider's key. An answer says
 *   only `own` or `public`.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { ELYSIUM_CHAIN } from './chain.ts';

export type ElysiumSource = 'geckoterminal' | 'dexscreener' | 'defillama' | 'rpc';
export type HttpSource = Exclude<ElysiumSource, 'rpc'>;

/**
 * The deployment's own RPC is paid by the call — in a provider's compute units — under a monthly cap the deployment set
 * with it (`RPC_MONTH`): its budget a minute (`ELYSIUM_BUDGETS.rpc`) is the most that, spent every minute of a month at
 * the dearest call these reads make, stays within that cap. What a reading really spends is far less (answers are
 * kept); past the cap the provider refuses, and the reads fall back on the public RPC as for any failure of their own.
 */
export const RPC_MONTH = Object.freeze({ capUnits: 96_200_000, maxUnitsPerCall: 20, minutes: 30 * 24 * 60 });

/**
 * What each RPC method these reads call costs the provider, in its compute units (Alchemy's table of compute-unit costs):
 * the budget a minute is sized at `RPC_MONTH.maxUnitsPerCall`, so a dearer call is counted as more than one
 * (`rpcWeightOf`) — the chain's head and its blocks one each, a contract's code or a call (a balance, decimals) two.
 */
export const RPC_UNITS: Readonly<Record<string, number>> = { eth_chainId: 0, eth_blockNumber: 10, eth_getBlockByNumber: 16, eth_getStorageAt: 17, eth_getBalance: 19, eth_getBlockTransactionCountByNumber: 20, eth_call: 26, eth_getCode: 26 };

/** A call's weight in the RPC's budget: its compute units over the dearest the budget was sized at, at least one; a method not in the table weighs as the dearest in it. */
export const rpcWeightOf = (method: string): number => Math.max(1, Math.ceil((RPC_UNITS[method] ?? Math.max(...Object.values(RPC_UNITS))) / RPC_MONTH.maxUnitsPerCall));

/** How long the own RPC is let rest after it fails — down, throttled, its cap reached — before it is asked again. */
export const OWN_RPC_REST_MS = 30_000;

/** Requests a rolling minute this reader spends of each source; the public RPC's when it is the one that answers. */
export const ELYSIUM_BUDGETS: Readonly<Record<ElysiumSource | 'publicRpc', number>> = { geckoterminal: 25, dexscreener: 120, defillama: 60, rpc: 110, publicRpc: 60 };

export const SOURCE_BASES: Readonly<Record<HttpSource, string>> = {
  geckoterminal: 'https://api.geckoterminal.com/api/v2',
  dexscreener: 'https://api.dexscreener.com',
  defillama: 'https://api.llama.fi',
};

/** The sources by the names an answer gives them. */
export const SOURCE_NAMES: Readonly<Record<ElysiumSource, string>> = { geckoterminal: 'GeckoTerminal', dexscreener: 'DexScreener', defillama: 'DefiLlama', rpc: 'Elysium RPC' };

const MINUTE = 60_000;
/** Answers kept at most; past it, the oldest go first. */
const MAX_KEPT = 300;

/**
 * The largest answer read of each source, in bytes. A page of GeckoTerminal's pools or DexScreener's pairs and a batch of
 * the RPC are tens of kilobytes; DefiLlama's history of the bridge grows by the day, so its bound is the widest. Kept
 * answers stay bounded with it: `MAX_KEPT` of them at most.
 */
export const MAX_ANSWER_BYTES: Readonly<Record<ElysiumSource, number>> = { geckoterminal: 1_000_000, dexscreener: 1_000_000, defillama: 8_000_000, rpc: 1_000_000 };

/** Refusals of one caller's own share (`reserve`): never another caller's answer. */
const callersOwn = new WeakSet<object>();
const ownOf = (error: unknown): boolean => typeof error === 'object' && error !== null && callersOwn.has(error);

/** A source's budget for this minute is spent. */
export class ElysiumSpentError extends Error {
  readonly code = 'ELYSIUM_BUDGET_SPENT';
  readonly source: ElysiumSource;
  readonly retryInMs: number;
  constructor(source: ElysiumSource, retryInMs: number) {
    super(`RXN's request budget for ${SOURCE_NAMES[source]} is spent for this minute — ask again in ${Math.ceil(retryInMs / 1000)} s.`);
    this.source = source;
    this.retryInMs = retryInMs;
  }
}

/** A source did not answer as it should: a timeout, a failure, a throttle, something that is not JSON. */
export class SourceError extends Error {
  readonly source: ElysiumSource;
  readonly status: number | null;
  constructor(source: ElysiumSource, status: number | null, words?: string) {
    super(words ?? (status === null ? `${SOURCE_NAMES[source]} did not answer.` : `${SOURCE_NAMES[source]} answered ${status}.`));
    this.source = source;
    this.status = status;
  }
}

/** A budget several instances of one server share: `take` counts `cost` requests of a source's budget or throws `ElysiumSpentError`. */
export type ElysiumShared = Readonly<{ take(budget: ElysiumSource | 'publicRpc', cost: number): Promise<void> }>;
/** A caller's own share of a source's budget (`share.ts`): taken before a request goes out; the answer gives it back when nothing was asked. */
export type ElysiumReserve = (budget: ElysiumSource | 'publicRpc', cost: number) => Promise<() => Promise<void>>;

export type RpcCall = Readonly<{ method: string; params: readonly unknown[] }>;

export type ElysiumSources = Readonly<{
  /** A GET of a source's JSON at `path` (after its base), kept `keepMs`; null — the source has no such thing (404). */
  get(source: HttpSource, path: string, keepMs: number): Promise<unknown>;
  /** When the kept answer of that GET was asked of its source (ms) — an answer's `asOf`; null — nothing is kept. */
  readAt(source: HttpSource, path: string): number | null;
  /**
   * Calls to Elysium's RPC in one batch, kept `keepMs`: each call's result (null — that call failed), which RPC answered
   * and when it was asked. `forAll` — a read every caller shares (the chain's head): counted in this reader's and the
   * instances' budgets, never in one caller's own share.
   */
  rpc(calls: readonly RpcCall[], keepMs: number, forAll?: boolean): Promise<Readonly<{ results: readonly unknown[]; via: 'own' | 'public'; at: number }>>;
  /** Work kept `keepMs` under `key` and shared while in flight — a whole reading made of several requests. */
  memo<T>(key: string, keepMs: number, work: () => Promise<T>): Promise<T>;
  /** Which RPC is asked first. */
  rpcKind: 'own' | 'public';
  /** Requests spent of a source in the last minute — for a test and the server's own note. */
  spent(source: ElysiumSource | 'publicRpc'): number;
  /**
   * The same sources — the same kept answers, the same budgets — asked as one caller: each request a miss of this view
   * sends is taken from `reserve` first (that caller's share, `share.ts`); null — from no caller's share. `pool` — a
   * reader's part every request of this view is also taken from, the reads for everyone included; null — none.
   */
  as(reserve: ElysiumReserve | null, pool?: ElysiumReserve | null): ElysiumSources;
}>;

export type ElysiumOptions = Readonly<{
  fetch?: typeof fetch;
  now?: () => number;
  /** The deployment's own RPC (`RXN_ELYSIUM_RPC`); none — the public one, with its smaller budget. */
  rpcUrl?: string | null;
  budgets?: Partial<Record<ElysiumSource | 'publicRpc', number>>;
  timeoutMs?: number;
  shared?: ElysiumShared | null;
  /** The share every request is taken from first, unless a caller's view (`as`) names its own. */
  reserve?: ElysiumReserve | null;
}>;

/** An RPC address a deployment may name: https, or http to this machine (a node of one's own). Null — not one. */
export function rpcUrlOf(value: string | undefined | null): string | null {
  const text = value?.trim() ?? '';
  if (!text) return null;
  try {
    const url = new URL(text);
    if (url.protocol === 'https:' || (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))) return url.href;
  } catch {
    /* Not an address. */
  }
  return null;
}

export function createElysiumSources(options: ElysiumOptions = {}): ElysiumSources {
  const fetchImpl = options.fetch ?? fetch;
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const own = options.rpcUrl ?? null;
  const budgets = { ...ELYSIUM_BUDGETS, ...(options.budgets ?? {}) };
  const shared = options.shared ?? null;
  const spentAt = new Map<string, { at: number; cost: number }[]>();
  const kept = new Map<string, { at: number; keep: number; value: Promise<unknown> }>();
  /* Until when the own RPC, having failed, is not asked: the public one answers meanwhile. */
  let ownRestsUntil = 0;

  const spent = (name: string) => {
    const list = spentAt.get(name) ?? [];
    const from = now() - MINUTE;
    while (list.length > 0 && list[0]!.at <= from) list.shift();
    spentAt.set(name, list);
    return list.reduce((sum, s) => sum + s.cost, 0);
  };

  /** Takes `cost` of a budget — this reader's, the caller's, the instances' — or throws, and then nothing is counted anywhere. */
  async function take(reserve: ElysiumReserve | null, source: ElysiumSource, budgetName: ElysiumSource | 'publicRpc', cost: number, forAll = false, pool: ElysiumReserve | null = null): Promise<void> {
    const limit = budgets[budgetName];
    const used = spent(budgetName);
    const list = spentAt.get(budgetName)!;
    if (used + cost > limit) {
      let freed = used;
      let at = now();
      for (const s of list) {
        freed -= s.cost;
        at = s.at + MINUTE;
        if (freed + cost <= limit) break;
      }
      throw new ElysiumSpentError(source, Math.max(1_000, at - now()));
    }
    const entry = { at: now(), cost };
    list.push(entry);
    let give: () => Promise<void> = async () => undefined;
    let giveParted: () => Promise<void> = async () => undefined;
    try {
      if (pool) {
        try {
          giveParted = await pool(budgetName, cost);
        } catch (error) {
          /* The reader's part refused: its own answer, never one for another reader who waited on the same request. */
          if (typeof error === 'object' && error !== null) callersOwn.add(error);
          throw error;
        }
      }
      if (reserve && !forAll) {
        try {
          give = await reserve(budgetName, cost);
        } catch (error) {
          /* This caller's share refused: its own answer, never one for a caller who waited on the same request. */
          if (typeof error === 'object' && error !== null) callersOwn.add(error);
          throw error;
        }
      }
      if (shared) await shared.take(budgetName, cost);
    } catch (error) {
      /* Refused before anything was asked: nothing is counted. */
      const i = list.indexOf(entry);
      if (i >= 0) list.splice(i, 1);
      await give().catch(() => undefined);
      await giveParted().catch(() => undefined);
      throw error;
    }
  }

  async function fetchJson(source: ElysiumSource, url: string, init: RequestInit): Promise<{ status: number; body: unknown }> {
    let response: Response;
    try {
      response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    } catch {
      throw new SourceError(source, null);
    }
    if (response.status === 404) {
      await response.body?.cancel().catch(() => undefined);
      return { status: 404, body: null };
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new SourceError(source, response.status);
    }
    const text = await boundedText(source, response);
    try {
      return { status: response.status, body: JSON.parse(text) };
    } catch {
      throw new SourceError(source, response.status);
    }
  }

  /** The answer's text, read no further than its source's bound — its stated length refused before a byte is read. */
  async function boundedText(source: ElysiumSource, response: Response): Promise<string> {
    const limit = MAX_ANSWER_BYTES[source];
    const tooLarge = () => new SourceError(source, response.status, `${SOURCE_NAMES[source]} answered more than ${limit / 1_000_000} MB: not read.`);
    const stated = Number(response.headers.get('content-length') ?? Number.NaN);
    if (Number.isFinite(stated) && stated > limit) {
      await response.body?.cancel().catch(() => undefined);
      throw tooLarge();
    }
    const reader = response.body?.getReader();
    if (!reader) return '';
    const decoder = new TextDecoder();
    let text = '';
    let size = 0;
    try {
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.byteLength;
        if (size > limit) {
          await reader.cancel().catch(() => undefined);
          throw tooLarge();
        }
        text += decoder.decode(part.value, { stream: true });
      }
    } catch (error) {
      if (error instanceof SourceError) throw error;
      throw new SourceError(source, null);
    }
    return text + decoder.decode();
  }

  function keep<T>(key: string, keepMs: number, work: () => Promise<T>): Promise<T> {
    const hit = kept.get(key);
    if (hit && now() - hit.at < hit.keep) {
      /*
       * Kept, or in flight: answered to this caller too, and charged to none but the one who asked it. When that
       * caller's own share refused the request, this caller asks again as itself — the failure is no longer kept.
       */
      return (hit.value as Promise<T>).catch((error: unknown) => {
        if (ownOf(error)) return keep(key, keepMs, work);
        throw error;
      });
    }
    const value = work();
    kept.delete(key);
    kept.set(key, { at: now(), keep: keepMs, value });
    while (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value!);
    /* A failed read is not kept: the next asks again. */
    value.catch(() => {
      if (kept.get(key)?.value === value) kept.delete(key);
    });
    return value;
  }

  async function get(reserve: ElysiumReserve | null, pool: ElysiumReserve | null, source: HttpSource, path: string, keepMs: number): Promise<unknown> {
    const url = `${SOURCE_BASES[source]}${path}`;
    return keep(`${source}:${path}`, keepMs, async () => {
      /* Asked is counted, whatever the source answers — a throttle included. */
      await take(reserve, source, source, 1, false, pool);
      const { status, body } = await fetchJson(source, url, { method: 'GET', headers: { accept: 'application/json' } });
      return status === 404 ? null : body;
    });
  }

  async function batch(reserve: ElysiumReserve | null, pool: ElysiumReserve | null, url: string, budgetName: 'rpc' | 'publicRpc', calls: readonly RpcCall[], forAll: boolean): Promise<unknown[]> {
    await take(reserve, 'rpc', budgetName, calls.reduce((sum, c) => sum + rpcWeightOf(c.method), 0), forAll, pool);
    const body = calls.map((c, id) => ({ jsonrpc: '2.0', id, method: c.method, params: c.params }));
    const { status, body: answer } = await fetchJson('rpc', url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) });
    if (status === 404 || !Array.isArray(answer)) throw new SourceError('rpc', status === 404 ? 404 : null);
    const byId = new Map<number, unknown>();
    for (const item of answer as { id?: unknown; result?: unknown; error?: unknown }[]) {
      if (item && typeof item.id === 'number' && item.error === undefined && item.result !== undefined) byId.set(item.id, item.result);
    }
    return calls.map((_, id) => byId.get(id) ?? null);
  }

  /** The sources as one caller asks them: what its misses send is taken from `reserve` first. */
  const view = (reserve: ElysiumReserve | null, pool: ElysiumReserve | null = null): ElysiumSources => ({
    rpcKind: own ? 'own' : 'public',
    spent,
    get: (source, path, keepMs) => get(reserve, pool, source, path, keepMs),
    readAt(source, path) {
      const hit = kept.get(`${source}:${path}`);
      return hit && now() - hit.at < hit.keep ? hit.at : null;
    },
    memo: (key, keepMs, work) => keep(`memo:${key}`, keepMs, work),
    rpc(calls, keepMs, forAll = false) {
      return keep(`rpc:${JSON.stringify(calls)}`, keepMs, async () => {
        const at = now();
        if (own && at >= ownRestsUntil) {
          try {
            return { results: await batch(reserve, pool, own, 'rpc', calls, forAll), via: 'own' as const, at };
          } catch (error) {
            /* A spent budget — RXN's or this caller's share — is said as it is; the RPC's own failure falls back on the public one. */
            if (error instanceof ElysiumSpentError || ownOf(error)) throw error;
            /* And the own is let rest a while: every call is not asked of it twice while it is down or its cap is reached. */
            ownRestsUntil = now() + OWN_RPC_REST_MS;
          }
        }
        return { results: await batch(reserve, pool, ELYSIUM_CHAIN.publicRpc, 'publicRpc', calls, forAll), via: 'public' as const, at };
      });
    },
    as: (other, part = null) => view(other, part),
  });
  return view(options.reserve ?? null);
}
