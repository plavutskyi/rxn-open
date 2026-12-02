import { localePath, type Locale } from '@/i18n/config';
import { getT } from '@/i18n/server';
import { predictCells } from '@/lib/legal/predict-words';
import l from './legal.module.css';
import s from './predict.module.css';

/**
 * The venues table: where a prediction cannot be bought, venue by venue — RXN's own exclusions, Hyperliquid's,
 * AGG's for every venue it routes to, then each venue's own — one line a fact, each fact's source beside it with the day RXN
 * checked it, and
 * the two sentences that stand with it: the venue's terms prevail, and the person answers for their own country. In the
 * reader's language wherever the text around it is English; drawn once, with the page (no script). Nothing is refused
 * here: RXN does not gate predictions by country.
 */
export function PredictCountries({ locale }: { locale: Locale }) {
  const t = getT(locale, 'predictCountries');
  const cells = predictCells(locale);
  const head = [t('head.venue'), t('head.where'), t('head.source')];
  return (
    // In the reader's language even inside an English text (marked `lang="en"` around it).
    <div className={s.block} lang={locale}>
      <div className={l.tableWrap}>
        <table className={l.table}>
          <thead>
            <tr>
              {head.map((cell) => (
                <th key={cell} scope="col">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cells.map((cell) => (
              <tr key={cell.id} data-row={cell.id}>
                <td data-label={head[0]}>{cell.venue}</td>
                <td data-label={head[1]}>
                  {cell.facts.map((fact, i) => (
                    <span key={i} className={s.fact}>
                      {fact}
                    </span>
                  ))}
                </td>
                <td data-label={head[2]} className={s.source}>
                  {cell.sources.map((source, i) => (
                    <span key={i} className={s.fact}>
                      {source.href === null ? (
                        source.text
                      ) : source.href.startsWith('/') ? (
                        <a href={localePath(locale, source.href)}>{source.text}</a>
                      ) : (
                        <a href={source.href} target="_blank" rel="noopener noreferrer">
                          {source.text}
                        </a>
                      )}
                      {source.checked && <span className={s.checked}>{source.checked}</span>}
                    </span>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={s.yours}>
        {t('prevail')} {t('yours')}
      </p>
    </div>
  );
}
