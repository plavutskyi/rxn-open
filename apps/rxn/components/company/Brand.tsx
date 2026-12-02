import type { Locale } from '@/i18n/config';
import { rich } from '@/i18n/rich';
import { getT } from '@/i18n/server';
import { BRAND_COLORS, BRAND_FILES, BRAND_FONTS } from '@/lib/company/model';
import { HYPERLIQUID_LINKS } from '@/lib/company/pages';
import { CONTACT } from '@/lib/legal/pages';
import { Mark } from '../Mark';
import { CompanyFrame, Out, Section } from './Company';
import s from './company.module.css';

const RULES = ['name', 'mark', 'venue', 'token'] as const;

/**
 * rxn.gg/brand: the mark large and at the sizes it is drawn, its files; the colours as the site's tokens are;
 * the two typefaces; the rules side by side, do and don't; Hyperliquid's own kit for its marks; press. The one action:
 * the mark's file.
 */
export function Brand({ locale }: { locale: Locale }) {
  const t = getT(locale, 'company');
  return (
    <CompanyFrame
      locale={locale}
      page="brand"
      title={t('brand.title')}
      lead={t('brand.lead')}
      wide
      actions={
        <>
          <a className={s.action} href={BRAND_FILES.mark} download="rxn-mark.svg">
            {t('brand.cta')}
          </a>
          <a className={s.quiet} href={BRAND_FILES.icon} download="rxn-icon-512.png">
            {t('brand.files.icon')}
          </a>
        </>
      }
    >
      <Section id="mark" title={t('brand.markTitle')}>
        <div className={s.markStage}>
          <div className={s.markBig}>
            <Mark size={160} title="RXN" />
          </div>
          <div className={s.markSizes} aria-hidden="true">
            {[64, 28, 24, 16].map((size) => (
              <span key={size}>
                <Mark size={size} />
                <small>{size}</small>
              </span>
            ))}
          </div>
          <div className={s.lockup} aria-hidden="true">
            <Mark size={40} />
            <span>RXN</span>
          </div>
        </div>
        <p className={s.text}>{t('brand.markLine')}</p>
      </Section>

      <Section id="colors" title={t('brand.colorsTitle')}>
        <ul className={s.swatches}>
          {BRAND_COLORS.map(([id, hex]) => (
            <li key={id}>
              <span className={s.chip} style={{ background: hex }} aria-hidden="true" />
              <b>{hex}</b>
              <span>{t(`brand.colors.${id}` as Parameters<typeof t>[0])}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="type" title={t('brand.typeTitle')}>
        <div className={s.faces}>
          <p className={s.faceDisplay}>{BRAND_FONTS.display}</p>
          <p className={s.faceText}>{BRAND_FONTS.text}</p>
        </div>
        <p className={s.text}>{t('brand.type', { display: BRAND_FONTS.display, text: BRAND_FONTS.text, license: 'SIL Open Font License' })}</p>
      </Section>

      <Section id="rules" title={t('brand.rulesTitle')}>
        <div className={s.rules}>
          {RULES.map((id) => (
            <div key={id} className={s.rule}>
              <p data-do="yes">
                <b>{t('brand.do')}</b>
                {t(`brand.rules.${id}.do`)}
              </p>
              <p data-do="no">
                <b>{t('brand.dont')}</b>
                {t(`brand.rules.${id}.dont`)}
              </p>
            </div>
          ))}
        </div>
        <p className={s.text}>{rich(t('brand.hl'), { hl: (words) => <Out href={HYPERLIQUID_LINKS.brand}>{words}</Out> })}</p>
        <p className={s.text}>{rich(t('brand.press', { email: CONTACT.email, subject: 'Press' }), { email: (words) => <a href={`mailto:${CONTACT.email}?subject=Press`}>{words}</a> })}</p>
      </Section>
    </CompanyFrame>
  );
}
