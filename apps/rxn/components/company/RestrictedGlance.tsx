import { LOCALE_INFO, type Locale } from '@/i18n/config';
import { getT } from '@/i18n/server';
import { RESTRICTED_GLANCE, type GlancePlace } from '@/lib/company/model';
import s from './company.module.css';

/**
 * «Restricted regions» at a glance: four rows — what is closed, and where — above the binding text of
 * rxn.gg/restricted, each pointing to the section it comes from. Countries by their names in the reader's language
 * (`Intl.DisplayNames`), the places without a code in the dictionary's words. Built once, no script.
 */
export function RestrictedGlance({ locale }: { locale: Locale }) {
  const t = getT(locale, 'company');
  const names = new Intl.DisplayNames([LOCALE_INFO[locale].intl], { type: 'region' });
  const nameOf = (place: GlancePlace) => ('iso' in place ? (names.of(place.iso) ?? place.iso) : t(`restricted.places.${place.word}` as Parameters<typeof t>[0]));
  return (
    <section className={s.glance} aria-labelledby="glance-title">
      <h2 className={s.glanceHead} id="glance-title">
        {t('restricted.title')}
      </h2>
      <p className={s.glanceLead}>{t('restricted.lead')}</p>
      <table className={s.glanceTable}>
        <thead>
          <tr>
            <th scope="col">{t('restricted.what')}</th>
            <th scope="col">{t('restricted.where')}</th>
          </tr>
        </thead>
        <tbody>
          {RESTRICTED_GLANCE.map(({ level, anchor, places }) => (
            <tr key={level} data-level={level}>
              <th scope="row">
                <span className={s.level}>
                  <span className={s.light} aria-hidden="true" />
                  {t(`restricted.levels.${level}`)}
                </span>
                <a className={s.details} href={anchor}>
                  {t('restricted.details')}
                </a>
              </th>
              <td>
                <ul className={s.places}>
                  {places.map((place, i) => (
                    <li key={i}>{nameOf(place)}</li>
                  ))}
                </ul>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className={s.glanceNotes}>
        <li>{t('restricted.everywhere')}</li>
        <li>{t('restricted.venues')}</li>
      </ul>
    </section>
  );
}
