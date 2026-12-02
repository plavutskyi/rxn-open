import type { Format } from '@/i18n/format';
import type { T } from '@/i18n/t';
import type { WireItem } from '@/lib/calendar/wire';

/**
 * What a wire item says in the page's language: one plain sentence from its facts — the plain line and the
 * detailed feed say the same sentence; the detailed one adds the type and the exact time.
 */
export function sayOf(item: WireItem, t: T<'marketWire'>, f: Format, now: number = Date.now()): string {
  const say = item.say;
  switch (say.key) {
    case 'earnings':
      /* Ahead as this moment reads it, not as the server did: an answer a while old may have seen it still to come. */
      return t(item.at > now ? 'say.earningsAhead' : 'say.earningsPast', { symbol: say.symbol, when: say.when });
    case 'cpi':
    case 'jobs':
    case 'fomc':
    case 'eia':
    case 'opec':
      return t(`say.${say.key}`);
    case 'holiday':
      /* A day the list knows, in the page's language; one it does not, by its NYSE name. */
      return t('say.holiday', { name: say.day && say.day !== 'other' ? t(`holidays.${say.day}`) : say.name });
    case 'listing':
      return t('say.listing', { symbol: say.symbol });
    case 'fundingHigh':
    case 'fundingLow':
      return t(`say.${say.key}`, { payer: say.payer, yearly: f.percent(Math.abs(say.yearly), { maximumFractionDigits: 1 }), days: say.days ?? 7 });
    case 'moveUp':
    case 'moveDown':
      return t(`say.${say.key}`, { symbol: say.symbol, change: f.percent(Math.abs(say.change), { maximumFractionDigits: 1 }) });
    case 'filing':
      return say.results ? t('say.filingResults', { symbol: say.symbol }) : t('say.filing', { symbol: say.symbol, form: say.form ?? 'other' });
    case 'news':
      return t('say.news', { title: say.title });
  }
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** «in 4 days», «18 hours ago», «now» — in the page's language. */
export function agoOf(at: number, now: number, f: Format): string {
  const diff = at - now;
  const abs = Math.abs(diff);
  if (abs < MINUTE) return f.relative(0, 'second');
  if (abs < HOUR) return f.relative(Math.round(diff / MINUTE), 'minute');
  if (abs < 48 * HOUR) return f.relative(Math.round(diff / HOUR), 'hour');
  return f.relative(Math.round(diff / (24 * HOUR)), 'day');
}

/** The exact moment, in this device's time zone: «17 Nov, 21:00». */
export function stampOf(at: number, f: Format): string {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return f.date(at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone });
}

/** A market's ticker without its dex: `NVDA` of `xyz:NVDA`. */
export const symbolOf = (coin: string): string => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);
