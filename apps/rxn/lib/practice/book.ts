import { PAPER_PRICE_FRESH_MS, PaperExecutor } from '@ryntra/core/chart/replay';
import { paperBarMaker, paperLimitTakes, type PaperResting } from '../../engine/paper-maker.ts';
import { CHART_CONTRACT, type ChartIntentDraft, type Instrument, type OrderLine } from '../chart/contract.ts';
import { cancelDraft, entryDraft, exitsDraft, type Side, type TriggerKind } from './drafts.ts';
import { pnlPercent } from '../pnl.ts';
import { plain, PRACTICE_SLIPPAGE_BPS, type MarginMode } from './rules.ts';
import type { ChartPaperExecutor, PaperAnswer, PaperRefusal, PaperRules, PaperState, PaperTick } from './types.ts';
import { holdOf, keptMargin, savedHold } from './hold.ts';

export { holdOf, keptMargin, savedHold };

/**
 * One market's practice book: the core's paper executor behind the chart's `practice` prop and the practice ticket, and
 * what the product adds around it — the product's own check of the whole practice account before a draft opens anything,
 * a market order that cancels what did not fill on its first price (Hyperliquid's immediate-or-cancel), the book kept
 * between visits and rebuilt on the account's newest balance.
 *
 * Live, the book is fed by the product (`push`), never by a chart: a chart in practice feeds its executor from the
 * chart's own bars, and the account must go on filling while the chart shows another market, the tick line, a replay
 * or nothing at all. On a replay the chart feeds the book (`feed`) from the replay's own source.
 *
 * Nothing here moves money or leaves the page: the executor takes drafts stamped `practice: true` and answers them.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export type BookMode = 'live' | 'replay';

/**
 * What the book knows of each order it placed: what kind the person chose, at what leverage, what margin it holds — and,
 * for a post-only limit placed at a rate of its own (`takePostOnly`), the maker rate its fill pays (a fraction), else the
 * book's.
 */
export type OrderMeta = Readonly<{ kind: 'market' | 'limit' | 'stop' | 'stop_limit' | 'bracket' | 'exits' | 'close' | 'other'; leverage: string; hold: number; maker?: string }>;

/** An order kept between visits. */
export type SavedOrder =
  | Readonly<{
      type: 'entry';
      kind: 'limit' | 'stop' | 'stop_limit';
      side: Side;
      size: string;
      price: string | null;
      trigger: string | null;
      triggerKind: TriggerKind;
      tp: string | null;
      sl: string | null;
      leverage: string;
      /** The order's id in the book it was kept from: a draft aimed at it there finds it in the next book. */
      ref?: string;
      /** The order's key for its whole life (`PracticeBook.keyOf`): the same order in the next book, and after a reload. */
      key?: string;
      /** A post-only limit's own maker rate (`OrderMeta.maker`): placed again post-only, it pays the same. */
      maker?: string;
    }>
  | Readonly<{ type: 'exits'; side: Side; tp: string | null; sl: string | null; triggerKind: TriggerKind; ref?: string; key?: string }>;

/** A market's practice book kept between visits: its position, its orders, and the newest price it had. */
export type BookSnapshot = Readonly<{
  v: 1;
  coin: string;
  /** ms on the market's clock of the newest price. */
  at: number;
  last: string;
  /** The mark beside the newest price, while it was fresh: a position is judged by it, as Hyperliquid judges it. */
  mark?: string;
  /** The account's margin mode on this market: the position is isolated or cross as it was. */
  margin: MarginMode;
  position: Readonly<{ size: string; entry: string; margin: string }> | null;
  orders: readonly SavedOrder[];
}>;

/**
 * A post-only order the paper would have filled as a taker (`takePostOnly`): refused, as Hyperliquid refuses a post-only
 * order that would take. Nothing was placed.
 */
export type PostOnlyRefusal = Readonly<{ ok: false; reason: 'post_only' }>;

/** What the book tells the page beyond its state. */
/** A market order its first price did not fill; orders a new balance could not keep while it kept the position. */
export type BookNote = Readonly<{ kind: 'unfilled'; coin: string }> | Readonly<{ kind: 'dropped'; coin: string; count: number }>;

export type BookOptions = Readonly<{
  instrument: Instrument;
  rules: PaperRules;
  mode: BookMode;
  session?: string;
  /** The product's own check before a draft reaches the paper account: a refusal, or null. */
  precheck?: (draft: ChartIntentDraft, book: PracticeBook) => PaperRefusal | null;
  onNote?: (note: BookNote) => void;
  /** A draft turned away — by the product's check or the paper account — from the ticket or the chart alike. */
  onRefused?: (reason: PaperRefusal) => void;
  /** The person moved an order of theirs (`paper-3`, never a TP or SL leg): its receipt is told. */
  onMoved?: (order: string) => void;
  /**
   * The key an order is born with: the book's generation and its paper order (`paper-3`) — the page's own (`engine.ts`
   * `orderKey`). The order keeps it while the book is made again (`keyOf`). Default — `<generation>~paper-3`.
   */
  key?: (generation: number, order: string) => string;
  /**
   * The book's first generation (0 by default): a market's book made anew in the same page goes on from where the last one
   * stopped, so no key or trade of the page is ever named twice.
   */
  generation?: number;
  /** Makes the executor: the core's, or a test's. */
  make?: (options: ConstructorParameters<typeof PaperExecutor>[0]) => PaperExecutor;
  /**
   * The price every trigger goes by, whatever the draft or the order kept says — asked each time an order is placed or
   * the book is made again; null — the draft's own. On a device in the Practice league, the last trade price (`engine.ts`).
   */
  triggerKind?: () => TriggerKind | null;
}>;

const ROUND = 1e8;
const money = (value: number) => Math.round(value * ROUND) / ROUND;
const flatBar = (price: string) => ({ o: price, h: price, l: price, c: price });
const abs = (size: string) => size.replace(/^-/, '');
const groupOf = (line: OrderLine) => line.intent_id ?? line.id.split(':')[0]!;
/** A line's id as the page sees it: its book's generation before it, so a draft aimed at a line of an older book is known. */
const GEN = '~';

export class PracticeBook implements ChartPaperExecutor {
  readonly contract = CHART_CONTRACT;
  readonly instrument: Instrument;
  readonly mode: BookMode;
  /** Changes each time the executor is made again: a trade's id is unique within one generation. */
  generation = 0;
  #inner: PaperExecutor;
  /** The rules as the product sets them; a market order on its way fills at its own slippage (`#slippage`). */
  #rules: PaperRules;
  #slippage: number | null = null;
  #make: NonNullable<BookOptions['make']>;
  #precheck: BookOptions['precheck'];
  #onNote: BookOptions['onNote'];
  #onRefused: BookOptions['onRefused'];
  #onMoved: BookOptions['onMoved'];
  #triggerKind: BookOptions['triggerKind'];
  /** The newest mark fed, and its moment. */
  #mark: { at: number; value: string } | null = null;
  /**
   * A cross position placed again on a balance smaller than its margin holds less margin than it opened with (its
   * liquidation is the balance's): what it opened with is still its margin — for what it holds, its leverage, a snapshot.
   */
  #cut: { key: string; margin: number } | null = null;
  #meta = new Map<string, OrderMeta>();
  /** Market orders not filled yet, and the moment from which they may fill. */
  #market = new Map<string, number>();
  /** Closes at the market not filled yet (a close is no line): the moments from which they fill. */
  #closes: number[] = [];
  /** The trade the book made placing its position again: not the person's. */
  #hidden = new Set<string>();
  #last: { at: number; price: string } | null = null;
  #listeners = new Set<(state: PaperState) => void>();
  #unhook: () => void = () => {};
  #view: { from: PaperState; to: PaperState } | null = null;
  #linesView: { from: PaperState['lines']; generation: number; to: PaperState['lines'] } | null = null;
  #placed: string | null = null;
  /** Ids of lines of earlier books, as the page saw them, and their ids now: a drag that spans a rebuild finds its order. */
  #renamed = new Map<string, string>();
  #born: NonNullable<BookOptions['key']>;
  /** The keys of the orders this book placed again (`rebase`), by their paper order here: each is known by the key it was born with. */
  #keys = new Map<string, string>();
  /** A draft or a price is being taken: the book is not made again in the middle of it. */
  #busy = 0;
  #disposed = false;

  constructor(options: BookOptions) {
    this.instrument = options.instrument;
    this.mode = options.mode;
    this.#rules = options.rules;
    this.#make = options.make ?? ((o) => new PaperExecutor(o));
    this.#precheck = options.precheck;
    this.#onNote = options.onNote;
    this.#onRefused = options.onRefused;
    this.#onMoved = options.onMoved;
    this.#triggerKind = options.triggerKind;
    this.#born = options.key ?? ((generation, order) => `${generation}${GEN}${order}`);
    this.generation = Math.max(0, Math.floor(options.generation ?? 0));
    this.#inner = this.#make({ instrument: options.instrument, rules: options.rules, session: options.session });
    this.#hook();
  }

  get flat(): boolean {
    return this.#inner.flat;
  }

  get rulesNow(): PaperRules {
    return this.#rules;
  }

  /**
   * A market order or a close is on its way: neither is kept by `snapshot`, so the book is not made again until each has
   * filled or gone.
   */
  get pending(): boolean {
    return this.#market.size > 0 || this.#closes.length > 0;
  }

  /** What a cross position placed again on less still holds beyond what the paper account holds for it. */
  get marginCut(): number {
    const p = this.#inner.state().position;
    return this.#cut && p && `${p.size}|${p.entry}` === this.#cut.key ? this.#cut.margin : 0;
  }

  /** A draft or a price is being taken now. */
  get busy(): boolean {
    return this.#busy > 0;
  }

  /** The newest price the book was fed and its moment on the market's clock; null before the first. */
  get last(): Readonly<{ at: number; price: string }> | null {
    return this.#last;
  }

  /** The paper order the last draft taken placed (`paper-3`), as its trades name it; null when it placed none. */
  get placed(): string | null {
    return this.#placed;
  }

  /**
   * An order's key for its whole life, by its paper order in this book (`paper-3`; a leg `paper-3:1` — its order's): the
   * key it was born with (`BookOptions.key`), however often the book was made again since — and after a reload, from what
   * was kept. Its receipt and the algorithm that placed it know it by this key alone.
   */
  keyOf(order: string): string {
    const paper = order.split(':')[0]!;
    return this.#keys.get(paper) ?? this.#born(this.generation, paper);
  }

  /** What the person chose for the order behind a line (`paper-3`, `paper-3:1`). */
  kindOf(line: string | null): OrderMeta['kind'] | null {
    return this.metaOf(line)?.kind ?? null;
  }

  metaOf(line: string | null): OrderMeta | null {
    if (!line) return null;
    return this.#meta.get(line.split(':')[0]!) ?? null;
  }

  state(): PaperState {
    const from = this.#inner.state();
    if (this.#view?.from === from) return this.#view.to;
    if (this.#linesView?.from !== from.lines || this.#linesView.generation !== this.generation) {
      const g = this.generation;
      this.#linesView = { from: from.lines, generation: g, to: from.lines.map((l) => ({ ...l, id: `${g}${GEN}${l.id}`, intent_id: l.intent_id === null ? null : `${g}${GEN}${l.intent_id}` })) };
    }
    const trades = this.#hidden.size ? from.trades.filter((t) => !this.#hidden.has(t.id)) : from.trades;
    const cut = this.marginCut;
    const p = from.position;
    const held =
      p && cut > 0 && p.leverage ? { ...p, leverage: Math.round(((Math.abs(Number(p.size)) * Number(p.entry)) / ((Math.abs(Number(p.size)) * Number(p.entry)) / p.leverage + cut)) * 100) / 100 } : p;
    // The entry line's P/L is the account's own: unrealised at the mark, before fees (`pnl.ts`) — the row's and the
    // head's figure, never the executor's count after a fee in and out, which would be a third.
    const unrealised = Number(from.account.unrealised);
    const percent = held ? pnlPercent(Number(held.size), Number(held.entry), unrealised, held.leverage) : null;
    const position = held && Number.isFinite(unrealised) ? { ...held, pnl: { ...held.pnl, quote: from.account.unrealised, percent: plain(percent ?? 0, 2), after_fees: false } } : held;
    const to = { ...from, lines: this.#linesView.to, trades, position };
    this.#view = { from, to };
    return to;
  }

  /** A draft's target in this book's own ids: one of this book, one of an earlier book renamed, or none. */
  #local(draft: ChartIntentDraft): ChartIntentDraft | null {
    const target = draft.params.target;
    if (typeof target !== 'string' || !target.includes(GEN)) return draft;
    const [g, id] = [target.slice(0, target.indexOf(GEN)), target.slice(target.indexOf(GEN) + 1)];
    if (Number(g) === this.generation) return { ...draft, params: { ...draft.params, target: id } };
    const [intent, leg] = id.split(':');
    const now = this.#renamed.get(`${g}${GEN}${intent}`);
    return now ? { ...draft, params: { ...draft.params, target: leg === undefined ? now : `${now}:${leg}` } } : null;
  }

  subscribe(listener: (state: PaperState) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** New rules for what comes next. Stops, take profits, stop losses and closes fill at the rules' own slippage. */
  rules(rules: PaperRules): void {
    this.#rules = { ...rules, slippage_bps: rules.slippage_bps };
    this.#apply();
  }

  #apply(): void {
    this.#inner.rules(this.#applied());
  }

  /** The rules the paper account trades by now: the product's, with a market order's own slippage while it is on its way. */
  #applied(): PaperRules {
    return this.#slippage === null ? this.#rules : { ...this.#rules, slippage_bps: this.#slippage };
  }

  reset(): void {
    this.#meta.clear();
    this.#keys.clear();
    this.#market.clear();
    this.#closes = [];
    this.#slippage = null;
    this.#apply();
    this.#inner.reset();
  }

  /** Another stream of prices (a replay's date): its price is not this one's. */
  session(key: string): boolean {
    const was = this.#inner.state().session;
    const ok = this.#inner.session(key);
    if (ok && key !== was) this.#last = null;
    return ok;
  }

  settle(): void {
    this.#market.clear();
    this.#closes = [];
    this.#inner.settle();
  }

  /** A draft from the chart or the ticket: the product's check, then the paper account's. */
  take(draft: ChartIntentDraft): PaperAnswer {
    return this.#take(draft, null);
  }

  /**
   * A market order from the ticket: a marketable limit that is cancelled if its first price does not fill it, filling at
   * the slippage its size has in the book — that order alone.
   */
  takeMarket(draft: ChartIntentDraft, slippageBps: number = PRACTICE_SLIPPAGE_BPS): PaperAnswer {
    this.#busy += 1;
    try {
      const before = this.#slippage;
      this.#slippage = Math.max(this.#slippage ?? 0, slippageBps);
      this.#apply();
      const answer = this.#take(draft, 'market');
      if (!answer.ok) {
        this.#slippage = this.#market.size ? before : null;
        this.#apply();
      }
      return answer;
    } finally {
      this.#busy -= 1;
    }
  }

  /**
   * A post-only limit of practice's algorithms (the chase's): it never takes, as on Hyperliquid. The paper fills
   * a limit its last price already went past when the order arrives at the market, as a taker (`engine/paper-maker.ts`).
   * So a post-only order is judged once, where it would rest: the last price already past it — refused, nothing placed;
   * else it rests there at once, with no latency of the paper's, and only a price that comes to it from its resting side
   * can fill it — at its own price, as a maker. (A round trip on the paper's last price would judge it by trades that
   * jump past a fresh best bid in that moment: a refusal each time, where a resting bid on Hyperliquid fills.)
   *
   * `maker` — the order's own maker rate, a fraction, where it is not the book's: the desk's post-only limit pays
   * Hyperliquid's maker alone. Kept with the order through every book made again (`snapshot`, `rebase`).
   */
  takePostOnly(draft: ChartIntentDraft, maker?: string): PaperAnswer | PostOnlyRefusal {
    const side = draft.params.side;
    const price = Number(draft.params.price);
    if (draft.action !== 'perp_order' || draft.purpose !== 'entry' || draft.kind !== 'limit' || (side !== 'buy' && side !== 'sell') || !(price > 0)) return { ok: false, reason: 'not_offered' };
    if (paperLimitTakes(side, price, this.#last ? Number(this.#last.price) : null, this.#rules.limit_fill)) return { ok: false, reason: 'post_only' };
    this.#inner.rules({ ...this.#applied(), latency_ms: 0 });
    try {
      return this.#take(draft, null, maker);
    } finally {
      this.#apply();
    }
  }

  /** The trigger an order goes by: the book's own where it has one (`triggerKind`), else `kind`. */
  #trigger(kind: TriggerKind): TriggerKind {
    return this.#triggerKind?.() ?? kind;
  }

  #take(given: ChartIntentDraft, as: 'market' | null, maker?: string): PaperAnswer {
    if (this.#disposed) return { ok: false, reason: 'no_price' };
    const local = this.#local(given);
    const own = local?.trigger_kind ? this.#triggerKind?.() : null;
    const draft = local && own ? { ...local, trigger_kind: own } : local;
    if (!draft) {
      this.#onRefused?.('no_order');
      return { ok: false, reason: 'no_order' };
    }
    this.#busy += 1;
    try {
      const answer = this.#takeNow(draft, as, maker);
      if (!answer.ok) this.#onRefused?.(answer.reason);
      return answer;
    } finally {
      this.#busy -= 1;
    }
  }

  #takeNow(draft: ChartIntentDraft, as: 'market' | null, maker?: string): PaperAnswer {
    const refused = this.#precheck?.(draft, this);
    if (refused) return { ok: false, reason: refused };
    const before = this.#inner.state();
    const ids = new Set(before.lines.map(groupOf));
    const answer = this.#inner.take(draft);
    if (!answer.ok) return answer;
    const after = this.#inner.state();
    const hold = money(Number(after.account.margin) - Number(before.account.margin));
    const added = [...new Set(after.lines.map(groupOf))].filter((id) => !ids.has(id));
    const kind: OrderMeta['kind'] =
      as === 'market'
        ? 'market'
        : draft.purpose === 'position_tpsl'
          ? 'exits'
          : draft.purpose === 'close'
            ? 'close'
            : draft.kind === 'limit' || draft.kind === 'stop' || draft.kind === 'stop_limit' || draft.kind === 'bracket'
              ? draft.kind
              : 'other';
    for (const id of added) this.#meta.set(id, { kind, leverage: this.#rules.leverage, hold, ...(maker !== undefined ? { maker } : {}) });
    this.#placed = added[0] ?? null;
    if (draft.action === 'perp_modify' && typeof draft.params.target === 'string') {
      const id = draft.params.target.split(':')[0]!;
      const meta = this.#meta.get(id);
      if (meta) this.#meta.set(id, { ...meta, hold: money(meta.hold + hold) });
      if (draft.params.target === id) this.#onMoved?.(id);
    }
    const from = (before.account.at ?? 0) + this.#rules.latency_ms;
    if (as === 'market') for (const id of added) this.#market.set(id, from);
    if (draft.action === 'perp_order' && draft.purpose === 'close') this.#closes.push(from);
    return answer;
  }

  /** The chart's bars: taken on a replay, where the chart feeds its replay's book; live, the product feeds the book. */
  feed(tick: PaperTick): void {
    if (this.mode === 'replay') this.push(tick);
  }

  /** The product's prices: a bar of last prices and the mark and the middle while they are fresh. */
  push(tick: PaperTick): void {
    if (this.#disposed) return;
    this.#busy += 1;
    try {
      this.#pushNow(tick);
    } finally {
      this.#busy -= 1;
    }
  }

  #pushNow(tick: PaperTick): void {
    const prev = this.#inner.state().account.at;
    if (prev !== null && tick.at < prev) return;
    // The core charges one maker rate on a bar: the rate of the limits this one can reach, for this bar alone.
    const maker = tick.bar ? this.#barMaker(tick.bar) : null;
    if (maker !== null) this.#inner.rules({ ...this.#applied(), fee_maker: maker });
    try {
      this.#inner.feed(tick);
    } finally {
      if (maker !== null) this.#apply();
    }
    if (tick.bar) this.#last = { at: tick.at, price: tick.bar.c };
    else if (this.#last) this.#last = { at: tick.at, price: this.#last.price };
    const mark = tick.prices?.mark;
    if (mark) this.#mark = { at: tick.at, value: mark };
    // A new mark between trades brings no price to fill on: what waits for one goes on waiting.
    if (!tick.bar) return;
    // The bar just fed began after these could fill: a close has filled (or found nothing to close).
    if (this.#closes.length && prev !== null) this.#closes = this.#closes.filter((from) => prev < from);
    if (!this.#market.size) return;
    const lines = this.#inner.state().lines;
    for (const [id, from] of [...this.#market]) {
      if (!lines.some((l) => groupOf(l) === id && l.leg === 0)) {
        this.#market.delete(id);
        continue;
      }
      // What the bar that began after it could fill did not fill, it never will — cancelled, as an IOC is.
      if (prev !== null && prev >= from) {
        this.#market.delete(id);
        this.#inner.take(cancelDraft(this.instrument.id, id));
        this.#onNote?.({ kind: 'unfilled', coin: this.instrument.id });
      }
    }
    if (!this.#market.size && this.#slippage !== null) {
      this.#slippage = null;
      this.#apply();
    }
  }

  /**
   * The maker rate the bar about to be fed charges, where it is not the book's: while a limit rests at a rate of
   * its own (`OrderMeta.maker`), the rate of the limits the bar can reach (`paperBarMaker`) — a stop-limit among them, which
   * may wake and rest within the bar; not one still on its way (`sent`), which this bar cannot fill. Null — the book's rate.
   */
  #barMaker(bar: NonNullable<PaperTick['bar']>): string | null {
    const book = Number(this.#applied().fee_maker);
    const resting: PaperResting[] = [];
    let own = false;
    for (const line of this.#inner.state().lines) {
      if (line.state === 'sent') continue;
      const meta = this.#meta.get(groupOf(line));
      const limit = line.role === 'limit' || meta?.kind === 'stop_limit' || (line.role === 'stop' && line.trigger !== null && line.price !== line.trigger);
      if (!limit) continue;
      if (meta?.maker !== undefined) own = true;
      resting.push({ side: line.side, price: Number(line.price), maker: Number(meta?.maker ?? book) });
    }
    if (!own) return null;
    const rate = paperBarMaker(resting, { from: this.#last ? Number(this.#last.price) : null, low: Number(bar.l), high: Number(bar.h) }, book);
    return rate === book ? null : plain(rate);
  }

  /** The book as it can be made again: its position, its orders, its newest price; null when it holds nothing. */
  snapshot(): BookSnapshot | null {
    const st = this.#inner.state();
    if (st.flat || !this.#last) return null;
    const groups = new Map<string, OrderLine[]>();
    for (const line of st.lines) {
      const id = groupOf(line);
      groups.set(id, [...(groups.get(id) ?? []), line]);
    }
    const orders: SavedOrder[] = [];
    let held = 0;
    for (const [id, lines] of groups) {
      const meta = this.#meta.get(id);
      const entry = lines.find((l) => l.leg === 0);
      // A market order not filled yet is gone with the page, as an immediate-or-cancel order is; its filled one's TP and
      // SL guard the position and stay.
      if (meta?.kind === 'market' && entry) continue;
      const tp = lines.find((l) => l.role === 'take_profit')?.trigger ?? null;
      const sl = lines.find((l) => l.role === 'stop_loss')?.trigger ?? null;
      const triggerKind: TriggerKind = lines.find((l) => l.trigger_kind === 'mark') ? 'mark' : 'last';
      if (!entry) {
        const leg = lines[0]!;
        orders.push({ type: 'exits', side: leg.side, tp, sl, triggerKind, ref: id, key: this.keyOf(id) });
        continue;
      }
      const stopLimit = meta?.kind === 'stop_limit' || (entry.role === 'stop' && entry.trigger !== null && entry.price !== entry.trigger);
      const kind = entry.role === 'limit' ? 'limit' : stopLimit ? 'stop_limit' : 'stop';
      held += meta?.hold ?? 0;
      orders.push({
        type: 'entry',
        kind,
        side: entry.side,
        size: entry.size,
        price: kind === 'stop' ? null : entry.price,
        trigger: entry.trigger,
        triggerKind,
        tp,
        sl,
        leverage: meta?.leverage ?? this.#rules.leverage,
        ref: id,
        key: this.keyOf(id),
        ...(kind === 'limit' && !tp && !sl && meta?.maker !== undefined ? { maker: meta.maker } : {}),
      });
    }
    const position = st.position ? { size: st.position.size, entry: st.position.entry, margin: plain(Math.max(0, money(Number(st.account.margin) - held + this.marginCut)), 8) } : null;
    const mark = this.#freshMark();
    return { v: 1, coin: this.instrument.id, at: this.#last.at, last: this.#last.price, ...(mark ? { mark } : {}), margin: this.#rules.margin, position, orders };
  }

  /** The newest mark while it still says where the mark is at the newest price (the core's ten seconds). */
  #freshMark(): string | null {
    return this.#mark && this.#last && this.#last.at - this.#mark.at <= PAPER_PRICE_FRESH_MS ? this.#mark.value : null;
  }

  /**
   * The book made again on a new balance: flat, a fresh account at it; holding something, its position placed again at
   * its own entry, in its own margin mode, with no fee and no wait — at its own margin, or, cross, at what the new balance
   * can hold with the orders (a cross position's liquidation is the balance's, not its margin's) — then its orders at their
   * own prices while the price still stands at the entry, then the newest price. Only the fill that placed the position
   * again is not the person's: whatever the newest price does on the new balance (a liquidation the smaller balance
   * brings) is a trade of the account. An order the balance cannot keep beside the position goes, and the page hears it.
   * Every order placed again keeps the key it was born with (`keyOf`): it is the same order, under a new paper order.
   *
   * A position that cannot be placed again whole is not swapped in: the book stays as it was, and the answer is false.
   */
  rebase(start: number, snapshot: BookSnapshot | null = this.snapshot()): boolean {
    // A market order or a close on its way is in no snapshot, and a draft or a price being taken is half done: wait.
    if (this.pending || this.busy) return false;
    const margin = snapshot?.margin ?? this.#rules.margin;
    const rules: PaperRules = { ...this.#rules, start: plain(Math.max(0.01, start), 8), margin };
    let quiet: PaperRules = { ...rules, fee_taker: '0', fee_maker: '0', slippage_bps: 0, latency_ms: 0, funding_per_hour: null, limit_fill: 'touch' };
    const inner = this.#make({ instrument: this.instrument, rules: quiet, session: this.#inner.state().session });
    const meta = new Map<string, OrderMeta>();
    const renamed = new Map<string, string>();
    const keys = new Map<string, string>();
    const last = snapshot ? { at: snapshot.at, price: snapshot.last } : this.#last;
    const at = last?.at ?? 0;
    const coin = this.instrument.id;
    const placed = (draft: ChartIntentDraft | null, leverage: string, kind: OrderMeta['kind'], ref?: string, key?: string, maker?: string) => {
      if (!draft) return false;
      inner.rules({ ...quiet, leverage, max_leverage: plain(Math.max(Number(quiet.max_leverage), Math.ceil(Number(leverage)))) });
      const before = inner.state();
      const ids = new Set(before.lines.map(groupOf));
      if (!inner.take(draft).ok) return false;
      const after = inner.state();
      const hold = money(Number(after.account.margin) - Number(before.account.margin));
      for (const id of new Set(after.lines.map(groupOf)))
        if (!ids.has(id)) {
          meta.set(id, { kind, leverage, hold, ...(maker !== undefined ? { maker } : {}) });
          if (ref) renamed.set(`${this.generation}${GEN}${ref}`, id);
          // The same order in the new book: known by the key it was born with, not by its new paper order.
          if (key) keys.set(id, key);
        }
      return true;
    };
    let hidden = new Set<string>();
    let cut: { key: string; margin: number } | null = null;
    const orders = snapshot?.orders ?? [];
    const fee = Number(rules.fee_taker);
    const holds = orders.reduce((sum, o) => sum + savedHold(o, fee), 0);
    if (snapshot?.position && last) {
      const p = snapshot.position;
      const size = abs(p.size);
      const value = Number(size) * Number(p.entry);
      // Cross: no more than the balance holds beside the orders; isolated: its own margin, which the balance must hold.
      const room = Number(rules.start) - holds - 1e-6;
      const held = margin === 'cross' ? Math.min(Number(p.margin), room) : Number(p.margin);
      if (!(held > 0) || held > Number(rules.start)) return false;
      cut = margin === 'cross' && held < Number(p.margin) ? { key: `${p.size}|${p.entry}`, margin: money(Number(p.margin) - held) } : null;
      // The leverage that puts that margin behind the position, rounded up so it never asks for a cent more.
      const leverage = plain(Math.ceil((value / held) * 1e10) / 1e10, 10);
      const side: Side = p.size.startsWith('-') ? 'sell' : 'buy';
      // A limit at the entry itself, touched by a price that stands there: it fills there, holding only its margin.
      inner.feed({ at: at - 2, bar: flatBar(p.entry) });
      placed(entryDraft(coin, { kind: 'limit', side, size, price: p.entry }, 'last'), leverage, 'other');
      inner.feed({ at: at - 1, bar: flatBar(p.entry) });
      if (inner.state().position?.size !== p.size || inner.state().position?.entry !== p.entry) return false;
      hidden = new Set(inner.state().trades.map((t) => t.id));
    } else if (last) inner.feed({ at: at - 1, bar: flatBar(last.price) });
    // The orders, while the price stands where the position began (no gain, no loss yet), each waiting a millisecond — so
    // the newest price below cannot fill them, only judge the position; under the fees as they are, which their margin holds.
    quiet = { ...quiet, fee_taker: rules.fee_taker, fee_maker: rules.fee_maker, limit_fill: rules.limit_fill, latency_ms: 1 };
    let dropped = 0;
    for (const o of orders) {
      const ok =
        o.type === 'exits'
          ? placed(exitsDraft(coin, o.side, o.tp, o.sl, this.#trigger(o.triggerKind)), quiet.leverage, 'exits', o.ref, o.key)
          : placed(
              o.kind === 'limit'
                ? entryDraft(coin, { kind: 'limit', side: o.side, size: o.size, price: o.price ?? '0', tp: o.tp, sl: o.sl }, this.#trigger(o.triggerKind))
                : entryDraft(coin, { kind: 'stop', side: o.side, size: o.size, trigger: o.trigger ?? '0', limit: o.kind === 'stop_limit' ? o.price : null }, this.#trigger(o.triggerKind)),
              o.leverage,
              o.kind === 'limit' && (o.tp || o.sl) ? 'bracket' : o.kind,
              o.ref,
              o.key,
              o.kind === 'limit' ? o.maker : undefined,
            );
      if (!ok) dropped += 1;
    }
    // The newest price with the mark beside it, while it was fresh: the position is judged by the mark, as on Hyperliquid.
    const mark = snapshot?.mark ?? this.#freshMark();
    if (last) inner.feed({ at, bar: flatBar(last.price), ...(mark ? { prices: { mark } } : {}) });
    inner.rules(rules);
    // Ids the page saw in earlier books lead to the same orders now.
    const chained = new Map<string, string>();
    for (const [old, was] of this.#renamed) {
      const now = renamed.get(`${this.generation}${GEN}${was}`);
      if (now) chained.set(old, now);
    }
    for (const [k, v] of renamed) chained.set(k, v);
    for (const k of [...chained.keys()]) if (Number(k.slice(0, k.indexOf(GEN))) < this.generation - 3) chained.delete(k);
    this.#unhook();
    this.#inner = inner;
    this.generation += 1;
    this.#rules = rules;
    this.#slippage = null;
    this.#meta = meta;
    this.#renamed = chained;
    this.#keys = keys;
    this.#market.clear();
    this.#closes = [];
    this.#hidden = hidden;
    this.#cut = cut;
    if (mark && last) this.#mark = { at: last.at, value: mark };
    this.#last = last;
    this.#view = null;
    this.#hook();
    this.#emit();
    if (dropped) this.#onNote?.({ kind: 'dropped', coin, count: dropped });
    return true;
  }

  dispose(): void {
    this.#disposed = true;
    this.#unhook();
    this.#listeners.clear();
  }

  #hook(): void {
    this.#unhook = this.#inner.subscribe(() => this.#emit());
  }

  #emit(): void {
    const state = this.state();
    for (const listener of [...this.#listeners]) listener(state);
  }
}
