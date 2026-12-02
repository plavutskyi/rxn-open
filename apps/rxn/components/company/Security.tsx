import type { Locale } from '@/i18n/config';
import { rich } from '@/i18n/rich';
import { getFormat, getT } from '@/i18n/server';
import { BUILDER_ADDRESS, BUILDER_CEILING_BPS, KEY_DAYS } from '@/lib/docs';
import { CONTACT } from '@/lib/legal/pages';
import { DEFILLAMA_URL, HYPERLIQUID_LINKS, SECURITY_TXT_PATH } from '@/lib/company/pages';
import { FEE_PERCENT, FEE_TENTHS } from '@/lib/landing';
import { CompanyFrame, MoreFold, Out, Section } from './Company';
import { CopyText } from './CopyText';
import s from './company.module.css';

const CARDS = ['custody', 'key', 'audit'] as const;
const BUILD = ['sealed', 'csp', 'sanctions', 'analytics'] as const;
const RULES = ['time', 'own', 'others', 'harbor', 'scope'] as const;

/** An address as a phone shows it: its start and its end, the rest a «…» (`0x1234…abcd`). */
const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;

/** The report's address: the operator's email, its subject already «Security». */
const REPORT = `mailto:${CONTACT.email}?subject=Security`;

/**
 * rxn.gg/security: three facts first — RXN never holds money, its key can't withdraw, there is no audit yet;
 * then the proof anyone can check on-chain in place of a reserves report (the builder's address, the fee written into the
 * orders); how it is built; and how to report a vulnerability — the one action, an email.
 */
export function Security({ locale }: { locale: Locale }) {
  const t = getT(locale, 'company');
  const f = getFormat(locale);
  const pct = (fraction: number) => f.percent(fraction, FEE_PERCENT);
  const fee = pct(FEE_TENTHS.standard / 100_000);
  const ceiling = pct(BUILDER_CEILING_BPS / 10_000);
  const days = f.number(Math.max(...KEY_DAYS.choices));
  const email = (words: string) => <a href={REPORT}>{words}</a>;
  return (
    <CompanyFrame
      locale={locale}
      page="security"
      title={t('security.title')}
      lead={t('security.lead')}
      actions={
        // On a phone the report is a link: the page's action there is reading the proof, not writing an email.
        <a className={s.action} href={REPORT} data-phone="link">
          {t('security.cta')}
        </a>
      }
    >
      <ul className={s.cards}>
        {CARDS.map((id) => (
          <li key={id} className={s.card} data-card={id}>
            <b>{t(`security.cards.${id}.title`)}</b>
            <span>{t(`security.cards.${id}.text`, { days })}</span>
          </li>
        ))}
      </ul>

      <Section id="proof" title={t('security.proofTitle')}>
        <div className={s.proof}>
          <p className={s.proofLine}>{t('security.proof.address')}</p>
          <div className={s.address}>
            <code className={s.addressFull}>{BUILDER_ADDRESS}</code>
            {/* A phone shows the address short, its start and end, and copies the whole of it on a tap. */}
            <CopyText value={BUILDER_ADDRESS} short={shortAddress(BUILDER_ADDRESS)} words={{ copy: t('security.copy'), copied: t('security.copied'), label: t('security.copyLabel') }} />
          </div>
          <Out href={HYPERLIQUID_LINKS.explorer(BUILDER_ADDRESS)} className={s.quiet}>
            {t('security.explorer')}
          </Out>
          <MoreFold locale={locale}>
            <p className={s.text}>{t('security.proofLead')}</p>
            <ul className={s.ticks}>
              <li>{t('security.proof.order', { ceiling, fee })}</li>
              <li>{rich(t('security.proof.public', { defillama: '<llama>DefiLlama</llama>' }), { llama: (words) => <Out href={DEFILLAMA_URL}>{words}</Out> })}</li>
            </ul>
          </MoreFold>
        </div>
      </Section>

      <Section id="build" title={t('security.buildTitle')}>
        <ul className={s.ticks}>
          {BUILD.map((id) => (
            <li key={id}>{t(`security.build.${id}`, { ofac: 'OFAC' })}</li>
          ))}
        </ul>
      </Section>

      <Section id="report" title={t('security.reportTitle')}>
        <p className={s.text}>{rich(t('security.report', { email: CONTACT.email, subject: 'Security' }), { email })}</p>
        <MoreFold locale={locale}>
          <ul className={s.dots}>
            {RULES.map((id) => (
              <li key={id}>{t(`security.rules.${id}`)}</li>
            ))}
          </ul>
          <p className={s.text}>{t('security.bounty')}</p>
          <p className={s.small}>{rich(t('security.txt', { path: SECURITY_TXT_PATH }), { txt: (words) => <a href={SECURITY_TXT_PATH}>{words}</a> })}</p>
        </MoreFold>
      </Section>

      <p className={s.warn} role="note">
        {t('security.never')}
      </p>
    </CompanyFrame>
  );
}
