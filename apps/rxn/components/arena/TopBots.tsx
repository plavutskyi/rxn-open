'use client';

import { useEffect, useState } from 'react';
import { useLocale } from '@/i18n/client';
import type { ShelfCard } from '@/lib/follow/bot-read';
import { Shelf } from './Shelf';
import { ArenaWordsProvider, type ArenaWords } from './words';

type Read = Readonly<{ bots: readonly ShelfCard[]; words: ArenaWords; sample: boolean }>;

/**
 * The shelf of top bots on the bots page: read once from RXN's server with its words in the page's language
 * (`/api/follow/bots`, public data, kept a minute for everyone). While it comes, nothing holds its place; a read that
 * fails leaves no box behind — the page stands as it was. Read and empty, the shelf shows its one example.
 */
export function TopBots() {
  const locale = useLocale();
  const [read, setRead] = useState<Read | null>(null);
  useEffect(() => {
    const ask = new AbortController();
    fetch(`/api/follow/bots?locale=${encodeURIComponent(locale)}`, { signal: ask.signal })
      .then((res) => (res.ok ? (res.json() as Promise<{ bots?: unknown; words?: unknown; sample?: unknown }>) : null))
      .then((body) => {
        if (body && Array.isArray(body.bots) && body.words && typeof body.words === 'object') setRead({ bots: body.bots as ShelfCard[], words: body.words as ArenaWords, sample: body.sample === true });
      })
      .catch(() => undefined);
    return () => ask.abort();
  }, [locale]);
  if (!read) return null;
  return (
    <ArenaWordsProvider words={read.words}>
      <Shelf cards={read.bots} sample={read.sample} />
    </ArenaWordsProvider>
  );
}

export default TopBots;
