/**
 * The body of an article, in a small Markdown that can draw only what the desk writes, and draws it safely: every word
 * is escaped, nothing written as HTML is ever HTML, a link goes to https or to this site only.
 *
 * - `## Heading`, `### Smaller` (the page has its one H1: the title);
 * - paragraphs (lines together, a blank line between);
 * - `- item` and `1. item` lists; a table (`| a | b |`, then `| --- | --- |`);
 * - inline: `**strong**`, `` `code` ``, `[words](https://… or /path)`;
 * - fences of RXN's own: ```` ```figures ```` — lines of `value | what`, the desk's big numbers;
 *   ```` ```details Method ```` — the rest behind one quiet control, opened and read and closed;
 *   ```` ```shot <frame> ```` — a real frame of the terminal in the page's language, its one line `what is in it | caption`
 *   (`shots.ts`); ```` ```steps ```` — lines of `step | what happens`, a lesson at a glance;
 *   ```` ```tip Title ```` and ```` ```warn Title ```` — a note beside the text: a way to do it well, a way to lose money.
 * - a lesson's own: ```` ```step <frame> [phone frame] ```` — one step, its one line `what to do | what is
 *   in the frame`: numbered in order, one sentence of action over its frame of the web version — the same on every
 *   screen: a lesson teaches the web version first. A phone's frame is named only where the way differs on a phone
 *   (a wallet, a deposit, a Seeker), and is one tap away under the step; ```` ```wrong What can go wrong ```` — lines of `what you see | what to do`, two or three. A body with a
 *   step is a lesson of the standard (`lessonFaults`): three to six steps, one «what can go wrong», the numbers behind
 *   ```` ```details ````.
 *
 * Anything else stops the article with the line that broke it (`checkArticle`), so the editor learns it before a reader.
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Locale } from '../../i18n/config.ts';
import { isShot, type ShotId, shotSize, shotSrc } from './shots.ts';

export class MarkdownError extends Error {
  constructor(where: string, why: string) {
    super(`${where}: ${why}`);
    this.name = 'MarkdownError';
  }
}

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Text as HTML text or an attribute's value: nothing in it opens a tag or closes a quote. */
export const esc = (text: string): string => text.replace(/[&<>"']/g, (c) => ESC[c]);

/** The anchor of a heading: its words, lower-case, joined by «-» — in any language's letters. */
export const anchorOf = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');

const CHEVRON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg>';

/** A link's address: https elsewhere, or a path on this site — never `javascript:`, `data:` or `//elsewhere`. */
function hrefOf(url: string, where: string): { href: string; out: boolean } {
  // A path on this site: never `//host` nor `/\\host`, which a browser reads as another site.
  if (/^\/(?![/\\])[^\s\\]*$/.test(url)) return { href: url, out: false };
  if (url.startsWith('/')) throw new MarkdownError(where, `«${url}» is not a path on this site`);
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new MarkdownError(where, `«${url}» is not an address`);
  }
  if (parsed.protocol !== 'https:') throw new MarkdownError(where, `«${url}»: links go to https or to this site`);
  if (parsed.hostname === 'rxn.gg') return { href: `${parsed.pathname}${parsed.search}${parsed.hash}`, out: false };
  return { href: parsed.href, out: true };
}

/** One line's words: escaped, with strong, code and links. */
export function inline(text: string, where = 'text'): string {
  let out = '';
  let last = 0;
  for (const m of text.matchAll(/`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*/g)) {
    out += esc(text.slice(last, m.index));
    if (m[1] !== undefined) out += `<code>${esc(m[1])}</code>`;
    else if (m[2] !== undefined) {
      const { href, out: away } = hrefOf(m[3], where);
      out += away ? `<a href="${esc(href)}" rel="noopener noreferrer" target="_blank">${esc(m[2])}</a>` : `<a href="${esc(href)}">${esc(m[2])}</a>`;
    } else out += `<strong>${esc(m[4])}</strong>`;
    last = m.index + m[0].length;
  }
  return out + esc(text.slice(last));
}

const cells = (line: string): string[] =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());

/** A frame of the terminal: in the page's language, its size held, the whole of it one tap away. */
function frame(id: string, inner: readonly string[], at: string, locale: Locale): string {
  if (!isShot(id)) throw new MarkdownError(at, `no frame «${id}»`);
  const lines = inner.filter((l) => l.trim());
  const [alt, caption, ...rest] = (lines[0] ?? '').split('|').map((part) => part.trim());
  if (lines.length !== 1 || !alt || !caption || rest.length) throw new MarkdownError(at, 'a frame is one line: «what is in it | caption»');
  /* The place it holds is its size in the page's language; how it stands is the frame's own, the same in every language. */
  const [width, height] = shotSize(id, locale);
  const [ownWidth, ownHeight] = shotSize(id);
  const src = esc(shotSrc(id, locale));
  const kind = ownWidth < 800 ? (ownHeight > ownWidth * 1.6 ? ' phone' : ' narrow') : '';
  return `<figure class="frame${kind}"><a href="${src}" target="_blank" rel="noopener"><img src="${src}" width="${width}" height="${height}" alt="${esc(alt)}" loading="lazy" decoding="async"></a><figcaption>${inline(caption, at)}</figcaption></figure>`;
}

/** The words a lesson's step says under its frame, in the page's language: the way to the phone's frame, where it has one. */
export type StepWords = Readonly<{ phone: string }>;
const STEP_WORDS: StepWords = { phone: 'On a phone' };

/** A frame of a step, as a link to the whole of it. */
function stepFrame(id: ShotId, cls: string, alt: string, locale: Locale): string {
  const [width, height] = shotSize(id, locale);
  const src = esc(shotSrc(id, locale));
  return `<a class="${cls}" href="${src}" target="_blank" rel="noopener"><img src="${src}" width="${width}" height="${height}" alt="${esc(alt)}" loading="lazy" decoding="async"></a>`;
}

/**
 * How wide a step's frame stands: a frame is taken at two pixels a point, so one narrower than the column is a window or
 * a menu — held near its own size (`narrow`, `mid`), never stretched across the column until it blurs.
 */
const stepKind = (id: ShotId): string => {
  const [width] = shotSize(id);
  return width < 800 ? ' narrow' : width < 1200 ? ' mid' : '';
};

/** What a step's fence names. */
const STEP_NAMES = 'a step names its frame of the web version, and a phone’s only where the way differs: ```step <frame> [phone frame]';

/**
 * Whether a line says more than one sentence: a stop, then more words — a Latin stop and a space, or a stop of Chinese and
 * Japanese (`。`, `！`, `？`, and their half- and full-width kin), which needs no space before the next sentence.
 */
export const twoSentences = (text: string): boolean => /[.!?]["’»)]?\s+\S/.test(text) || /[。｡！？．][」』"”’»)）]?\s*\S/u.test(text);

/**
 * Whether a step's sentence says a number: a digit of any script (`7`, `７`, a circled `①`, a Roman `Ⅻ`) — but not the
 * frame's mark it points at, `(1)` or `（１）`.
 */
export const saysNumber = (text: string): boolean => /\p{N}/u.test(text.replace(/[(（][1-9１-９][)）]/g, ''));

/**
 * A step of a lesson: its number, one sentence of what to do, and its frame of the web version — the same on
 * a computer and on a phone: a lesson teaches the web version first. Where the way differs on a phone, the step names
 * that frame too, and it is one tap away under the step. The sentence holds no number: numbers go behind ```details.
 * Each frame carries the step's number and an arrow or a box on what to press (the frames' script).
 */
function step(n: number, ids: string, inner: readonly string[], at: string, locale: Locale, words: StepWords): string {
  const [desk, phone, ...more] = ids.trim().split(/\s+/);
  if (!desk || more.length) throw new MarkdownError(at, STEP_NAMES);
  if (!isShot(desk)) throw new MarkdownError(at, `no frame «${desk}»`);
  if (phone !== undefined && !isShot(phone)) throw new MarkdownError(at, `no frame «${phone}»`);
  const lines = inner.filter((l) => l.trim());
  const [does, alt, ...rest] = (lines[0] ?? '').split('|').map((part) => part.trim());
  if (lines.length !== 1 || !does || !alt || rest.length) throw new MarkdownError(at, 'a step is one line: «what to do | what is in the frame»');
  if (twoSentences(does)) throw new MarkdownError(at, 'a step is one sentence of what to do');
  if (saysNumber(does)) throw new MarkdownError(at, 'a step says no number: numbers go behind ```details');
  const caption = phone === undefined ? '' : `<figcaption><a class="to-phone" href="${esc(shotSrc(phone, locale))}" target="_blank" rel="noopener">${esc(words.phone)}</a></figcaption>`;
  return `<section class="step" id="step-${n}"><h3 class="step-do"><b class="step-n" aria-hidden="true">${n}</b><span>${inline(does, at)}</span></h3><figure class="frame step-frame${stepKind(desk)}">${stepFrame(desk, 'on-desk', alt, locale)}${caption}</figure></section>`;
}

/** Fences a body opens, by name and what follows it: for the standard's count. */
const fencesOf = (source: string) => [...source.replace(/\r\n?/g, '\n').matchAll(/^```([a-z]+)(?:[ \t]+(.+))?\n([\s\S]*?)^```$/gm)].map((m) => ({ kind: m[1]!, rows: m[3]!.split('\n').filter((l) => l.trim()).length }));

/** How many steps a lesson of the standard has, at least and at most. */
export const LESSON_STEPS = { min: 3, max: 6 } as const;
/** How many cases its «what can go wrong» names. */
export const LESSON_WRONG = { min: 2, max: 3 } as const;

/**
 * What a body with a step lacks of the lesson's standard: three to six steps, one «what can go wrong» of two
 * or three cases, and the explanations and numbers behind at least one ```details. A body with no step is no lesson of
 * the standard: nothing. Pure.
 */
export function lessonFaults(source: string): string[] {
  const fences = fencesOf(source);
  const steps = fences.filter((f) => f.kind === 'step').length;
  if (!steps) return [];
  const faults: string[] = [];
  if (steps < LESSON_STEPS.min || steps > LESSON_STEPS.max) faults.push(`a lesson has ${LESSON_STEPS.min} to ${LESSON_STEPS.max} steps, this one ${steps}`);
  const wrong = fences.filter((f) => f.kind === 'wrong');
  if (wrong.length !== 1) faults.push('a lesson has one ```wrong block: what can go wrong');
  else if (wrong[0]!.rows < LESSON_WRONG.min || wrong[0]!.rows > LESSON_WRONG.max) faults.push(`what can go wrong names ${LESSON_WRONG.min} or ${LESSON_WRONG.max} cases`);
  if (!fences.some((f) => f.kind === 'details')) faults.push('a lesson keeps its explanations and numbers behind ```details');
  return faults;
}

/** The body as HTML. `where` names the article in an error; `locale` — whose frames it shows; `words` — a step's, in its language. */
export function renderMarkdown(source: string, where = 'body', { nested = false, locale = 'en' as Locale, words = STEP_WORDS } = {}): string {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let steps = 0;
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push(`<p>${inline(para.join(' '), where)}</p>`);
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const at = `${where}, line ${i + 1}`;
    const fence = /^```([a-z]+)(?:[ \t]+(.+))?$/.exec(line);
    if (fence) {
      flush();
      const inner: string[] = [];
      for (i++; i < lines.length && lines[i] !== '```'; i++) inner.push(lines[i]);
      if (i >= lines.length) throw new MarkdownError(at, 'a fence that never closes');
      if (fence[1] === 'figures') {
        const rows = inner.filter((l) => l.trim()).map((l) => {
          const [value, what, ...rest] = l.split('|').map((part) => part.trim());
          if (!value || !what || rest.length) throw new MarkdownError(at, 'a figure is «value | what»');
          return `<div class="figure"><b>${inline(value, at)}</b><span>${inline(what, at)}</span></div>`;
        });
        if (!rows.length) throw new MarkdownError(at, 'figures without a figure');
        out.push(`<div class="figures">${rows.join('')}</div>`);
      } else if (fence[1] === 'details') {
        if (nested) throw new MarkdownError(at, 'details inside details');
        if (!fence[2]) throw new MarkdownError(at, 'details need a title: ```details Method');
        out.push(`<details class="details"><summary>${inline(fence[2].trim(), at)}${CHEVRON}</summary><div class="details-in">${renderMarkdown(inner.join('\n'), at, { nested: true, locale })}</div></details>`);
      } else if (fence[1] === 'shot') {
        if (!fence[2]) throw new MarkdownError(at, 'a frame names itself: ```shot first-trade-ticket');
        out.push(frame(fence[2].trim(), inner, at, locale));
      } else if (fence[1] === 'steps') {
        const rows = inner.filter((l) => l.trim()).map((l) => {
          const [step, what, ...rest] = l.split('|').map((part) => part.trim());
          if (!step || !what || rest.length) throw new MarkdownError(at, 'a step is «step | what happens»');
          return `<li><b>${inline(step, at)}</b><span>${inline(what, at)}</span></li>`;
        });
        if (rows.length < 2) throw new MarkdownError(at, 'steps need two steps at least');
        out.push(`<ol class="route">${rows.join('')}</ol>`);
      } else if (fence[1] === 'step') {
        if (nested) throw new MarkdownError(at, 'a step inside a block');
        if (!fence[2]) throw new MarkdownError(at, STEP_NAMES);
        out.push(step(++steps, fence[2], inner, at, locale, words));
      } else if (fence[1] === 'wrong') {
        if (nested) throw new MarkdownError(at, 'what can go wrong inside a block');
        if (!fence[2]) throw new MarkdownError(at, 'what can go wrong needs a title: ```wrong What can go wrong');
        const rows = inner.filter((l) => l.trim()).map((l) => {
          const [see, act, ...rest] = l.split('|').map((part) => part.trim());
          if (!see || !act || rest.length) throw new MarkdownError(at, 'a case is «what you see | what to do»');
          return `<li><b>${inline(see, at)}</b><span>${inline(act, at)}</span></li>`;
        });
        if (!rows.length) throw new MarkdownError(at, 'what can go wrong without a case');
        const title = fence[2].trim();
        out.push(`<section class="wrong"><h2 id="${esc(anchorOf(title))}">${inline(title, at)}</h2><ul>${rows.join('')}</ul></section>`);
      } else if (fence[1] === 'tip' || fence[1] === 'warn') {
        if (nested) throw new MarkdownError(at, 'a note inside a note');
        if (!fence[2]) throw new MarkdownError(at, 'a note needs a title: ```tip Before you send');
        out.push(`<aside class="callout ${fence[1]}"><b>${inline(fence[2].trim(), at)}</b>${renderMarkdown(inner.join('\n'), at, { nested: true, locale })}</aside>`);
      } else throw new MarkdownError(at, `no fence «${fence[1]}»: figures, details, shot, steps, step, wrong, tip or warn`);
      continue;
    }
    if (line.startsWith('```')) throw new MarkdownError(at, 'a fence names what it is: figures, details, shot, steps, step, wrong, tip or warn');
    if (!line.trim()) {
      flush();
      continue;
    }
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading) {
      flush();
      if (heading[1].length < 2 || heading[1].length > 3) throw new MarkdownError(at, 'headings are ## and ###: the title is the one H1');
      const tag = heading[1].length === 2 ? 'h2' : 'h3';
      out.push(`<${tag} id="${esc(anchorOf(heading[2]))}">${inline(heading[2].trim(), at)}</${tag}>`);
      continue;
    }
    const bullet = /^(-|\d+\.)\s+(.+)$/.exec(line);
    if (bullet) {
      flush();
      const ordered = bullet[1] !== '-';
      const items: string[] = [];
      for (; i < lines.length; i++) {
        const item = /^(-|\d+\.)\s+(.+)$/.exec(lines[i]);
        if (!item || (item[1] !== '-') !== ordered) break;
        items.push(`<li>${inline(item[2], `${where}, line ${i + 1}`)}</li>`);
      }
      i--;
      out.push(ordered ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`);
      continue;
    }
    if (line.trimStart().startsWith('|')) {
      flush();
      const rows: string[] = [];
      for (; i < lines.length && lines[i].trimStart().startsWith('|'); i++) rows.push(lines[i]);
      i--;
      if (rows.length < 3 || !/^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/.test(rows[1].trim())) throw new MarkdownError(at, 'a table is a head row, a «| --- |» row and its rows');
      const head = cells(rows[0]);
      const body = rows.slice(2).map(cells);
      if (body.some((r) => r.length !== head.length)) throw new MarkdownError(at, 'every row of a table has as many cells as its head');
      out.push(
        `<div class="table"><table><thead><tr>${head.map((c) => `<th scope="col">${inline(c, at)}</th>`).join('')}</tr></thead><tbody>${body
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c, at)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`,
      );
      continue;
    }
    if (/^\s*</.test(line) && /<\/?[a-z]/i.test(line)) throw new MarkdownError(at, 'no HTML in an article: the page draws it');
    para.push(line.trim());
  }
  flush();
  return out.join('\n');
}

/** The words of a body without its marks: for a feed's summary and for counting. */
export function plainOf(source: string): string {
  return source
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*`#|>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
