'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { firstHeroWord, turnHeroWord, useHeroWord } from './hero-word';
import h from './home.module.css';

/**
 * The hero's market word: NVDA, Gold, Tesla, Oil, S&P 500 in turn, its orange box as wide as the word it holds.
 * The server draws the first word, so the box hugs it from the first paint; once the page is live, every few seconds the
 * word fades, the box eases to the next one's width and the next word fades in — whole and sharp in every frame, never
 * blurred. Under prefers-reduced-motion the first word stays. Screen readers
 * and search read the H1's plain line, never this. The word it shows is the market the page's main buttons open
 * (`hero-word.ts`), and it holds while the hero is out of the window: the page's last button opens the market
 * last seen here.
 */
/* Three seconds a word: each stands whole and sharp for over two and a half of them. */
const EVERY = 3000;

/** Whether the word stands in the window. */
function inSight(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < window.innerHeight;
}

export function Rotor({ words }: { words: readonly string[] }) {
  const box = useRef<HTMLSpanElement>(null);
  const at = useHeroWord();
  // The box's width before a word changes, to ease from.
  const from = useRef<number | null>(null);

  useEffect(() => {
    if (words.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible' || !box.current || !inSight(box.current)) return;
      from.current = box.current.getBoundingClientRect().width;
      turnHeroWord(words.length);
    }, EVERY);
    return () => {
      window.clearInterval(timer);
      firstHeroWord();
    };
  }, [words.length]);

  // The new word is in: its own width, then ease to it from the old one.
  useLayoutEffect(() => {
    const el = box.current;
    const start = from.current;
    if (!el || start === null) return;
    from.current = null;
    el.style.width = '';
    const end = el.getBoundingClientRect().width;
    el.style.width = `${start}px`;
    void el.offsetWidth;
    el.style.width = `${end}px`;
    const done = () => {
      el.style.width = '';
    };
    el.addEventListener('transitionend', done, { once: true });
    return () => el.removeEventListener('transitionend', done);
  }, [at]);

  return (
    <span ref={box} className={h.rot} aria-hidden="true">
      {words.map((w, i) =>
        i === at.now ? (
          <span key={w} className={at.was === null ? undefined : h.rotIn}>
            {w}
          </span>
        ) : i === at.was ? (
          <span key={w} className={h.rotOut}>
            {w}
          </span>
        ) : null,
      )}
    </span>
  );
}
