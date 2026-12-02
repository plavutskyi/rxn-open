import { ACTION_WORDS, actionOf } from '@/lib/agents/action';
import { creatorOf, dayOf, dollarsOf, headlineOf, returnOf, usdOf, wordsOfListing } from '@/lib/agents/format';
import { demoAgentOf } from '@/lib/agents/demo-agents';
import { withdrewItself, type DemoReplay } from '@/engine/demo-league';
import { selfWithdrawnOf } from '@/lib/agents/demo';
import { DEMO_HISTORY } from '@/lib/agents/demo-history';
import { AGENTS } from '@/lib/docs';
import { AGENTS_PATH, TERMINAL } from '@/lib/places';
import { modeOf } from '@/lib/agents/listing';
import type { Passport as PassportData } from '@/lib/agents/passport';
import { creatorPath } from '@/lib/agents/creator';
import { AGENT, shareOf } from '@/lib/agents/rules';
import type { Version } from '@/lib/agents/source';
import type { Card } from '@/lib/agents/view';
import { localePath, type Locale } from '@/i18n/config';
import { getFormat, getT } from '@/i18n/server';
import spaceDesk from '@/public/landing/space-desk.jpg';
import spacePhone from '@/public/landing/space-phone.jpg';
import { Art } from '../landing/Art';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { OpenCode } from './OpenCode';
import { Passport } from './Passport';
import { ResultsButton } from '../share/ResultsButton';
import type { AgentResults } from '@/lib/agents/results';
import { RunAgent } from './RunAgent';
import { FollowAgent } from './Follow';
import { FOLLOW } from '@/lib/network';
import { followRatesOf } from '@/lib/follow/config';
import s from './agents.module.css';
import fw from './follow.module.css';
import { DemoGone, DemoHistory, DemoSection, notStarted, rulesOf, statusOf } from './Demo';
import d from './demo.module.css';

/**
 * rxn.gg/agents/<id> — one agent: its name and maker, its one number from real fills, what its creator earned,
 * and one button: «Run this agent». Under it, its passport: what its runs really did on Hyperliquid, each
 * figure with its days. Its strategy in its creator's words and its limits below; how it is counted behind «Details».
 * An agent RXN took down keeps its page and its record, without its words. With the creators' pages (`versions` given): its maker links to their page, and its code — where its creator signed it is, and what RXN found
 * there — stands under its strategy. Every word — `i18n/messages/en/agents.ts` (the code's: `creators.ts`).
 *
 * The one action always leads somewhere. «Run this agent» only while a run can really start (the market open and
 * RXN's agent package published); else «Watch in Demo» to its replay in the Demo league (`replay`, with the arena), or
 * «Open Demo». With a replay: its curve, its deepest fall and its latest orders above the passport, and its strategy as
 * four plain rules — the technical words an AI follows behind «Details».
 *
 * Its replay beside just holding, its test on history under it — said as one, never as its record — and one that
 * withdrew itself in the league (its drawdown ceiling) is withdrawn here too: no run starts, the line says why. That it
 * withdrew comes from the market's store as much as from the board read now, so the page says it even while the league
 * cannot be read (`selfWithdrawnOf`).
 *
 * One with no replay because a candle its record needs is no longer to be had (`gone`) says so where its replay
 * would be (`DemoGone`).
 */
export function AgentPage({ locale, card: view, open, passport, results, versions = null, replay = null, gone = false, now = Date.now() }: { locale: Locale; card: Card; open: boolean; passport: PassportData; results?: AgentResults; versions?: readonly Version[] | null; replay?: DemoReplay | null; gone?: boolean; now?: number }) {
  const t = getT(locale, 'agents');
  const w = getT(locale, 'arena');
  const f = getFormat(locale);
  const { listing, record, runs } = view;
  // One of RXN's that fell its drawdown ceiling in the league withdrew itself: the store's word, or the board's.
  const selfAt = selfWithdrawnOf(view, replay);
  const self = selfAt !== null;
  const standing = self && view.standing === 'open' ? 'withdrawn' : view.standing;
  const removed = standing === 'removed';
  const own = removed ? null : wordsOfListing(listing, t, w);
  const mode = modeOf(listing);
  const live = headlineOf(record, t, f, mode);
  // Its live record first; without one, its Demo replay — said as one.
  const head = live.tone === 'new' && replay && !notStarted(replay) ? { value: returnOf(replay.returnBps, f), tone: replay.netUsd >= 0 ? ('up' as const) : ('down' as const), label: w('demo.cardLabel', { day: dayOf(replay.from, f) }) } : live;
  const runnable = standing === 'open';
  /* «Follow»: only an agent that places orders, only in a build with `RXN_FOLLOW`. */
  const followable = FOLLOW && runnable && mode === 'trade';
  // A run starts only with the market open and RXN's agent package published: otherwise no button says «Run».
  const runs0 = open && AGENTS.package !== null;
  // Its one action, by the rule its card on the shelf follows too.
  const action = actionOf({ runnable, trades: mode === 'trade', canRun: runs0, replay: replay !== null });
  const rules = !removed && replay ? demoAgentOf(listing.id) : null;
  const hasLive = runs > 0 || passport.all.fills > 0;
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>

      <SiteHeader here="agents" back={AGENTS_PATH} />

      <div className={`${s.hero} ${s.heroSmall}`}>
        <div className={s.sky} aria-hidden="true">
          <Art desk={spaceDesk} phone={spacePhone} alt="" sizes={['100vw', '100vw']} priority />
        </div>
        <div className={`${s.heroIn} ${s.agentHero}`}>
          <div>
            <p className={s.eyebrow}>
              <a href={localePath(locale, '/agents')}>{t('market.eyebrow')}</a> ·{' '}
              {removed ? (
                <span className={s.creator}>{`rxn.gg/agents/${listing.id}`}</span>
              ) : versions !== null && listing.creator ? (
                <a className={s.creator} href={localePath(locale, creatorPath(listing.creator))}>
                  {t('card.by', { who: creatorOf(listing.creator) })}
                </a>
              ) : (
                <span className={s.creator}>{t('card.by', { who: creatorOf(listing.creator) })}</span>
              )}
            </p>
            <h1 className={s.h1}>{removed ? t('card.removedName') : listing.name}</h1>
            <p className={s.sub}>{own ? own.pitch : t('passport.removedLine')}</p>
          </div>
          <div className={s.headline}>
            <span className={`${s.big} ${head.tone === 'up' ? s.up : head.tone === 'down' ? s.down : s.fresh}`}>{head.value}</span>
            <span className={s.bigLabel}>{head.tone === 'new' && mode === 'trade' ? t('agent.freshLong') : head.label}</span>
            {/* Its whole record, as its runs are: the passport has each span apart. No row of zeros before its first run. */}
            {mode === 'trade' && hasLive ? (
              <dl className={s.figures}>
                <div>
                  <dt>{t('agent.runs')}</dt>
                  <dd>{f.number(runs)}</dd>
                </div>
                <div>
                  <dt>{t('agent.trades')}</dt>
                  <dd>{f.number(passport.all.fills)}</dd>
                </div>
                <div>
                  <dt>{listing.creator ? t('agent.earned') : t('agent.pnl')}</dt>
                  <dd>{listing.creator ? usdOf(record?.earnedMicro ?? 0, f) : usdOf(passport.all.netMicro, f)}</dd>
                </div>
              </dl>
            ) : (
              <div className={s.figuresGap} />
            )}
            <a className={action.kind === 'passport' ? s.ghost : s.go} href={action.hash ?? localePath(locale, `${TERMINAL}?practice=1`)}>
              {t(ACTION_WORDS[action.kind])}
            </a>
            {followable ? (
              <a className={`${s.ghost} ${fw.heroFollow}`} href="#follow" data-testid="follow-button">
                {getT(locale, 'follow')('button')}
              </a>
            ) : null}
          </div>
        </div>
      </div>

      <main className={s.main}>
        {replay ? <DemoSection locale={locale} replay={replay} now={now} /> : gone ? <DemoGone locale={locale} /> : null}
        {/* Its test on history: the rules on the span they were chosen on and the weeks after — never its record. */}
        {replay && DEMO_HISTORY[listing.id] ? <DemoHistory locale={locale} id={listing.id} history={DEMO_HISTORY[listing.id]!} /> : null}
        <Passport
          locale={locale}
          listing={listing}
          passport={passport}
          standing={standing}
          share={!removed && results && (results.weeks || results.all) ? <ResultsButton source={{ kind: 'agent', agent: listing.id, weeks: results.weeks?.weeks ?? results.rankWeeks, spans: { weeks: results.weeks, all: results.all } }} /> : null}
        />
        {followable ? <FollowAgent agent={listing.n} name={listing.name} rates={followRatesOf()} /> : null}
        <div className={s.two}>
          {runnable ? (
            <RunAgent listing={{ id: listing.id, name: listing.name, markets: listing.markets, maxLeverage: listing.maxLeverage, lossUsd: listing.lossUsd, days: listing.days, mode }} strategy={own?.strategy ?? ''} open={open} watch={Boolean(replay)} />
          ) : (
            <section id="run" className={`${s.card} ${s.sheet}`} aria-label={t('run.title')}>
              <div className={s.cardHead}>
                <h2 className={s.h2}>{t('run.title')}</h2>
                <span className={s.who}>{t('card.withdrawn')}</span>
              </div>
              <p className={s.lead}>{self && replay && withdrewItself(replay) ? statusOf(replay, now, w, f) : self ? w('demo.selfWithdrawn', { day: dayOf(selfAt, f) }) : removed || listing.withdrawnAt === undefined ? t('run.removed') : t('run.withdrawn', { day: dayOf(listing.withdrawnAt, f) })}</p>
            </section>
          )}
          {own ? (
            <section className={s.card} aria-label={t('agent.strategy')}>
              <div className={s.cardHead}>
                <h2 className={s.h2}>{t('agent.strategy')}</h2>
                {listing.creator ? <span className={s.who}>{t('agent.creatorsWords')}</span> : <span className={s.badge}>{t('card.rxn')}</span>}
              </div>
              {/* With its rules in the Demo league: four plain lines, the technical words behind «Details». */}
              {rules ? (
                <ol className={d.rules}>
                  {rulesOf(rules, locale).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ol>
              ) : (
                <p className={s.strategy}>{own.strategy}</p>
              )}
              <dl className={`${s.limits} ${s.limitsTop}`}>
                <div>
                  <dt>{t('agent.markets')}</dt>
                  <dd>{listing.markets === '*' ? t('card.anyMarket') : listing.markets.join(', ')}</dd>
                </div>
                {mode === 'trade' ? (
                  <>
                    <div>
                      <dt>{t('agent.leverage')}</dt>
                      <dd>{t('agent.leverageUpTo', { lev: listing.maxLeverage })}</dd>
                    </div>
                    <div>
                      <dt>{t('agent.budget')}</dt>
                      <dd>{dollarsOf(listing.lossUsd, f)}</dd>
                    </div>
                    <div>
                      <dt>{t('agent.aRun')}</dt>
                      <dd>{t('agent.days', { n: listing.days })}</dd>
                    </div>
                  </>
                ) : null}
              </dl>
              {/* Its code: only a creator's agent, only in a build with the creators' pages. */}
              {versions !== null && listing.creator ? (
                <div className={s.openCode}>
                  <OpenCode locale={locale} versions={versions} />
                </div>
              ) : null}
              <details className={s.more}>
                <summary>{t('agent.details')}</summary>
                {rules ? (
                  <>
                    <p className={s.stepTitle}>{w('demo.detailsStrategy')}</p>
                    <p className={d.technical}>{own.strategy}</p>
                  </>
                ) : null}
                <ul className={s.moreList}>
                  {/* What a run of it is and pays — only for one that places orders. */}
                  {mode === 'trade' ? (
                    <>
                      <li>{record?.through ? t('agent.detailsThrough', { through: dayOf(record.through, f) }) : t('agent.detailsResults')}</li>
                      <li>{t('agent.detailsMandate')}</li>
                      <li>{listing.creator ? t('agent.detailsShare', { share: shareOf(AGENT.creatorShareBps, f) }) : t('agent.detailsHouse')}</li>
                    </>
                  ) : null}
                  <li>{t('agent.detailsRisk')}</li>
                </ul>
              </details>
            </section>
          ) : null}
        </div>
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}
