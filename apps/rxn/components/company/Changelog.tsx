import type { Locale } from '@/i18n/config';
import { getFormat, getT } from '@/i18n/server';
import { changelogOf } from '@/lib/company/model';
import { SEASON_START } from '@/lib/network';
import { CompanyFrame } from './Company';
import s from './company.module.css';

/** How many of the newest days stand open; the older ones wait behind «Earlier changes». */
export const CHANGELOG_SHOWN = 2;

/**
 * rxn.gg/changelog: what went live on rxn.gg, a day at a time, newest first — a line a change in people's
 * words, marked new or improved. No task numbers, no names of people. The newest days are on view; the rest of the
 * history is one tap away, so the page reads at a glance instead of as one long list.
 */
export function Changelog({ locale }: { locale: Locale }) {
  const t = getT(locale, 'company');
  const f = getFormat(locale);
  const days = changelogOf(SEASON_START !== null);
  const timeline = (list: typeof days) => (
    <ol className={s.timeline}>
      {list.map(({ day, items }) => (
        <li key={day} className={s.day}>
          <h2 className={s.dayHead}>
            <time dateTime={day}>{f.date(`${day}T12:00:00Z`, { dateStyle: 'long' })}</time>
          </h2>
          <ul className={s.changes}>
            {items.map(([id, kind]) => (
              <li key={id}>
                <span className={s.kind} data-kind={kind}>
                  {t(`changelog.kinds.${kind}`)}
                </span>
                <span>{t(`changelog.items.${id}` as Parameters<typeof t>[0], { defillama: 'DefiLlama' })}</span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
  const earlier = days.slice(CHANGELOG_SHOWN);
  return (
    <CompanyFrame locale={locale} page="changelog" title={t('changelog.title')} lead={t('changelog.lead')}>
      {timeline(days.slice(0, CHANGELOG_SHOWN))}
      {earlier.length > 0 && (
        <details className={`${s.more} ${s.earlier}`}>
          <summary>{t('changelog.earlier')}</summary>
          <div className={s.moreBody}>{timeline(earlier)}</div>
        </details>
      )}
    </CompanyFrame>
  );
}
