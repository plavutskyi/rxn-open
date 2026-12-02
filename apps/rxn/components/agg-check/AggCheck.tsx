'use client';

import { useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { Mark } from '../Mark';
import s from './check.module.css';

/** Cloudflare's script, explicit rendering: the box is drawn where this page asks, once its site key is known. */
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const SITE_KEY = /^[0-9A-Za-z_-]{10,100}$/;

type Turnstile = Readonly<{ render(el: HTMLElement, options: Readonly<Record<string, unknown>>): unknown }>;

/**
 * The check itself: the site key is the deployment's (`NEXT_PUBLIC_AGG_TURNSTILE_SITE_KEY`), else the one AGG named in
 * its answer; the token goes to the window that opened this one, on this site's own origin, and nowhere else.
 */
export function AggCheck() {
  const t = useT('pwa');
  const box = useRef<HTMLDivElement>(null);
  const [words, setWords] = useState(() => t('aggCheck.wait'));
  useEffect(() => {
    const asked = new URLSearchParams(location.search).get('k') ?? '';
    const key = process.env.NEXT_PUBLIC_AGG_TURNSTILE_SITE_KEY || asked;
    if (!SITE_KEY.test(key) || !window.opener) return setWords(t('aggCheck.wrongWay'));
    const draw = () => {
      const widget = (window as unknown as { turnstile?: Turnstile }).turnstile;
      if (!widget || !box.current) return;
      widget.render(box.current, {
        sitekey: key,
        callback: (token: string) => {
          (window.opener as Window | null)?.postMessage({ type: 'rxn-agg-check', token }, location.origin);
          setWords(t('aggCheck.done'));
          setTimeout(() => window.close(), 400);
        },
        'error-callback': () => setWords(t('aggCheck.failed')),
      });
    };
    /* The page's own nonced script adds Cloudflare's; the policy of this one page lets it and its frame in (lib/csp.ts). */
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.async = true;
    script.onload = draw;
    script.onerror = () => setWords(t('aggCheck.failed'));
    document.head.appendChild(script);
    return () => script.remove();
    // The words are the page's language: one for the page's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <main className={s.page}>
      <div className={s.card}>
        <Mark size={48} />
        <p className={s.line}>{words}</p>
        <div ref={box} className={s.box} />
      </div>
    </main>
  );
}
