/**
 * The night watch through MCP: a person's agent under a mandate that only reduces risk. Behind
 * `RXN_MCP_REDUCE_ONLY=1` — off, the server does not know this kind of mandate at all (`parseWatchMandate`).
 *
 * - **The mandate** — `kind: "reduce-only"`: the account, the agent's key, the network, the markets, until when; signed in
 *   the person's browser wallet like the agent's own mandate (`rxn-mcp mandate --reduce-only --sign`), with its scope
 *   written into what the wallet signs (`engine/reduce-only.ts`, `reduceOnlyTypedData`). No budget: it never opens.
 * - **The tools** are the watch's moves and reading: `get_watch`, `preview_cancel_entry`, `preview_place_stop`,
 *   `preview_tighten_stop`, `preview_close`, `preview_cancel_own_stop`, `execute_preview` — and the twelve read tools
 *   beside them. No tool opens, adds, loosens a stop, removes the person's stop, changes leverage or moves money: there is
 *   none to call.
 * - **The rule** (`engine/watch-count.ts`, `mayOpen`): while the person has an order on a market that is not reduce-only
 *   and could open the other way — against the position held, or, with nothing held, either way; what is left of a TWAP of
 *   theirs that may still send among them (`watchTwapOrders`) — the watch cancels no entry there that leaves it so
 *   (`MAY_OPEN`, `CANCEL_ALL`). A way out is never refused for it: a close, a stop and a stop moved closer go,
 *   and their preview names those orders (`mayOpen`, `MAY_OPEN_PAST_LINE`) — they are the person's; the watch's own orders
 *   carry reduce-only. `get_watch` names those orders (`mayOpen`) and the watch's own stops (`ownStops`) by the gate's own
 *   reading, and every refusal says the gate's code and sentence. No TWAP is the watch's to cancel or move.
 * - **The person's TWAPs are read twice** (`engine/twap-state.ts`): Hyperliquid's history of them (`twapHistory`)
 *   and its stream of the ones that exist now (`twapStates`, `trading/twap-stream.ts`). A TWAP either read names counts —
 *   one that waits for its trigger, one held at its price bound (since 31 October 2026 the bound holds a TWAP, it no longer
 *   ends it) and one whose start fell off a history cut at 2 000 entries among them. What is left of each is the
 *   stream's count; with the stream unread it is counted whole and `get_watch` says so (`sent: "unread"`).
 * - **A way out never waits for the stream.** The stream's last list is kept (`TWAP_KEPT_MS`); a close, a stop, a stop
 *   moved closer and an entry cancelled read the account and the history and take the kept list as it is — a fresh one is
 *   asked for beside them, never waited on; with none kept yet, a moment at most (`QUICK_STREAM_MS`). `get_watch` and
 *   cancelling the watch's own stop wait for a fresh one. Silence
 *   of the stream never stops a way out: with the history cut and no list read, `get_watch` says so (`twapsRead: false`,
 *   `twapsComplete: false`), every way out goes on what was read, and the watch keeps its own stops (`TWAPS_UNREAD`) —
 *   the one move that leaves a position less covered.
 * - **The line is RXN's code, not Hyperliquid's.** Hyperliquid cannot narrow an agent key; every action goes through the
 *   engine's gate in the bots' signer (`engine/bot-sign.ts`, `watchedSign`) on the account as it is read right before the
 *   signature — a refusal there signs nothing, whatever a tool built.
 * - **Seen in every fill.** Every order carries the watch's tag «rxnw» (`watchCloid`); every execute answers with its
 *   journal line — the plan and what became of it.
 * - **What it may cancel and what is a stop are the engine's** (`watchCancels`, `isWatchStop`): an order that stands
 *   against a held position — a stop, a take-profit, a limit exit — is never offered as an entry, reduce-only or not, sized
 *   or on the whole position (Hyperliquid's `isPositionTpsl`, kept in `watchOrderOf`). A bracket's legs (`children`, kept
 *   as the entry's `legs`) are the entry's, never the position's stops; the rest of an entry part of which has filled is
 *   not offered while a stop or a take-profit may ride on it. What `get_watch` marks `cancellable` is exactly what
 *   `preview_cancel_entry` without an oid cancels — the engine's one list (`watchCancels`); `alone` — whether it may go by its
 *   oid on its own. A stop's limit is the engine's too (`watchStopLimit`): Hyperliquid's own reach, never nearer than the
 *   stop it moves had; a stop it moves that it did not place carries the mark of a moved one (`watchCloid`, `MOVED_TAG`).
 * - **The price is Hyperliquid's mark** — what fires a stop and what a close is held to — read with the account itself
 *   (a position's value over its size in `clearinghouseState`), never the book's middle and never a list a minute old.
 * - **Revoked, it stops at the next check.** The person's signed revocation of the watch's id (`mandate --reduce-only
 *   --revoke`) in the file `RXN_MCP_WATCH_REVOKED` is read before every preview and every signature (`revocationsFrom`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { randomUUID } from 'node:crypto';
import { dexOfCoin } from '../../../rxn/engine/dexes.ts';
import { parseAccount, parseOpenOrders, type PerpOrder } from '../../../rxn/engine/info.ts';
import { wirePrice, wireSize } from '../../../rxn/engine/market.ts';
import { cancelAction, modifyAction, orderWire } from '../../../rxn/engine/actions.ts';
import { bookAlready, bookCleared, bookCloseLine, bookClosePlan, oracleRefused, type BookResting } from '../../../rxn/engine/book-close.ts';
import { revocationTypedData, revokedKey, type Revocation, type Revoked } from '../../../rxn/engine/mandate.ts';
import { mayOpenOrders, sideOf } from '../../../rxn/engine/watch-count.ts';
import { parseTwapHistory, parseTwapStates, TWAP_KEPT_MS, twapHeld, twapHistoryCut, twapsRead, twapsStanding, type TwapSeen, type TwapsRead, type TwapStanding } from '../../../rxn/engine/twap-state.ts';
import {
  accountRisk,
  againstHeld,
  isOwnBookClose,
  isOwnStop,
  isWatchCancel,
  isWatchStop,
  legsAtStake,
  reduceOnlyLive,
  reduceOnlyMandateProblem,
  reduceOnlyTypedData,
  REDUCE_ONLY,
  WATCH_MOVES,
  WATCH_REFUSALS,
  WATCH_TRUTH,
  watchCancelProblem,
  watchCheck,
  watchCancels,
  watchCloid,
  watchEntries,
  watchIdOf,
  watchJournalLine,
  watchOwnStops,
  watchStopLimit,
  watchTwapOrders,
  type SignedReduceOnlyMandate,
  type WatchGate,
  type WatchJournalLine,
  type WatchOrder,
  type WatchView,
} from '../../../rxn/engine/reduce-only.ts';
import type { L1Action } from '../../../rxn/engine/signing.ts';
import type { Hl, Network } from '../hl.ts';
import { findMarket, rxnFeeBps, round, usd, type DexMarket, type MarketReader } from '../market.ts';
import { ToolError, type Session, type Tool } from '../protocol.ts';
import { coin, int, num, obj, str } from '../schema.ts';
import { PREVIEW_MS } from './contract.ts';
import type { Signer } from './signer.ts';
import { createStanding, type Standing } from './standing.ts';
import type { TwapStatesRead } from './twap-stream.ts';

/** The switch: off by default. */
export const WATCH_SWITCH = 'RXN_MCP_REDUCE_ONLY';

/** The line every tool of the watch says of itself. */
export const WATCH_LINE = 'Night watch: it only reduces risk — cancels orders that would open, places and tightens stops, closes reduce-only; while an order of the person’s that is not reduce-only could open the other way, it only cancels its own stops; it can never open, add, loosen or remove the person’s stop, change leverage or move money.';

/** Whether a mandate file is a watch's — to tell the person this server does not know it, rather than a field is missing. */
export function isWatchFile(raw: unknown): boolean {
  return !!raw && typeof raw === 'object' && (raw as { kind?: unknown }).kind === 'reduce-only';
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const SIGNATURE = /^0x[0-9a-fA-F]{130}$/;

/** A watch's mandate from its file (`RXN_MANDATE`) — only with the switch on; a reason when it is not one. */
export function parseWatchMandate(raw: unknown, input: Readonly<{ enabled: boolean }>): Readonly<{ mandate: SignedReduceOnlyMandate } | { problem: string }> {
  if (!isWatchFile(raw)) return { problem: 'This is not a reduce-only mandate.' };
  if (!input.enabled) return { problem: `This server does not know a reduce-only mandate: ${WATCH_SWITCH} is off.` };
  const m = raw as Record<string, unknown>;
  if (typeof m.account !== 'string' || !ADDRESS.test(m.account)) return { problem: 'account must be the person’s address.' };
  if (typeof m.agent !== 'string' || !ADDRESS.test(m.agent)) return { problem: 'agent must be the approved key’s address.' };
  if (typeof m.signature !== 'string' || !SIGNATURE.test(m.signature)) return { problem: 'signature must be the wallet’s 65-byte signature.' };
  const mandate = {
    kind: 'reduce-only' as const,
    account: m.account.toLowerCase(),
    agent: m.agent.toLowerCase(),
    network: m.network as SignedReduceOnlyMandate['network'],
    chainId: m.chainId as number,
    markets: Array.isArray(m.markets) ? (m.markets as string[]) : [],
    issuedAt: m.issuedAt as number,
    validUntil: m.validUntil as number,
    signature: m.signature,
  };
  const problem = reduceOnlyMandateProblem(mandate);
  return problem ? { problem: problem.words } : { mandate };
}

/** Who signed a watch's mandate. viem is loaded only here, on the trading stage. */
export async function watchMandateSigner(m: SignedReduceOnlyMandate): Promise<string> {
  const { recoverTypedDataAddress } = await import('./crypto.ts');
  return (await recoverTypedDataAddress({ ...reduceOnlyTypedData(m), signature: m.signature as `0x${string}` })).toLowerCase();
}

/** Why a watch's mandate does not stand for this key, network and moment — revoked, too — or null. */
export function watchMandateProblem(m: SignedReduceOnlyMandate, input: Readonly<{ signer: string; agent: string; network: Network; now: number; revoked?: Revoked }>): string | null {
  if (input.signer !== m.account) return 'The mandate is not signed by its account: sign it again in the account’s wallet.';
  const live = reduceOnlyLive(m, input.now, input.revoked ?? new Set(), { network: input.network, agent: input.agent, chainId: m.chainId });
  return live ? live.words : null;
}

/** A person's revocation of a watch: `revocationTypedData` (`engine/mandate.ts`) of its id, signed by the account. */
export type WatchRevocation = Revocation & Readonly<{ signature: string }>;

/** The revocation a person signs to end a watch now, whatever its mandate says. */
export function watchRevocation(m: SignedReduceOnlyMandate, now: number): Revocation {
  return { account: m.account.toLowerCase(), runId: watchIdOf(m), revokedAt: now, chainId: m.chainId };
}

/** The revocation's typed data as `eth_signTypedData_v4` takes it. */
export function watchRevocationJson(r: Revocation): string {
  const t = revocationTypedData(r);
  const types = { EIP712Domain: [{ name: 'name', type: 'string' }, { name: 'version', type: 'string' }, { name: 'chainId', type: 'uint256' }], ...t.types };
  return JSON.stringify({ types, domain: t.domain, primaryType: t.primaryType, message: { ...t.message, revokedAt: String(t.message.revokedAt) } }, null, 2);
}

const RUN_ID = /^0x[0-9a-f]{16}$/;

/** Who signed a revocation — null when it is not one. viem is loaded only here. */
export async function watchRevocationSigner(r: unknown): Promise<string | null> {
  const x = r as Partial<WatchRevocation> | null;
  if (!x || typeof x !== 'object' || typeof x.account !== 'string' || !ADDRESS.test(x.account) || typeof x.runId !== 'string' || !RUN_ID.test(x.runId)) return null;
  if (!Number.isSafeInteger(x.revokedAt) || !Number.isSafeInteger(x.chainId) || typeof x.signature !== 'string' || !SIGNATURE.test(x.signature)) return null;
  const { recoverTypedDataAddress } = await import('./crypto.ts');
  const typed = revocationTypedData({ account: x.account, runId: x.runId, revokedAt: x.revokedAt!, chainId: x.chainId! });
  return (await recoverTypedDataAddress({ ...typed, signature: x.signature as `0x${string}` }).catch(() => null))?.toLowerCase() ?? null;
}

/**
 * The watches the person revoked, from the text of a file of signed revocations (a JSON list), read afresh at every
 * call: a revocation the account did not sign counts for nothing. No file — none revoked; a file that is not a list
 * throws, and nothing is signed until it is one again.
 */
export function revocationsFrom(read: () => string | null): () => Promise<Revoked> {
  return async () => {
    const text = read();
    if (text === null) return new Set();
    let list: unknown;
    try {
      list = JSON.parse(text);
    } catch {
      list = null;
    }
    if (!Array.isArray(list)) throw new ToolError('The file of revocations (RXN_MCP_WATCH_REVOKED) is not a list of signed revocations: nothing is signed until it is.');
    const out = new Set<string>();
    for (const r of list) {
      const signer = await watchRevocationSigner(r);
      if (signer !== null && signer === (r as WatchRevocation).account.toLowerCase()) out.add(revokedKey(signer, (r as WatchRevocation).runId));
    }
    return out;
  };
}

/** The mandate's words, as the signing page and `get_watch` say them. */
export function watchWords(m: Omit<SignedReduceOnlyMandate, 'signature'>): readonly (readonly [string, string])[] {
  return [
    ['Account', m.account],
    ['Agent key', m.agent],
    ['Network', m.network === 'mainnet' ? 'Hyperliquid' : 'Hyperliquid testnet'],
    ['It may', 'cancel orders that would open, place and tighten stops, close reduce-only'],
    ['While an order of yours could open the other way', 'no move that leaves it so but cancelling the stops it placed itself'],
    ['It may never', 'open, add, loosen or remove your stops, change leverage, move margin, transfer or withdraw'],
    ['Markets', m.markets.join(', ')],
    ['Until', new Date(m.validUntil).toUTCString()],
    ['Who holds the line', 'RXN’s code, not the exchange — Hyperliquid cannot limit an agent key'],
  ];
}

export type WatchDeps = Readonly<{
  hl: Hl;
  markets: MarketReader;
  now: () => number;
  fetch?: typeof fetch;
  signer: Signer;
  mandate: SignedReduceOnlyMandate;
  site?: string;
  testnetBuilder?: string | null;
  /** The watches the person revoked, read before every preview and every signature (`revocationsFrom`). */
  revoked?: () => Revoked | Promise<Revoked>;
  /**
   * Hyperliquid's stream of the account's running TWAPs (`twapStatesReader`), read with the account. Left out, or
   * answering null — not read: the history's TWAPs are counted whole.
   */
  twapStates?: TwapStatesRead;
}>;

/** The watch's tools' arguments, as `tools/list` says them. */
export const WATCH_SCHEMAS = {
  get_watch: obj({}),
  preview_cancel_entry: obj({ coin: coin(), oid: int('The order’s id (oid from get_watch’s entries). Left out — every order on this market that would open or add and that the watch may cancel.', { minimum: 0 }) }, ['coin']),
  preview_place_stop: obj({ coin: coin(), trigger: num(`The stop’s trigger price: at least ${REDUCE_ONLY.stopGapMinBps / 100} % below the mark for a long, above it for a short.`, { exclusiveMinimum: 0 }), share: num('The share of the position it covers, above 0 and at most 1 (default 1).', { exclusiveMinimum: 0, maximum: 1 }) }, ['coin', 'trigger']),
  preview_tighten_stop: obj({ coin: coin(), oid: int('The stop’s id (oid from get_watch).', { minimum: 0 }), trigger: num(`The new trigger: closer to the price than the old one (higher for a long, lower for a short), still at least ${REDUCE_ONLY.stopGapMinBps / 100} % from the mark.`, { exclusiveMinimum: 0 }) }, ['coin', 'oid', 'trigger']),
  preview_close: obj({ coin: coin(), share: num('The share to close, above 0 and at most 1 (default 1 — all of it).', { exclusiveMinimum: 0, maximum: 1 }) }, ['coin']),
  preview_cancel_own_stop: obj({ coin: coin(), oid: int('The stop’s id (oid from get_watch, a stop marked own). Left out — every stop the watch placed itself on this market that it may cancel now.', { minimum: 0 }) }, ['coin']),
  execute_preview: obj({ previewId: str('The previewId a preview returned.', { pattern: '^[0-9a-f-]{36}$' }) }, ['previewId']),
} as const;

/** How far past the price a close's IOC limit reaches: inside the gate's 5 % band. */
const CLOSE_SLIPPAGE = 0.03;

type Spec =
  | Readonly<{ kind: 'cancel'; coin: string; oids: readonly number[] }>
  | Readonly<{ kind: 'cancelOwn'; coin: string; oids: readonly number[] }>
  | Readonly<{ kind: 'stop'; coin: string; trigger: number; share: number }>
  | Readonly<{ kind: 'tighten'; coin: string; oid: number; trigger: number }>
  | Readonly<{ kind: 'close'; coin: string; share: number }>;
type Preview = Readonly<{ id: string; spec: Spec; plan: string; expiresAt: number }>;
const PREVIEW_KEY = 'watch:';

/**
 * What the watch reads right before every preview and every signature: the mandate's markets, positions, orders, marks —
 * and the person's TWAPs that may still send, each under the id its order stands under in the view (`twaps`); `reading` —
 * how completely they were read (`twapsRead`: the stream now, a kept list, or none; whether the history is cut).
 */
type Read = Readonly<{ view: WatchView; markets: readonly DexMarket[]; orders: readonly PerpOrder[]; twaps: ReadonlyMap<number, TwapStanding>; reading: TwapsRead }>;

/** How a read takes the stream: «fresh» waits for a new list; «quick» — a way out — takes the kept one and waits for none. */
type StreamWait = 'fresh' | 'quick';

/** How long a way out waits for the stream when no list of it is kept yet, ms. */
export const QUICK_STREAM_MS = 1_000;

/** The longest any read of the stream is waited for, ms: past it, it is unread — whatever the reader does. */
export const STREAM_CAP_MS = 10_000;

/**
 * A promise's answer if it comes within `ms`, else null. `hold` false — the timer alone keeps no process alive: a server
 * is kept alive by its own connection, and a test that ends does not wait for a reader that never answers.
 */
function within<T>(promise: Promise<T | null>, ms: number, hold = true): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    if (!hold) (timer as { unref?: () => void }).unref?.();
    promise.then(
      (value) => (clearTimeout(timer), resolve(value)),
      () => (clearTimeout(timer), resolve(null)),
    );
  });
}

/** The words `get_watch` says when not every TWAP was read. */
export const TWAPS_UNREAD_LINE = 'The TWAP history is as long as Hyperliquid shows and its stream was not read: a long-running TWAP could be missing. Closing, stopping and cancelling an entry still go; the watch keeps its own stops until every TWAP is read.';

/** The words a way out says when it goes past the person's own orders that could open the other way. */
export const MAY_OPEN_PAST_LINE = 'The person’s own orders here could open the other way past the position: a way out still goes, and those orders stay theirs.';

/** The words `get_watch` says when Hyperliquid's TWAP history itself was not read. */
export const TWAP_HISTORY_UNREAD_LINE = 'Hyperliquid did not show the TWAP history: only its stream names the TWAPs, and one could be missing. Closing and stopping still go; an entry is cancelled only while the stream is read (TWAPS_BLIND), and the watch keeps its own stops until every TWAP is read.';

/**
 * An order as the watch's gate reads it — a stop on the whole position (`isPositionTpsl`) as such, its size when placed
 * (`origSz`: above its size, part of it has filled), and a bracket's legs (`children`) as the entry's own.
 */
export function watchOrderOf(o: PerpOrder): WatchOrder {
  const trigger =
    o.type === 'stopMarket' || o.type === 'stopLimit' || o.type === 'takeProfitMarket' || o.type === 'takeProfitLimit'
      ? { px: o.triggerPrice ?? 0, tpsl: o.type.startsWith('stop') ? ('sl' as const) : ('tp' as const), isMarket: o.type.endsWith('Market') }
      : null;
  const legs = (o.children ?? []).map(watchOrderOf);
  return { oid: o.oid, cloid: o.cloid, coin: o.coin, isBuy: o.side === 'buy', size: o.size, limitPx: o.limitPrice, reduceOnly: o.reduceOnly, positionTpsl: o.positionTpsl, trigger, originalSize: o.originalSize, ...(legs.length > 0 ? { legs } : {}) };
}

/**
 * Hyperliquid's mark of a position, from the account's own read: its value is its size at the mark (`positionValue`).
 * The price a stop fires at and a close is held to — never the book's middle, never a list a minute old. Null — unread.
 */
export function markOfPosition(p: Readonly<{ size: number; value: number | null }>): number | null {
  return p.value !== null && p.value > 0 && p.size !== 0 ? p.value / Math.abs(p.size) : null;
}

export function watchTools(deps: WatchDeps): readonly Tool[] {
  const { hl, now, signer, mandate } = deps;
  const watchId = watchIdOf(mandate);
  const standing: Standing = createStanding({ hl, account: mandate.account, agent: signer.address, fetch: deps.fetch, now, site: deps.site, testnetBuilder: deps.testnetBuilder ?? null });
  const covers = (c: string) => mandate.markets.includes(c);
  let lastSeq = 0;
  /** The next cloid: marked moved on a stop the watch moves that it did not place — it stays the person's. */
  const nextCloid = (moved = false) => {
    lastSeq = Math.max(lastSeq + 1, Math.floor((now() - mandate.issuedAt) / 1_000) + 1);
    return watchCloid(watchId, Math.min(lastSeq, 0xff_ffff), moved);
  };

  const dexes = [...new Set(mandate.markets.map(dexOfCoin))];
  /* The stream's last whole list, and the read of it under way: one socket at a time, whoever asks. */
  let keptList: Readonly<{ at: number; twaps: readonly TwapSeen[] }> | null = null;
  let asking: Promise<Readonly<{ at: number; twaps: readonly TwapSeen[] }> | null> | null = null;
  /* The stream is a second witness, never a way to fail: unread for any reason, it is «not read». */
  const askStream = () => {
    if (asking) return asking;
    const started = (async () => {
      /* A reader that never answers holds no move and no later read: capped, it is unread. */
      const frames = deps.twapStates ? await within(deps.twapStates(mandate.account, dexes), STREAM_CAP_MS, false) : null;
      if (!frames) return null;
      const lists = frames.map(parseTwapStates);
      if (!lists.every((l) => l !== null)) return null;
      const list = { at: now(), twaps: lists.flatMap((l) => l!.twaps) };
      keptList = list;
      return list;
    })()
      .catch(() => null)
      .finally(() => {
        if (asking === started) asking = null;
      });
    asking = started;
    return started;
  };
  /** The kept list while it is fresh enough to stand in for a new one. */
  const keptNow = () => (keptList && now() - keptList.at <= TWAP_KEPT_MS ? keptList : null);
  /** The stream as a read takes it: a new list (waited for), the kept one (a way out waits for none), or none. */
  async function streamOf(wait: StreamWait): Promise<Readonly<{ twaps: readonly TwapSeen[] | null; at?: number; sent: 'live' | 'kept' | 'unread'; ageMs?: number }>> {
    if (!deps.twapStates) return { twaps: null, sent: 'unread' };
    const asked = askStream();
    if (wait === 'fresh') {
      const fresh = await asked;
      if (fresh) return { twaps: fresh.twaps, sent: 'live' };
    } else if (!keptNow()) {
      /* Nothing kept yet — the first move of a session: a new list is waited for a moment at most, never the socket's
         whole time. With a kept list a way out waits for none: the new one, asked for beside it, is the next move's. */
      const fresh = await within(asked, QUICK_STREAM_MS);
      if (fresh) return { twaps: fresh.twaps, sent: 'live' };
    }
    const old = keptNow();
    return old ? { twaps: old.twaps, at: old.at, sent: 'kept', ageMs: now() - old.at } : { twaps: null, sent: 'unread' };
  }

  /**
   * A fresh read of what the gate needs, from the weight kept for protection: a way out is never starved by reads. The
   * person's TWAPs with it — the history (`twapHistory`, one answer for every dex) and the stream of the ones that exist
   * now (`twapStates`, a frame for each dex): no order on the book, but one that may still send goes at the market until
   * it ends — what is left of it is an order that may open (`watchTwapOrders`), whether it runs, waits for its trigger
   * or is held at its price bound. `wait` — whether to wait for a new list of the stream (`StreamWait`).
   */
  async function read(wait: StreamWait = 'fresh'): Promise<Read> {
    const data = await deps.markets.read([...mandate.markets], true);
    const markets = mandate.markets.map((c) => findMarket(data, c)).filter((m): m is DexMarket => m !== null);
    const positions: { coin: string; coins: number; mark: number | null }[] = [];
    const orders: PerpOrder[] = [];
    const book = async () => {
      for (const dex of dexes) {
        const [state, open] = await Promise.all([hl.info({ type: 'clearinghouseState', user: mandate.account, ...(dex ? { dex } : {}) }, undefined, true), hl.info({ type: 'frontendOpenOrders', user: mandate.account, ...(dex ? { dex } : {}) }, undefined, true)]);
        const account = parseAccount(state);
        const listed = parseOpenOrders(open);
        if (!account || !listed) throw new ToolError('Hyperliquid did not show the account’s positions and orders: nothing is signed blind. Try again.');
        /* The mark — what fires a stop and what a close is held to — from this same read: Hyperliquid's own, now. */
        for (const p of account.positions) if (covers(p.coin)) positions.push({ coin: p.coin, coins: p.size, mark: markOfPosition(p) });
        for (const o of listed) if (covers(o.coin)) orders.push(o);
      }
    };
    /* The history is a witness like the stream: a read of it that fails stops no way out. Unread, the read is not
       complete — said, and only the watch's own stops wait (`twapsComplete`, `TWAPS_UNREAD`). */
    const [, history, stream] = await Promise.all([book(), hl.info({ type: 'twapHistory', user: mandate.account }, undefined, true).catch(() => null), streamOf(wait)]);
    const parsed = parseTwapHistory(history);
    const words = parsed ?? [];
    /* A history as long as Hyperliquid gives may have lost a long TWAP's start; only the stream still names it. Without
       it the read is not complete — said, and every way out still goes on what was read (`twapsComplete`). */
    const reading = twapsRead({ historyCut: parsed !== null && twapHistoryCut(history), stream: stream.sent, ageMs: stream.ageMs ?? null, history: parsed !== null });
    const mark = (c: string) => positions.find((p) => p.coin === c)?.mark ?? markets.find((m) => m.coin === c)?.mark ?? null;
    const standing = twapsStanding({ history: words, states: stream.twaps, ...(stream.at !== undefined ? { statesAt: stream.at } : {}) }).filter((t) => covers(t.coin) && t.left > 0);
    const asked = standing.map((t) => ({ twapId: t.twapId, coin: t.coin, isBuy: t.isBuy, size: t.size, executed: t.size - t.left, reduceOnly: t.reduceOnly, running: true }));
    const running = watchTwapOrders(asked, mark);
    /* Each TWAP beside the order it stands as: the two lists are in one order, a TWAP with nothing left in neither. */
    const kept = standing.filter((_, i) => asked[i]!.size - asked[i]!.executed > 1e-12);
    const twaps = new Map(running.map((o, i) => [o.oid, kept[i]!] as const));
    return { view: { positions, orders: [...orders.map(watchOrderOf), ...running] }, markets, orders, twaps, reading };
  }

  /* The person's revocations are read afresh with the account: a watch revoked a moment ago signs nothing more. */
  const gateOf = async (r: Read): Promise<WatchGate> => {
    const [builder, revoked] = await Promise.all([standing.builder().catch(() => null), deps.revoked ? deps.revoked() : new Set<string>()]);
    return { enabled: true, mandate, now: now(), revoked, markets: r.markets.map((m) => ({ asset: m.asset, coin: m.coin })), view: r.view, builder: builder?.address ?? null, venue: { network: hl.network as Network, agent: signer.address, chainId: mandate.chainId }, twapsComplete: r.reading.complete, twapsBlind: !r.reading.history && r.reading.sent === 'unread' };
  };

  /** RXN's fee rides on a watch's order as on any close — only where the person approved a ceiling that covers it. */
  async function builderOf(market: DexMarket): Promise<Readonly<{ b: string; f: number }> | null> {
    const b = await standing.builder().catch(() => null);
    const f = Math.round(rxnFeeBps(market).taker * 10);
    return b && b.approvedTenths >= f ? { b: b.address, f } : null;
  }

  const marketOf = (r: Read, c: string): DexMarket => {
    if (!covers(c)) throw new ToolError(`${c} is not in the watch’s mandate (${mandate.markets.join(', ')}).`);
    const m = r.markets.find((x) => x.coin === c);
    if (!m) throw new ToolError(`${c} was not found on Hyperliquid now.`);
    return m;
  };
  const heldOf = (r: Read, c: string) => r.view.positions.find((p) => p.coin === c) ?? null;

  /** The action a spec stands for, on the account as read now. */
  async function build(spec: Spec, r: Read): Promise<Readonly<{ action: L1Action; plan: string }>> {
    const market = marketOf(r, spec.coin);
    const asset = market.asset;
    const sz = (x: number) => wireSize(x, market.szDecimals);
    const px = (x: number) => wirePrice(x, market.szDecimals);
    const withBuilder = async (orders: readonly ReturnType<typeof orderWire>[]) => {
      const b = await builderOf(market);
      return (b ? { type: 'order', orders, grouping: 'na', builder: b } : { type: 'order', orders, grouping: 'na' }) as unknown as L1Action;
    };
    switch (spec.kind) {
      case 'cancel':
        return { action: cancelAction(spec.oids.map((oid) => ({ asset, oid }))) as unknown as L1Action, plan: `Cancel ${spec.oids.length === 1 ? `order ${spec.oids[0]}` : `${spec.oids.length} orders`} on ${spec.coin} that would open or add` };
      case 'cancelOwn':
        return { action: cancelAction(spec.oids.map((oid) => ({ asset, oid }))) as unknown as L1Action, plan: `Cancel the watch’s own ${spec.oids.length === 1 ? `stop ${spec.oids[0]}` : `${spec.oids.length} stops`} on ${spec.coin}: an order of the person’s could open the other way past it` };
      case 'stop': {
        const p = heldOf(r, spec.coin);
        if (!p || p.coins === 0) throw new ToolError('Nothing is held on this market: there is nothing to stop.');
        const long = p.coins > 0;
        const size = Math.abs(p.coins) * spec.share;
        const wire = orderWire({ asset, isBuy: !long, price: px(watchStopLimit({ trigger: spec.trigger, isBuy: !long })), size: sz(size), reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: px(spec.trigger), tpsl: 'sl' } }, cloid: nextCloid() });
        return { action: await withBuilder([wire]), plan: `Place a stop at ${px(spec.trigger)} on ${spec.share === 1 ? 'all' : `${round(spec.share * 100, 2)} %`} of the ${spec.coin} ${long ? 'long' : 'short'}` };
      }
      case 'tighten': {
        const old = r.view.orders.find((o) => o.oid === spec.oid && o.coin === spec.coin);
        if (!old) throw new ToolError('No such open order on this market.');
        /* Its limit never nearer than the one it had; its size its own — the position's when it stood on the whole of it,
           which the engine's gate refuses, saying to place a closer stop beside it. */
        const held = Math.abs(heldOf(r, spec.coin)?.coins ?? 0);
        const wire = orderWire({ asset, isBuy: old.isBuy, price: px(watchStopLimit({ trigger: spec.trigger, isBuy: old.isBuy, old: old.limitPx })), size: sz(old.size > 0 ? old.size : held), reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: px(spec.trigger), tpsl: 'sl' } }, cloid: nextCloid(!isOwnStop(old, watchId)) });
        return { action: modifyAction(spec.oid, wire) as unknown as L1Action, plan: `Move the ${spec.coin} stop ${spec.oid} from ${old.trigger?.px ?? '?'} to ${px(spec.trigger)}` };
      }
      case 'close': {
        const p = heldOf(r, spec.coin);
        if (!p || p.coins === 0) throw new ToolError('Nothing is held on this market: there is nothing to close.');
        if (p.mark === null) throw new ToolError('The price was not read: the watch closes nothing it cannot price. Try again.');
        const long = p.coins > 0;
        const size = spec.share === 1 ? Math.abs(p.coins) : Math.abs(p.coins) * spec.share;
        const wire = orderWire({ asset, isBuy: !long, price: px(p.mark * (long ? 1 - CLOSE_SLIPPAGE : 1 + CLOSE_SLIPPAGE)), size: sz(size), reduceOnly: true, kind: { limit: { tif: 'Ioc' } }, cloid: nextCloid() });
        return { action: await withBuilder([wire]), plan: `Close ${spec.share === 1 ? 'all' : `${round(spec.share * 100, 2)} %`} of the ${spec.coin} ${long ? 'long' : 'short'} at the market, reduce-only` };
      }
    }
  }

  const keep = (session: Session, spec: Spec, plan: string): Preview => {
    const preview = { id: randomUUID(), spec, plan, expiresAt: now() + PREVIEW_MS };
    session.memory.set(PREVIEW_KEY + preview.id, preview);
    return preview;
  };

  /** How a move reads the stream: a way out waits for none; cancelling its own stop waits for a new list. */
  const waitOf = (spec: Spec): StreamWait => (spec.kind === 'cancelOwn' ? 'fresh' : 'quick');

  /** A preview: built and checked by the engine's gate on the account now — refused here, it is never kept. */
  async function preview(spec: Spec, session: Session, read0?: Read) {
    const r = read0 ?? (await read(waitOf(spec)));
    const { action, plan } = await build(spec, r);
    const gate = await gateOf(r);
    const check = watchCheck(action, gate);
    const before = accountRisk(r.view, covers);
    if (!check.ok) return { error: true, data: { ok: false, plan, refused: { code: check.code, words: check.words }, line: WATCH_LINE } };
    const kept = keep(session, spec, plan);
    /* A way out goes past the person's own orders that could open the other way (the narrowed rule): it says which. */
    const left = spec.kind === 'tighten' ? { ...r.view, orders: r.view.orders.map((o) => (o.oid === spec.oid ? { ...o, reduceOnly: true } : o)) } : r.view;
    const past = spec.kind === 'close' || spec.kind === 'stop' || spec.kind === 'tighten' ? mayOpenOrders(left, spec.coin, sideOf(r.view, spec.coin)) : [];
    const mayOpen = past.length === 0 ? {} : { mayOpen: { coin: spec.coin, oids: past.filter((o) => !o.twap).map((o) => o.oid), ...(past.some((o) => o.twap) ? { twaps: past.filter((o) => o.twap).map((o) => twapOf(r, o)) } : {}), words: MAY_OPEN_PAST_LINE } };
    return { data: { ok: true, previewId: kept.id, expiresAt: new Date(kept.expiresAt).toISOString(), plan, moves: check.moves, riskNowUsd: usd(before), ...mayOpen, line: WATCH_LINE } };
  }

  const view = (r: Read) => {
    const cancels = new Set(watchCancels(r.view).map((o) => o.oid));
    const own = new Set(watchOwnStops(r.view, watchId).map((o) => o.oid));
    return {
    positions: r.view.positions.map((p) => ({
      coin: p.coin,
      side: p.coins > 0 ? 'long' : 'short',
      size: Math.abs(p.coins),
      price: round(p.mark, 8),
      /* Every stop against the position, reduce-only or not: none of them is ever cancelled. */
      stops: r.view.orders.filter((o) => o.coin === p.coin && isWatchStop(r.view, o)).map((o) => ({ oid: o.oid, trigger: o.trigger!.px, limit: o.limitPx, size: o.positionTpsl ? 'whole position' : o.size, atMarket: o.trigger!.isMarket, reduceOnly: o.reduceOnly, watch: o.cloid?.startsWith('0x72786e77') === true, own: isOwnStop(o, watchId), cancellable: own.has(o.oid) })),
    })),
    /* The rule, said up front and read as the gate reads it — on the account as a move would leave it: on each market, the
       person's orders that could open the other way (a TWAP of theirs that runs among them); no move goes there that
       leaves one, but cancelling the watch's own stops against the position. With nothing held, entries go all at once —
       and never while such a TWAP runs, which is no order the watch cancels. */
    mayOpen: mandate.markets.flatMap((c) => {
      const side = sideOf(r.view, c);
      const list = mayOpenOrders(r.view, c, side);
      const oids = list.filter((o) => !o.twap).map((o) => o.oid);
      const twaps = list.filter((o) => o.twap).map((o) => twapOf(r, o));
      const code = side === null ? 'CANCEL_ALL' : 'MAY_OPEN';
      return list.length === 0 ? [] : [{ coin: c, oids, ...(twaps.length > 0 ? { twaps } : {}), code, words: WATCH_REFUSALS[code] }];
    }),
    /* Every stop the watch placed itself on the mandate's markets — one with nothing held under it, or on the position's own
       side, among them: `cancellable` is exactly what preview_cancel_own_stop without an oid cancels (`watchOwnStops`). */
    ownStops: r.view.orders.filter((o) => isOwnStop(o, watchId)).map((o) => ({ oid: o.oid, coin: o.coin, trigger: o.trigger!.px, size: o.size, againstPosition: againstHeld(r.view, o), cancellable: own.has(o.oid) })),
    /* The person's TWAPs that may still send there: what is left of each, on its side — the watch never cancels one. */
    twaps: r.view.orders.filter((o) => o.twap).map((o) => twapOf(r, o)),
    /* How they were read: without the stream, each is counted whole (`sent: "unread"`); `twapsComplete` false — the
       history is cut and no list of the stream was read: one could be missing, and the watch keeps its own stops. */
    twapsRead: r.reading.sent !== 'unread',
    twapsComplete: r.reading.complete,
    twapReading: { history: r.reading.history, stream: r.reading.sent, historyCut: r.reading.historyCut, ...(r.reading.sent === 'kept' && r.reading.ageMs !== null ? { streamAgeSeconds: Math.round(r.reading.ageMs / 1_000) } : {}) },
    ...(r.reading.complete ? {} : { twapsNote: r.reading.history ? TWAPS_UNREAD_LINE : TWAP_HISTORY_UNREAD_LINE }),
    /* Only what would open or add: the one kind the watch cancels — a bracket's legs with their entry, and whether it may. */
    entries: watchEntries(r.view).map((o) => ({
      oid: o.oid,
      coin: o.coin,
      side: o.isBuy ? 'buy' : 'sell',
      price: o.trigger?.px ?? o.limitPx,
      size: o.size,
      filled: typeof o.originalSize === 'number' ? round(Math.max(0, o.originalSize - o.size), 8) : 0,
      legs: (o.legs ?? []).map((l) => ({ oid: l.oid, kind: l.trigger?.tpsl === 'tp' ? 'take-profit' : 'stop', trigger: l.trigger?.px ?? null, size: l.size })),
      /* One rule with preview_cancel_entry without an oid: what it cancels (`watchCancels`); `alone` — by its oid on its own. */
      cancellable: cancels.has(o.oid),
      alone: isWatchCancel(r.view, o),
    })),
    riskUsd: usd(accountRisk(r.view, covers)),
    };
  };

  /**
   * A TWAP as `get_watch` says it: its size as placed and what is left of it — the stream's count (`sent: "live"`, or
   * `"kept"` from its last list), or,
   * the stream unread, its whole size less what the history's own entry had (`sent: "unread"`: the history writes a
   * TWAP's progress only when it ends). `state` — «running», «waiting» for its trigger, «held» at its price bound (past
   * it its slices do not fill; they go again when the price comes back), or «unknown» for a word Hyperliquid has not
   * said before — every one of them may still send.
   */
  const twapOf = (r: Read, o: WatchOrder) => {
    const t = r.twaps.get(o.oid);
    const held = t ? twapHeld(t, r.view.positions.find((p) => p.coin === o.coin)?.mark ?? r.markets.find((m) => m.coin === o.coin)?.mark ?? null) : false;
    return {
      twapId: o.twap?.id ?? null,
      coin: o.coin,
      side: o.isBuy ? 'buy' : 'sell',
      size: t?.size ?? o.size,
      left: round(o.size, 8),
      sent: !t?.sentKnown ? 'unread' : r.reading.sent === 'kept' ? 'kept' : 'live',
      state: t ? (t.phase === 'running' && held ? 'held' : t.phase) : 'running',
      ...(t && t.stopPx !== null ? { priceBound: t.stopPx } : {}),
      ...(t && t.trigger !== null ? { trigger: t.trigger } : {}),
      reduceOnly: o.reduceOnly,
    };
  };

  const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true } as const;

  const getWatch: Tool = {
    name: 'get_watch',
    title: 'Get the night watch',
    description: `${WATCH_LINE} What the person allowed (markets, until when), the positions on those markets with their stops (the watch's own marked, and whether it may cancel them now), the orders that would open (cancellable — what preview_cancel_entry without an oid cancels; alone — by its oid on its own), the person's orders that could open the other way on each market — a TWAP of theirs that runs among them (mayOpen: a cancel of an entry there that leaves one is refused with its code; a close, a stop and a stop moved closer still go and name them), the watch's own stops (ownStops: cancellable — what preview_cancel_own_stop without an oid cancels, only against a held position), the person's TWAPs that may still send — running, waiting for a trigger or held at a price bound (twaps: size as placed, left to send, sent: "live" when Hyperliquid's stream of them was read now, "kept" from its last list, and "unread" when not — then each is counted whole; never the watch's to cancel; twapsRead — whether a list of the stream was read; twapsComplete false — the history is cut and no list was read, or the history was not shown: one could be missing, every way out still goes and the watch keeps its own stops), and the account's risk sum (notional without a stop, each stop's distance to the price, what may open). Read it before every move.`,
    inputSchema: WATCH_SCHEMAS.get_watch,
    annotations: { ...annotations, idempotentHint: true },
    async run() {
      const [r, keyProblem] = await Promise.all([read('fresh'), standing.keyProblem(true)]);
      return {
        data: {
          mode: 'night-watch',
          watchId,
          line: WATCH_LINE,
          truth: WATCH_TRUTH,
          moves: WATCH_MOVES,
          mandate: Object.fromEntries(watchWords(mandate)),
          endsAt: new Date(mandate.validUntil).toISOString(),
          key: { address: signer.address, approved: keyProblem === null, problem: keyProblem, canWithdraw: false, canOpen: false },
          ...view(r),
        },
      };
    },
  };

  const previewCancel: Tool = {
    name: 'preview_cancel_entry',
    title: 'Preview cancelling an order that would open',
    description: `${WATCH_LINE} Step 1 of cancelling an order on a market of the mandate that would open or add (oid from get_watch's entries; left out — all of them there that may be cancelled, the ones get_watch marks cancellable). Nothing that stands against a held position — a stop, a take-profit, an exit — is ever cancelled, reduce-only or not; nor a bracket's legs, nor the rest of an entry part of which has filled while a stop or a take-profit may ride on it, nor a TWAP. While an order of the person's that is not reduce-only could open the other way of a held position, nothing there is cancelled (MAY_OPEN); with nothing held, the person's entries there go all at once or not at all (CANCEL_ALL) — none while a TWAP of theirs runs there that is not reduce-only. Execute with execute_preview.`,
    inputSchema: WATCH_SCHEMAS.preview_cancel_entry,
    annotations,
    async run(args, context) {
      const c = String(args.coin);
      const r = await read('quick');
      marketOf(r, c);
      const oids = typeof args.oid === 'number' ? [args.oid] : watchCancels(r.view, c).map((o) => o.oid);
      if (oids.length === 0) {
        const entries = watchEntries(r.view, c);
        if (entries.length === 0) throw new ToolError(`No order on ${c} would open or add.`);
        /* Why none may go — the gate's own code and sentence for cancelling them: their legs at stake, or an order of the
           person's left that could open the other way. */
        const free = entries.filter((o) => !legsAtStake(r.view, o));
        const code = free.length === 0 ? 'ENTRY_LEGS' : (watchCancelProblem(r.view, free) ?? 'ENTRY_LEGS');
        throw new ToolError(`The watch cancels none of the ${entries.length} order(s) on ${c} that would open — ${code}: ${WATCH_REFUSALS[code] ?? code}`);
      }
      return preview({ kind: 'cancel', coin: c, oids }, context.session, r);
    },
  };

  const previewStop: Tool = {
    name: 'preview_place_stop',
    title: 'Preview a stop on a held position',
    description: `${WATCH_LINE} Step 1 of placing a stop on a position held on a market of the mandate: reduce-only, at least ${REDUCE_ONLY.stopGapMinBps / 100} % under Hyperliquid's mark for a long (over for a short), at the market when it fires — its limit Hyperliquid's own reach past the trigger — on the share given. Never refused for the person's own orders that could open the other way, a TWAP among them: it goes and names them (mayOpen). A stop can fill worse than its trigger in a fast market. Execute with execute_preview.`,
    inputSchema: WATCH_SCHEMAS.preview_place_stop,
    annotations,
    async run(args, context) {
      const share = typeof args.share === 'number' ? args.share : 1;
      return preview({ kind: 'stop', coin: String(args.coin), trigger: Number(args.trigger), share }, context.session);
    },
  };

  const previewTighten: Tool = {
    name: 'preview_tighten_stop',
    title: 'Preview moving a stop closer',
    description: `${WATCH_LINE} Step 1 of moving a held position's stop at the market closer to the price — never away, never within ${REDUCE_ONLY.stopGapMinBps / 100} % of the mark or past it, never smaller, its limit never nearer than it was; it is reduce-only after, and a stop the watch did not place stays the person's. Never refused for the person's own orders that could open the other way: it goes and names them (mayOpen). A stop on the whole position is not moved, and a bracket's leg is its entry's: place a closer stop beside it with preview_place_stop. Execute with execute_preview.`,
    inputSchema: WATCH_SCHEMAS.preview_tighten_stop,
    annotations,
    async run(args, context) {
      return preview({ kind: 'tighten', coin: String(args.coin), oid: Number(args.oid), trigger: Number(args.trigger) }, context.session);
    },
  };

  const previewClose: Tool = {
    name: 'preview_close',
    title: 'Preview closing a position',
    description: `${WATCH_LINE} Step 1 of closing a position on a market of the mandate, whole or a share: reduce-only, at the market now, within ${REDUCE_ONLY.closeBandBps / 100} % of Hyperliquid's mark — refused there for the oracle («Price too far from oracle»), the same close goes once more as a reduce-only limit on its own side of the book, within ${REDUCE_ONLY.closeRestBandBps / 100} % of the mark, and execute_preview says what stays open (onBook). Never refused for the person's own orders that could open the other way, a TWAP among them: it goes and names them (mayOpen). Execute with execute_preview.`,
    inputSchema: WATCH_SCHEMAS.preview_close,
    annotations,
    async run(args, context) {
      const share = typeof args.share === 'number' ? args.share : 1;
      return preview({ kind: 'close', coin: String(args.coin), share }, context.session);
    },
  };

  const previewOwn: Tool = {
    name: 'preview_cancel_own_stop',
    title: 'Preview cancelling a stop the watch placed',
    description: `${WATCH_LINE} Step 1 of cancelling a stop the watch placed itself (oid from get_watch's ownStops; left out — all of its own there it may cancel now, the ones get_watch marks cancellable), only one standing against a held position, and only while an order of the person's that is not reduce-only could open the other way after it: the watch's stop could fire first and leave that order to open. Never one with nothing held under it or on the position's own side, never a stop of the person's, one the watch moved for them, or another watch's — nor while not every TWAP of the person's was read (TWAPS_UNREAD). Execute with execute_preview.`,
    inputSchema: WATCH_SCHEMAS.preview_cancel_own_stop,
    annotations,
    async run(args, context) {
      const c = String(args.coin);
      const r = await read('fresh');
      marketOf(r, c);
      const oids = typeof args.oid === 'number' ? [args.oid] : watchOwnStops(r.view, watchId, c).map((o) => o.oid);
      if (oids.length === 0) {
        const mine = r.view.orders.filter((o) => o.coin === c && isOwnStop(o, watchId));
        if (mine.length === 0) throw new ToolError(`The watch has placed no stop of its own on ${c}.`);
        throw new ToolError(`The watch cancels none of its ${mine.length} own stop(s) on ${c} — STOP_REMOVE: ${WATCH_REFUSALS.STOP_REMOVE}`);
      }
      return preview({ kind: 'cancelOwn', coin: c, oids }, context.session, r);
    },
  };

  /**
   * The watch's close Hyperliquid refused at the market for its oracle, again as a reduce-only limit on its own side of
   * the book — the engine's plan (`bookClosePlan`), under a new tag of the watch's — signed only if the gate, told of that
   * refusal (`closeRefused`), lets it rest. **One on the position**: the watch's own close left there before (an earlier
   * execute_preview of a close, refused the same way) comes off first, and only Hyperliquid's word that it is off lets
   * the new one go (`bookCleared`); the new one is the larger of the two, never more than held. The account's orders are
   * read again right before it goes: a close of the watch's there meanwhile (another call) — none goes beside it
   * (`bookAlready`); that read failed — it goes all the same, and says so (`unchecked`). What it did, in one sentence
   * (`words`), with what stays open.
   */
  async function closeOnBook(c: string, refused: L1Action, watchedSign: typeof import('../../../rxn/engine/bot-sign.ts').watchedSign, WatchRefused: typeof import('../../../rxn/engine/bot-sign.ts').WatchRefused) {
    const wire = (refused as unknown as { orders: readonly { b: boolean; p: string; s: string }[] }).orders[0]!;
    /* Fresh: the position, the orders resting there (the watch's own close left before among them) and the book. */
    const [r, body] = await Promise.all([read('quick'), hl.info({ type: 'l2Book', coin: c }, undefined, true).catch(() => null)]);
    const market = marketOf(r, c);
    const top = bookTopOf(body);
    const mark = r.view.positions.find((p) => p.coin === c)?.mark ?? r.markets.find((m) => m.coin === c)?.mark ?? null;
    const held = r.view.positions.find((p) => p.coin === c)?.coins ?? 0;
    const own = (cloid: string | null) => {
      const o = r.view.orders.find((x) => x.cloid !== null && x.cloid === cloid);
      return o !== undefined && isOwnBookClose(o, watchId);
    };
    const resting = (orders: readonly WatchOrder[]): readonly BookResting[] => orders.filter((o) => o.coin === c && !o.twap).map((o) => ({ oid: o.oid, cloid: o.cloid, side: o.isBuy ? 'buy' : 'sell', size: o.size, reduceOnly: o.reduceOnly, trigger: o.trigger !== null }));
    const plan = bookClosePlan({
      refused: { asset: market.asset, coin: c, szDecimals: market.szDecimals, isBuy: wire.b, price: wire.p, size: wire.s, reduceOnly: true, kind: { limit: { tif: 'Ioc' } } },
      top,
      mark,
      held,
      resting: resting(r.view.orders),
      own,
    });
    if (plan.kind === 'none') {
      /* Nothing left on that side: closed meanwhile — nothing to leave on the book. */
      if (plan.why === 'held') return { state: 'held', price: plan.price, size: wire.s, words: `Nothing of ${c} is left to close on that side: no limit was left on the book.` };
      const state = plan.why === 'band' ? 'band' : 'unread';
      return { state, price: plan.price, size: wire.s, mark: plan.mark, words: bookCloseLine({ coin: c, size: wire.s, price: plan.price, filled: 0, state, mark: plan.mark }) };
    }
    const price = plan.order.price;
    const size = plan.order.size;
    const asked = plan.kept !== null ? { asked: wire.s } : {};
    const gate = async () => ({ ...(await gateOf(r)), closeRefused: [c] });
    const b = await builderOf(market);
    let journal: WatchJournalLine | null = null;
    const signedBy = (plan: string, action: L1Action) =>
      watchedSign((a, e) => signer.sign(a, e), gate, {
        told: (check) => (journal = watchJournalLine({ at: now(), mandate, coin: c, plan, check, cloid: cloidOf(action) })),
        refused: (refusal) => (journal = watchJournalLine({ at: now(), mandate, coin: c, plan, check: { ok: false, ...refusal }, cloid: cloidOf(action) })),
      });
    /* The watch's own close left before comes off first — by its cloid, the gate lets only that one, only here. */
    if (plan.replaces.length > 0) {
      const off = { type: 'cancelByCloid', cancels: plan.replaces.map((o) => ({ asset: market.asset, cloid: o.cloid! })) } as unknown as L1Action;
      let signature;
      try {
        signature = await signedBy(`Take off the watch's own close of ${c} left on the book before, to put this one in its place`, off)(off, null);
      } catch (error) {
        if (error instanceof WatchRefused) return { state: 'refused', price, size, refused: error.refusal, journal, words: bookCloseLine({ coin: c, size, price, filled: 0, state: 'refused' }) };
        throw error;
      }
      const said = outcomeOf(await hl.exchange({ action: off, nonce: signature.nonce, signature: signature.signature, vaultAddress: null }));
      const cleared = bookCleared({ state: said.ok ? 'confirmed' : 'rejected', legs: said.statuses.map((x) => ({ kind: x && typeof x === 'object' && 'error' in (x as object) ? 'error' : 'success' })) });
      /* Not taken off by Hyperliquid's word: the old one may still rest — nothing new goes beside it. */
      if (!cleared) return { state: 'refused', price, size, venue: said, journal, words: `${bookCloseLine({ coin: c, size, price, filled: 0, state: 'refused' })} The watch's close left on the book before could not be taken off, so no new one went beside it.` };
    }
    /*
     * Read again right before it goes: a close of the watch's left there meanwhile — none beside it. That read failed — it
     * goes all the same, and says so (`unchecked`): the one left before is off by now, and the position never keeps less
     * of a way out than it had. Reduce-only, it never closes more than is held, even beside another call's.
     */
    const again = await read('quick').catch(() => null);
    const there = again ? bookAlready({ isBuy: wire.b, resting: resting(again.view.orders), gone: plan.replaces.map((o) => o.oid), own: (cloid) => again.view.orders.some((x) => x.cloid === cloid && isOwnBookClose(x, watchId)) }) : null;
    if (there) return { state: 'waiting', price, size: String(there.size), journal, words: bookCloseLine({ coin: c, size: String(there.size), price, filled: 0, state: 'waiting' }) };
    const unchecked = again ? {} : { unchecked: true as const };
    const order = orderWire({ asset: market.asset, isBuy: wire.b, price, size, reduceOnly: true, kind: { limit: { tif: 'Gtc' } }, cloid: nextCloid() });
    const action = (b ? { type: 'order', orders: [order], grouping: 'na', builder: b } : { type: 'order', orders: [order], grouping: 'na' }) as unknown as L1Action;
    const replaced = plan.replaces.length > 0 ? { replaced: plan.replaces.length } : {};
    let signature;
    try {
      signature = await signedBy(`Close ${size} ${c} as a reduce-only limit at ${price} on the book: refused at the market for its oracle`, action)(action, null);
    } catch (error) {
      if (error instanceof WatchRefused) return { state: 'refused', price, size, refused: error.refusal, journal, words: bookCloseLine({ coin: c, size, price, filled: 0, state: 'refused' }) };
      throw error;
    }
    const venue = outcomeOf(await hl.exchange({ action, nonce: signature.nonce, signature: signature.signature, vaultAddress: null }));
    const status = venue.statuses[0] as { filled?: { totalSz?: string }; resting?: unknown } | undefined;
    const filled = Number(status?.filled?.totalSz ?? 0);
    const state = !venue.ok ? 'refused' : status?.filled && filled >= Number(size) - 1e-12 ? 'filled' : 'resting';
    return { state, price, size, filled, venue, journal, ...replaced, ...asked, ...unchecked, words: bookCloseLine({ coin: c, size, price, filled, state, ...replaced, ...asked, ...unchecked }) };
  }

  const execute: Tool = {
    name: 'execute_preview',
    title: 'Execute a preview',
    description: `${WATCH_LINE} Step 2: send what a preview showed (by previewId, within 2 minutes). It is built again on the account as Hyperliquid shows it now and checked by RXN's signer before the key signs; the answer is Hyperliquid's own and the watch's journal line.`,
    inputSchema: WATCH_SCHEMAS.execute_preview,
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    async run(args, context) {
      const key = PREVIEW_KEY + String(args.previewId);
      const kept = context.session.memory.get(key) as Preview | undefined;
      if (!kept) throw new ToolError('No such preview: make a new one.');
      context.session.memory.delete(key);
      if (now() > kept.expiresAt) throw new ToolError('The preview is older than 2 minutes: make a new one.');
      const keyProblem = await standing.keyProblem(true);
      if (keyProblem) throw new ToolError(keyProblem);
      const r = await read(waitOf(kept.spec));
      const { action, plan } = await build(kept.spec, r);
      /* The bots' signer — and viem under it — load only here: a server that never signs never touches them. */
      const { watchedSign, WatchRefused } = await import('../../../rxn/engine/bot-sign.ts');
      let journal: WatchJournalLine | null = null;
      const signed = watchedSign((a, e) => signer.sign(a, e), async () => gateOf(r), {
        told: (check) => (journal = watchJournalLine({ at: now(), mandate, coin: kept.spec.coin, plan, check, cloid: cloidOf(action) })),
        refused: (refusal) => (journal = watchJournalLine({ at: now(), mandate, coin: kept.spec.coin, plan, check: { ok: false, ...refusal }, cloid: cloidOf(action) })),
      });
      let signature;
      try {
        signature = await signed(action, null);
      } catch (error) {
        if (error instanceof WatchRefused) return { error: true, data: { ok: false, plan, refused: error.refusal, journal, line: WATCH_LINE } };
        throw error;
      }
      const answer = await hl.exchange({ action, nonce: signature.nonce, signature: signature.signature, vaultAddress: null });
      const outcome = outcomeOf(answer);
      const said = journal ? { ...(journal as WatchJournalLine), fact: outcome.ok ? (journal as WatchJournalLine).fact : 'missed' } : null;
      /* Refused at the market for its oracle: the same close once more, reduce-only on the book — the gate lets
         it rest only on this market, now, within its band of the mark. */
      if (kept.spec.kind === 'close' && !outcome.ok && oracleRefused(outcome.detail)) {
        const onBook = await closeOnBook(kept.spec.coin, action, watchedSign, WatchRefused);
        return { error: onBook.state !== 'filled', data: { ok: onBook.state === 'filled', plan, venue: outcome, journal: said, onBook, line: WATCH_LINE } };
      }
      return { error: !outcome.ok, data: { ok: outcome.ok, plan, venue: outcome, journal: said, line: WATCH_LINE } };
    },
  };

  return [getWatch, previewCancel, previewStop, previewTighten, previewClose, previewOwn, execute];
}

/** The best bid and ask of Hyperliquid's `l2Book` answer; null — not in its shape. */
export function bookTopOf(body: unknown): Readonly<{ bid: number | null; ask: number | null }> | null {
  const levels = (body as { levels?: unknown } | null)?.levels;
  if (!Array.isArray(levels) || levels.length !== 2 || !Array.isArray(levels[0]) || !Array.isArray(levels[1])) return null;
  const best = (side: readonly unknown[]) => {
    const px = Number((side[0] as { px?: unknown } | undefined)?.px);
    return Number.isFinite(px) && px > 0 ? px : null;
  };
  return { bid: best(levels[0]), ask: best(levels[1]) };
}

function cloidOf(action: L1Action): string | null {
  const a = action as unknown as { orders?: readonly { c?: string }[]; order?: { c?: string } };
  return a.orders?.[0]?.c ?? a.order?.c ?? null;
}

/** Hyperliquid's answer to a signed action, in its own words: ok, and each order's status. */
function outcomeOf(body: unknown): Readonly<{ ok: boolean; statuses: readonly unknown[]; detail: string | null }> {
  const b = body as { status?: unknown; response?: unknown } | null;
  if (b?.status !== 'ok') return { ok: false, statuses: [], detail: typeof b?.response === 'string' ? b.response : 'Hyperliquid refused it.' };
  const statuses = ((b.response as { data?: { statuses?: unknown } } | undefined)?.data?.statuses ?? []) as readonly unknown[];
  const failed = Array.isArray(statuses) ? statuses.find((s) => s && typeof s === 'object' && 'error' in (s as object)) : undefined;
  return { ok: failed === undefined, statuses: Array.isArray(statuses) ? statuses : [], detail: failed ? String((failed as { error: unknown }).error) : null };
}
