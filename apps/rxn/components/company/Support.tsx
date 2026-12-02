import { localePath, type Locale } from '@/i18n/config';
import { getT } from '@/i18n/server';
import { COMPANY_PATHS } from '@/lib/company/pages';
import { CONTACT } from '@/lib/legal/pages';
import { flagsOf } from '@/lib/docs/facts';
import { digestOn } from '@/lib/monitor/live';
import { OFFICIAL, OFFICIAL_ORDER, officialLine, type OfficialId } from '@/lib/official';
import { CompanyFrame, MoreFold, Out, Section } from './Company';
import s from './company.module.css';

const ANSWERS = [
  ['start', '/docs/start'],
  ['faq', '/docs/faq'],
  ['fees', '/docs/fees'],
  ['security', '/docs/security'],
  ['status', COMPANY_PATHS.status],
] as const;

/**
 * rxn.gg/support: where the answers are, then how to write — email (the one action), RXN's Telegram chat and
 * X, never a person's own account — what to put in a message, what RXN cannot do, and the one thing it never
 * asks for. RXN's official accounts stand on their own, from the one list the footer and the Telegram bot read
 * (`lib/official.ts`): anyone else is not RXN. What each account is for follows this deployment's switches, read when
 * the page is built, as the docs do: the weekly digest and the bot's answers are named only where they are on
 * (`officialLine`).
 */
export function Support({ locale }: { locale: Locale }) {
  const t = getT(locale, 'company');
  const on = { community: flagsOf(process.env).community, digest: digestOn(process.env) };
  /* Each account's words as this deployment stands: the digest and the bot's answers only where they are on. */
  const lineOf = (id: OfficialId) => {
    const which = officialLine(id, on);
    if (id === 'channel') return which === 'lineDigest' ? t('support.official.channel.lineDigest') : t('support.official.channel.line');
    if (id === 'chat') return which === 'lineBot' ? t('support.official.chat.lineBot') : t('support.official.chat.line');
    return t('support.official.x.line');
  };
  return (
    <CompanyFrame
      locale={locale}
      page="support"
      title={t('support.title')}
      lead={t('support.lead')}
      actions={
        <a className={s.action} href={`mailto:${CONTACT.email}`}>
          {t('support.cta')}
        </a>
      }
    >
      <Section id="answers" title={t('support.answersTitle')}>
        <ul className={s.answers}>
          {ANSWERS.map(([id, path]) => (
            <li key={id}>
              <a href={localePath(locale, path)}>
                <b>{t(`support.answers.${id}.title`)}</b>
                <span>{t(`support.answers.${id}.line`)}</span>
              </a>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="official" title={t('support.officialTitle')}>
        <p className={s.text}>{t('support.officialLine')}</p>
        <div className={s.contacts}>
          {OFFICIAL_ORDER.map((id) => (
            <Out key={id} className={s.contact} href={OFFICIAL[id].url}>
              <span>{t(`support.official.${id}.name`)}</span>
              <b>{OFFICIAL[id].handle}</b>
              <small className={s.contactLine}>{lineOf(id)}</small>
            </Out>
          ))}
        </div>
        <p className={s.warn} role="note">
          {t('support.officialNever')}
        </p>
      </Section>

      <Section id="write" title={t('support.writeTitle')}>
        <div className={s.contacts}>
          <a className={s.contact} href={`mailto:${CONTACT.email}`}>
            <span>{t('support.email')}</span>
            <b>{CONTACT.email}</b>
          </a>
          <Out className={s.contact} href={CONTACT.chat}>
            <span>{t('support.chat')}</span>
            <b>{CONTACT.chatName}</b>
          </Out>
          <Out className={s.contact} href={CONTACT.x}>
            <span>X</span>
            <b>{CONTACT.xName}</b>
          </Out>
        </div>
        {/* What RXN can't do with funds stays on view; what to write — one tap away. */}
        <p className={s.text}>{t('support.cannot')}</p>
        <MoreFold locale={locale}>
          <p className={s.text}>{t('support.include')}</p>
        </MoreFold>
      </Section>

      <p className={s.warn} role="note">
        {t('support.never')}
      </p>
    </CompanyFrame>
  );
}
