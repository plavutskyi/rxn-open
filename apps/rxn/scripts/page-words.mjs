// Which of the site's words each page hands the browser. The root of every page (`components/Root.tsx`) hands it
// only what the root itself and the site's bar say; a section whose pages say more wraps them in `<Words at="/section">`
// — its folder's `layout.tsx`, or the page itself — which adds that section's words. Which those are is read here from
// the code: every `useT('<namespace>')` a page can reach through its imports, and through a door's dynamic import only
// when the page names that door (`components/trading/door.tsx`). Run from apps/rxn after a page's words change:
// `node scripts/page-words.mjs` writes `i18n/page-words.ts`; `tests/page-words.test.mjs` fails a page left without its
// words, and a list out of step.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = fileURLToPath(new URL('..', import.meta.url));
const SITE = join(APP, 'app', '(site)');
/** The root every English page shares: the languages' roots draw the same `components/Root.tsx`. */
export const ROOT_LAYOUT = 'app/(site)/layout.tsx';
/** The site's bar and footer, drawn on (nearly) every page: their words are the root's. */
export const BAR = 'components/site/Chrome.tsx';
export const OUT = 'i18n/page-words.ts';
/** The files Next draws for an address: a page, the layouts around it and the parts that stand in for it. */
const ENTRY = /^(?:page|layout|not-found|error|loading|template|default)\.tsx$/;
/** A boundary of words: `<Words … at="/address">`. */
const WORDS = /<Words\b[^>]*?\bat="([^"]*)"/;
const ALL = '*';

const rel = (path) => relative(APP, path).split(sep).join('/');
const isFile = (path) => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};
const probe = (path) => ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((end) => path + end).find(isFile);

/** The app's own module a specifier names, or undefined (a package, a style, a picture). */
function targetOf(from, specifier) {
  const path = specifier.startsWith('@/') ? probe(join(APP, specifier.slice(2))) : specifier.startsWith('.') ? probe(join(dirname(from), specifier)) : undefined;
  return path && /\.tsx?$/.test(path) ? path : undefined;
}

const IMPORT = /\bimport\s+(?!type\b)([\w*{}\s,$]+?)\s+from\s+["']([^"']+)["']|\bimport\s+["']([^"']+)["']/g;
const REEXPORT = /\bexport\s+(?!type\b)(?:\*|\{[^}]*\}|\*\s+as\s+[\w$]+)\s+from\s+["']([^"']+)["']/g;
const DYNAMIC = /\bimport\(\s*["']([^"']+)["']\s*\)/g;
const SAYS = /\buseT\(\s*["']([A-Za-z]+)["']\s*\)/g;
const COMMENTS = /\/\*[\s\S]*?\*\/|\/\/[^\n]*/g;

/** The names an import takes (`{ A, B as C }` → A, B), or ALL for a default, a namespace or a bare import. */
function namesOf(clause) {
  if (!clause) return ALL;
  const braces = clause.match(/\{([^}]*)\}/);
  if (!braces || clause.replace(braces[0], '').replace(/[\s,]/g, '') !== '') return ALL;
  return braces[1]
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part && !part.startsWith('type '))
    .map((part) => part.split(/\s+as\s+/)[0].trim());
}

/** A module's top-level statements, each with the name it exports (or null): a line at the margin opens one. */
function statementsOf(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const named = line.match(/^export\s+(?:default\s+)?(?:async\s+)?(?:const|let|var|function\*?|class)\s+([\w$]+)/);
    if (named || /^(?:export|import|const|let|var|function|async|class|type|interface|enum|declare)\b/.test(line)) out.push({ name: named?.[1] ?? null, text: line });
    else if (out.length) out[out.length - 1].text += `\n${line}`;
    else out.push({ name: null, text: line });
  }
  return out;
}

const modules = new Map();
/**
 * What one module reaches: its static imports (with the names taken), the dynamic imports of each export that is a door
 * of its own (`export const X = dynamic(() => import('./X'))`, named by nothing else in the module), the rest of its
 * dynamic imports, and the namespaces it says.
 */
export function moduleOf(path) {
  const known = modules.get(path);
  if (known) return known;
  const text = readFileSync(path, 'utf8');
  const imports = [];
  for (const [, clause, from, bare] of text.matchAll(IMPORT)) {
    const to = targetOf(path, from ?? bare);
    if (to) imports.push([to, namesOf(clause)]);
  }
  for (const [, from] of text.matchAll(REEXPORT)) {
    const to = targetOf(path, from);
    if (to) imports.push([to, ALL]);
  }
  const doors = new Map();
  const always = [];
  const statements = statementsOf(text);
  const bare = statements.map((statement) => statement.text.replace(COMMENTS, ''));
  statements.forEach((statement, i) => {
    const found = [...statement.text.matchAll(DYNAMIC)].map(([, from]) => targetOf(path, from)).filter(Boolean);
    if (!found.length) return;
    const name = statement.name;
    const named = name && bare.some((other, j) => j !== i && new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$')}(?![\\w$])`).test(other));
    if (name && !named) doors.set(name, [...(doors.get(name) ?? []), ...found]);
    else always.push(...found);
  });
  const module = { imports, doors, always, says: new Set([...text.matchAll(SAYS)].map(([, ns]) => ns)) };
  modules.set(path, module);
  return module;
}

/** Every module of the app a file reaches, through the doors it names. */
export function reach(entry) {
  const seen = new Map();
  const stack = [[entry, ALL]];
  while (stack.length) {
    const [path, names] = stack.pop();
    const had = seen.get(path);
    if (had === ALL) continue;
    const module = moduleOf(path);
    const fresh = (names === ALL ? [...module.doors.keys()] : names).filter((name) => !had?.has(name));
    if (had && names !== ALL && !fresh.length) continue;
    if (!had) {
      for (const [to, taken] of module.imports) stack.push([to, taken]);
      for (const to of module.always) stack.push([to, ALL]);
    }
    seen.set(path, names === ALL ? ALL : new Set([...(had ?? []), ...fresh]));
    for (const name of fresh) for (const to of module.doors.get(name) ?? []) stack.push([to, ALL]);
  }
  return [...seen.keys()];
}

const said = new Map();
/** The namespaces a file can say in the browser, through everything it reaches. */
export function saysOf(file) {
  let out = said.get(file);
  if (out) return out;
  out = new Set();
  for (const path of reach(join(APP, file))) for (const ns of moduleOf(path).says) out.add(ns);
  said.set(file, out);
  return out;
}

function filesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesUnder(join(dir, entry.name)) : [join(dir, entry.name)]));
}

/** The address a folder of the English site stands for: `app/(site)/docs/api` → `/docs/api`; route groups drop out. */
const addressOf = (dir) => `/${relative(SITE, dir).split(sep).filter((part) => part && !/^\(.*\)$/.test(part)).join('/')}`;

/**
 * The English site's pages and boundaries, as the code stands: each entry with the boundaries around it, outermost first
 * (a folder's `layout.tsx`, then the page's own `<Words>`), and each boundary's file and address.
 */
export function siteOf() {
  const files = filesUnder(SITE).filter((path) => /\.tsx$/.test(path));
  const boundaries = new Map();
  const problems = [];
  for (const path of files) {
    const name = path.split(sep).pop();
    if (name !== 'layout.tsx' && name !== 'page.tsx') continue;
    if (rel(path) === ROOT_LAYOUT) continue;
    const at = readFileSync(path, 'utf8').match(WORDS)?.[1];
    if (at === undefined) continue;
    const address = addressOf(dirname(path));
    if (at !== address) problems.push(`${rel(path)}: <Words at="${at}"> stands at ${address}`);
    if (boundaries.has(at)) problems.push(`${rel(path)}: a second boundary at ${at} (${boundaries.get(at).file})`);
    boundaries.set(at, { file: rel(path), dir: dirname(path), page: name === 'page.tsx' });
  }
  /* The root's own layout is the root's words; every other layout says its parts' inside the boundaries around it. */
  const entries = files
    .filter((path) => ENTRY.test(path.split(sep).pop()) && rel(path) !== ROOT_LAYOUT)
    .map((path) => {
      const around = [...boundaries.entries()]
        .filter(([, b]) => (b.page ? b.dir === dirname(path) && path.endsWith(`${sep}page.tsx`) : `${dirname(path)}${sep}`.startsWith(`${b.dir}${sep}`)))
        .sort(([, a], [, b]) => a.dir.length - b.dir.length || Number(a.page) - Number(b.page))
        .map(([at]) => at);
      return { file: rel(path), around };
    });
  return { entries, boundaries, problems };
}

/**
 * What the root hands every page, and what each boundary adds: the root's and the bar's words for every page; for each
 * boundary, what its pages say beyond the root's and the boundaries around it. A page with no boundary that says more
 * than the root is a problem: its section needs a `<Words>`.
 */
export function pageWords() {
  const { entries, boundaries, problems } = siteOf();
  const root = new Set([...saysOf(ROOT_LAYOUT), ...saysOf(BAR)]);
  const sets = new Map([...boundaries.keys()].map((at) => [at, new Set()]));
  const depth = (entry) => entry.around.length;
  for (const entry of [...entries].sort((a, b) => depth(a) - depth(b))) {
    const says = saysOf(entry.file);
    const given = new Set(root);
    for (const at of entry.around.slice(0, -1)) for (const ns of sets.get(at)) given.add(ns);
    const beyond = [...says].filter((ns) => !given.has(ns));
    if (!entry.around.length) {
      if (beyond.length) problems.push(`${entry.file} says ${beyond.join(', ')} beyond the root's words: give its section a layout with <Words at="…">`);
      continue;
    }
    const own = sets.get(entry.around.at(-1));
    for (const ns of beyond) own.add(ns);
  }
  const sorted = (set) => [...set].sort();
  return {
    root: sorted(root),
    boundaries: Object.fromEntries([...sets.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([at, set]) => [at, sorted(set)])),
    problems,
  };
}

/** A list of names, wrapped under `indent` at 120 columns. */
function listOf(names, indent) {
  const lines = [];
  let line = '';
  for (const name of names.map((ns) => `'${ns}'`)) {
    if (line && indent.length + line.length + name.length + 2 > 118) {
      lines.push(line);
      line = '';
    }
    line += line ? ` ${name},` : `${name},`;
  }
  if (line) lines.push(line);
  return lines.map((text) => `${indent}${text}`).join('\n');
}

/** The text of `i18n/page-words.ts`. */
export function pageWordsSource({ root, boundaries }) {
  const sections = Object.entries(boundaries)
    .map(([at, names]) => (names.length ? `  '${at}': [\n${listOf(names, '    ')}\n  ],` : `  '${at}': [],`))
    .join('\n');
  return `// Written by scripts/page-words.mjs from the code: run \`node scripts/page-words.mjs\` after a page's words change.
import type { Namespace } from './messages/index.ts';

/** The words the root of every page and the site's bar say: every page hands them to the browser. */
export const ROOT_WORDS = [
${listOf(root, '  ')}
] as const satisfies readonly Namespace[];

/** What each section's \`<Words at>\` adds for its pages, beyond the root's words and the sections' around it. */
export const PAGE_WORDS = {
${sections}
} as const satisfies Readonly<Record<string, readonly Namespace[]>>;

/** A section with words of its own. */
export type WordsAt = keyof typeof PAGE_WORDS;
`;
}

if (import.meta.main) {
  const words = pageWords();
  if (words.problems.length) {
    for (const problem of words.problems) console.error(`page-words: ${problem}`);
    process.exit(1);
  }
  writeFileSync(join(APP, OUT), pageWordsSource(words));
  console.log(`page-words: wrote ${OUT} — the root ${words.root.length} namespaces, ${Object.keys(words.boundaries).length} sections`);
}
