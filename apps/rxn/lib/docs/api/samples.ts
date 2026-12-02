/**
 * A call of the public REST as an address and as code a person can paste: curl, TypeScript and Python for the
 * route and the values in the form. The page writes them on the server for the values it opens with and again in the
 * browser as the form changes — one function, so the code shown is the call «Run» makes.
 *
 * Pure, no imports: it rides in the browser's bundle.
 */

export const SAMPLE_LANGS = ['curl', 'ts', 'py'] as const;
export type SampleLang = (typeof SAMPLE_LANGS)[number];

/** The tabs' names: names of the tools themselves, the same in every language. */
export const SAMPLE_NAMES: Readonly<Record<SampleLang, string>> = { curl: 'curl', ts: 'TypeScript', py: 'Python' };

/** What a sample needs to know of a parameter. */
export type SampleParam = Readonly<{ name: string; in: 'path' | 'query'; type: string; required: boolean }>;

type Values = Readonly<Record<string, string>>;

/**
 * A value in an address: a market's colon stays as written (`xyz:TSLA`); everything else is encoded — the marks a shell
 * reads inside quotes too (`!`), so the curl line is safe to paste whatever was typed.
 */
const encode = (text: string): string =>
  encodeURIComponent(text)
    .replace(/%3A/gi, ':')
    .replace(/[!'()*]/g, (mark) => `%${mark.charCodeAt(0).toString(16).toUpperCase()}`);

const given = (values: Values, name: string): string => (values[name] ?? '').trim();

/**
 * A call's address under the API's base: the route's path with its path parameters written in, the query parameters
 * that are filled in, in the document's order — and the required ones still empty, which «Run» asks for first.
 */
export function callOf(path: string, params: readonly SampleParam[], values: Values): Readonly<{ path: string; query: readonly (readonly [string, string])[]; missing: readonly string[] }> {
  const missing = params.filter((p) => p.required && !given(values, p.name)).map((p) => p.name);
  const written = path.replace(/\{([^}]+)\}/g, (whole, name: string) => (given(values, name) ? encode(given(values, name)) : whole));
  const query = params.filter((p) => p.in === 'query' && given(values, p.name)).map((p) => [p.name, given(values, p.name)] as const);
  return { path: written === '/' ? '' : written, query, missing };
}

const queryText = (query: readonly (readonly [string, string])[]): string => (query.length ? `?${query.map(([name, value]) => `${name}=${encode(value)}`).join('&')}` : '');

/** The whole address: `https://rxn.gg/v1/markets/BTC/book?levels=5`. */
export function urlOf(base: string, path: string, params: readonly SampleParam[], values: Values): string {
  const call = callOf(path, params, values);
  return `${base}${call.path}${queryText(call.query)}`;
}

const NUMBER = /^-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/;
const quoted = (text: string): string => JSON.stringify(text);

/** A query value as Python writes it: a number bare where the parameter is one, `True`/`False`, text in quotes. */
function pythonValue(param: SampleParam | undefined, value: string): string {
  if ((param?.type === 'number' || param?.type === 'integer') && NUMBER.test(value)) return value;
  if (param?.type === 'boolean' && (value === 'true' || value === 'false')) return value === 'true' ? 'True' : 'False';
  return quoted(value);
}

/** The call as code: one request, the answer read as JSON, a failed call never passed off as an answer. */
export function sampleOf(lang: SampleLang, base: string, path: string, params: readonly SampleParam[], values: Values): string {
  const call = callOf(path, params, values);
  const url = `${base}${call.path}${queryText(call.query)}`;
  if (lang === 'curl') return `curl ${quoted(url)}`;
  if (lang === 'ts') return [`const res = await fetch(${quoted(url)});`, 'if (!res.ok) throw new Error(`RXN API ${res.status}`);', 'const data = await res.json();'].join('\n');
  const head = `${base}${call.path}`;
  const args = call.query.map(([name, value]) => `${quoted(name)}: ${pythonValue(params.find((p) => p.name === name), value)}`);
  const get = args.length ? ['res = requests.get(', `    ${quoted(head)},`, `    params={${args.join(', ')}},`, ')'] : [`res = requests.get(${quoted(head)})`];
  return ['import requests', '', ...get, 'res.raise_for_status()', 'data = res.json()'].join('\n');
}
