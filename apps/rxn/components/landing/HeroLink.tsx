'use client';

import type { ReactNode } from 'react';
import { useHeroWord } from './hero-word';

/**
 * A link to the market the hero's word shows: `hrefs` in the order of the words (`hero.rotate`), the first one
 * the server's. The hero's main button and the page's last one: the market named on screen is the market the click opens.
 */
export function HeroLink({ hrefs, className, children }: { hrefs: readonly string[]; className?: string; children: ReactNode }) {
  const { now } = useHeroWord();
  return (
    <a className={className} href={hrefs[now] ?? hrefs[0]}>
      {children}
    </a>
  );
}
