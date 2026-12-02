import type { Locale } from '@/i18n/config';
import { getFormat, getT } from '@/i18n/server';
import { PARTNER, PARTNER2, partners2On, termMonthsOf } from '@/lib/partners/rules';
import s from '../account/page.module.css';

const FIRST = ['rule1', 'rule2', 'rule3', 'rule4', 'rule5', 'rule6', 'rule7'] as const;
/** The second rules (`RXN_PARTNERS2`): the ladder, what makes a trader active, a held payout and a fee given back. */
const SECOND = [...FIRST, 'rule8', 'rule9', 'rule10'] as const;

/** The rules, one line each, behind «i» — the same words as rxn.gg/docs#partners. */
export function Rules({ locale }: { locale: Locale }) {
  const t = getT(locale, 'referrals');
  const f = getFormat(locale);
  const second = partners2On(process.env);
  const steps = PARTNER2.steps.map((s, i) => (i === 0 ? t('stepStart', { share: f.percent(s.bps / 10_000) }) : t('stepFrom', { share: f.percent(s.bps / 10_000), n: s.active }))).join(' · ');
  const values = {
    share: f.percent(PARTNER.shareBps / 10_000),
    months: termMonthsOf(process.env),
    days: PARTNER.windowDays,
    min: f.usd((second ? PARTNER2.payoutMinMicro : PARTNER.payoutMinMicro) / 1_000_000, { minimumFractionDigits: 0 }),
  };
  const more = { steps, recount: PARTNER2.recountDays, usd: f.usd(PARTNER2.active.fundedMicro / 1_000_000, { minimumFractionDigits: 0 }), days: PARTNER2.active.days, window: PARTNER2.active.windowDays };
  return (
    <details className={s.details}>
      <summary>
        <span className={s.i} aria-hidden="true">
          i
        </span>
        {t('rules')}
      </summary>
      <ul>
        {(second ? SECOND : FIRST).map((k) => (
          <li key={k}>{k === 'rule8' || k === 'rule9' ? t(k, more) : t(k, values)}</li>
        ))}
      </ul>
    </details>
  );
}
