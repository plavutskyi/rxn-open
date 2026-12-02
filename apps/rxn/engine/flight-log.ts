/**
 * The two pieces of Ryntra's Flight Log export the journal writes with:
 * the export's schema name, so a journal export reads as a Flight Log one,
 * and one CSV field — RFC 4180, quoted, quotes doubled, a cell a
 * spreadsheet would read as a formula (`=`, `+`, `-`, `@`, a tab or a
 * carriage return) prefixed with `'`: an export is never a way to run
 * something on the reader's machine. Copied as they are.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const FLIGHT_LOG_EXPORT_SCHEMA = "ryntra.flight-log/1" as const;

const FORMULA = /^[=+\-@\t\r]/;

/** One CSV field: quoted, quotes doubled, a would-be formula defused. */
export function csvField(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  const safe = FORMULA.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}
