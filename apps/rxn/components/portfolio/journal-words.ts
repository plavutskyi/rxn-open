import type { T } from '@/i18n/t';

/** «48 s», «39 min», «3 h 5 min», «2 d 4 h». */
export function tookWord(ms: number, t: T<'traderJournal'>): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  if (sec < 60) return t('took.s', { n: sec });
  const min = Math.round(sec / 60);
  if (min < 60) return t('took.m', { n: min });
  if (min < 1_440) return t('took.hm', { h: Math.floor(min / 60), m: min % 60 });
  return t('took.dh', { d: Math.floor(min / 1_440), h: Math.floor((min % 1_440) / 60) });
}


/** The person's own time zone: every moment of the journal is said in it, as the chart says it. */
export const LOCAL_ZONE: string | undefined = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
})();

/** A moment in the person's own time zone, in the page's language — the hours from 00 to 23, as the chart's axis writes them. */
export const localDate = (f: Readonly<{ date: (d: number | Date, options?: Intl.DateTimeFormatOptions) => string }>, at: number | Date, options: Intl.DateTimeFormatOptions): string => f.date(at, { ...options, ...(options.hour ? { hourCycle: 'h23' as const } : {}), timeZone: LOCAL_ZONE });

/** The device's offset from UTC at each moment: what the journal's days are counted by. */
export const deviceOffset = (at: number): number => new Date(at).getTimezoneOffset();
