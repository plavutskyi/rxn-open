import { useSyncExternalStore } from 'react';

/**
 * Which of the hero's market words shows: `now`, an index of the dictionary's `hero.rotate`, and `was`, the word
 * fading out (null until the first turn). One page has one hero: the rotor (`Rotor.tsx`) turns it, and every link to the
 * market it names (`HeroLink.tsx`) reads the same state, so the word and the link change in one render. The server and the
 * first paint show the first word.
 */
export type HeroWord = Readonly<{ now: number; was: number | null }>;

const FIRST: HeroWord = { now: 0, was: null };

let word: HeroWord = FIRST;
const heard = new Set<() => void>();

function listen(call: () => void): () => void {
  heard.add(call);
  return () => {
    heard.delete(call);
  };
}

function show(next: HeroWord): void {
  word = next;
  for (const call of heard) call();
}

/** The next of `count` words; the one shown fades out. */
export function turnHeroWord(count: number): void {
  show({ now: (word.now + 1) % count, was: word.now });
}

/** Back to the first word, as the server draws it: the hero is gone, and the next one starts there. */
export function firstHeroWord(): void {
  if (word !== FIRST) show(FIRST);
}

/** The word shown now, outside React. */
export const heroWordNow = (): HeroWord => word;

/** The word shown now; the server's is the first. */
export const useHeroWord = (): HeroWord => useSyncExternalStore(listen, heroWordNow, () => FIRST);
