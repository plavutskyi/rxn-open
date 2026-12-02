import { localePath, type Locale } from '@/i18n/config';
import { getT } from '@/i18n/server';
import { CONNECT_PATH } from '@/lib/agents/connect';
import { SETUP_SENTENCE } from '@/lib/seo/agents-md';
import { HubInfo } from './HubInfo';
import { Copy } from './RunAgent';
import s from './agents.module.css';
import d from './demo.module.css';
import h from './hub.module.css';

/**
 * «Connect your agent» under «My agents» of the new agents page: the market's own part — the one
 * sentence rxn.gg/agents.md answers, with Copy; read only, trading stays the person's to sign — and, while a person may
 * connect one here, the way to its own key on this account. Its line waits under one icon beside the title.
 * Its own file, so the market's page without `RXN_AGENTS2` loads none of this page's styles.
 */
export function HubConnect({ locale, connect, id }: { locale: Locale; connect: boolean; id?: string }) {
  const t = getT(locale, 'agents');
  return (
    <section id={id} className={`${s.card} ${d.connect}`} aria-labelledby="connect-agent">
      <div className={h.titleRow}>
        <h2 className={s.h2} id="connect-agent">
          {t('market.connectTitle')}
        </h2>
        <HubInfo label={t('market.connectTitle')} align="start">
          <p>{t('market.connectLine')}</p>
        </HubInfo>
      </div>
      <div className={d.sentence}>
        <Copy text={SETUP_SENTENCE} />
        {connect ? (
          <p className={s.fine}>
            <a href={localePath(locale, CONNECT_PATH)}>{t('market.ownGo')} →</a>
          </p>
        ) : null}
      </div>
    </section>
  );
}
