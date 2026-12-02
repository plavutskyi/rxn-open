import type { ReactNode } from 'react';
import { LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import { getFormat, getT } from '@/i18n/server';
import { API_DOCS_AFTER, API_DOCS_PATH } from '@/lib/docs/api/catalog';
import { apiSearchEntries } from '@/lib/docs/api/meta';
import { chapterOf, docsIndexOf } from '@/lib/docs/content';
import { docFacts } from '@/lib/docs/facts';
import { FEATURE_STATES, featureAt, featuresIn, isFeatureState, leastReadyOf, stateOf, type Feature, type FeatureState } from '@/lib/docs/features';
import type { DocBlock, DocFeature } from '@/lib/docs/model';
import { DOC_GROUPS, docPath, neighboursOf, type DocSection } from '@/lib/docs/sections';
import { updatedOf } from '@/lib/docs/updated';
import { docsStructuredData } from '@/lib/docs/meta';
import { docMarkdownPath } from '@/lib/docs/markdown';
import { shotSrc, shotWidth, DOC_SHOTS } from '@/lib/docs/shots';
import { fill, glanceWords, piecesOf, plain, standing } from '@/lib/docs/text';
import { jsonLd } from '@/lib/site';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { CopyAddress } from './CopyAddress';
import { CopyPage } from './CopyPage';
import { DocsSearch } from './DocsSearch';
import { LegacyHash } from './LegacyHash';
import { Scheme } from './Scheme';
import { StateMark } from './StateMark';
import s from './docs.module.css';

/**
 * rxn.gg/docs — one chapter of the docs: the menu of every chapter with the search on the left, the chapter in
 * the middle, its parts on the right on a wide screen; on a phone the menu folds into one bar above the text and the
 * parts run in one row under the heading. A chapter opens at a glance: what it is in one sentence, three steps,
 * a picture; each part says its point in a line, the rest behind «more». The page is whole as the server draws it — the
 * menu, the parts and every disclosure work without a script; the script adds the search. Every figure comes from the code (`lib/docs/facts.ts`), every word from the chapter in the page's language, or
 * in English under a mark where it is not translated yet (`lib/docs/content`).
 */

type Say = (text: string) => ReactNode;

export function Docs({ locale, section }: { locale: Locale; section: DocSection }) {
  const t = getT(locale, 'docs');
  const f = getFormat(locale);
  const { values, flags } = docFacts(locale);
  const { chapter, lang } = chapterOf(locale, section);
  const to = (path: string) => localePath(locale, path);
  const href = (path: string) => (/^https?:/.test(path) ? path : path.startsWith('#') ? path : to(path.replace(/#.*$/, '')) + (path.match(/#.*$/)?.[0] ?? ''));

  // A text with its figures and its marks, as the page draws it.
  const say: Say = (text) =>
    piecesOf(fill(text, values)).map((p, i) => {
      if (p.kind === 'text') return p.text;
      if (p.kind === 'bold') return <b key={i}>{p.text}</b>;
      if (p.kind === 'code') return <code key={i}>{p.text}</code>;
      const out = /^https?:/.test(p.href);
      return (
        <a key={i} className={s.link} href={href(p.href)} {...(out ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
          {p.text}
          {out && <span aria-hidden="true"> ↗</span>}
        </a>
      );
    });
  const words = (text: string) => plain(fill(text, values));

  const blocks = standing(chapter.blocks, flags);
  const parts = blocks.flatMap((b) => ('h2' in b ? [{ id: b.id, title: words(b.h2) }] : []));
  const { prev, next } = neighboursOf(section);
  // Reading time of what shows at a glance: words for languages that space them, characters for Chinese and Japanese.
  const text = glanceWords({ ...chapter, blocks }).map(words).join(' ');
  const CJK = /[぀-ヿ㐀-鿿]/g;
  const cjk = (text.match(CJK) ?? []).length;
  const minutes = Math.max(1, Math.round(text.replace(CJK, '').split(/\s+/).filter(Boolean).length / 220 + cjk / 500));
  // Every part of every chapter, and the API reference's routes: a search for «funding» finds its route too.
  const index = [...docsIndexOf(locale, values, flags), ...apiSearchEntries(locale)];
  const menuExtra = { after: API_DOCS_AFTER, href: to(API_DOCS_PATH), title: getT(locale, 'apiDocs')('title') };
  // The chapter's opening: its three steps beside their picture on a wide column, one under the other on a phone.
  const glance = blocks.length > 1 && 'steps' in blocks[0] && ['shot', 'scheme', 'flow'].some((k) => k in blocks[1]);
  // A feature's state beside its heading, read from this deployment's switches; on the map, a state's own group.
  const stateWords = (state: FeatureState) => ({ state, word: t(`states.${state}`), hint: t(`stateHints.${state}`), label: t('stateLabel') });
  const stateAt = (id: string): FeatureState | null => {
    if (section === 'map') return isFeatureState(id) ? id : null;
    const feature = featureAt(section, id);
    return feature ? stateOf(feature, flags) : null;
  };
  // A feature another chapter describes, named by a heading or a box of a flow here: its state, as the map reads
  // it; of several a step needs at once, the least ready.
  const stateOfFeature = (ids: DocFeature): StateWords | null => {
    const state = leastReadyOf(ids, flags);
    return state ? stateWords(state) : null;
  };
  // The map's line for a feature: its part's heading and the line under it, in the page's language.
  const mapItem = (feature: Feature) => {
    const own = chapterOf(locale, feature.chapter).chapter;
    const parts = standing(own.blocks, flags);
    const at = parts.findIndex((b) => 'h2' in b && b.id === feature.anchor);
    const head = parts[at];
    // Its line, or the note that stands in its place where a switch is off.
    const line = at < 0 ? undefined : parts.slice(at + 1).find((b) => 'p' in b || 'note' in b || 'h2' in b);
    return {
      id: feature.id,
      href: href(`${docPath(feature.chapter)}#${feature.anchor}`),
      title: head && 'h2' in head ? words(head.h2) : feature.id,
      line: line && 'p' in line ? words(line.p) : line && 'note' in line ? words(line.note) : '',
      chapter: words(own.title),
    };
  };
  const mapHead = { feature: t('mapFeature'), where: t('mapWhere') };
  const map = (state: FeatureState) => ({ items: featuresIn(state, flags).map(mapItem), empty: t('mapEmpty'), count: (n: number) => t('mapCount', { n }), head: mapHead });
  // How many features stand in each state on this deployment: the product map's scheme counts the same list as its tables.
  const counts = FEATURE_STATES.map((state) => featuresIn(state, flags).length);
  const common = { say, anchor: t('anchor'), notes: (tone: 'info' | 'warn' | 'off') => t(`notes.${tone}`), copy: { copy: t('copy'), copied: t('copied'), label: t('copyLabel'), command: t('copyCommand') }, values, go: href, lang, stateAt: (id: string) => { const state = stateAt(id); return state ? stateWords(state) : null; }, stateOfFeature, map, counts };
  const titleOf = (id: DocSection) => words(chapterOf(locale, id).chapter.title);
  // A part whose heading already wears a state short of «Works now» says «not switched on yet» twice: the badge and the
  // note. Where the part has its own line and its «more», the note steps inside that «more»; a part whose only
  // line is the note keeps it on view.
  const quietOff = (part: Part): Part => {
    const head = part.blocks[0];
    if (!head || !('h2' in head)) return part;
    const state = head.feature ? stateOfFeature(head.feature)?.state : stateAt(head.id);
    if (!state || state === 'live') return part;
    const off = part.blocks.filter((b) => 'note' in b && b.tone === 'off');
    const more = part.blocks.findIndex((b) => 'more' in b);
    if (off.length === 0 || more < 0 || !part.blocks.some((b) => 'p' in b)) return part;
    return {
      ...part,
      blocks: part.blocks.flatMap((b, i) => (off.includes(b) ? [] : i === more && 'more' in b ? [{ ...b, body: [...off, ...b.body] }] : [b])),
    };
  };

  return (
    <div className={s.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}'}</style>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(docsStructuredData(locale, section, words(chapter.title), words(chapter.description))) }} />
      <SiteHeader here="docs" />
      {section === 'intro' && <LegacyHash locale={locale} />}

      <div className={s.shell}>
        <aside className={s.side}>
          <DocsSearch entries={index} />
          <details className={s.menuFold}>
            <summary>
              <span>{t('menuButton')}</span>
              <b>{words(chapter.title)}</b>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
              </svg>
            </summary>
            <Menu locale={locale} here={section} titleOf={titleOf} label={t('menu')} group={(g) => t(`groups.${g}`)} extra={menuExtra} />
          </details>
          <div className={s.menuWide}>
            <Menu locale={locale} here={section} titleOf={titleOf} label={t('menu')} group={(g) => t(`groups.${g}`)} extra={menuExtra} />
          </div>
        </aside>

        <main className={s.main} lang={lang === locale ? undefined : LOCALE_INFO[lang].tag}>
          <nav className={s.crumbs} aria-label="Breadcrumb">
            <a href={to('/docs')}>{t('name')}</a>
            {section !== 'intro' && (
              <>
                <span aria-hidden="true">/</span>
                <span aria-current="page">{words(chapter.title)}</span>
              </>
            )}
          </nav>
          {lang !== locale && (
            <p className={s.fallback} lang={LOCALE_INFO[locale].tag}>
              {t('fallback', { language: LOCALE_INFO[locale].name })}
            </p>
          )}
          <h1 className={s.h1}>{say(chapter.title)}</h1>
          <p className={s.lead}>{say(chapter.lead)}</p>
          <div className={s.metaRow} lang={LOCALE_INFO[locale].tag}>
            <p className={s.meta}>
              {t('updated', { date: f.date(Date.parse(`${updatedOf(section)}T00:00:00Z`), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) })}
              <span aria-hidden="true"> · </span>
              {t('readTime', { n: minutes })}
            </p>
            <CopyPage src={to(docMarkdownPath(section))} words={{ copy: t('copyPage'), copied: t('copied'), label: t('copyPageLabel'), markdown: t('markdown'), markdownLabel: t('markdownLabel') }} />
          </div>

          {parts.length > 2 && (
            <nav className={s.chips} aria-label={t('onThisPage')} lang={lang === locale ? undefined : LOCALE_INFO[lang].tag}>
              <ol>
                {parts.map((part) => (
                  <li key={part.id}>
                    <a href={`#${part.id}`}>{part.title}</a>
                  </li>
                ))}
              </ol>
            </nav>
          )}

          <div className={s.prose}>
            {glance && (
              <div className={s.glance}>
                {blocks.slice(0, 2).map((block, i) => (
                  <Block key={i} block={block} {...common} eager />
                ))}
              </div>
            )}
            {/* Each part — its heading, its line, its picture and its «more» — as a card of its own: the chapter
                reads as short blocks one under the other, never one long stream of text. */}
            {partsOf(blocks.slice(glance ? 2 : 0)).map(quietOff).map((part, i) =>
              part.head ? (
                <section key={i} className={s.part} aria-labelledby={part.head}>
                  {part.blocks.map((block, j) => (
                    <Block key={j} block={block} {...common} />
                  ))}
                </section>
              ) : (
                part.blocks.map((block, j) => <Block key={`${i}-${j}`} block={block} {...common} />)
              ),
            )}
          </div>

          <nav className={s.pager} aria-label={`${t('prev')} / ${t('next')}`} lang={LOCALE_INFO[locale].tag}>
            {prev ? (
              <a className={s.pagePrev} href={to(docPath(prev))} rel="prev">
                <span>← {t('prev')}</span>
                <b>{titleOf(prev)}</b>
              </a>
            ) : (
              <span />
            )}
            {next && (
              <a className={s.pageNext} href={to(docPath(next))} rel="next">
                <span>{t('next')} →</span>
                <b>{titleOf(next)}</b>
              </a>
            )}
          </nav>
          <p className={s.foot} lang={LOCALE_INFO[locale].tag}>
            {t('foot')}
          </p>
        </main>

        {parts.length > 1 && (
          <nav className={s.parts} aria-label={t('onThisPage')}>
            <p>{t('onThisPage')}</p>
            <ol>
              {parts.map((part) => (
                <li key={part.id}>
                  <a href={`#${part.id}`}>{part.title}</a>
                </li>
              ))}
            </ol>
          </nav>
        )}
      </div>

      <SiteFooter locale={locale} />
    </div>
  );
}

/** A chapter's blocks cut into its parts: each from its heading to the next; what stands before the first heading, on its own. */
type Part = Readonly<{ head: string | null; blocks: DocBlock[] }>;
function partsOf(blocks: readonly DocBlock[]): Part[] {
  const parts: { head: string | null; blocks: DocBlock[] }[] = [];
  for (const block of blocks) {
    if ('h2' in block) parts.push({ head: block.id, blocks: [block] });
    else if (parts.length > 0) parts[parts.length - 1].blocks.push(block);
    else parts.push({ head: null, blocks: [block] });
  }
  return parts;
}

/** The menu of chapters; `extra` — a page of the docs that is no chapter (the API reference), listed under the chapter it belongs to. */
function Menu({ locale, here, titleOf, label, group, extra }: { locale: Locale; here: DocSection; titleOf: (id: DocSection) => string; label: string; group: (id: (typeof DOC_GROUPS)[number]['id']) => string; extra: Readonly<{ after: DocSection; href: string; title: string }> }) {
  return (
    <nav className={s.menu} aria-label={label}>
      {DOC_GROUPS.map((g) => (
        <div key={g.id} className={s.group}>
          <p>{group(g.id)}</p>
          <ul>
            {g.sections.flatMap((id) => [
              <li key={id}>
                <a href={localePath(locale, docPath(id))} aria-current={id === here ? 'page' : undefined}>
                  {titleOf(id)}
                </a>
              </li>,
              ...(id === extra.after
                ? [
                    <li key={extra.href}>
                      <a className={s.menuSub} href={extra.href}>
                        {extra.title}
                      </a>
                    </li>,
                  ]
                : []),
            ])}
          </ul>
        </div>
      ))}
    </nav>
  );
}

type StateWords = Readonly<{ state: FeatureState; word: string; hint: string; label: string }>;
type MapItem = Readonly<{ id: string; href: string; title: string; line: string; chapter: string }>;
type BlockProps = Readonly<{
  block: DocBlock;
  say: Say;
  anchor: string;
  notes: (tone: 'info' | 'warn' | 'off') => string;
  copy: Readonly<{ copy: string; copied: string; label: string; command: string }>;
  values: Readonly<Record<string, string>>;
  go: (path: string) => string;
  lang: Locale;
  stateAt: (id: string) => StateWords | null;
  stateOfFeature: (ids: DocFeature) => StateWords | null;
  map: (state: FeatureState) => Readonly<{ items: readonly MapItem[]; empty: string; count: (n: number) => string; head: Readonly<{ feature: string; where: string }> }>;
  counts: readonly number[];
  eager?: boolean;
}>;

/** A feature's state: one word and a mark of its own shape, so it reads at a glance and without colour. */
export function StateBadge({ words }: { words: StateWords }) {
  return (
    <span className={`${s.state} ${s[`state_${words.state}`]}`} title={words.hint}>
      <span className={s.visuallyHidden}>{words.label}: </span>
      <StateMark state={words.state} className={s.stateMark} />
      {words.word}
    </span>
  );
}

function Block({ block, say, anchor, notes, copy, values, go, lang, stateAt, stateOfFeature, map, counts, eager = false }: BlockProps): ReactNode {
  if ('h2' in block) {
    const state = block.feature ? stateOfFeature(block.feature) : stateAt(block.id);
    return (
      <h2 className={s.h2} id={block.id}>
        {say(block.h2)}
        {state && <StateBadge words={state} />}
        <a className={s.anchor} href={`#${block.id}`} aria-label={anchor}>
          #
        </a>
      </h2>
    );
  }
  if ('map' in block) {
    // A table, not a wall of cards: the feature and the chapter that has it; its line behind a tap. Its state is
    // the group's, said once by the heading over it — a column of the same word under it said it again in every row.
    const { items, empty, count, head } = map(block.map);
    if (items.length === 0) return <p className={s.mapEmpty}>{empty}</p>;
    const table = (
      <div className={`${s.mapGroup} ${s[`mapGroup_${block.map}`]}`}>
        <table className={s.mapTable}>
          <caption className={s.mapCount}>{count(items.length)}</caption>
          <thead>
            <tr>
              <th scope="col">{head.feature}</th>
              <th scope="col">{head.where}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <th scope="row">
                  {item.line ? (
                    <details className={s.mapMore}>
                      <summary>{item.title}</summary>
                      <p>{item.line}</p>
                    </details>
                  ) : (
                    <span className={s.mapName}>{item.title}</span>
                  )}
                </th>
                <td>
                  <a className={s.mapLink} href={item.href}>
                    {item.chapter}
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
    // What works now and in early access stands open; what is in Demo, being built or planned waits behind its count
    //: the map reads at a glance, every line one tap away.
    if (block.map === 'live' || block.map === 'early') return table;
    return (
      <details className={`${s.details} ${s.mapFold}`}>
        <summary>
          {count(items.length)}
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
          </svg>
        </summary>
        <div className={s.mapFoldIn}>{table}</div>
      </details>
    );
  }
  if ('h3' in block)
    return (
      <h3 className={s.h3} id={block.id}>
        {say(block.h3)}
      </h3>
    );
  if ('p' in block) return <p>{say(block.p)}</p>;
  if ('ul' in block)
    return (
      <ul className={s.list}>
        {block.ul.map((item, i) => (
          <li key={i}>{say(item)}</li>
        ))}
      </ul>
    );
  if ('ol' in block)
    return (
      <ol className={s.steps}>
        {block.ol.map((item, i) => (
          <li key={i}>{say(item)}</li>
        ))}
      </ol>
    );
  if ('table' in block)
    return (
      <div className={block.table.stack ? `${s.tableWrap} ${s.tableStack}` : s.tableWrap} tabIndex={0} role="region" aria-label={String(block.table.head.join(' · '))}>
        <table className={s.table}>
          <thead>
            <tr>
              {block.table.head.map((cell, i) => (
                <th key={i} scope="col">
                  {say(cell)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.table.rows.map((row, i) => (
              <tr key={i}>
                {row.map((cell, j) =>
                  j === 0 ? (
                    <th key={j} scope="row">
                      {say(cell)}
                    </th>
                  ) : (
                    // The heading's name, for a table that reads as cards on a phone (`stack`).
                    <td key={j} data-label={block.table.stack ? plain(fill(block.table.head[j] ?? '', values)) : undefined}>
                      {say(cell)}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  if ('note' in block)
    return (
      <aside className={`${s.note} ${s[`note_${block.tone}`]}`}>
        <b>{notes(block.tone)}</b>
        <p>{say(block.note)}</p>
      </aside>
    );
  if ('more' in block)
    return (
      <details className={`${s.details} ${s.more}`}>
        <summary>
          {say(block.more)}
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
          </svg>
        </summary>
        <div className={s.detailsIn}>
          {block.body.map((b, i) => (
            <Block key={i} block={b} say={say} anchor={anchor} notes={notes} copy={copy} values={values} go={go} lang={lang} stateAt={stateAt} stateOfFeature={stateOfFeature} map={map} counts={counts} />
          ))}
        </div>
      </details>
    );
  if ('figures' in block)
    return (
      <div className={s.figures}>
        {block.figures.map((item, i) => (
          <div key={i} className={s.figure}>
            <b>{say(item.figure)}</b>
            <span>{say(item.label)}</span>
          </div>
        ))}
      </div>
    );
  if ('cards' in block)
    return (
      <div className={s.cards}>
        {block.cards.map((card) => (
          <a key={card.href} className={s.card} href={go(card.href)}>
            <b>{say(card.title)}</b>
            <span>{say(card.text)}</span>
          </a>
        ))}
      </div>
    );
  if ('faq' in block)
    return (
      <div className={s.faq}>
        {block.faq.map((item, i) => (
          <details key={i} className={s.details}>
            <summary>
              {say(item.q)}
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
              </svg>
            </summary>
            <div className={s.detailsIn}>
              {item.a.map((a, j) => (
                <p key={j}>{say(a)}</p>
              ))}
            </div>
          </details>
        ))}
      </div>
    );
  if ('terms' in block)
    return (
      <dl className={s.terms}>
        {block.terms.map((item, i) => (
          <div key={i}>
            <dt>{say(item.term)}</dt>
            <dd>{say(item.def)}</dd>
          </div>
        ))}
      </dl>
    );
  if ('steps' in block)
    return (
      <ol className={s.stepCards}>
        {block.steps.map((step, i) => (
          <li key={i}>
            <span className={s.stepN} aria-hidden="true">
              {i + 1}
            </span>
            <b>{say(step.title)}</b>
            <span>{say(step.text)}</span>
          </li>
        ))}
      </ol>
    );
  if ('shot' in block) {
    const { width, height } = DOC_SHOTS[block.shot];
    // A frame wider than tall runs the column's width with its caption under it; a tall one stands beside its caption.
    const wide = shotWidth(block.shot);
    if (wide)
      return (
        <figure className={`${s.shot} ${s.shotWide}`}>
          <div className={s.shotFrame} style={{ width: `min(100%, ${wide}px)` }}>
            <img src={shotSrc(block.shot, lang)} width={width} height={height} alt={plain(fill(block.alt, values))} loading={eager ? 'eager' : 'lazy'} decoding="async" />
          </div>
          <figcaption>{say(block.caption)}</figcaption>
        </figure>
      );
    return (
      <figure className={s.shot}>
        <div className={s.shotFrame} style={{ width: `min(100%, ${Math.round(Math.min(300, (470 * width) / height))}px)` }}>
          <img src={shotSrc(block.shot, lang)} width={width} height={height} alt={plain(fill(block.alt, values))} loading={eager ? 'eager' : 'lazy'} decoding="async" />
        </div>
        <figcaption>{say(block.caption)}</figcaption>
      </figure>
    );
  }
  if ('scheme' in block)
    return (
      <figure className={s.scheme}>
        <Scheme id={block.scheme} labels={block.labels.map(say)} counts={counts} />
        <figcaption>{say(block.caption)}</figcaption>
      </figure>
    );
  if ('flow' in block)
    return (
      <figure className={s.scheme}>
        <ol className={s.flow}>
          {block.flow.map((node, i) => {
            const state = node.feature ? stateOfFeature(node.feature) : null;
            return (
              <li key={i}>
                <b>{say(node.title)}</b>
                <span>{say(node.text)}</span>
                {state && <StateBadge words={state} />}
              </li>
            );
          })}
        </ol>
        <figcaption>{say(block.caption)}</figcaption>
      </figure>
    );
  // A code block — the builder's address or a command — with its copy button: one tap, the whole line.
  const text = fill(block.code, values);
  const address = /^0x[0-9a-fA-F]{40}$/.test(text);
  return (
    <div className={s.codeRow}>
      <code className={s.code}>{text}</code>
      <CopyAddress value={text} words={address ? copy : { ...copy, label: copy.command }} />
    </div>
  );
}
