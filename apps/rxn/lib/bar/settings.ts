/**
 * The gear's settings: what a person turns on and off for the terminal, kept in this browser. One list, read by
 * the bar's panel (`./html.ts` draws it, `./script.ts` flips it), by the terminal's code (`./use-settings.ts`) and by the
 * tests. Only settings something reads: a switch here that nothing follows is a defect. Pure (relative imports only).
 */

export const SETTINGS_KEY = 'rxn.settings.v1';
/** Fired on `window` when the panel changes a setting; `storage` carries the change to the browser's other tabs. */
export const SETTINGS_EVENT = 'rxn:settings';
/** Fired on `window` by the gear's «Reset layout»: the desk puts its blocks back where the view first stands. */
export const LAYOUT_RESET_EVENT = 'rxn:layout-reset';

export type Settings = Readonly<{
  /** A review before an order is sent. */
  openConfirm: boolean;
  /** A review before a position is closed from its row. */
  closeConfirm: boolean;
  /** «Close all» closes on a press held for a moment, never on a tap. */
  holdCloseAll: boolean;
  /** A new visit to the terminal opens in practice. */
  practiceFirst: boolean;
  /** A click on a level of the book puts its size in the ticket, not only its price. */
  bookSize: boolean;
  /** The book's levels flash as they change. */
  bookAnimate: boolean;
  /** The person's own buys and sells on the chart. */
  chartFills: boolean;
  /** Profit and loss on positions and the account; off, it reads «•••». */
  showPnl: boolean;
  /** Large figures shortened: $1.2M rather than $1,204,331 (RXN's own way, on unless the person wants every digit). */
  compact: boolean;
  /** A short sound when an order fills. */
  fillSound: boolean;
  /** A notification for a fill while the tab is not in front. */
  fillNotify: boolean;
  /** Every warning before a trade; off, only the ones that block it. */
  allWarnings: boolean;
  /** How figures read: `1,234.56`, `1.234,56` or `1 234,56`. */
  numbers: NumberFormat;
}>;

export type SettingKey = Exclude<keyof Settings, 'numbers'>;

export const NUMBER_FORMATS = ['1,234.56', '1.234,56', '1 234,56'] as const;
export type NumberFormat = (typeof NUMBER_FORMATS)[number];

/**
 * As a person first finds them. An order and a close go in one tap — a confirmation step is not wanted by default;
 * a person who wants a review turns it on in the gear.
 */
export const DEFAULTS: Settings = {
  openConfirm: false,
  closeConfirm: false,
  holdCloseAll: false,
  practiceFirst: false,
  bookSize: true,
  bookAnimate: true,
  chartFills: true,
  showPnl: true,
  compact: true,
  fillSound: false,
  fillNotify: true,
  allWarnings: true,
  numbers: '1,234.56',
};

/** The panel's groups, in order, each switch once. A group of the terminal only says so (`trade`). */
export const GROUPS: readonly (readonly [group: 'trading' | 'book' | 'display' | 'alerts', keys: readonly SettingKey[]])[] = [
  ['trading', ['openConfirm', 'closeConfirm', 'holdCloseAll', 'practiceFirst']],
  ['book', ['bookSize', 'bookAnimate']],
  ['display', ['chartFills', 'showPnl', 'compact']],
  ['alerts', ['fillSound', 'fillNotify', 'allWarnings']],
];

export const SETTING_KEYS: readonly SettingKey[] = GROUPS.flatMap(([, keys]) => keys);

const isFormat = (value: unknown): value is NumberFormat => typeof value === 'string' && (NUMBER_FORMATS as readonly string[]).includes(value);

/** What is kept, read whole: a key unknown, a value of the wrong kind or a broken text falls back to its default. */
export function parseSettings(raw: string | null | undefined): Settings {
  let kept: Record<string, unknown> = {};
  try {
    const value = raw ? JSON.parse(raw) : null;
    if (value && typeof value === 'object' && !Array.isArray(value)) kept = value as Record<string, unknown>;
  } catch {
    // A broken text is no settings: the defaults.
  }
  const out: Record<string, unknown> = { ...DEFAULTS };
  for (const key of SETTING_KEYS) if (typeof kept[key] === 'boolean') out[key] = kept[key];
  if (isFormat(kept.numbers)) out.numbers = kept.numbers;
  return out as Settings;
}

/** What is written: only what differs from the defaults, so a default changed later reaches everyone who never touched it. */
export function serializeSettings(settings: Settings): string {
  const out: Record<string, unknown> = {};
  for (const key of [...SETTING_KEYS, 'numbers'] as const) if (settings[key] !== DEFAULTS[key]) out[key] = settings[key];
  return JSON.stringify(out);
}

/** The group and decimal marks of a number format. */
export function marksOf(format: NumberFormat): Readonly<{ group: string; decimal: string }> {
  if (format === '1.234,56') return { group: '.', decimal: ',' };
  if (format === '1 234,56') return { group: ' ', decimal: ',' };
  return { group: ',', decimal: '.' };
}

/**
 * A figure as RXN wrote it (`1,234.56`, `-$12,040.5`, `+3.14%`) in the person's format: the marks swapped, nothing else.
 * Only a run of digits with its marks is touched, so a ticker or a word in the same text stays as it is.
 */
export function inFormat(text: string, format: NumberFormat): string {
  if (format === '1,234.56') return text;
  const { group, decimal } = marksOf(format);
  return text.replace(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+\.\d+/g, (run) => run.replace(/[,.]/g, (mark) => (mark === ',' ? group : decimal)));
}
