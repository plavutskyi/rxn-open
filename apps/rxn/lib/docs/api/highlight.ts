/**
 * The colours of code on rxn.gg/docs/api, by RXN's own hand: a sample or an answer cut into pieces — text,
 * a string, a number, a word of the language, a comment, a key — which the page draws as spans. No library and nothing
 * loaded: the site's policy lets in no script but its own (`lib/csp.ts`), and four small grammars are all the page shows.
 * Nothing is dropped or changed: the pieces put together are the code as it was (a test holds it).
 *
 * Pure, no imports: it rides in the browser's bundle.
 */

export type CodeLang = 'curl' | 'ts' | 'py' | 'json';
export type TokenKind = 'text' | 'string' | 'number' | 'keyword' | 'comment' | 'key' | 'mark';
export type Token = Readonly<{ kind: TokenKind; text: string }>;

const WORDS: Readonly<Record<CodeLang, ReadonlySet<string>>> = {
  curl: new Set(['curl']),
  ts: new Set(['const', 'let', 'await', 'async', 'if', 'else', 'throw', 'new', 'return', 'import', 'from', 'export', 'function', 'true', 'false', 'null', 'undefined']),
  py: new Set(['import', 'from', 'as', 'if', 'else', 'for', 'in', 'with', 'return', 'raise', 'def', 'True', 'False', 'None']),
  json: new Set(['true', 'false', 'null']),
};

/** One piece at the scanner's place, tried in this order: a comment, a string, a number, a word, a mark — else a letter of text. */
const PIECE: Readonly<Record<CodeLang, RegExp>> = {
  curl: /(?<comment>#[^\n]*)|(?<string>"(?:[^"\\\n]|\\.)*"|'[^'\n]*')|(?<flag>-{1,2}[A-Za-z][\w-]*)|(?<word>[A-Za-z_][\w-]*)/y,
  ts: /(?<comment>\/\/[^\n]*)|(?<string>"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|(?<number>\b\d+(?:\.\d+)?\b)|(?<word>[A-Za-z_$][\w$]*)|(?<mark>[{}()[\];,.:=!<>+\-*/?&|])/y,
  py: /(?<comment>#[^\n]*)|(?<string>"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(?<number>\b\d+(?:\.\d+)?\b)|(?<word>[A-Za-z_]\w*)|(?<mark>[{}()[\],.:=])/y,
  json: /(?<string>"(?:[^"\\\n]|\\.)*")|(?<number>-?\b\d+(?:\.\d+)?(?:[eE][-+]?\d+)?\b)|(?<word>[A-Za-z]+)|(?<mark>[{}[\],:])/y,
};

/** The code cut into pieces, in order; put together again they are the code. */
export function tokensOf(code: string, lang: CodeLang): Token[] {
  const out: Token[] = [];
  const push = (kind: TokenKind, text: string) => {
    const last = out[out.length - 1];
    if (last && last.kind === kind && (kind === 'text' || kind === 'mark')) out[out.length - 1] = { kind, text: last.text + text };
    else out.push({ kind, text });
  };
  const piece = new RegExp(PIECE[lang].source, 'y');
  let at = 0;
  while (at < code.length) {
    piece.lastIndex = at;
    const match = piece.exec(code);
    if (!match || match[0].length === 0) {
      push('text', code[at]!);
      at += 1;
      continue;
    }
    const groups = match.groups ?? {};
    const text = match[0];
    if (groups.comment !== undefined) push('comment', text);
    else if (groups.string !== undefined) {
      /* In an answer a string before a colon is a field's name. */
      const key = lang === 'json' && /^\s*:/.test(code.slice(at + text.length));
      push(key ? 'key' : 'string', text);
    } else if (groups.number !== undefined) push('number', text);
    else if (groups.flag !== undefined) push('keyword', text);
    else if (groups.word !== undefined) push(WORDS[lang].has(text) ? 'keyword' : 'text', text);
    else push('mark', text);
    at += text.length;
  }
  return out;
}

/** An answer's text as the page shows it: JSON set out two spaces a level; anything that is not JSON, as it came. */
export function prettyJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}
