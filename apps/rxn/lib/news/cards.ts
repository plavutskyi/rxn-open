/**
 * The picture of an article: a card set of apps/rxn-cards — the live rxn.gg screen with the event's numbers,
 * three PNG and their manifest, `<id>.json`, as `drawCards` writes them. Nothing is drawn or generated here: the page
 * shows a set that is already there, by the contract of its manifest (version 1). A set drawn on the sample stand says
 * «Sample data» on its face and is refused. Relative imports only: `node --test` imports this module directly.
 */

/** The shapes of a card set, as apps/rxn-cards `src/frame.mjs` names them. */
export const CARD_FORMATS = ['16x9', '1x1', '4x5'] as const;
export type CardFormat = (typeof CARD_FORMATS)[number];

export type CardFile = Readonly<{ format: CardFormat; width: number; height: number; bytes: number }>;
export type CardSet = Readonly<{ id: string; files: readonly CardFile[] }>;

/** The shape of each format, width over height, as the cards draw it (×2 or ×1.5, so only the ratio is fixed). */
const RATIO: Record<CardFormat, number> = { '16x9': 16 / 9, '1x1': 1, '4x5': 4 / 5 };

/** A card set from its manifest, checked; throws naming what is off. */
export function parseCardManifest(raw: unknown, id: string): CardSet {
  const where = `card ${id}`;
  const m = (raw ?? {}) as Record<string, unknown>;
  if (m.v !== 1) throw new Error(`${where}: a manifest of version 1 (apps/rxn-cards)`);
  if (m.sample !== false) throw new Error(`${where}: drawn on the sample stand — not for an article`);
  if ((m.event as Record<string, unknown> | undefined)?.id !== id) throw new Error(`${where}: the manifest is of another event`);
  const files = ((m.files ?? []) as Record<string, unknown>[]).map((f) => {
    const format = f.format as CardFormat;
    const width = Number(f.width);
    const height = Number(f.height);
    if (!CARD_FORMATS.includes(format)) throw new Error(`${where}: no format «${String(f.format)}»`);
    if (!(width > 0 && height > 0) || Math.abs(width / height - RATIO[format]) > 0.01) throw new Error(`${where}: ${format} is ${width}×${height}`);
    return { format, width, height, bytes: Number(f.bytes) || 0 };
  });
  for (const format of CARD_FORMATS) if (!files.some((f) => f.format === format)) throw new Error(`${where}: no ${format}`);
  return { id, files };
}

/** The address of one picture of a set on rxn.gg/news. */
export const cardPath = (id: string, format: CardFormat): string => `/news/cards/${id}-${format}.png`;

/** A picture's file name back to its set and format, or null: `weekend_move-xyz-nvda-20261031-1850-16x9.png`. */
export function cardFileOf(name: string): { id: string; format: CardFormat } | null {
  const m = /^([a-z0-9]+(?:[_-][a-z0-9]+)*)-(16x9|1x1|4x5)\.png$/.exec(name);
  return m ? { id: m[1], format: m[2] as CardFormat } : null;
}
