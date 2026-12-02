import { AGENTS_PATH } from '@/lib/places';
import { creatorOf, dayOf, headlineOf, usdOf } from '@/lib/agents/format';
import { modeOf } from '@/lib/agents/listing';
import { AGENT, payoutMinUsd, shareOf } from '@/lib/agents/rules';
import { commitUrl, shortCommit } from '@/lib/agents/source';
import type { CreatorAgent, CreatorView } from '@/lib/agents/view';
import { localePath, type Locale } from '@/i18n/config';
import { getFormat, getT } from '@/i18n/server';
import spaceDesk from '@/public/landing/space-desk.jpg';
import spacePhone from '@/public/landing/space-phone.jpg';
import { Art } from '../landing/Art';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { OpenCode } from './OpenCode';
import s from './agents.module.css';
import c from './creators.module.css';

/**
 * rxn.gg/agents/creator/<address> — one creator: the agents the wallet published, each with its one number from
 * real fills, its runs and the versions of its code, and what the creator earned week by week from the partners'
 * statements — the same lines the Monday payouts are made from — always as a share of the RXN fee, win or lose. One
 * action: to the agents. Every word — `i18n/messages/en/creators.ts` (the market's: `agents.ts`).
 */
export function CreatorPage({ locale, view }: { locale: Locale; view: CreatorView }) {
  const t = getT(locale, 'creators');
  const a = getT(locale, 'agents');
  const f = getFormat(locale);
  const share = shareOf(AGENT.creatorShareBps, f);
  const runs = view.agents.reduce((n, x) => n + x.runsOf.total, 0);
  const running = view.agents.reduce((n, x) => n + x.runsOf.running, 0);
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>

      <SiteHeader here="agents" back={AGENTS_PATH} />

      <div className={`${s.hero} ${s.heroSmall}`}>
        <div className={s.sky} aria-hidden="true">
          <Art desk={spaceDesk} phone={spacePhone} alt="" sizes={['100vw', '100vw']} priority />
        </div>
        <div className={`${s.heroIn} ${c.hero}`}>
          <div>
            <p className={s.eyebrow}>
              <a href={localePath(locale, '/agents')}>{a('market.eyebrow')}</a> · {t('eyebrow')}
            </p>
            <h1 className={`${s.h1} ${c.h1}`}>{creatorOf(view.address)}</h1>
            <p className={c.address}>{view.address}</p>
            <p className={s.sub}>{t('sub')}</p>
          </div>
          <div className={s.headline}>
            <dl className={`${s.figures} ${c.figures}`}>
              <div>
                <dt>{t('figures.agents')}</dt>
                <dd>{f.number(view.agents.length)}</dd>
              </div>
              <div>
                <dt>{t('figures.runs')}</dt>
                <dd>{f.number(runs)}</dd>
              </div>
              <div>
                <dt>{t('figures.running')}</dt>
                <dd>{f.number(running)}</dd>
              </div>
              <div>
                <dt>{t('figures.earned')}</dt>
                <dd>{usdOf(view.earnedMicro, f)}</dd>
              </div>
            </dl>
            <a className={s.go} href="#agents">
              {t('go')}
            </a>
          </div>
        </div>
      </div>

      <main className={`${s.main} ${c.main}`}>
        {!view.whole ? <p className={s.error}>{t('agents.partial')}</p> : null}

        <section id="agents" aria-label={t('agents.title')}>
          <div className={s.shelfHead}>
            <h2 className={s.h2}>{t('agents.title')}</h2>
            <span className={s.count}>{t('agents.count', { n: view.agents.length })}</span>
          </div>
          <ul className={c.list}>
            {view.agents.map((agent) => (
              <AgentRow key={agent.listing.id} locale={locale} agent={agent} />
            ))}
          </ul>
        </section>

        <section className={s.card} aria-label={t('earned.title')} id="earned">
          <div className={s.cardHead}>
            <h2 className={s.h2}>{t('earned.title')}</h2>
            <span className={s.who}>{usdOf(view.earnedMicro, f)}</span>
          </div>
          <p className={s.lead}>{t('earned.line', { share })}</p>
          {view.weeks.length ? (
            <div className={c.tableWrap} tabIndex={0} role="region" aria-label={t('earned.title')}>
              <table className={c.table}>
                <thead>
                  <tr>
                    <th scope="col">{t('earned.week')}</th>
                    <th scope="col">{t('earned.fee')}</th>
                    <th scope="col">{t('earned.share')}</th>
                  </tr>
                </thead>
                <tbody>
                  {view.weeks.map((w) => (
                    <tr key={w.start}>
                      <th scope="row">{a('passport.period', { from: dayOf(w.start, f), to: dayOf(w.end, f) })}</th>
                      <td>{usdOf(w.feesMicro, f)}</td>
                      <td>{usdOf(w.earnedMicro, f)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">{t('earned.total')}</th>
                    <td>{usdOf(view.feesMicro, f)}</td>
                    <td>{usdOf(view.earnedMicro, f)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <p className={s.hint}>{t('earned.none')}</p>
          )}
          <p className={s.fine}>{t('earned.paid', { min: f.usd(payoutMinUsd, { maximumFractionDigits: 0 }) })}</p>
        </section>

        <p className={c.build}>
          <a className={s.ghost} href={localePath(locale, '/docs/build')}>
            {t('build')}
          </a>
        </p>
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}

/** One agent of the creator's: its name, its number, its runs, what it earned, its code and every version of it. */
function AgentRow({ locale, agent }: { locale: Locale; agent: CreatorAgent }) {
  const t = getT(locale, 'creators');
  const a = getT(locale, 'agents');
  const f = getFormat(locale);
  const { listing, record, standing, versions, runsOf } = agent;
  const removed = standing === 'removed';
  const mode = modeOf(listing);
  const head = headlineOf(record, a, f, mode);
  return (
    <li className={`${s.card} ${c.row}`}>
      <div className={c.rowHead}>
        <div>
          <h3 className={c.name}>
            <a href={localePath(locale, `/agents/${listing.id}`)}>{removed ? a('card.removedName') : listing.name}</a>
          </h3>
          <p className={s.by}>
            {standing === 'withdrawn' && listing.withdrawnAt !== undefined ? t('agents.withdrawn', { day: dayOf(listing.withdrawnAt, f) }) : removed ? t('agents.removed') : `rxn.gg/agents/${listing.id}`}
          </p>
        </div>
        <div className={c.rowNumber}>
          <span className={`${s.big} ${head.tone === 'up' ? s.up : head.tone === 'down' ? s.down : s.fresh}`}>{head.value}</span>
          <span className={s.bigLabel}>{head.label}</span>
        </div>
      </div>
      <p className={c.facts}>
        <span>{t('agents.runs', { n: runsOf.total })}</span>
        {runsOf.running ? <span>{t('agents.running', { n: runsOf.running })}</span> : null}
        {runsOf.lastAt !== null ? <span>{t('agents.lastRun', { day: dayOf(runsOf.lastAt, f) })}</span> : null}
        <span>{t('agents.earned', { usd: usdOf(record?.earnedMicro ?? 0, f) })}</span>
      </p>
      {/* One RXN took down keeps its record, never its words: nor where its creator said its code is. */}
      {removed ? null : <OpenCode locale={locale} versions={versions} cannot={false} />}
      {!removed && versions.length ? (
        <details className={s.more}>
          <summary>{t('code.versions', { n: versions.length })}</summary>
          <ol className={c.versions} reversed>
            {[...versions]
              .map((v, i) => ({ v, n: runsOf.byVersion.each[i] ?? 0 }))
              .reverse()
              .map(({ v, n }) => (
                <li key={`${v.repo}@${v.commit}`}>
                  <a className={c.commit} href={commitUrl(v.repo, v.commit)} target="_blank" rel="noopener noreferrer nofollow" title={`${v.repo} @ ${v.commit}`}>
                    {shortCommit(v.commit)}
                  </a>
                  <span className={`${c.check} ${c[`check_${v.check}`]}`}>{t(`checks.${v.check}`)}</span>
                  <span>{t('code.signed', { day: dayOf(v.at, f) })}</span>
                  <span>{t('code.runs', { n })}</span>
                </li>
              ))}
          </ol>
          {runsOf.byVersion.before ? <p className={s.fine}>{t('code.before', { n: runsOf.byVersion.before })}</p> : null}
          <p className={s.fine}>{t('code.cannot')}</p>
        </details>
      ) : null}
    </li>
  );
}
