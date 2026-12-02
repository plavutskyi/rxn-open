import type { ReactNode } from 'react';
import { localePath, type Locale } from '@/i18n/config';
import { getFormat, getT } from '@/i18n/server';
import type { RefParam, RefShape } from '@/lib/docs/api/catalog';
import { apiDocsStructuredData } from '@/lib/docs/api/meta';
import { referenceOf } from '@/lib/docs/api/reference';
import { chapterOf } from '@/lib/docs/content';
import { docFacts } from '@/lib/docs/facts';
import { piecesOf, plain } from '@/lib/docs/text';
import { jsonLd } from '@/lib/site';
import { SiteFooter, SiteHeader } from '../../site/Chrome';
import d from '../docs.module.css';
import { RouteNav } from './RouteNav';
import { Try, TryWords, type ParamWords } from './Try';
import s from './api.module.css';

/**
 * rxn.gg/docs/api — the API reference: every read route of rxn.gg/v1 on one page, run from the browser. The
 * routes stand on the left in their groups; on the right one route at a time — what it gives in a sentence, its
 * call's address with «Run» beside it, its parameters, the live answer, and the call as curl, TypeScript and Python,
 * copied in one tap. One main action on the screen; an answer's fields wait behind a disclosure.
 *
 * Nothing here describes a route a second time: addresses, parameters and answers are read from the document the API
 * serves at /v1/openapi.json (`lib/docs/api/reference.ts`); the words are the page's language's. A route this
 * deployment does not serve yet is described and marked «soon», and has no «Run». The page is whole as the server draws
 * it — every route is in it, shown one at a time by the address's own `#route` — and the script adds «Run» and the copy.
 */
export function ApiDocs({ locale }: { locale: Locale }) {
  const t = getT(locale, 'apiDocs');
  const docs = getT(locale, 'docs');
  const f = getFormat(locale);
  const { flags } = docFacts(locale);
  const reference = referenceOf({ api: flags.publicApi, verdicts: flags.verdicts });
  const to = (path: string) => localePath(locale, path);

  // The chapter that describes the API in words, and its parts the menu leads on to — named by their own headings.
  const guide = chapterOf(locale, 'developers').chapter;
  const partOf = (id: string) => {
    const block = guide.blocks.find((b) => 'h2' in b && b.id === id);
    return block && 'h2' in block ? plain(block.h2) : id;
  };
  const links = [
    { href: to('/docs/developers#rest'), title: plain(guide.title) },
    { href: to('/docs/developers#webhooks'), title: partOf('webhooks') },
    { href: to('/docs/developers#mcp'), title: partOf('mcp') },
  ];

  // The menu lights the route that is open by the address's own `#route`, as the page shows that route by it
  // (`api.module.css`): a rule a route — it holds before the script wakes, and without one. No route named: the first.
  const ids = reference.groups.flatMap((group) => group.routes.map((route) => route.id));
  const openRouteCss = `${[`[data-api-docs]:not(:has(main>section:target)) nav a[href="#${ids[0]}"]`, ...ids.map((id) => `[data-api-docs]:has(#${id}:target) nav a[href="#${id}"]`)].join(',')}{color:var(--text);font-weight:600;background:linear-gradient(var(--action),var(--action)) left center/2px calc(100% - 14px) no-repeat rgba(255,104,28,.08)}`;

  const groups = reference.groups.map((group) => ({ id: group.id, title: t(`groups.${group.id}`), routes: group.routes.map((route) => ({ id: route.id, title: t(`routes.${route.id}.title`), soon: route.soon })) }));

  // A parameter's line in the page's language and, under it, the document's facts: its type, its range, its default.
  const range = (p: RefParam): string | null => {
    const n = (value: number) => f.number(value);
    if (p.min !== undefined && p.max !== undefined) return `${n(p.min)}–${n(p.max)}`;
    if (p.max !== undefined && p.max < 1e6) return `≤ ${n(p.max)}`;
    if (p.min !== undefined && p.min > 0) return `≥ ${n(p.min)}`;
    return null;
  };
  const paramWords = (params: readonly RefParam[]): ParamWords =>
    Object.fromEntries(params.map((p) => [p.name, { line: t(`params.${p.name}` as Parameters<typeof t>[0]), facts: [p.in === 'path' ? 'path' : null, p.type, range(p), p.fallback !== undefined ? t('byDefault', { value: p.fallback }) : null].filter(Boolean).join(' · ') }]));

  const words = {
    parameters: t('parameters'),
    noParameters: t('noParameters'),
    required: t('required'),
    run: t('run'),
    running: t('running'),
    wait: t('wait', { s: '{s}' }),
    fill: t('fill', { name: '{name}' }),
    request: t('request'),
    response: t('response'),
    responseEmpty: t('responseEmpty'),
    soonLine: t('soonLine'),
    left: t('left', { left: '{left}', limit: '{limit}' }),
    failed: t('failed'),
    showAll: t('showAll', { n: '{n}' }),
    copy: docs('copy'),
    copied: docs('copied'),
    copyCode: t('copyCode'),
    copyResponse: t('copyResponse'),
  };

  return (
    <div className={`${d.page} ${s.page}`}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}'}</style>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(apiDocsStructuredData(locale)) }} />
      <SiteHeader here="docs" />

      <div className={s.shell}>
        <header className={s.head}>
          <nav className={d.crumbs} aria-label="Breadcrumb">
            <a href={to('/docs')}>{docs('name')}</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{t('title')}</span>
          </nav>
          <h1 className={d.h1}>{t('title')}</h1>
          <p className={`${d.lead} ${s.lead}`}>{t('lead')}</p>
          {/* The one line of limits and honesty: no key, the limit «Run» counts against too, whose data it is. */}
          <ul className={s.facts}>
            <li>{t('facts.key')}</li>
            <li>{t('facts.limit', { n: reference.perMinute })}</li>
            <li>{t('facts.source')}</li>
          </ul>
        </header>

        <div className={s.body} data-api-docs="">
          <style>{openRouteCss}</style>
          <aside className={s.side}>
            <RouteNav label={t('menu')} soon={t('soon')} groups={groups} links={links} />
          </aside>

          <main className={s.routes}>
            <TryWords words={words}>
              {reference.groups.flatMap((group) =>
                group.routes.map((route) => {
                  const hidden = route.params.filter((p) => !p.required && p.example === undefined).length;
                  return (
                    <section key={route.id} id={route.id} className={s.route} aria-labelledby={`${route.id}-title`}>
                      <p className={s.eyebrow}>{t(`groups.${group.id}`)}</p>
                      <h2 id={`${route.id}-title`} className={s.title}>
                        {t(`routes.${route.id}.title`)}
                        {route.soon && <span className={s.soon}>{t('soon')}</span>}
                      </h2>
                      <p className={s.line}>{t(`routes.${route.id}.line`)}</p>

                      <Try id={route.id} path={route.path} base={reference.base} params={route.params} soon={route.soon} perMinute={reference.perMinute} paramWords={paramWords(route.params)} more={hidden > 0 ? t('moreParameters', { n: hidden }) : ''}>
                        {(route.answer.fields || route.answer.variants) && (
                          <details className={`${d.details} ${s.fields}`}>
                            <summary>
                              {t('fields')}
                              <svg viewBox="0 0 16 16" aria-hidden="true">
                                <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
                              </svg>
                            </summary>
                            <div className={s.fieldsIn}>
                              <Fields shape={route.answer} optional={t('optional')} variant={(n) => t('variant', { n })} />
                            </div>
                          </details>
                        )}
                      </Try>
                    </section>
                  );
                }),
              )}
            </TryWords>
          </main>
        </div>

        <p className={`${d.foot} ${s.foot}`}>{docs('foot')}</p>
      </div>

      <SiteFooter locale={locale} />
    </div>
  );
}

/** A note of the document's own: its `code` marks drawn as code, the rest as written. In English — the document's language. */
function note(text: string): ReactNode {
  return piecesOf(text).map((piece, i) => (piece.kind === 'code' ? <code key={i}>{piece.text}</code> : piece.text));
}

/** An answer's fields as its schema says them: a name, a type, the values it takes, what it holds — and its own fields under it. */
function Fields({ shape, optional, variant }: { shape: RefShape; optional: string; variant: (n: number) => string }): ReactNode {
  if (shape.variants)
    return (
      <div className={s.variants}>
        {shape.variants.map((one, i) => (
          <div key={i} className={s.variant}>
            <p className={s.variantName}>
              {variant(i + 1)}
              <span className={s.fieldType}>{one.type}</span>
            </p>
            <Fields shape={one} optional={optional} variant={variant} />
          </div>
        ))}
      </div>
    );
  if (!shape.fields) return null;
  return (
    <ul className={s.tree}>
      {shape.fields.map((field) => (
        <li key={field.name}>
          <p className={s.field}>
            <code className={s.fieldName}>{field.name}</code>
            <span className={s.fieldType}>{field.type}</span>
            {field.optional && field.name !== '*' && <span className={s.fieldOptional}>{optional}</span>}
          </p>
          {field.values && <p className={s.fieldValues}>{field.values.join(' · ')}</p>}
          {field.note && (
            <p className={s.fieldNote} lang="en">
              {note(field.note)}
            </p>
          )}
          <Fields shape={field} optional={optional} variant={variant} />
        </li>
      ))}
    </ul>
  );
}
