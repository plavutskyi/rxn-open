import { lotSize } from '../../engine/lot.ts';
import { wirePrice } from '../../engine/market.ts';
import type { ChartLevel, OrderLine, PriceBasis } from '../../lib/chart/contract.ts';
import { decimal } from '../../lib/chart/perps-layers.ts';

/**
 * What an open ticket would place, drawn on the chart before its button: the picture a panel publishes
 * (`draft.ts`) — plain prices and sides — turned into the core chart's own lines and levels.
 *
 * - **The ends** — a grid's lower and upper line, a scale's first and last rung — are the ticket's draft lines: dashed,
 *   the side's colour, a tag to take hold of; a drag changes the field the end stands for (`draftEnd`).
 * - **The rungs between** are levels of their side (`draft-buy`, `draft-sell`): a thin dashed line each, no tag — a grid
 *   of forty lines reads as a grid, not as forty labels — and never in the way of a drag or of the tags of the orders.
 * - **The marks** — where a grid stops, where its full position would be liquidated, where the Guard would stand, where a
 *   chase gives up — are levels with their name at the left end.
 *
 * The level kinds past the contract's own (`alert`, `level`) are this site's: the core (0.14.0) writes a level's kind
 * into the row's `data-kind` and draws every level whatever its kind, and `chart.module.css` gives these their colours.
 * `tests/ticket-lines.test.mjs` holds the core to that. In practice the core draws the paper account's lines alone, so
 * there the ends are levels too: the picture stays, the drag does not.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export type DraftSide = 'buy' | 'sell';
/** The field of the form an end stands for. */
export type DraftField = 'lower' | 'upper' | 'from' | 'to';
export type DraftKind = 'grid' | 'scale' | 'ticket';
/** What a mark is: its colour on the chart. `guard` — the Guard this order would get, not one that stands. */
export type DraftMarkKind = 'stop' | 'liquidation' | 'guard' | 'limit';

export type DraftOrder = Readonly<{ price: number; side: DraftSide; size: number }>;
export type DraftEnd = DraftOrder & Readonly<{ field: DraftField }>;
export type DraftMark = Readonly<{ id: string; price: number; kind: DraftMarkKind; label: string }>;

/**
 * What the chart needs to lay a picture out again from the form alone, with its panel away (the phone's ticket laid
 * aside): a grid's terms and the names of its marks; a ladder's side, lot and the sizes its rungs were quoted at.
 */
export type GridRecipe = Readonly<{ kind: 'grid'; side: 'long' | 'short'; price: number | null; szDecimals: number; maxLeverage: number; makerRate: number; stop: string; liquidation: string }>;
export type LadderRecipe = Readonly<{ kind: 'scale'; side: DraftSide; szDecimals: number; sizes: readonly number[] }>;

/** One panel's picture: the market it is of, practice's or the live one's, its ends, the orders between, its marks. */
export type DraftPicture = Readonly<{
  coin: string;
  practice: boolean;
  kind: DraftKind;
  ends: readonly DraftEnd[];
  orders: readonly DraftOrder[];
  marks: readonly DraftMark[];
  recipe?: GridRecipe | LadderRecipe;
}>;

/** The level kinds of this site's drafts: `chart.module.css` draws each. */
export const DRAFT_LEVEL_KINDS = ['draft-buy', 'draft-sell', 'draft-stop', 'draft-liquidation', 'draft-limit', 'draft-guard'] as const;
type DraftLevelKind = (typeof DRAFT_LEVEL_KINDS)[number];

const LEVEL_OF: Readonly<Record<DraftMarkKind, DraftLevelKind>> = { stop: 'draft-stop', liquidation: 'draft-liquidation', guard: 'draft-guard', limit: 'draft-limit' };

/** A level of this site's own kind, as the core takes it (it reads the kind into the row and draws it whatever it is). */
const levelOf = (id: string, kind: DraftLevelKind, price: number, basis: PriceBasis, label: string): ChartLevel => ({ id, kind: kind as ChartLevel['kind'], price: decimal(price), basis, label });

const positive = (n: number) => Number.isFinite(n) && n > 0;

/** An end's line id: `draft:grid:lower`, `draft:scale:to`. */
export const endId = (kind: DraftKind, field: DraftField) => `draft:${kind}:${field}`;

/** The end a draft line stands for, from its id; null for any other line. */
export function draftEnd(line: string): Readonly<{ kind: DraftKind; field: DraftField }> | null {
  const m = /^draft:(grid|scale|ticket):(lower|upper|from|to)$/.exec(line);
  return m ? { kind: m[1] as DraftKind, field: m[2] as DraftField } : null;
}

/**
 * The pictures of one market as the chart draws them: `lines` for the trading layer (the ends, live only), `levels` for
 * the marks layer. `words` name a level's side for its title; `practice` — the chart is practice's.
 */
/**
 * A name of this site's own over one of the core's rows (`SuperChart`'s `tags`): an end's «Grid · Upper 2,092.0» on its
 * tag, a mark's «Grid stops» at its line's left — never the core's own «Draft · Limit sell 0.01», «Level: …». `key` names
 * the row as the core draws it: a draft line by its price, a level by its kind and price.
 */
export type DraftTag = Readonly<{ key: string; text: string }>;
export const lineTagKey = (price: string) => `line|${price}`;
export const levelTagKey = (kind: string, price: string) => `level|${kind}|${price}`;

export function draftLayers(
  pictures: readonly DraftPicture[],
  args: Readonly<{ coin: string; practice: boolean; basis: PriceBasis; words: Readonly<{ buy: string; sell: string }>; ends?: (kind: DraftKind, field: DraftField) => string; fmt?: (price: number) => string }>,
): Readonly<{ lines: OrderLine[]; levels: ChartLevel[]; tags: DraftTag[] }> {
  const lines: OrderLine[] = [];
  const levels: ChartLevel[] = [];
  const tags: DraftTag[] = [];
  const endText = (kind: DraftKind, end: DraftEnd) => (args.ends ? `${args.ends(kind, end.field)} ${args.fmt ? args.fmt(end.price) : decimal(end.price)}` : null);
  for (const picture of pictures) {
    if (picture.coin !== args.coin || picture.practice !== args.practice) continue;
    for (const end of picture.ends) {
      if (!positive(end.price)) continue;
      /* Practice's chart draws the paper account's lines alone: an end is a level there, of its side. */
      const text = endText(picture.kind, end);
      if (args.practice) {
        const level = levelOf(endId(picture.kind, end.field), end.side === 'buy' ? 'draft-buy' : 'draft-sell', end.price, args.basis, args.words[end.side]);
        levels.push(level);
        if (text) tags.push({ key: levelTagKey(level.kind, level.price), text });
        continue;
      }
      const size = positive(end.size) ? decimal(end.size, 8) : '0';
      lines.push({ id: endId(picture.kind, end.field), role: 'limit', state: 'draft', side: end.side, price: decimal(end.price), trigger: null, trigger_kind: null, size, remaining: size, reduce_only: false, tif: 'post_only', intent_id: null, leg: 0, refusal: null });
      if (text) tags.push({ key: lineTagKey(decimal(end.price)), text });
    }
    picture.orders.forEach((order, at) => {
      if (positive(order.price)) levels.push(levelOf(`draft:${picture.kind}:${at}`, order.side === 'buy' ? 'draft-buy' : 'draft-sell', order.price, args.basis, args.words[order.side]));
    });
    for (const mark of picture.marks) {
      if (!positive(mark.price)) continue;
      const level = levelOf(`draft:${picture.kind}:${mark.id}`, LEVEL_OF[mark.kind], mark.price, args.basis, mark.label);
      levels.push(level);
      tags.push({ key: levelTagKey(level.kind, level.price), text: mark.label });
    }
  }
  return { lines, levels, tags };
}

/** Which side of the price now a line rests on: a buy under it, a sell at it and over it. */
export const sideAt = (price: number, now: number | null): DraftSide => (now !== null && price < now ? 'buy' : 'sell');

/**
 * A scale's ladder on the chart: its rungs evenly from the first price to the last, both included, on the venue's tick —
 * the first and the last its ends to drag (`from`, `to`). A rung's size is the one it was quoted at; before a quote, one
 * lot (`lotSize`: exactly 10⁻ˢᶻᴰᵉᶜⁱᵐᵃˡˢ, not a float under it): the chart takes a drag of a draft only with a size it can
 * place.
 */
export function ladderPicture(args: Readonly<{ coin: string; from: number | null; to: number | null; count: number; recipe: LadderRecipe }>): DraftPicture | null {
  const { from, to, count, recipe } = args;
  if (from === null || to === null || !positive(from) || !positive(to) || !Number.isInteger(count) || count < 2) return null;
  const lot = lotSize(recipe.szDecimals);
  const rungs = Array.from({ length: count }, (_, at) => ({ price: Number(wirePrice(from + ((to - from) * at) / (count - 1), recipe.szDecimals)), side: recipe.side, size: positive(recipe.sizes[at] ?? 0) ? recipe.sizes[at]! : lot }));
  return { coin: args.coin, practice: false, kind: 'scale', ends: [{ ...rungs[0]!, field: 'from' }, { ...rungs.at(-1)!, field: 'to' }], orders: rungs.slice(1, -1), marks: [], recipe };
}
