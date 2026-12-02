/**
 * Each chapter of rxn.gg/docs as Markdown: what `/docs/<chapter>.md` answers, what «Copy page» copies and what
 * `llms-full.txt` joins — for an AI agent, a chat or a person who wants the page as text. The same chapter the page
 * draws, in the page's language and on this deployment's switches (`standing`): every figure written in, every
 * disclosure open, each part's state beside its heading, each frame with its address and its description, each scheme in
 * words. Links are whole addresses. Pure, relative imports only.
 */

import { LOCALE_INFO, localePath, type Locale } from '../../i18n/config.ts';
import { format } from '../../i18n/icu.ts';
import { messagesOf } from '../../i18n/messages/index.ts';
import { SITE } from '../site.ts';
import { chapterOf } from './content/index.ts';
import { docFacts } from './facts.ts';
import { FEATURE_STATES, featureAt, featuresIn, isFeatureState, leastReadyOf, stateOf, type FeatureState } from './features.ts';
import type { DocBlock } from './model.ts';
import { DOC_SECTIONS, docPath, type DocSection } from './sections.ts';
import { shotSrc } from './shots.ts';
import { fill, piecesOf, plain, standing } from './text.ts';
import { updatedOf } from './updated.ts';

/** A chapter's Markdown at the English site's address: `/docs.md` for the introduction, `/docs/fees.md` for the rest. */
export const docMarkdownPath = (section: DocSection): string => `${docPath(section)}.md`;


type Env = Readonly<Record<string, string | undefined>>;

export function chapterMarkdown(locale: Locale, section: DocSection, env: Env = process.env): string {
  const { chapter, lang } = chapterOf(locale, section);
  const { values, flags } = docFacts(lang, env);
  const words = messagesOf(lang).docs;
  const intl = LOCALE_INFO[lang].intl;
  const url = (path: string) => `${SITE}${path === '/' ? '/' : path}`;
  // A link of the chapter's words: an address of the site in the page's language, whole; another site's as it is.
  const href = (path: string) => (/^https?:/.test(path) ? path : path.startsWith('#') ? `${url(localePath(locale, docPath(section)))}${path}` : url(localePath(locale, path.replace(/#.*$/, ''))) + (path.match(/#.*$/)?.[0] ?? ''));
  const say = (text: string) =>
    piecesOf(fill(text, values))
      .map((p) => (p.kind === 'text' ? p.text : p.kind === 'bold' ? `**${p.text}**` : p.kind === 'code' ? `\`${p.text}\`` : `[${p.text}](${href(p.href)})`))
      .join('');
  const flat = (text: string) => plain(fill(text, values));
  const cell = (text: string) => say(text).replace(/\|/g, '\\|');
  const stateWord = (state: FeatureState | null) => (state ? ` · ${words.states[state]}` : '');
  const stateAt = (id: string): FeatureState | null => {
    if (section === 'map') return isFeatureState(id) ? id : null;
    const feature = featureAt(section, id);
    return feature ? stateOf(feature, flags) : null;
  };
  const counts = FEATURE_STATES.map((state) => featuresIn(state, flags).length);

  const out: string[] = [];
  const block = (b: DocBlock, depth: number): void => {
    const h = (n: number) => '#'.repeat(Math.min(6, n + depth));
    if ('h2' in b) out.push(`${h(2)} ${say(b.h2)}${stateWord(b.feature ? leastReadyOf(b.feature, flags) : stateAt(b.id))}`);
    else if ('h3' in b) out.push(`${h(3)} ${say(b.h3)}`);
    else if ('p' in b) out.push(say(b.p));
    else if ('ul' in b) out.push(b.ul.map((x) => `- ${say(x)}`).join('\n'));
    else if ('ol' in b) out.push(b.ol.map((x, i) => `${i + 1}. ${say(x)}`).join('\n'));
    else if ('table' in b) out.push([`| ${b.table.head.map(cell).join(' | ')} |`, `|${b.table.head.map(() => ' --- |').join('')}`, ...b.table.rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n'));
    else if ('note' in b) out.push(`> **${words.notes[b.tone]}:** ${say(b.note)}`);
    else if ('more' in b) {
      out.push(`${h(3)} ${say(b.more)}`);
      for (const inner of b.body) block(inner, depth + 1);
    } else if ('figures' in b) out.push(b.figures.map((x) => `- **${say(x.figure)}** — ${say(x.label)}`).join('\n'));
    else if ('cards' in b) out.push(b.cards.map((c) => `- [${flat(c.title)}](${href(c.href)}) — ${say(c.text)}`).join('\n'));
    else if ('faq' in b) for (const f of b.faq) out.push(`${h(3)} ${say(f.q)}`, ...f.a.map(say));
    else if ('terms' in b) out.push(b.terms.map((x) => `- **${say(x.term)}** — ${say(x.def)}`).join('\n'));
    else if ('steps' in b) out.push(b.steps.map((x, i) => `${i + 1}. **${say(x.title)}** — ${say(x.text)}`).join('\n'));
    else if ('shot' in b) out.push(`![${flat(b.alt)}](${url(shotSrc(b.shot, lang))})`, `*${say(b.caption)}*`);
    else if ('scheme' in b) {
      // A scheme in words: its labels in order — the product map's with the count of each state.
      const labels = b.labels.map((label, i) => (b.scheme === 'states' ? `${say(label)}: ${counts[i] ?? 0}` : say(label)));
      out.push(labels.map((l) => `- ${l}`).join('\n'), `*${say(b.caption)}*`);
    } else if ('flow' in b) out.push(b.flow.map((x, i) => `${i + 1}. **${say(x.title)}** — ${say(x.text)}${x.feature ? stateWord(leastReadyOf(x.feature, flags)) : ''}`).join('\n'), `*${say(b.caption)}*`);
    else if ('map' in b) {
      const items = featuresIn(b.map, flags).map((feature) => {
        const own = standing(chapterOf(locale, feature.chapter).chapter.blocks, flags);
        const at = own.findIndex((x) => 'h2' in x && x.id === feature.anchor);
        const head = own[at];
        const line = at < 0 ? undefined : own.slice(at + 1).find((x) => 'p' in x || 'note' in x || 'h2' in x);
        const title = head && 'h2' in head ? flat(head.h2) : feature.id;
        const text = line && 'p' in line ? ` — ${say(line.p)}` : line && 'note' in line ? ` — ${say(line.note)}` : '';
        return `- [${title}](${href(`${docPath(feature.chapter)}#${feature.anchor}`)})${text}`;
      });
      out.push(items.length ? items.join('\n') : words.mapEmpty);
    } else if ('code' in b) out.push('```', fill(b.code, values), '```');
  };

  const date = new Intl.DateTimeFormat(intl, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(`${updatedOf(section)}T00:00:00Z`));
  out.push(`# ${say(chapter.title)}`, `> ${say(chapter.description)}`, say(chapter.lead), `${format(words.updated, { date }, intl)} · ${url(localePath(locale, docPath(section)))}`);
  for (const b of standing(chapter.blocks, flags)) block(b, 0);
  out.push(`---`, words.foot);
  return out.join('\n\n').replace(/\n{3,}/g, '\n\n') + '\n';
}

/**
 * The answer of a chapter's Markdown address (`app/docs.md`, `app/docs/<chapter>.md`, and their copies in each language):
 * the text, a day on the CDN, and the page named as its canonical address.
 */
export function markdownResponse(locale: Locale, section: DocSection): Response {
  return new Response(chapterMarkdown(locale, section), {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
      Link: `<${SITE}${localePath(locale, docPath(section))}>; rel="canonical"`,
    },
  });
}

/** Every chapter in English, in reading order, as one text: rxn.gg/llms-full.txt. */
export function docsMarkdown(env: Env = process.env): string {
  const head = [
    '# RXN Docs',
    '',
    `> Every chapter of ${SITE}/docs in English, in reading order, as Markdown — the same words the pages show on this site, with its switches. Each chapter is also at its own address: ${SITE}/docs.md for the introduction, ${SITE}/docs/<chapter>.md for the rest; the list of them is ${SITE}/llms.txt.`,
    '',
  ].join('\n');
  return [head, ...DOC_SECTIONS.map((section) => chapterMarkdown('en', section, env))].join('\n---\n\n');
}
