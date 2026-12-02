'use client';

import { useEffect, useState } from 'react';
import type { Locale } from '@/i18n/config';
import { badgeHtml, badgeMarkdown, badgeSrc, choiceHref, iframeHtml, SIZES, widgetSrc, WIDGETS, type Choice, type Theme, type Widget } from '@/lib/embed/link';
import s from '../account/page.module.css';
import r from './referrals.module.css';
import w from './widgets.module.css';

/**
 * The builder of a partner's widgets, in their cabinet once they signed in with a link: pick a widget — and its
 * market, side or class — a theme and a language; see it as a visitor will, in a frame of this site's own (the cabinet's
 * policy lets in `'self'`, and of every page here only /embed/* may be framed); copy the frame, the plain link, or the
 * picture badge for the places that allow no frame. Every one carries the partner's code: a click on it is counted
 * under the channel «Widget» in their sources. Nothing here is sent anywhere: the code is made in the page.
 *
 * Its words come from the server (`Partners.tsx`), as the widgets' own: the browser carries none of them on other pages.
 */

export type WidgetWords = Readonly<{
  title: string;
  line: string;
  widget: string;
  kinds: Readonly<Record<Widget, string>>;
  market: string;
  marketHint: string;
  side: string;
  sides: Readonly<{ none: string; long: string; short: string }>;
  cls: string;
  classes: readonly (readonly [string, string])[];
  theme: string;
  themes: Readonly<Record<Theme, string>>;
  language: string;
  languages: readonly (readonly [Locale, string])[];
  preview: string;
  frame: string;
  link: string;
  badge: string;
  markdown: string;
  copy: string;
  copied: string;
  counted: string;
  safe: string;
  /** «Trade on RXN», and «Trade {market} on RXN» with `{market}` left to fill. */
  trade: string;
  tradeMarket: string;
}>;

/** Markets a partner most often shows: a start, never the list — any market Hyperliquid lists may be typed. */
const SUGGESTED = ['BTC', 'ETH', 'SOL', 'HYPE', 'xyz:NVDA', 'xyz:TSLA'] as const;

function Copy({ text, words }: { text: string; words: WidgetWords }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={s.ghost}
      onClick={() => {
        void navigator.clipboard
          ?.writeText(text)
          .then(() => {
            setDone(true);
            setTimeout(() => setDone(false), 1_600);
          })
          .catch(() => {});
      }}
    >
      {done ? words.copied : words.copy}
    </button>
  );
}

function Snippet({ label, text, words }: { label: string; text: string; words: WidgetWords }) {
  return (
    <div className={w.snippet}>
      <div className={w.snippetHead}>
        <span>{label}</span>
        <Copy text={text} words={words} />
      </div>
      <code className={w.code}>{text}</code>
    </div>
  );
}

export function Widgets({ code, words, arena }: { code: string; words: WidgetWords; arena: boolean }) {
  // This site's own address, as the frame and the code name it: known once the page runs (the builder is drawn only then).
  const [origin] = useState<string | null>(() => (typeof window === 'undefined' ? null : window.location.origin));
  const [widget, setWidget] = useState<Widget>('market');
  const [market, setMarket] = useState('BTC');
  const [side, setSide] = useState<'long' | 'short' | null>(null);
  const [cls, setCls] = useState(words.classes[0]?.[0] ?? 'crypto');
  const [theme, setTheme] = useState<Theme>('dark');
  const [locale, setLocale] = useState<Locale>('en');
  // The preview waits for the typing to stop: one frame loaded, not one a letter.
  const [shown, setShown] = useState(market);
  useEffect(() => {
    const timer = setTimeout(() => setShown(market), 500);
    return () => clearTimeout(timer);
  }, [market]);

  const kinds = WIDGETS.filter((k) => k !== 'arena' || arena);
  const choice: Choice = { widget, market: market.trim() || 'BTC', side: widget === 'button' ? side : null, cls, theme, locale, code };
  const previewChoice: Choice = { ...choice, market: shown.trim() || 'BTC' };
  const named = widget === 'button' || widget === 'market';
  const symbol = choice.market.includes(':') ? choice.market.slice(choice.market.indexOf(':') + 1) : choice.market;
  const alt = named ? words.tradeMarket.replace('{market}', symbol) : words.trade;
  const size = SIZES[widget];
  if (!origin) return null;
  const snippets: readonly (readonly [string, string])[] = [
    [words.frame, iframeHtml(origin, choice, alt)],
    [words.link, choiceHref(origin, choice)],
    [words.badge, badgeHtml(origin, choice, alt)],
    [words.markdown, badgeMarkdown(origin, choice, alt)],
  ];

  return (
    <section className={`${s.card} ${r.card} ${w.builder}`} aria-labelledby="widgets-title">
      <div className={r.head}>
        <h2 className={r.h2} id="widgets-title">
          {words.title}
        </h2>
      </div>
      <p className={r.fine}>{words.line}</p>
      <div className={w.grid}>
        <div className={w.controls}>
          <label className={w.control}>
            <span>{words.widget}</span>
            <select value={widget} onChange={(e) => setWidget(e.target.value as Widget)}>
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {words.kinds[k]}
                </option>
              ))}
            </select>
          </label>
          {named && (
            <label className={w.control}>
              <span>{words.market}</span>
              <input value={market} onChange={(e) => setMarket(e.target.value.replace(/[^A-Za-z0-9._:-]/g, '').slice(0, 24))} list="widget-markets" autoComplete="off" spellCheck={false} />
              <datalist id="widget-markets">
                {SUGGESTED.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
              <small>{words.marketHint}</small>
            </label>
          )}
          {widget === 'button' && (
            <label className={w.control}>
              <span>{words.side}</span>
              <select value={side ?? ''} onChange={(e) => setSide(e.target.value === 'long' || e.target.value === 'short' ? e.target.value : null)}>
                <option value="">{words.sides.none}</option>
                <option value="long">{words.sides.long}</option>
                <option value="short">{words.sides.short}</option>
              </select>
            </label>
          )}
          {widget === 'screener' && (
            <label className={w.control}>
              <span>{words.cls}</span>
              <select value={cls} onChange={(e) => setCls(e.target.value)}>
                {words.classes.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className={w.control}>
            <span>{words.theme}</span>
            <select value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
              {(['dark', 'light', 'auto'] as const).map((t) => (
                <option key={t} value={t}>
                  {words.themes[t]}
                </option>
              ))}
            </select>
          </label>
          <label className={w.control}>
            <span>{words.language}</span>
            <select value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
              {words.languages.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <figure className={`${w.preview} ${theme === 'light' ? w.light : ''}`}>
          <figcaption>{words.preview}</figcaption>
          <iframe key={widgetSrc(origin, previewChoice)} src={widgetSrc(origin, previewChoice)} width={size.width} height={size.height} title={alt} loading="lazy" sandbox="allow-popups allow-popups-to-escape-sandbox" style={{ border: 0, maxWidth: '100%' }} />
          <img className={w.badge} src={badgeSrc(origin, previewChoice)} alt={alt} height={20} />
        </figure>
      </div>
      <div className={w.snippets}>
        {snippets.map(([label, text]) => (
          <Snippet key={label} label={label} text={text} words={words} />
        ))}
      </div>
      <p className={r.fine}>
        {words.counted} {words.safe}
      </p>
    </section>
  );
}
