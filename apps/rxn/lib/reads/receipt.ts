/**
 * The receipt on every answer of RXN's reads for agents and developers — the MCP servers' read tools and the
 * public REST at rxn.gg/v1 alike, one format for all: where the numbers come from (Hyperliquid's `/info`, RXN's own
 * arithmetic on it, RXN's calendar, another source an answer names), the exact questions asked of Hyperliquid and when
 * each was answered, how fresh the answer is and whether it was kept, the SHA-256 of the answer, and the server's
 * Ed25519 signature over all of it (`receipt-key.ts`). One figure is named with the one question to Hyperliquid that
 * answers it again (`check`): a record that never changes once given (`kind: 'fixed'` — a closed candle, a funding
 * payment, a fill), or else a figure that moves (`'moving'` — a price, a book, a position).
 *
 * - **Signed**: `signature` is Ed25519 by the key `key` (published at `/.well-known/rxn-receipt-keys.json`) over the
 *   UTF-8 bytes of `format`, a line feed, and the RFC 8785 canonical JSON of the receipt without `signature`, `reads`
 *   and `full` — `reads` is in it by its own SHA-256, `readsDigest`, so a receipt without its reads (the hosted MCP
 *   server's short form, the full one at `full`) is checked the same way (`signedBytesOf`).
 * - **What it proves**: that this server, holding that key, gave this answer with these reads at these times — not that
 *   Hyperliquid said so: Hyperliquid signs nothing it answers. A `fixed` record is checked against Hyperliquid again
 *   (`verify.ts`); a `moving` figure can only be shown beside the one now.
 * - **Nothing more than the answer**: a receipt names the questions the answer asked — the markets, the interval, the
 *   address it was asked about — and figures already in the answer or its reads. No key, no other address, nothing of
 *   the caller.
 * - **Old says it is old**: `fresh.ageSeconds` counts from the oldest read the answer stands on, `fresh.cached` says
 *   whether a part of it was kept, and `fresh.stale` says when that is older than the tool's own keeping allows — an
 *   answer kept on the server is stamped and signed again when it is served (`restamp`), never passed off as new. On an
 *   MCP tool's answer (`receipted`) a stale one also opens with `stale`, a sentence in the text the model reads.
 * - **The digest** is `sha256:` and the 64 hex digits of SHA-256 over the answer's RFC 8785 canonical JSON without its
 *   receipt (`engine/canonical-json.ts`): anyone recounts it from the answer.
 *
 * Server only (the trail is). Relative imports only: `node --test` imports this module directly.
 */

import { createHash } from 'node:crypto';
import { canonicalJson } from '../../engine/canonical-json.ts';
import { parseCandles } from '../../engine/info.ts';
import { INTERVAL_MS } from './read.ts';
import type { ReceiptSigner } from './receipt-key.ts';
import { traced, type ReadNote } from './trail.ts';

/** The receipt's format: a change a reader would trip on is a new number, never a change here. */
export const RECEIPT_FORMAT = 'rxn-receipt/2';

/** At most this many reads are listed; past it the receipt says how many more there were. */
export const MAX_RECEIPT_READS = 24;

/** How a figure is written in the answer — so the check writes the figure read now the same way. */
export type Form = 'sig8' | 'sig6' | 'pct5' | 'usd' | 'raw';

/** What the one question of a check reads, and from which part of Hyperliquid's answer. */
export type Pick =
  | Readonly<{ pick: 'market'; coin: string; field: 'price' | 'mark' | 'funding' }>
  | Readonly<{ pick: 'book'; coin: string }>
  | Readonly<{ pick: 'trades'; coin: string }>
  | Readonly<{ pick: 'candle'; coin: string; interval: string; time: number }>
  | Readonly<{ pick: 'funding'; coin: string; time: number }>
  | Readonly<{ pick: 'fill'; user: string; time: number; tid: number }>
  | Readonly<{ pick: 'position'; user: string; coin: string }>
  | Readonly<{ pick: 'maintenance'; user: string }>;

/**
 * `fixed` — a record Hyperliquid gives the same way every time it is asked: a candle closed before it was read, a funding
 * payment, a fill. `moving` — a figure that changes by itself: a price, a book, the latest trade, a position, funding now.
 */
export type CheckKind = 'fixed' | 'moving';

/** One figure and the one question to Hyperliquid that answers it again. */
export type Check = Pick &
  Readonly<{
    kind: CheckKind;
    /** Where it stands in the answer: `price`, `markets[0].price`; null — a record of a read the receipt lists, not printed in the answer. */
    path: string | null;
    /** The figure as the answer — or Hyperliquid's answer to the read — says it. */
    value: number;
    form: Form;
    /** The body to send to Hyperliquid's `/info` — rebuilt from the pick by the check, never taken as given. */
    request: unknown;
  }>;

export type ReceiptRead = Readonly<{ request: unknown; readAt: string; cached: boolean }>;

/** A receipt before it is signed. */
export type UnsignedReceipt = Readonly<{
  format: typeof RECEIPT_FORMAT;
  tool: string;
  network: 'mainnet' | 'testnet';
  /** Where the numbers come from: `hyperliquid-info`, `rxn-engine` (RXN's own arithmetic on it), `rxn-calendar`, or a source an answer names. */
  sources: readonly string[];
  /** Hyperliquid's `/info` on this network, when the answer read it. */
  api: string | null;
  /** Each question asked of `/info`, when Hyperliquid answered it, and whether it was kept rather than asked for this answer. */
  reads: readonly ReceiptRead[];
  /** Reads past `MAX_RECEIPT_READS`, not listed. */
  readsMore?: number;
  /** `sha256:` and 64 hex digits over the canonical JSON of `reads` — what the signature holds of them. */
  readsDigest: string;
  /** When the oldest of them was answered — the age of the answer. */
  readAt: string;
  /** Hyperliquid's own time in the answer, where it has one: a book's, the latest trade's, the last candle's. */
  venueTime: string | null;
  /** A chain's block height the answer stands on, where it has one (Elysium's). */
  block: number | null;
  servedAt: string;
  fresh: Readonly<{ ageSeconds: number; cached: boolean; staleAfterSeconds: number; stale: boolean }>;
  digest: string;
  check: Check | null;
  /** Where to check it: the MCP tool or the REST route. */
  verify: string;
}>;

/** A receipt as it is served: signed — `key` names the public key, `signature` is base64url of Ed25519. */
export type Receipt = UnsignedReceipt & Readonly<{ key: string; signature: string }>;

/** The hosted MCP server's short form: the receipt without its reads (they are in `readsDigest`), the whole one at `full`. */
export type ShortReceipt = Omit<Receipt, 'reads'> & Readonly<{ full: string }>;

/** Where a server keeps the whole receipts its short ones point to (the hosted MCP server's answers stay small). */
export type ReceiptShelf = Readonly<{ put: (id: string, receipt: Receipt) => Promise<void>; url: (id: string) => string }>;

/** What every receipt of one door shares: its network, its `/info`, where it is checked, the key it is signed with. */
export type ReceiptDoor = Readonly<{
  network: 'mainnet' | 'testnet';
  api: string;
  verify: string;
  signer: ReceiptSigner;
  /** Short receipts in the answers, the whole ones kept here; none — the whole receipt in the answer. */
  shelf?: ReceiptShelf | null;
  /** Each receipt made, offered to the daily check's sample (`receipt-audit.ts`). */
  offer?: ((receipt: Receipt) => void) | null;
}>;

type Json = Record<string, unknown>;
type Args = Readonly<Record<string, unknown>>;

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A figure at a path of the answer — `a.b[0].c` — or undefined. */
export function at(data: unknown, path: string): unknown {
  let value: unknown = data;
  for (const part of path.match(/[^.[\]]+/g) ?? []) {
    if (Array.isArray(value) && /^\d+$/.test(part)) value = value[Number(part)];
    else if (isObject(value) && Object.hasOwn(value, part)) value = value[part];
    else return undefined;
  }
  return value;
}

/** The answer as its caller reads it: JSON's own bytes — a `NaN` already `null`, an `undefined` field gone. */
const sent = (data: unknown): unknown => JSON.parse(JSON.stringify(data ?? null));

const hex = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');
const sha = (value: unknown): string => `sha256:${hex(canonicalJson(value))}`;

/** The digest of an answer: `sha256:` and the 64 hex digits of SHA-256 over its RFC 8785 canonical JSON, its receipt left out. */
export function digestOf(answer: unknown): string {
  const plain = sent(answer);
  return sha(isObject(plain) ? Object.fromEntries(Object.entries(plain).filter(([k]) => k !== 'receipt')) : plain);
}

/** The digest of a receipt's reads, as `readsDigest` holds it. */
export const readsDigestOf = (reads: unknown): string => sha(sent(reads));

/** The fields the signature does not cover: itself, the reads (held by `readsDigest`) and the short form's link. */
const UNSIGNED = new Set(['signature', 'reads', 'full']);

/**
 * The exact bytes a receipt's signature is over: its `format`, a line feed, and the RFC 8785 canonical JSON of the
 * receipt without `signature`, `reads` and `full`. The same for the whole receipt and its short form.
 */
export function signedBytesOf(receipt: Readonly<Record<string, unknown>>): string {
  const signed = Object.fromEntries(Object.entries(sent(receipt) as Json).filter(([k]) => !UNSIGNED.has(k)));
  return `${String(receipt.format)}\n${canonicalJson(signed)}`;
}

/** A receipt signed: `key` first, so the signature holds which key made it. */
export function signReceipt(receipt: UnsignedReceipt | Receipt, signer: ReceiptSigner): Receipt {
  const { signature: _old, ...rest } = receipt as Receipt;
  const keyed = { ...rest, key: signer.keyId };
  return { ...keyed, signature: signer.sign(signedBytesOf(keyed)) };
}

/** A receipt's id, the name its whole form is kept under: 32 hex digits of SHA-256 over its signature. */
export const receiptIdOf = (receipt: Receipt): string => hex(receipt.signature).slice(0, 32);

/** The short form: no reads (the signature holds them by `readsDigest`), and where the whole receipt is. */
export function shortOf(receipt: Receipt, full: string): ShortReceipt {
  const { reads: _reads, ...rest } = receipt;
  return { ...rest, full };
}

/** What each tool's answer stands on, beyond Hyperliquid's reads: RXN's own arithmetic, its calendar, its files. */
const SOURCES: Readonly<Record<string, readonly string[]>> = {
  get_account: ['rxn-engine'],
  get_spot_basis: ['rxn-engine'],
  screen_markets: ['rxn-engine'],
  size_for_risk: ['rxn-engine'],
  quote_order: ['rxn-engine'],
  preview_order: ['rxn-engine'],
  get_events: ['rxn-calendar'],
  cost_to_hold: ['rxn-engine'],
  pretrade_check: ['rxn-engine', 'rxn-calendar'],
  best_venue: ['rxn-engine'],
  position_risk: ['rxn-engine'],
  get_market_wire: ['rxn-calendar'],
  get_skill: ['rxn-skills'],
  check_skill: ['rxn-skills'],
  recall_trades: ['rxn-engine'],
  get_passport: ['rxn-engine'],
};

/**
 * How old a tool's answer may be before it says it is stale: as long as its parts are kept by design — the market
 * lists a minute here and a minute in the REST's fixed answers — and no longer. Hyperliquid's reads 120 s.
 */
const STALE_AFTER_S: Readonly<Record<string, number>> = {
  get_events: 3_600,
  get_market_wire: 300,
  get_skill: 3_600,
  check_skill: 3_600,
  recall_trades: 1_200,
  get_passport: 1_200,
};
const STALE_DEFAULT_S = 120;
/** Elysium's reads keep their sources' answers up to five minutes, and say in `warnings` what is older. */
const STALE_ELYSIUM_S = 300;

const staleAfterOf = (tool: string): number => STALE_AFTER_S[tool] ?? (tool.startsWith('elysium_') ? STALE_ELYSIUM_S : STALE_DEFAULT_S);

const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

const PERIOD = INTERVAL_MS as Readonly<Record<string, number>>;

/**
 * Whether a pick reads a record that never changes: a candle closed by the time it was read (`readAt`) — a month's
 * length varies, so a month's candle is never counted closed — a funding payment, a fill. Anything else moves.
 */
export function kindOf(pick: Pick, readAt: number): CheckKind {
  if (pick.pick === 'funding' || pick.pick === 'fill') return 'fixed';
  if (pick.pick === 'candle') return pick.interval !== '1M' && Object.hasOwn(PERIOD, pick.interval) && pick.time + PERIOD[pick.interval]! <= readAt ? 'fixed' : 'moving';
  return 'moving';
}

/** When a candle of this market and interval was read for the answer: the oldest such read, or the answer's own time. */
type Ctx = Readonly<{ candleReadAt: (coin: string, interval: string) => number }>;

/** Each tool's figure to check — its place in the answer, how it is written and the question that reads it — or null. */
type Spec = (args: Args, data: Json, ctx: Ctx) => (Pick & Readonly<{ path: string; form: Form }>) | null;

const first = (list: unknown): Json | null => (Array.isArray(list) && isObject(list[0]) ? list[0] : null);
const marketPrice = (coin: unknown, path: string, form: Form = 'sig8') => (text(coin) ? { pick: 'market' as const, coin, field: 'price' as const, path, form } : null);

const CHECKS: Readonly<Record<string, Spec>> = {
  list_markets: (_, d) => marketPrice(first(d.markets)?.coin, 'markets[0].price'),
  screen_markets: (_, d) => marketPrice(first(d.rows)?.coin, 'rows[0].price'),
  /* The price now is the book's middle — or the list's, when the book did not answer. */
  get_market: (_, d) => (text(d.coin) ? (d.bestBid !== null && d.bestAsk !== null ? { pick: 'book', coin: d.coin, path: 'price', form: 'sig8' } : marketPrice(d.coin, 'price')) : null),
  get_order_book: (_, d) => (text(d.coin) ? { pick: 'book', coin: d.coin, path: 'mid', form: 'sig8' } : null),
  get_recent_trades: (_, d) => (text(d.coin) && first(d.trades) ? { pick: 'trades', coin: d.coin, path: 'trades[0].price', form: 'raw' } : null),
  /* The last candle closed when it was read — a record that never changes; else the last one, still moving. */
  get_candles: (args, d, ctx) => {
    if (!text(d.coin) || !text(args.interval)) return null;
    const interval = args.interval;
    const list = Array.isArray(d.candles) ? d.candles : [];
    const timeOf = (i: number) => (isObject(list[i]) && text((list[i] as Json).time) ? Date.parse((list[i] as Json).time as string) : NaN);
    const readAt = ctx.candleReadAt(d.coin, interval);
    let i = list.length - 1;
    while (i > 0 && kindOf({ pick: 'candle', coin: d.coin, interval, time: timeOf(i) }, readAt) === 'moving') i -= 1;
    const time = timeOf(i);
    return i >= 0 && Number.isFinite(time) ? { pick: 'candle', coin: d.coin, interval, time, path: `candles[${i}].close`, form: 'raw' } : null;
  },
  get_funding: (_, d) => (text(d.coin) ? { pick: 'market', coin: d.coin, field: 'funding', path: 'now.hourlyPct', form: 'pct5' } : null),
  get_spot_basis: (_, d) => (d.perpPrice !== undefined ? marketPrice(d.coin, 'perpPrice') : null),
  get_account: (_, d) => {
    if (!text(d.address)) return null;
    const p = first(d.positions);
    return p && text(p.coin) ? { pick: 'position', user: d.address, coin: p.coin, path: 'positions[0].size', form: 'raw' } : { pick: 'maintenance', user: d.address, path: 'crossMaintenanceUsd', form: 'usd' };
  },
  /* The entry is the market's price now only when none was given: else it is the caller's own figure. */
  size_for_risk: (args, d) => (args.entry === undefined ? marketPrice(d.coin, 'entry', 'sig6') : null),
  quote_order: (args, d) => ((args.type ?? 'market') === 'market' ? marketPrice(d.coin, 'entry') : null),
  cost_to_hold: (_, d) => (text(d.coin) ? { pick: 'market', coin: d.coin, field: 'funding', path: 'funding.nowHourlyPct', form: 'pct5' } : null),
  pretrade_check: (_, d) => (text(d.coin) && isObject(d.oracle) ? { pick: 'market', coin: d.coin, field: 'mark', path: 'oracle.mark', form: 'sig8' } : null),
  best_venue: (_, d) => {
    const v = first(d.venues);
    return v && text(v.coin) ? { pick: 'book', coin: v.coin, path: 'venues[0].price', form: 'sig8' } : null;
  },
  position_risk: (_, d) => {
    const p = first(d.positions);
    return p && text(p.coin) ? { pick: 'market', coin: p.coin, field: 'mark', path: 'positions[0].mark', form: 'sig8' } : null;
  },
};

/** The one question a pick asks Hyperliquid — the same for the receipt and for the check that reads it again. */
export function requestOf(pick: Pick): unknown {
  const dexOf = (coin: string) => (coin.includes(':') ? coin.slice(0, coin.indexOf(':')) : '');
  const withDex = <T extends Json>(body: T, coin: string) => (dexOf(coin) ? { ...body, dex: dexOf(coin) } : body);
  switch (pick.pick) {
    case 'market':
      return withDex({ type: 'metaAndAssetCtxs' }, pick.coin);
    case 'book':
      return { type: 'l2Book', coin: pick.coin };
    case 'trades':
      return { type: 'recentTrades', coin: pick.coin };
    case 'candle':
      return { type: 'candleSnapshot', req: { coin: pick.coin, interval: pick.interval, startTime: pick.time, endTime: pick.time + (PERIOD[pick.interval] ?? 60_000) - 1 } };
    case 'funding':
      return { type: 'fundingHistory', coin: pick.coin, startTime: pick.time, endTime: pick.time };
    case 'fill':
      return { type: 'userFillsByTime', user: pick.user, startTime: pick.time, endTime: pick.time };
    case 'position':
      return withDex({ type: 'clearinghouseState', user: pick.user }, pick.coin);
    case 'maintenance':
      return { type: 'clearinghouseState', user: pick.user };
  }
}

/** The pick of a check alone: its kind and the fields it asks by. */
export function pickOf(check: Check): Pick {
  switch (check.pick) {
    case 'market':
      return { pick: 'market', coin: check.coin, field: check.field };
    case 'book':
    case 'trades':
      return { pick: check.pick, coin: check.coin };
    case 'candle':
      return { pick: 'candle', coin: check.coin, interval: check.interval, time: check.time };
    case 'funding':
      return { pick: 'funding', coin: check.coin, time: check.time };
    case 'fill':
      return { pick: 'fill', user: check.user, time: check.time, tid: check.tid };
    case 'position':
      return { pick: 'position', user: check.user, coin: check.coin };
    case 'maintenance':
      return { pick: 'maintenance', user: check.user };
  }
}

const num = (value: unknown): number => (typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN);

/**
 * A record of the reads that never changes, when the answer prints none: the latest fill of an account read, the
 * latest funding payment, the latest candle closed when it was read — in that order. Its figure is Hyperliquid's own.
 */
function fixedOfReads(notes: readonly ReadNote[]): Check | null {
  const found: Check[] = [];
  for (const kind of ['fill', 'funding', 'candle'] as const) {
    let best: (Check & { at: number }) | null = null;
    for (const n of notes) {
      const body = n.request as Json | null;
      const answer = n.answer;
      if (!isObject(body) || !Array.isArray(answer)) continue;
      if (kind === 'fill' && (body.type === 'userFills' || body.type === 'userFillsByTime') && text(body.user)) {
        for (const f of answer as Json[]) {
          const time = num(f?.time);
          const tid = num(f?.tid);
          const px = num(f?.px);
          if (!Number.isInteger(time) || !Number.isInteger(tid) || !Number.isFinite(px) || (best && best.at >= time)) continue;
          const pick = { pick: 'fill' as const, user: body.user.toLowerCase(), time, tid };
          best = { ...pick, kind: 'fixed', path: null, value: px, form: 'raw', request: requestOf(pick), at: time };
        }
      }
      if (kind === 'funding' && body.type === 'fundingHistory' && text(body.coin)) {
        for (const r of answer as Json[]) {
          const time = num(r?.time);
          const rate = num(r?.fundingRate);
          if (!Number.isInteger(time) || !Number.isFinite(rate) || r?.coin !== body.coin || (best && best.at >= time)) continue;
          const pick = { pick: 'funding' as const, coin: body.coin, time };
          best = { ...pick, kind: 'fixed', path: null, value: rate, form: 'raw', request: requestOf(pick), at: time };
        }
      }
      if (kind === 'candle' && body.type === 'candleSnapshot' && isObject(body.req) && text(body.req.coin) && text(body.req.interval)) {
        const { coin, interval } = body.req;
        for (const c of parseCandles(answer) ?? []) {
          const pick = { pick: 'candle' as const, coin, interval, time: c.time * 1000 };
          if (!Number.isFinite(c.close) || kindOf(pick, n.readAt) !== 'fixed' || (best && best.at >= pick.time)) continue;
          best = { ...pick, kind: 'fixed', path: null, value: c.close, form: 'raw', request: requestOf(pick), at: pick.time };
        }
      }
    }
    if (best) {
      const { at: _at, ...check } = best;
      found.push(check as Check);
    }
  }
  return found[0] ?? null;
}

/**
 * The figure to check: one the answer prints — the tool's own (`CHECKS`) — when it is a record that never changes;
 * else such a record of its reads (`fixedOfReads`); else the answer's own figure, which moves. Null: none — a tool with
 * no figure of Hyperliquid's, or one the answer does not hold as a number.
 */
export function checkOf(tool: string, args: Args, data: unknown, notes: readonly ReadNote[] = [], now = Date.now()): Check | null {
  const plain = sent(data);
  if (!isObject(plain)) return null;
  const candleReadAt = (coin: string, interval: string) => {
    const times = notes.filter((n) => isObject(n.request) && n.request.type === 'candleSnapshot' && isObject(n.request.req) && n.request.req.coin === coin && n.request.req.interval === interval).map((n) => n.readAt);
    return times.length > 0 ? Math.min(...times) : now;
  };
  const spec = CHECKS[tool];
  const found = spec ? spec(args, plain, { candleReadAt }) : null;
  const own = (() => {
    if (!found) return null;
    const value = at(plain, found.path);
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    const { path, form, ...pick } = found;
    const readAt = pick.pick === 'candle' ? candleReadAt(pick.coin, pick.interval) : now;
    return { ...(pick as Pick), kind: kindOf(pick as Pick, readAt), path, value, form, request: requestOf(pick as Pick) } as Check;
  })();
  if (own?.kind === 'fixed') return own;
  return fixedOfReads(notes) ?? own;
}

/** Hyperliquid's own time in the answer, where it has one. */
function venueTimeOf(tool: string, data: Json): string | null {
  const time = tool === 'get_order_book' ? data.time : tool === 'get_recent_trades' ? first(data.trades)?.time : tool === 'get_candles' && Array.isArray(data.candles) ? (data.candles.at(-1) as Json | undefined)?.time : undefined;
  return text(time) && Number.isFinite(Date.parse(time)) ? time : null;
}

/** A chain's block height in the answer: Elysium's — `{ height }` — or a number. */
function blockOf(data: Json): number | null {
  const block = isObject(data.block) ? (data.block.height ?? data.block.number) : data.block;
  return typeof block === 'number' && Number.isFinite(block) ? block : null;
}

/** The sources an answer names itself — Elysium's GeckoTerminal, DexScreener, DefiLlama, its RPC. */
function namedSources(data: Json): string[] {
  const source = data.source;
  if (text(source)) return source.startsWith('https://api.hyperliquid') ? [] : [source];
  if (Array.isArray(source)) return source.filter(text);
  if (isObject(source)) return Object.keys(source);
  return [];
}

export type ReceiptInput = Readonly<{
  tool: string;
  door: Readonly<{ network: ReceiptDoor['network']; api: string; verify: string }>;
  args: Args;
  /** The answer as it will be sent, without a receipt. */
  data: unknown;
  /** The reads its trail wrote (`trail.ts`). */
  notes: readonly ReadNote[];
  now: number;
}>;

/** An answer's receipt, before it is signed. */
export function receiptOf(input: ReceiptInput): UnsignedReceipt {
  const { tool, door, now } = input;
  const plain = sent(input.data);
  const data = isObject(plain) ? plain : {};
  /* One line a question: the oldest answer to it, kept only if every answer to it was. */
  const byQuestion = new Map<string, { request: unknown; readAt: number; cached: boolean }>();
  for (const n of input.notes) {
    const key = canonicalJson(sent(n.request));
    const seen = byQuestion.get(key);
    if (!seen) byQuestion.set(key, { request: sent(n.request), readAt: n.readAt, cached: n.cached });
    else byQuestion.set(key, { request: seen.request, readAt: Math.min(seen.readAt, n.readAt), cached: seen.cached && n.cached });
  }
  const all = [...byQuestion.values()].sort((a, b) => a.readAt - b.readAt);
  const asOf = text(data.asOf) ? Date.parse(data.asOf) : NaN;
  const times = [...all.map((r) => r.readAt), ...(Number.isFinite(asOf) ? [asOf] : [])];
  const readAt = Math.min(now, ...times);
  const staleAfterSeconds = staleAfterOf(tool);
  const ageSeconds = Math.max(0, Math.round((now - readAt) / 100) / 10);
  const cached = all.some((r) => r.cached);
  const sources = [...new Set([...(all.length > 0 ? ['hyperliquid-info'] : []), ...(SOURCES[tool] ?? []), ...namedSources(data)])];
  const reads = all.slice(0, MAX_RECEIPT_READS).map((r) => ({ request: r.request, readAt: new Date(r.readAt).toISOString(), cached: r.cached }));
  return {
    format: RECEIPT_FORMAT,
    tool,
    network: door.network,
    sources,
    api: all.length > 0 ? `${door.api}/info` : null,
    reads,
    ...(all.length > MAX_RECEIPT_READS ? { readsMore: all.length - MAX_RECEIPT_READS } : {}),
    readsDigest: readsDigestOf(reads),
    readAt: new Date(readAt).toISOString(),
    venueTime: venueTimeOf(tool, data),
    block: blockOf(data),
    servedAt: new Date(now).toISOString(),
    fresh: { ageSeconds, cached, staleAfterSeconds, stale: ageSeconds > staleAfterSeconds },
    digest: digestOf(data),
    check: checkOf(tool, input.args, data, input.notes, now),
    verify: door.verify,
  };
}

/** A receipt served again from what the server kept: its age now, that it was kept, and signed again. */
export function restamp(receipt: Receipt, now: number, signer: ReceiptSigner): Receipt {
  const ageSeconds = Math.max(0, Math.round((now - Date.parse(receipt.readAt)) / 100) / 10);
  return signReceipt({ ...receipt, servedAt: new Date(now).toISOString(), fresh: { ...receipt.fresh, ageSeconds, cached: true, stale: ageSeconds > receipt.fresh.staleAfterSeconds } }, signer);
}

const clockOf = (iso: string) => iso.slice(11, 19);

/** The sentence an answer opens with when its receipt calls it stale: how old, since when, and not to act on it. */
export function staleWords(receipt: Readonly<{ readAt: string; fresh: UnsignedReceipt['fresh'] }>): string {
  return `These figures are ${Math.round(receipt.fresh.ageSeconds)} s old: Hyperliquid gave the oldest of them at ${clockOf(receipt.readAt)} UTC, and this answer is held to ${receipt.fresh.staleAfterSeconds} s. Do not act on them — ask again for a fresh reading.`;
}

/** An answer with its receipt, last. */
export const withReceipt = (data: Json, receipt: Receipt | ShortReceipt): Json => ({ ...data, receipt });

export type Receipted = Readonly<{ data: unknown; error?: boolean; meta?: Readonly<Record<string, unknown>> }>;

/**
 * A receipt made and signed, with the form the answer would carry — whole, or short with its link — before anything is
 * kept: `keep` offers it to the daily check and puts the whole one on the shelf, once the answer is to be given.
 */
export type Stamp = Readonly<{ receipt: Receipt; carried: Receipt | ShortReceipt; keep: () => Promise<void> }>;

export function stampFor(input: ReceiptInput & Readonly<{ door: ReceiptDoor }>): Stamp {
  const receipt = signReceipt(receiptOf(input), input.door.signer);
  const shelf = input.door.shelf ?? null;
  const id = shelf ? receiptIdOf(receipt) : null;
  return {
    receipt,
    carried: shelf && id ? shortOf(receipt, shelf.url(id)) : receipt,
    async keep() {
      input.door.offer?.(receipt);
      if (!shelf || !id) return;
      /* A shelf that fails is said in the log; the short form stays — its signature holds without the whole one. */
      await shelf.put(id, receipt).catch((error: unknown) => console.error(JSON.stringify({ receipts: 'shelf', failed: error instanceof Error ? error.message.slice(0, 200) : 'failed' })));
    },
  };
}

/** A signed receipt for an answer, offered to the daily check, and the form the answer carries: whole, or short with its link. */
export async function stampOf(input: ReceiptInput & Readonly<{ door: ReceiptDoor }>): Promise<Receipt | ShortReceipt> {
  const stamp = stampFor(input);
  await stamp.keep();
  return stamp.carried;
}

/**
 * Runs a read in a trail of its own and puts the receipt on its answer — a success whose answer is an object; a
 * failure, or words, carry none. `fits` sees the answer with its receipt before it is given: what it returns instead
 * (an answer too long for its door) is given in its place, and the receipt is neither kept nor offered.
 */
export async function receipted<R extends Receipted>(tool: string, door: ReceiptDoor, args: Args, now: () => number, work: () => Promise<R>, fits?: (answer: Json) => R | null): Promise<R> {
  const notes: ReadNote[] = [];
  const result = await traced(notes, work);
  if (result.error || !isObject(result.data)) return result;
  const at = now();
  let data = result.data;
  let stamp = stampFor({ tool, door, args, data, notes, now: at });
  /* Old says it is old in the answer's own words, first — not only in the receipt beside it; the digest covers them. */
  if (stamp.receipt.fresh.stale) {
    data = { stale: staleWords(stamp.receipt), ...data };
    stamp = stampFor({ tool, door, args, data, notes, now: at });
  }
  const answer = withReceipt(data, stamp.carried);
  const instead = fits ? fits(answer) : null;
  if (instead) return instead;
  await stamp.keep();
  return { ...result, data: answer };
}
