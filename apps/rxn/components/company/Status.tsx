import { localePath, type Locale } from '@/i18n/config';
import { messagesOf } from '@/i18n/messages';
import { rich } from '@/i18n/rich';
import { getT } from '@/i18n/server';
import { seasonNameOf } from '@/lib/chrome';
import { predictionsState } from '@/lib/company/model';
import { agentsStateOf } from '@/lib/docs/features';
import { flagsOf } from '@/lib/docs/facts';
import { COMPANY_PATHS, HYPERLIQUID_LINKS } from '@/lib/company/pages';
import { PREDICTIONS } from '@/lib/network';
import { CompanyFrame, Out, Section } from './Company';
import { StatusBoard } from './StatusBoard';
import { ReceiptsHistory } from './ReceiptsHistory';
import { RECEIPT_KEYS_PATH } from '@/lib/reads/receipts';
import s from './company.module.css';

/**
 * rxn.gg/status: the board of RXN's parts, each checked from the reader's browser (`StatusBoard`); Hyperliquid's
 * own status beside it, since every trade runs there; what to do if rxn.gg itself is down; where receipts are made, the
 * last week of their daily check (`ReceiptsHistory`); and, plainly, that no incident history is kept here yet.
 */
export function Status({ locale }: { locale: Locale }) {
  const t = getT(locale, 'company');
  const words = messagesOf(locale).company.status;
  // Before the points season opens the board's line for points is the season's name: «Season 1 — soon».
  const soon = seasonNameOf(locale);
  const parts = soon === null ? words.parts : { ...words.parts, points: { ...words.parts.points, line: soon } };
  // «AI agents» in the registry's word: the state /docs/agents and /roadmap say, from the same switches.
  const agents = agentsStateOf(flagsOf(process.env));
  // The receipts' daily check: only where receipts are made — the switch, the key, a door for agents.
  const receipts = flagsOf(process.env).receipts;
  return (
    <CompanyFrame locale={locale} page="status" title={t('status.title')} lead={t('status.lead')}>
      <StatusBoard
        locale={locale}
        predictions={predictionsState(PREDICTIONS)}
        agents={agents}
        words={{ parts, states: words.states, summary: words.summary, through: words.through, checked: words.checked, again: words.again, registry: messagesOf(locale).docs.states }}
      />
      <noscript>
        <p className={s.note}>{t('status.noscript', { js: 'JavaScript' })}</p>
      </noscript>

      {receipts ? <ReceiptsHistory locale={locale} words={words.receipts} keysHref={RECEIPT_KEYS_PATH} howHref={`${localePath(locale, '/docs/agents')}#receipts`} /> : null}

      <div className={s.duo}>
        <Section id="hyperliquid" title={t('status.hlTitle')} className={s.panel}>
          <p className={s.text}>{t('status.hlLine')}</p>
          <Out href={HYPERLIQUID_LINKS.status} className={s.quiet}>
            {t('status.hlLink')}
          </Out>
        </Section>
        <Section id="down" title={t('status.downTitle')} className={s.panel}>
          <p className={s.text}>{rich(t('status.down'), { hl: (words) => <Out href={HYPERLIQUID_LINKS.app}>{words}</Out> })}</p>
        </Section>
      </div>

      <p className={s.note}>{rich(t('status.report'), { support: (words) => <a href={localePath(locale, COMPANY_PATHS.support)}>{words}</a> })}</p>
    </CompanyFrame>
  );
}
