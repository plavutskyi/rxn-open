import type { T } from '@/i18n/t';
import type { RulePart } from '@/lib/plan/rules-form';

/**
 * The rules at a glance in words: «$20 a week · $1 a trade · plan only» — each part the engine's figure
 * (`rulesAtGlance`), said in the page's language. `usd` — the page's own way of writing dollars. The safety catch's parts
 * are said with its own words (`ts`), only in a build that has it; without them they are left out.
 */
export function glanceWords(t: T<'plan'>, usd: (n: number) => string, parts: readonly RulePart[], ts: T<'safety'> | null = null): readonly string[] {
  return parts.flatMap((part): string[] => {
    switch (part.key) {
      case 'trades':
        return ts ? [ts('glance.trades', { n: part.n })] : [];
      case 'streak':
        return ts ? [ts('glance.streak', { n: part.n })] : [];
      case 'strict':
        return ts ? [ts('glance.strict')] : [];
      default:
        return [oneWord(t, usd, part)];
    }
  });
}

function oneWord(t: T<'plan'>, usd: (n: number) => string, part: Exclude<RulePart, { key: 'trades' | 'streak' | 'strict' }>): string {
  switch (part.key) {
    case 'budget':
      return t('glance.budget', { usd: usd(part.usd) });
    case 'risk':
      return t('glance.risk', { usd: usd(part.usd) });
    case 'day':
      return t('glance.day');
    case 'planOnly':
      return t('glance.planOnly');
    case 'trendOff':
      return t('glance.trendOff');
    case 'pause':
      return t('glance.pause', { n: part.hours });
  }
}

/** Dollars as a rule reads them: whole dollars whole («$20»), cents where they are («$0.50»), past $1 000 whole. */
export const ruleUsd = (format: (n: number, options?: Intl.NumberFormatOptions) => string) => (n: number) => format(n, Number.isInteger(n) || Math.abs(n) >= 1_000 ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {});
