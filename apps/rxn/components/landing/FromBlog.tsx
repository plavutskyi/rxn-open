'use client';

import { useEffect, useRef, useState } from 'react';
import { useFormat, useLocale, useT } from '@/i18n/client';
import h from './home.module.css';

type Item = Readonly<{ slug: string; title: string; description: string; rubric: string; published: string; lead: Readonly<{ value: string; label: string }> | null; image: string; translated?: boolean; href?: string }>;

const isItem = (v: unknown): v is Item => {
  const o = v as Record<string, unknown> | null;
  return Boolean(o && typeof o.slug === 'string' && /^[a-z0-9-]{1,80}$/.test(o.slug) && typeof o.title === 'string' && typeof o.description === 'string' && typeof o.published === 'string' && typeof o.image === 'string' && o.image.startsWith('/news/'));
};

/**
 * «From the blog»: the three newest articles of rxn.gg/news. The landing is built once and the blog is not, so
 * the block asks `/news/latest.json` once the page is near it, and is drawn only when there is something to show —
 * nothing at all before the first article, never an empty frame. The block's own words are the page's language
 * (`blog.*` of `landing`); an article's title, section and line are its translation's in that language (`?lang=`) — one not yet translated says so («In English») and its words are marked `lang="en"`.
 */
export function FromBlog() {
  const t = useT('landing');
  const f = useFormat();
  const locale = useLocale();
  const english = locale !== 'en';
  /** `3 Nov 2026` — the day, UTC, as the blog writes it, in the page's language. */
  const dayOf = (iso: string) => {
    const d = new Date(iso);
    return t('blog.day', { day: f.number(d.getUTCDate()), month: f.date(d, { month: 'short' }), year: String(d.getUTCFullYear()) });
  };
  const box = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<readonly Item[] | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ask = new AbortController();
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        io.disconnect();
        /* In the page's language where the blog has it: each article translated or marked English. */
        fetch(english ? `/news/latest.json?lang=${locale}` : '/news/latest.json', { signal: ask.signal })
          .then((r) => (r.ok ? r.json() : null))
          .then((body: { articles?: unknown } | null) => setItems(Array.isArray(body?.articles) ? body.articles.filter(isItem).slice(0, 3) : []))
          .catch(() => setItems([]));
      },
      { rootMargin: '800px 0px' },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      ask.abort();
    };
  }, [english, locale]);
  return (
    <div ref={box}>
      {items && items.length > 0 ? (
        <section className={h.sec} id="blog" aria-labelledby="blog-title" style={{ paddingTop: 0 }}>
          <div className={h.wrap} style={{ display: 'flex', flexDirection: 'column', gap: '40px' }}>
            <div className={h.rv} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: '16px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
                <div className={h.eyebrow}>{t('blog.eyebrow')}</div>
                <h2 className={`${h.dsp} ${h.h2}`} id="blog-title">
                  {t('blog.title')}
                </h2>
              </div>
              <a className={h.lnk} href={english ? `/${locale}/news` : '/news'}>
                {t('blog.all')}
              </a>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
              {items.map((a) => (
                <a key={a.slug} className={`${h.card} ${h.hov} ${h.rv}`} href={a.translated && a.href?.startsWith(`/${locale}/news/`) ? a.href : english ? `/${locale}/news/${a.slug}` : `/news/${a.slug}`} style={{ display: 'flex', flexDirection: 'column', gap: '10px', overflow: 'hidden', color: '#eef1ff' }}>
                  {/* The article’s cover: its figure, drawn by the blog at 1200 × 440 — the title stands under it. Translated,
                      the figure is written here in the page's language: the drawing's faces are Latin only. */}
                  {a.translated && a.lead ? (
                    <span style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '6px', aspectRatio: '1200 / 440', padding: '0 22px', background: 'radial-gradient(circle at 92% 0%, rgba(153,69,255,.42), rgba(153,69,255,0) 52%), linear-gradient(160deg, #19132f 0%, #09080f 70%)' }}>
                      <b style={{ fontSize: '36px', lineHeight: 1, color: '#ff681c', whiteSpace: 'nowrap' }}>{a.lead.value}</b>
                      <span className={h.small}>{a.lead.label}</span>
                    </span>
                  ) : (
                    <img src={a.image} width={1200} height={440} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: 'auto', display: 'block' }} />
                  )}
                  <span className={h.mono} style={{ fontSize: '12px', color: '#ff8a47', padding: '6px 22px 0', textTransform: 'uppercase', letterSpacing: '.08em' }}>
                    <span lang={a.translated ? undefined : 'en'}>{a.rubric}</span> · <time dateTime={a.published}>{dayOf(a.published)}</time>
                    {english && !a.translated && (
                      <>
                        {' · '}
                        <span style={{ whiteSpace: 'nowrap' }}>{t('blog.english')}</span>
                      </>
                    )}
                  </span>
                  {/* The title alone: the article says the rest. */}
                  <span lang={a.translated ? undefined : 'en'} style={{ fontSize: '19px', fontWeight: 700, lineHeight: 1.25, padding: '0 22px 22px' }}>
                    {a.title}
                  </span>
                </a>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
