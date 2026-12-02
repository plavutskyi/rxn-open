import { DISCIPLINE } from '@/engine/discipline';
import type { Locale } from '@/i18n/config';
import { getT } from '@/i18n/server';
import a from '../account/page.module.css';
import s from './score.module.css';

type Rule = 'trade' | 'stop' | 'share' | 'drawdown' | 'past';

/**
 * How the numbers are counted, behind the site's «i»: one quiet line on the page, the rules a tap away. `json` — where the
 * same numbers are as JSON, said last.
 */
export function Method({ locale, rules = ['trade', 'stop', 'share', 'drawdown', 'past'], json }: { locale: Locale; rules?: readonly Rule[]; json?: string }) {
  const t = getT(locale, 'score');
  return (
    <details className={`${a.details} ${s.how}`}>
      <summary>
        <span className={a.i} aria-hidden="true">
          i
        </span>
        {t('method.title')}
      </summary>
      <ul>
        {rules.map((rule) => (
          <li key={rule}>{rule === 'share' ? t('method.share', { min: DISCIPLINE.minTrades }) : t(`method.${rule}`)}</li>
        ))}
        {json ? (
          <li>
            <a className={s.link} href={json}>
              {t('method.json')}
            </a>
          </li>
        ) : null}
      </ul>
    </details>
  );
}
