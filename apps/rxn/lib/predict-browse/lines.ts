/**
 * Two more common words venues write in English for a side that is no one's name, read so the page says them in its own
 * language beside `names.ts` `readName`: a total's line — «Over 2.5», «Under 215.5» (a match's goals, a game's points) —
 * and a price question's «Higher» and «Lower». The number of a line is the venue's own and stays as written; any other
 * name is left to `readName` and, past it, kept as the venue gives it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export const LINE_WORDS = ['higher', 'lower'] as const;
export type LineWord = (typeof LINE_WORDS)[number];

export type LineReading = Readonly<{ line: 'over' | 'under'; value: string }> | Readonly<{ word: LineWord }> | null;

/** «Over 2.5», «under 215.5», «Over 3»: the word, then one number — nothing after it. */
const LINE = /^\s*(over|under)\s+(\d{1,6}(?:[.,]\d{1,3})?)\s*$/i;

/** A total's line or a «Higher»/«Lower», read; null for any other name. */
export function readLine(label: string): LineReading {
  const word = label.trim().toLowerCase();
  if ((LINE_WORDS as readonly string[]).includes(word)) return { word: word as LineWord };
  const line = LINE.exec(label);
  if (line) return { line: line[1]!.toLowerCase() === 'over' ? 'over' : 'under', value: line[2]! };
  return null;
}
