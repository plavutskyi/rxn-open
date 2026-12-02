/**
 * What makes a chart pack whole (`./pack.ts`): the core's English shape key for key — every word, list and function of
 * it and nothing more, each function taking what the English one takes — and the page's language in every word, with
 * no English left but names, tickers and the trading words the dictionaries keep (`i18n/allowed.ts`). Each function is
 * asked what the English one answers (`PROBES`): it answers too, keeps every value the English one shows, and never
 * prints `undefined`. The test runs it on every pack (`./words.test.mjs`); a translator runs it on theirs
 * (`node lib/chart/words/check-pack.mjs es`). Pure.
 */
import { ALLOWED_WORDS } from '../../../i18n/allowed.ts';
import type { Locale } from '../../../i18n/config.ts';

/**
 * The chart's own names a language keeps as written: the indicators' and their authors', the drawing tools' that carry a
 * name, and the chart engine's; units and the trading words a language keeps as its exchanges write them (pip, Order,
 * Oracle), and words a language spells as English does (French «minute», «Rectangle»). Abbreviations in capitals (RSI, MACD, OHLCV) are kept without a list.
 */
export const CHART_NAMES: readonly string[] = ['Bollinger', 'Keltner', 'Ichimoku', 'SuperTrend', 'Wilder', 'Camarilla', 'Fibonacci', 'Fib', 'Stoch', 'Gann', 'Elliott', 'Pitchfork', 'Andrews', 'Schiff', 'Heikin', 'Ashi', 'Renko', 'KLineChart', 'Hyperliquid', 'Pivots', 'Shift', 'Alt', 'Ctrl', 'Esc', 'Enter', 'Space', 'Tab', 'Home', 'End', 'Del', 'Backspace', 'PgUp', 'PgDn', 'Cmd', 'Option', 'Fn', 'px', 'Page', 'Up', 'Down', 'Left', 'Right', 'Insert', 'pip', 'pips', 'Order', 'Oracle', 'minute', 'minutes', 'Rectangle'];

/** The scripts whose words are not Latin: a Latin word there is English left behind unless it is a name. */
const OWN_SCRIPT: readonly Locale[] = ['uk', 'ru', 'zh', 'ko', 'ja'];

const ALLOWED = new Set([...ALLOWED_WORDS, ...CHART_NAMES]);

/** The Latin words of a text that are neither listed nor capitals: what reads as English left behind. */
function strayWords(text: string, min: number): string[] {
  return [...text.matchAll(/(?<![A-Za-z\d])[A-Za-z][A-Za-z'’-]*(?![A-Za-z\d])/gu)]
    .map((m) => m[0].replace(/['’-]+$/, '').replace(/['’]s$/, ''))
    .filter((w) => w.length >= min && !ALLOWED.has(w) && !ALLOWED.has(w.split(/[-'’]/)[0]!) && !/^[A-Z][A-Z\d]+$/.test(w));
}

/** A value each probe hands a function, which shows in its answer as itself: `‹a›`, `‹time›`. */
const mark = (name: string) => `‹${name}›`;

/** An object whose every field is a marked value: what a function taking `{ symbol, price, … }` is handed. */
const parts = () => new Proxy({}, { get: (_target, key) => (typeof key === 'string' ? mark(key) : undefined) });

/** The arguments each function is asked with: values to keep, counts to name (one, a few, many, twenty-one, none). */
export const PROBES: readonly (readonly unknown[])[] = [
  [mark('a'), mark('b'), mark('c'), mark('d')],
  [1, 1, 1, 1],
  [2, 3, 4, 2],
  [5, 6, 7, 5],
  [21, 22, 25, 21],
  [0, 0, 0, 0],
  [parts(), parts(), parts(), parts()],
];

type Node = unknown;

const kindOf = (v: Node) => (Array.isArray(v) ? 'list' : v === null ? 'null' : typeof v);

/** Every printed piece of a value the probe got back: a string, or each string of a list. */
const printed = (v: Node): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** What a probe's answer shows that the pack's must show too: the marked values and the counts. */
function shown(answer: string, args: readonly unknown[]): string[] {
  const out: string[] = [];
  for (const m of answer.matchAll(/‹[^›]+›/g)) out.push(m[0]);
  for (const a of args) if (typeof a === 'number' && a > 1 && answer.includes(String(a))) out.push(String(a));
  return [...new Set(out)];
}

function wordFaults(locale: Locale, key: string, mineText: string, englishText: string): string[] {
  const faults: string[] = [];
  // A probe's values are not words of either language.
  const [mine, english] = [mineText.replace(/‹[^›]+›/g, '·'), englishText.replace(/‹[^›]+›/g, '·')];
  if (!mine.trim() && english.trim()) faults.push(`${key}: empty`);
  if (/\bundefined\b|\bNaN\b|\[object |\bnull\b/.test(mine)) faults.push(`${key}: prints «${mine}»`);
  if (mine === english && strayWords(english, 2).length) faults.push(`${key}: left in English «${mine}»`);
  else if (OWN_SCRIPT.includes(locale)) {
    const [left] = strayWords(mine, 4);
    if (left) faults.push(`${key}: English word «${left}» in «${mine}»`);
  }
  return faults;
}

function walk(locale: Locale, key: string, mine: Node, english: Node, faults: string[]): void {
  const want = kindOf(english);
  const got = kindOf(mine);
  if (got === 'undefined') {
    faults.push(`${key}: missing`);
    return;
  }
  if (got !== want) {
    faults.push(`${key}: a ${got}, English has a ${want}`);
    return;
  }
  if (want === 'string') {
    faults.push(...wordFaults(locale, key, mine as string, english as string));
    return;
  }
  if (want === 'list') {
    const [a, b] = [mine as Node[], english as Node[]];
    if (a.length !== b.length) faults.push(`${key}: ${a.length} items, English has ${b.length}`);
    b.forEach((item, i) => walk(locale, `${key}[${i}]`, a[i], item, faults));
    return;
  }
  if (want === 'function') {
    const [fn, en] = [mine as (...args: unknown[]) => unknown, english as (...args: unknown[]) => unknown];
    if (fn.length !== en.length) faults.push(`${key}: takes ${fn.length} arguments, English takes ${en.length}`);
    PROBES.forEach((args, n) => {
      let heard: unknown;
      try {
        heard = en(...args);
      } catch {
        return; // English does not answer these: nor need the pack.
      }
      if (printed(heard).some((line) => /\bundefined\b|\bNaN\b/.test(line))) return; // nor does it with these: they are not its arguments.
      let said: unknown;
      try {
        said = fn(...args);
      } catch (error) {
        faults.push(`${key}(probe ${n}): throws ${(error as Error).message}`);
        return;
      }
      if (kindOf(said) !== kindOf(heard)) {
        faults.push(`${key}(probe ${n}): answers a ${kindOf(said)}, English a ${kindOf(heard)}`);
        return;
      }
      const [ours, theirs] = [printed(said), printed(heard)];
      if (ours.length !== theirs.length) faults.push(`${key}(probe ${n}): ${ours.length} lines, English ${theirs.length}`);
      theirs.forEach((line, i) => {
        const mineLine = ours[i] ?? '';
        for (const value of shown(line, args)) if (!mineLine.includes(value)) faults.push(`${key}(probe ${n}): drops ${value} — English «${line}», «${mineLine}»`);
        faults.push(...wordFaults(locale, `${key}(probe ${n})`, mineLine, line));
      });
    });
    return;
  }
  if (want === 'object') {
    const [a, b] = [mine as Record<string, Node>, english as Record<string, Node>];
    for (const k of Object.keys(b)) walk(locale, key ? `${key}.${k}` : k, a[k], b[k], faults);
    for (const k of Object.keys(a)) if (!(k in b)) faults.push(`${key ? `${key}.` : ''}${k}: not in English`);
    return;
  }
  if (mine !== english) faults.push(`${key}: ${String(mine)}, English ${String(english)}`);
}

/** What keeps a pack from being whole, as `part.key: why`; none when it is. */
export function packFaults(locale: Locale, pack: Readonly<Record<string, Node>>, english: Readonly<Record<string, Node>>): string[] {
  const faults: string[] = [];
  walk(locale, '', pack, english, faults);
  return faults;
}
