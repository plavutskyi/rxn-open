/**
 * The shadow's venue: what a run in shadow sends goes to a paper book — Practice's own
 * (`lib/practice/book.ts`, the core's paper executor), with Practice's drafts (`drafts.ts`) and rules (`rules.ts`) — and
 * never to Hyperliquid. The run is the live one (`runner.ts`): the same sends, the same answers, the same view; only the
 * executor differs. This module turns one into the other:
 *
 * - **A send becomes a draft.** An entry with its stop (`normalTpsl`) — a limit with its stop loss: post-only (`Alo`)
 *   refused as Hyperliquid refuses one that would take (`paperLimitTakes`), at the market (`Ioc`) a market order of the
 *   book. A stop alone — the position's stop loss; a reduce-only order at the market — a close; a cancel, a stop moved —
 *   by the order's line. Each order's cloid is the run's, written before it goes, as live: the book's order is known by
 *   it (`refs`), a leg by its cloid too (`legCloid`), and by an id of its own as Hyperliquid gives one (`oids`).
 * - **The book becomes Hyperliquid's word**: the position, the orders as Hyperliquid lists them (`OpenOrderLite`), the
 *   account's value; the book's trades become the run's fills — PnL and every fee, RXN's in it — and its funding, each
 *   once (`absorb`). The paper fills an order whole, never in part.
 * - **An order at the market answers when it fills**, as Hyperliquid's does: the run waits for the book's next prices
 *   (`settled`), and one the first price did not fill is gone, as an immediate-or-cancel order is.
 *
 * Nothing here signs, reads a key or sends a request: the engine's signer still checks every send before it reaches the
 * book (`shadow.ts`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { legCloid } from '../../engine/intent.ts';
import { paperLimitTakes } from '../../engine/paper-maker.ts';
import type { OpenOrderLite, PilotOrder, RunFill, RunFunding } from '../../engine/pilot.ts';
import type { PracticeBook } from '../practice/book.ts';
import { cancelDraft, closeDraft, entryDraft, exitsDraft, modifyDraft } from '../practice/drafts.ts';
import { PRACTICE_SLIPPAGE_BPS } from '../practice/rules.ts';
import type { PaperState } from '../practice/types.ts';
import type { LegAnswer, PilotSend } from './runner.ts';

/** An order of the book by the cloid the run gave it: its key for its whole life (`PracticeBook.keyOf`) and its leg — 0 the entry, 1 its stop. */
export type ShadowRef = Readonly<{ key: string; leg: number }>;

/** What the venue keeps beside the book between visits: the cloids, Hyperliquid-like ids, what each entry filled. */
export type ShadowVenueKept = Readonly<{
  refs: Readonly<Record<string, ShadowRef>>;
  oids: Readonly<Record<string, number>>;
  next: number;
  filled: Readonly<Record<string, Readonly<{ size: number; value: number }>>>;
}>;

export const EMPTY_VENUE: ShadowVenueKept = { refs: {}, oids: {}, next: 1, filled: {} };

/** What a send did on paper: its legs' answers now, or — an order at the market — the cloid whose fill it waits for. */
export type ShadowApplied = Readonly<{ legs: readonly LegAnswer[] }> | Readonly<{ wait: string }>;

const OPEN_LINES: ReadonlySet<string> = new Set(['sent', 'resting', 'partial']);
const NEVER_PLACED = 'Order was never placed, already canceled, or filled.';
const fail = (detail: string): LegAnswer => ({ kind: 'error', detail });
const side = (isBuy: boolean) => (isBuy ? 'buy' : 'sell') as 'buy' | 'sell';
const triggerOf = (o: PilotOrder): string | null => ('trigger' in o.kind ? o.kind.trigger.triggerPx : null);
const tifOf = (o: PilotOrder): 'Alo' | 'Ioc' | 'Gtc' | null => ('limit' in o.kind ? o.kind.limit.tif : null);

type Line = PaperState['lines'][number];

export class ShadowVenue {
  readonly book: PracticeBook;
  readonly coin: string;
  #refs: Map<string, ShadowRef>;
  #oids: Map<string, number>;
  #next: number;
  #filled: Map<string, { size: number; value: number }>;
  #fills: RunFill[];
  #funding: RunFunding[];
  #seen = new Set<string>();

  constructor(book: PracticeBook, input: Readonly<{ coin: string; kept?: ShadowVenueKept | null; fills?: readonly RunFill[]; funding?: readonly RunFunding[] }>) {
    this.book = book;
    this.coin = input.coin;
    const kept = input.kept ?? EMPTY_VENUE;
    this.#refs = new Map(Object.entries(kept.refs));
    this.#oids = new Map(Object.entries(kept.oids));
    this.#next = kept.next;
    this.#filled = new Map(Object.entries(kept.filled).map(([k, v]) => [k, { ...v }]));
    this.#fills = [...(input.fills ?? [])];
    this.#funding = [...(input.funding ?? [])];
  }

  kept(): ShadowVenueKept {
    return { refs: Object.fromEntries(this.#refs), oids: Object.fromEntries(this.#oids), next: this.#next, filled: Object.fromEntries(this.#filled) };
  }

  // ---------- The book as Hyperliquid's word ----------

  /** The book's order key and leg of one of its lines (`0~paper-3:1`); null — a line of another book. */
  #lineRef(line: Line): ShadowRef | null {
    const intent = line.intent_id ?? line.id;
    const at = intent.indexOf('~');
    if (at <= 0 || Number(intent.slice(0, at)) !== this.book.generation) return null;
    const paper = intent.slice(at + 1).split(':')[0]!;
    return { key: this.book.keyOf(paper), leg: line.leg };
  }

  #cloidOf(ref: ShadowRef): string | null {
    for (const [cloid, r] of this.#refs) if (r.key === ref.key && r.leg === ref.leg) return cloid;
    return null;
  }

  #oidOf(ref: ShadowRef): number {
    const id = `${ref.key}#${ref.leg}`;
    let oid = this.#oids.get(id);
    if (oid === undefined) {
      oid = this.#next;
      this.#next += 1;
      this.#oids.set(id, oid);
    }
    return oid;
  }

  /** The book's lines that stand, each with what the run knows it by. */
  #standing(): readonly Readonly<{ line: Line; ref: ShadowRef }>[] {
    return this.book
      .state()
      .lines.filter((l) => OPEN_LINES.has(l.state))
      .flatMap((line) => {
        const ref = this.#lineRef(line);
        return ref ? [{ line, ref }] : [];
      });
  }

  /** The book's new trades as the run's fills and funding, each once; what each entry filled. */
  absorb(): void {
    const g = this.book.generation;
    for (const t of this.book.state().trades) {
      const key = `${g}:${t.id}`;
      if (this.#seen.has(key)) continue;
      this.#seen.add(key);
      if (t.cause === 'rejected') continue;
      if (t.cause === 'funding') {
        this.#funding.push({ time: t.t, usdc: Number(t.realised), key });
        continue;
      }
      this.#fills.push({ time: t.t, closedPnl: Number(t.realised), fee: Number(t.fee), builderFee: 0, key });
      if (!t.order || t.size === null || t.price === null) continue;
      const [paper, leg] = t.order.split(':');
      if (leg !== undefined && leg !== '0') continue;
      const order = this.book.keyOf(paper!);
      const was = this.#filled.get(order) ?? { size: 0, value: 0 };
      this.#filled.set(order, { size: was.size + Number(t.size), value: was.value + Number(t.size) * Number(t.price) });
    }
  }

  fills(): readonly RunFill[] {
    this.absorb();
    return this.#fills;
  }

  funding(): readonly RunFunding[] {
    this.absorb();
    return this.#funding;
  }

  /** What the book holds, signed. */
  position(): number {
    return Number(this.book.state().position?.size ?? 0);
  }

  /** What the paper account is worth now. */
  equity(): number {
    return Number(this.book.state().account.equity);
  }

  /** The book's orders as Hyperliquid lists them. */
  orders(): readonly OpenOrderLite[] {
    return this.#standing().map(({ line, ref }) => ({
      coin: this.coin,
      oid: this.#oidOf(ref),
      cloid: this.#cloidOf(ref),
      side: line.side,
      size: Number(line.remaining),
      filled: Math.max(0, Number(line.size) - Number(line.remaining)),
      reduceOnly: line.reduce_only,
      trigger: line.role !== 'limit',
      triggerPx: line.trigger === null ? null : Number(line.trigger),
      tpsl: line.role === 'stop_loss' ? 'sl' : line.role === 'take_profit' ? 'tp' : null,
    }));
  }

  /**
   * An order asked for by its cloid, as Hyperliquid answers: standing — open; gone — filled whole, or cancelled; one the
   * book turned away at its price, or never had — null (not placed).
   */
  orderByCloid(cloid: string): Readonly<{ status: string; originalSize: number; size: number }> | null {
    this.absorb();
    const ref = this.#refs.get(cloid.toLowerCase());
    if (!ref) return null;
    const standing = this.#standing().find((s) => s.ref.key === ref.key && s.ref.leg === ref.leg);
    if (standing) return { status: 'open', originalSize: Number(standing.line.size), size: Number(standing.line.remaining) };
    const filled = this.#filled.get(ref.key);
    if (filled && filled.size > 0) return { status: 'filled', originalSize: filled.size, size: 0 };
    return ref.leg === 0 && this.#cancelled.has(ref.key) ? { status: 'canceled', originalSize: 0, size: 0 } : null;
  }

  /** Orders the run itself took off: asked for, they read as cancelled, never as not placed. */
  #cancelled = new Set<string>();

  // ---------- A send on paper ----------

  #placed(cloids: readonly string[], legs: readonly number[]): string | null {
    const paper = this.book.placed;
    if (!paper) return null;
    const key = this.book.keyOf(paper);
    cloids.forEach((c, i) => this.#refs.set(c.toLowerCase(), { key, leg: legs[i]! }));
    return key;
  }

  /** The standing line a cloid or an id names. */
  #lineOf(target: string | number): Readonly<{ line: Line; ref: ShadowRef }> | null {
    if (typeof target === 'number') return this.#standing().find((s) => this.#oids.get(`${s.ref.key}#${s.ref.leg}`) === target) ?? null;
    const ref = this.#refs.get(target.toLowerCase());
    return ref ? (this.#standing().find((s) => s.ref.key === ref.key && s.ref.leg === ref.leg) ?? null) : null;
  }

  /** A line taken off: an entry with its stop leg (its whole order), a stop alone by its own line. */
  #cancel(target: string | number): LegAnswer {
    const found = this.#lineOf(target);
    if (!found) return fail(NEVER_PLACED);
    const id = found.ref.leg === 0 ? (found.line.intent_id ?? found.line.id) : found.line.id;
    const answer = this.book.take(cancelDraft(this.coin, id));
    if (!answer.ok) return fail(answer.reason);
    if (found.ref.leg === 0) this.#cancelled.add(found.ref.key);
    return { kind: 'success' };
  }

  /**
   * A send of the run, on paper. An order at the market fills at the paper's next price and Practice's own slippage past it
   * (`PRACTICE_SLIPPAGE_BPS`) — an estimate: the live book's depth is not read into it.
   */
  apply(send: PilotSend): ShadowApplied {
    if (send.kind === 'cancel') return { legs: send.cloids.map((c) => this.#cancel(c)) };
    if (send.kind === 'cancelOid') return { legs: send.oids.map((o) => this.#cancel(o)) };
    if (send.kind === 'modify') {
      const found = this.#lineOf(send.target);
      const trigger = triggerOf(send.order);
      if (!found || trigger === null) return { legs: [fail(NEVER_PLACED)] };
      const answer = this.book.take(modifyDraft(this.coin, found.line.id, { trigger }));
      return { legs: [answer.ok ? { kind: 'success' } : fail(answer.reason)] };
    }
    const orders = send.place.orders;
    const first = orders[0]!;
    const cloids = orders.map((_, leg) => legCloid(send.op, leg));
    /* An entry with its stop: a limit with its stop loss, post-only or at the market. */
    if (send.place.grouping === 'normalTpsl') {
      const stop = orders[1] ? triggerOf(orders[1]) : null;
      const tif = tifOf(first);
      if (stop === null || tif === null || first.reduceOnly) return { legs: [fail('not_offered')] };
      if (tif === 'Ioc') {
        const draft = entryDraft(this.coin, { kind: 'market', side: side(first.isBuy), size: first.size, limit: first.price, sl: stop }, 'mark');
        const answer = draft ? this.book.takeMarket(draft, PRACTICE_SLIPPAGE_BPS) : ({ ok: false, reason: 'not_offered' } as const);
        if (!answer.ok) return { legs: [fail(answer.reason)] };
        this.#placed(cloids, [0, 1]);
        return { wait: cloids[0]! };
      }
      /* Post-only: one that would take is refused, nothing placed — as Hyperliquid refuses it. */
      const last = this.book.last ? Number(this.book.last.price) : null;
      if (tif === 'Alo' && paperLimitTakes(side(first.isBuy), Number(first.price), last, this.book.rulesNow.limit_fill)) return { legs: [fail('Post only order would have immediately matched')] };
      const draft = entryDraft(this.coin, { kind: 'limit', side: side(first.isBuy), size: first.size, price: first.price, sl: stop }, 'mark');
      const answer = draft ? this.book.take(draft) : ({ ok: false, reason: 'not_offered' } as const);
      if (!answer.ok) return { legs: [fail(answer.reason)] };
      this.#placed(cloids, [0, 1]);
      return { legs: [{ kind: 'resting' }, { kind: 'resting' }] };
    }
    if (orders.length !== 1) return { legs: [fail('not_offered')] };
    const trigger = triggerOf(first);
    /* A stop alone: the position's stop loss — on a book that holds nothing, refused, as a stop with nothing to stop. */
    if (trigger !== null && first.reduceOnly) {
      const draft = exitsDraft(this.coin, side(first.isBuy), null, trigger, 'mark');
      const answer = draft ? this.book.take(draft) : ({ ok: false, reason: 'not_offered' } as const);
      if (!answer.ok) return { legs: [fail(answer.reason)] };
      this.#placed([cloids[0]!], [1]);
      return { legs: [{ kind: 'resting' }] };
    }
    /* A reduce-only order at the market: a close of that much. */
    if (first.reduceOnly && tifOf(first) === 'Ioc') {
      const draft = closeDraft(this.coin, side(first.isBuy), first.size);
      const answer = draft ? this.book.take(draft) : ({ ok: false, reason: 'not_offered' } as const);
      return { legs: [answer.ok ? { kind: 'success' } : fail(answer.reason)] };
    }
    return { legs: [fail('not_offered')] };
  }

  /**
   * An order at the market answered once the book's prices decided it: filled — its size and average price; gone unfilled
   * — as an immediate-or-cancel order Hyperliquid could not match; null — still on its way.
   */
  settled(cloid: string): readonly LegAnswer[] | null {
    this.absorb();
    const ref = this.#refs.get(cloid.toLowerCase());
    if (!ref) return [fail(NEVER_PLACED)];
    const filled = this.#filled.get(ref.key);
    if (filled && filled.size > 0) return [{ kind: 'filled', size: filled.size, averagePrice: filled.value / filled.size }];
    if (this.#standing().some((s) => s.ref.key === ref.key && s.ref.leg === 0)) return null;
    return [fail('Order could not immediately match against any resting orders.')];
  }

  /** An order at the market that waited too long: taken off, as an immediate-or-cancel order is. */
  letGo(cloid: string): void {
    if (this.#lineOf(cloid)) this.#cancel(cloid);
  }
}
