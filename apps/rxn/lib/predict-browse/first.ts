/**
 * The Predictions page's first screen, read on the server: the cards come in the page's own markup, priced,
 * never as grey plates while the browser starts the section and asks the venue itself.
 *
 * - **The list** — Hyperliquid's outcome markets as the section reads them in the browser (`outcomeMeta`, spot's `#`
 *   contexts for the day, `outcomeTemplates` for the questions' words), kept `LIST_MS` and shared by every request of
 *   this server (`lib/markets/read.ts` `keep`); a read that fails falls back to the last good answer of the last minutes.
 * - **The first cards' tops** — the best bid and ask of the outcomes the first screen draws (`firstCoins`: the day's
 *   event large on top, then the first cards in the section's own order), each read whole once (`l2Book`), kept
 *   `TOP_MS`: what the cards' Yes and No are bought at, never a made-up price. The browser takes over from them as its
 *   socket answers.
 *
 * Each step has its time (`LIST_WAIT_MS`, `TOPS_WAIT_MS`): a venue slower than that leaves the page as it was — the
 * browser reads the list itself, as on the terminal's tab. Every price carries the moment it was read (`at`).
 *
 * Only Hyperliquid's own events: the second shelf (`shelf.ts`) is read by the browser alone. Server only.
 */

import { info, keep } from '../markets/read.ts';
import { eventsOf, parseOutcomeCtxs, parseOutcomeMeta, templatesOf, type OutcomeCtx, type OutcomeMeta, type PredictionEvent, type Template } from '../predictions/hip4.ts';
import { oneEach } from './feed.ts';

export const LIST_MS = 10_000;
export const TOP_MS = 15_000;
const LIST_WAIT_MS = 1_800;
const TOPS_WAIT_MS = 700;
/** The cards the first screen draws under the day's event: two rows of a monitor six cards wide, the whole first screen of a phone. */
export const FIRST_CARDS = 12;

/** A side's top as the page's store holds it: its coin, best bid, best ask and when it was read. */
export type FirstTop = readonly [coin: string, bid: number | null, ask: number | null, at: number];

/** What the server hands the page: the list, the day and the words, as the browser's own reads would give them. */
export type FirstList = Readonly<{ at: number; meta: OutcomeMeta; ctxs: readonly OutcomeCtx[]; templates: readonly Template[]; tops: readonly FirstTop[] }>;

type Listed = Readonly<{ at: number; meta: OutcomeMeta; ctxs: readonly OutcomeCtx[]; templates: readonly Template[] }>;

const within = <T>(ms: number, read: Promise<T>): Promise<T | null> =>
  Promise.race([read.catch(() => null), new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);

const readList = (): Promise<Listed> =>
  keep('predictions:first:list', LIST_MS, async () => {
    const [meta, day, words] = await Promise.all([info({ type: 'outcomeMeta' }), info({ type: 'spotMetaAndAssetCtxs' }).catch(() => null), info({ type: 'outcomeTemplates' }).catch(() => null)]);
    const parsed = parseOutcomeMeta(meta);
    if (!parsed) throw new Error('outcomeMeta is not a list');
    /* The day's contexts of the outcome sides only: spot's other tokens are none of the page's business. */
    return { at: Date.now(), meta: parsed, ctxs: [...parseOutcomeCtxs(day).values()], templates: [...templatesOf(words).values()] };
  });

const firstPx = (levels: unknown): number | null => {
  const px = Number((Array.isArray(levels) ? (levels[0] as { px?: unknown } | undefined) : undefined)?.px);
  return Number.isFinite(px) && px >= 0 && px <= 1 ? px : null;
};

const readTop = (coin: string): Promise<FirstTop> =>
  keep(`predictions:first:top:${coin}`, TOP_MS, async () => {
    const book = (await info({ type: 'l2Book', coin })) as { levels?: unknown[]; time?: unknown } | null;
    const time = Number(book?.time);
    return [coin, firstPx(book?.levels?.[0]), firstPx(book?.levels?.[1]), Number.isFinite(time) && time > 0 ? time : Date.now()] as const;
  });

/** An outcome the venue prices: a middle in its day (the list's own reading, `store.ts` `listPriced`). */
const priced = (m: PredictionEvent['markets'][number]) => !m.fallback && m.mid !== null;
/** An event with a book to show: quoted on both sides or traded in the day (`store.ts` `hasBook`). */
const booked = (e: PredictionEvent) => e.markets.some((m) => !m.fallback && (m.mid !== null || (m.volume ?? 0) > 0));

/**
 * The Yes sides whose tops the first screen needs, in the section's own first order (Trending: the day's volume, every
 * class, nothing searched, a priced card before one with no price): the day's event — its three likeliest outcomes —
 * then the first cards, two outcomes each. One side's book prices both of its outcome's buttons (`mergedTop`: No is
 * bought at 1 − the Yes bid). Server only: the store's own readings stay with the browser's code.
 */
export function firstCoins(events: readonly PredictionEvent[], cards = FIRST_CARDS): readonly string[] {
  const listed = oneEach(events.filter(booked)).slice().sort((a, b) => Number(b.markets.some(priced)) - Number(a.markets.some(priced)) || (b.volume ?? -1) - (a.volume ?? -1) || a.title.localeCompare(b.title));
  const coins: string[] = [];
  listed.slice(0, cards + 1).forEach((event, i) => {
    const lines = i === 0 ? 3 : 2;
    const markets = event.markets
      .filter((m) => !m.fallback)
      .sort((a, b) => (b.mid ?? -1) - (a.mid ?? -1))
      .slice(0, event.kind === 'binary' ? 1 : lines);
    for (const m of markets) if (!coins.includes(m.yes.coin)) coins.push(m.yes.coin);
  });
  return coins;
}

/** The first screen, or null where the venue did not answer in time: then the browser reads it itself. */
export async function readFirst(): Promise<FirstList | null> {
  const list = await within(LIST_WAIT_MS, readList());
  if (!list) return null;
  const events = eventsOf(list.meta, new Map(list.ctxs.map((c) => [c.coin, c] as const)), {}, new Map(list.templates.map((t) => [t.id, t] as const)));
  const coins = firstCoins(events);
  const tops = await Promise.all(coins.map((coin) => within(TOPS_WAIT_MS, readTop(coin))));
  return { ...list, tops: tops.filter((top): top is FirstTop => top !== null) };
}
