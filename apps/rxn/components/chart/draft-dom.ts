import { levelTagKey, lineTagKey, type DraftTag } from './draft-lines.ts';

/**
 * The ticket's draft in this site's words over the core chart's own rows (`SuperChart`'s `useDraftTags`):
 * the core names a draft line «Draft · Limit sell 0.01» and a level «Level: Grid stops»; a grid's end is «Grid · Upper
 * 2,092.0» and its stop «Grid stops». The rows stay the core's — its drag, its keys, its places — and carry the name as
 * `data-rxn-tag` (a line's tag its `aria-label` too), which `chart.module.css` shows in place of the core's words.
 *
 * And one note of the core kept off a draft's lines: its «Turn trading on in the ticket…» — that badge, by its words, and
 * no other. «Data not live», a Panic's lock, every other note of the core stands (`data-rxn-hush` on that badge alone).
 *
 * Pure over the few parts of the page it reads, so `node --test` drives it with stand-in elements.
 */

/** As much of an element as this reads and writes. */
export type Element = {
  readonly dataset: Record<string, string | undefined>;
  readonly textContent: string | null;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  querySelector(selector: string): Element | null;
};
export type Root = { querySelectorAll(selector: string): Iterable<Element> };

export const ROWS = '.ryntra-trade__row[data-row="line"][data-draft], .ryntra-trade__row[data-row="level"]';
export const BADGES = '.ryntra-trade__badge[role="status"]';

/** Each row of the draft named as `tags` say; a row they do not name keeps the core's own words. */
export function markTags(root: Root, tags: readonly DraftTag[]): void {
  const want = new Map(tags.map((t) => [t.key, t.text]));
  for (const row of root.querySelectorAll(ROWS)) {
    const line = row.dataset.row === 'line';
    const price = row.dataset.price ?? '';
    const text = want.get(line ? lineTagKey(price) : levelTagKey(row.dataset.kind ?? '', price)) ?? null;
    const target = row.querySelector(line ? '.ryntra-trade__tag' : '.ryntra-trade__level');
    if (!target) continue;
    if (text === null) {
      if (target.dataset.rxnTag !== undefined) delete target.dataset.rxnTag;
      continue;
    }
    if (target.dataset.rxnTag !== text) target.dataset.rxnTag = text;
    if (line && target.getAttribute('aria-label') !== text) target.setAttribute('aria-label', text);
  }
}

/** The badge that says `note` — and only it — kept off the lines; with no note, every badge stands. */
export function markHush(root: Root, note: string | null): void {
  const said = note?.trim() ?? null;
  for (const badge of root.querySelectorAll(BADGES)) {
    const hush = said !== null && said !== '' && (badge.textContent ?? '').trim() === said;
    if (hush && badge.dataset.rxnHush === undefined) badge.dataset.rxnHush = '';
    else if (!hush && badge.dataset.rxnHush !== undefined) delete badge.dataset.rxnHush;
  }
}
