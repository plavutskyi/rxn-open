/**
 * The message format of the dictionaries: the part of ICU MessageFormat the site needs, with the language's own plural
 * rules (`Intl.PluralRules`). Pure, no package.
 *
 *   {name}                                         a value, as given (a number through the language's own digits)
 *   {count, plural, one {# day} other {# days}}    `=0`, `=1`… first, then zero/one/two/few/many/other; `#` is the number
 *   {side, select, long {Long} other {Short}}      by the value's own word, `other` when none matches
 *
 * An apostrophe is a letter, never ICU's quoting: no message here writes a literal brace.
 */

export type Values = Readonly<Record<string, string | number>>;

type Node = string | { arg: string } | { arg: string; kind: 'plural' | 'select'; cases: Record<string, Node[]> };

const parsed = new Map<string, Node[]>();

function parse(text: string): Node[] {
  let i = 0;
  const nodes = (inCase: boolean): Node[] => {
    const out: Node[] = [];
    let buf = '';
    while (i < text.length) {
      const c = text[i];
      if (c === '}' && inCase) break;
      if (c === '{') {
        if (buf) out.push(buf), (buf = '');
        out.push(argument());
        continue;
      }
      if (c === '#' && inCase) {
        if (buf) out.push(buf), (buf = '');
        out.push({ arg: '#' });
        i++;
        continue;
      }
      buf += c;
      i++;
    }
    if (buf) out.push(buf);
    return out;
  };
  const word = (): string => {
    const m = text.slice(i).match(/^\s*([^\s,{}]+)\s*/);
    if (!m) throw new Error(`icu: a name expected at ${i} in «${text}»`);
    i += m[0].length;
    return m[1];
  };
  const argument = (): Node => {
    i++; // {
    const arg = word();
    if (text[i] === '}') return i++, { arg };
    if (text[i] !== ',') throw new Error(`icu: «,» or «}» expected at ${i} in «${text}»`);
    i++;
    const kind = word();
    if (kind !== 'plural' && kind !== 'select') throw new Error(`icu: unknown kind «${kind}» in «${text}»`);
    if (text[i] !== ',') throw new Error(`icu: «,» expected at ${i} in «${text}»`);
    i++;
    const cases: Record<string, Node[]> = {};
    for (;;) {
      const m = text.slice(i).match(/^\s*/);
      i += m ? m[0].length : 0;
      if (text[i] === '}') break;
      const key = word();
      if (text[i] !== '{') throw new Error(`icu: «{» expected after «${key}» in «${text}»`);
      i++;
      cases[key] = nodes(true);
      if (text[i] !== '}') throw new Error(`icu: unclosed case «${key}» in «${text}»`);
      i++;
    }
    i++; // }
    if (!cases.other) throw new Error(`icu: «other» missing in «${text}»`);
    return { arg, kind, cases };
  };
  const out = nodes(false);
  if (i !== text.length) throw new Error(`icu: stray «}» at ${i} in «${text}»`);
  return out;
}

const rules = new Map<string, Intl.PluralRules>();
const numbers = new Map<string, Intl.NumberFormat>();

function pluralOf(intl: string, n: number): string {
  let r = rules.get(intl);
  if (!r) rules.set(intl, (r = new Intl.PluralRules(intl)));
  return r.select(n);
}

function numberOf(intl: string, n: number): string {
  let f = numbers.get(intl);
  if (!f) numbers.set(intl, (f = new Intl.NumberFormat(intl, { maximumFractionDigits: 20 })));
  return f.format(n);
}

function render(nodes: Node[], values: Values, intl: string, hash: number | null): string {
  let out = '';
  for (const node of nodes) {
    if (typeof node === 'string') out += node;
    else if (!('kind' in node)) {
      if (node.arg === '#') out += hash === null ? '#' : numberOf(intl, hash);
      else {
        const value = values[node.arg];
        if (value === undefined) throw new Error(`icu: no value for {${node.arg}}`);
        out += typeof value === 'number' ? numberOf(intl, value) : value;
      }
    } else {
      const value = values[node.arg];
      if (value === undefined) throw new Error(`icu: no value for {${node.arg}}`);
      if (node.kind === 'plural') {
        const n = Number(value);
        const pick = node.cases[`=${n}`] ?? node.cases[pluralOf(intl, n)] ?? node.cases.other;
        out += render(pick, values, intl, n);
      } else out += render(node.cases[String(value)] ?? node.cases.other, values, intl, hash);
    }
  }
  return out;
}

/** `message` with `values` in, in the language `intl` names. A message with no braces comes back as it is. */
export function format(message: string, values: Values | undefined, intl: string): string {
  if (!message.includes('{')) return message;
  let nodes = parsed.get(message);
  if (!nodes) parsed.set(message, (nodes = parse(message)));
  return render(nodes, values ?? {}, intl, null);
}

/** The names a message asks for: what the tests compare between a language and English. */
export function argumentsOf(message: string): string[] {
  const names = new Set<string>();
  const walk = (nodes: Node[]) => {
    for (const node of nodes) {
      if (typeof node === 'string') continue;
      if (node.arg !== '#') names.add(node.arg);
      if ('kind' in node) for (const c of Object.values(node.cases)) walk(c);
    }
  };
  walk(parse(message));
  return [...names].sort();
}

/** The tags a sentence carries for `rich()` (`i18n/rich.tsx`): a language keeps English's. */
export function tagsOf(message: string): string[] {
  return [...message.matchAll(/<([a-zA-Z][\w-]*)>/g)].map((m) => m[1]).sort();
}
