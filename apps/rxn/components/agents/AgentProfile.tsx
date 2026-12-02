import { withdrewItself, type DemoReplay } from '@/engine/demo-league';
import { demoAgentOf, EARLIER_RULES } from '@/lib/agents/demo-agents';
import { selfWithdrawnOf } from '@/lib/agents/demo';
import { DEMO_HISTORY, type AgentHistory } from '@/lib/agents/demo-history';
import { creatorOf, dayOf, dollarsOf, pnlOf, returnOf, wordsOfListing } from '@/lib/agents/format';
import { liveRecordOf, riskWordOf } from '@/lib/agents/hub';
import { modeOf } from '@/lib/agents/listing';
import { creatorPath } from '@/lib/agents/creator';
import { exitPlanOf, heldHoursOf, nowOf, resultOf, tradesOf, hireWayOf, whyOf, winRateOf, type ExitPlan, type ProfileResult, type ProfileTrade, type Why } from '@/lib/agents/profile';
import type { Passport as PassportData } from '@/lib/agents/passport';
import type { AgentResults } from '@/lib/agents/results';
import { AGENT, shareOf } from '@/lib/agents/rules';
import type { Version } from '@/lib/agents/source';
import type { Card } from '@/lib/agents/view';
import { AGENTS } from '@/lib/docs';
import { followRatesOf } from '@/lib/follow/config';
import { FOLLOW, MCP_HOSTED } from '@/lib/network';
import { AGENTS_PATH, TERMINAL } from '@/lib/places';
import { SETUP_SENTENCE } from '@/lib/seo/agents-md';
import { localePath, type Locale } from '@/i18n/config';
import type { Format } from '@/i18n/format';
import { messagesOf } from '@/i18n/messages';
import { getFormat, getT } from '@/i18n/server';
import spaceDesk from '@/public/landing/space-desk.jpg';
import spacePhone from '@/public/landing/space-phone.jpg';
import { Art } from '../landing/Art';
import { ResultsButton } from '../share/ResultsButton';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { Curve } from './Curve';
import { agoOf, rulesOf, statusOf } from './Demo';
import { FollowAgent } from './Follow';
import { hueOf, initialsOf } from './HubCard';
import { HubInfo } from './HubInfo';
import { OpenCode } from './OpenCode';
import { Passport } from './Passport';
import { RunAgent } from './RunAgent';
import { UseAgent, type UseWords } from './UseAgent';
import s from './agents.module.css';
import d from './demo.module.css';
import h from './hub.module.css';
import p from './profile.module.css';

type Words = ReturnType<typeof getT<'arena'>>;
type AgentWords = ReturnType<typeof getT<'agents'>>;

const micro = (usd: number) => Math.round(usd * 1_000_000);
/** A market's price as a trader reads it: whole dollars from $1 000, cents from $10, four places under. */
const priceOf = (n: number, f: Format) => f.usd(n, n >= 1_000 ? { maximumFractionDigits: 0 } : n >= 10 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const cents = (n: number, f: Format) => f.usd(n, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** A fall as the page says it: «−1.1%», «0%». */
const dropOf = (bps: number | null, f: Format) => (bps === null ? '—' : bps > 0 ? `−${f.percent(bps / 10_000, { maximumFractionDigits: 1 })}` : f.percent(0));
const toneOf = (n: number) => (n > 0 ? p.up : n < 0 ? p.down : '');
const hourOf = (at: number, f: Format) => f.date(at, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });
const coinOf = (coin: string) => coin.replace(/^xyz:/, '');

const listOf = (items: readonly string[], locale: Locale) => {
  try {
    return new Intl.ListFormat(locale === 'zh' ? 'zh-CN' : locale, { style: 'long', type: 'conjunction' }).format(items);
  } catch {
    return items.join(', ');
  }
};

/** How long a trade was held: «14 h», «2 d 3 h». */
function heldOf(hours: number | null, w: Words): string {
  if (hours === null) return '—';
  if (hours < 1) return `<${w('profile.hours', { n: 1 })}`;
  return hours < 24 ? w('profile.hours', { n: hours }) : w('profile.dayHours', { d: Math.floor(hours / 24), h: hours % 24 });
}

/** A reason in the page's words; a DCA's stop share as a percent. */
function reasonOf(why: Why, w: Words, f: Format): string {
  const values: Record<string, string | number> = { ...why.values };
  if (typeof values.pct === 'number') values.pct = f.percent(values.pct, { maximumFractionDigits: 1 });
  return w(`profile.reason.${why.key}`, values);
}

function planOf(plan: ExitPlan, w: Words, f: Format): string | null {
  if (!plan) return null;
  if (plan.kind === 'trend') return w('profile.planTrend', { atr: plan.atr, mode: plan.mode });
  if (plan.kind === 'dca') return w('profile.planDca', { pct: f.percent(plan.pct, { maximumFractionDigits: 1 }) });
  return w('profile.planGrid');
}

/** Long or short, as a pill: green and red the same weight. */
function Side({ long, w }: { long: boolean; w: Words }) {
  return (
    <span className={p.pill} data-side={long ? 'long' : 'short'}>
      {long ? w('profile.long') : w('profile.short')}
    </span>
  );
}

/**
 * rxn.gg/agents/<id> with the new agents page (`RXN_AGENTS2`) — one agent the way the best agent pages are read:
 *
 * - **The head:** its mark, name and maker, one line of what it does, and its marks — Live or Demo, its risk in a word, its
 *   markets, its highest leverage — with what it does now under a light (holding, watching since its last trade, ended).
 * - **One result** (`lib/agents/profile.ts` `resultOf`): real fills on Hyperliquid past the ranking's floor, else its
 *   whole Demo replay beside just holding the same coins (a thin dashed line), else «New» — its big number, one curve, and
 *   the pairs beside it: net P&L, win rate, trades, max drawdown, fees, leverage.
 * - **Open positions** with their exit plan, and **last trades** — side, market, entry, exit, how long, the result after
 *   fees — each with why it opened and why it closed, from its rules (`whyOf`), folded under «Why». A live record has no
 *   trade of its own here: its weeks stand in their place.
 * - **Use this agent** beside it (under it on a phone): the page's one orange action, only by a way that is open now
 *   (`hireWayOf`) — a run, one's own AI asking before each trade, Demo for an agent on paper.
 * - **Folded:** its strategy as plain rules (the words an AI follows inside), its test on history, its passport.
 *
 * Every word — `i18n/messages/en/arena.ts` (`profile`, and the cards', the Demo league's) and `agents.ts`.
 */
export function AgentProfile({ locale, card: view, open, passport, results, versions = null, replay = null, gone = false, weeks = [], now = Date.now() }: { locale: Locale; card: Card; open: boolean; passport: PassportData; results?: AgentResults; versions?: readonly Version[] | null; replay?: DemoReplay | null; gone?: boolean; weeks?: Parameters<typeof liveRecordOf>[0]; now?: number }) {
  const t = getT(locale, 'agents');
  const w = getT(locale, 'arena');
  const f = getFormat(locale);
  const { listing } = view;
  const selfAt = selfWithdrawnOf(view, replay);
  const standing = selfAt !== null && view.standing === 'open' ? 'withdrawn' : view.standing;
  const removed = standing === 'removed';
  const own = removed ? null : wordsOfListing(listing, t, w);
  const mode = modeOf(listing);
  const agent = demoAgentOf(listing.id);
  const rules = !removed && replay && agent ? rulesOf(agent, locale) : null;
  const live = liveRecordOf(weeks, listing.id, listing.at);
  const result = resultOf({ live, replay });
  const name = removed ? t('card.removedName') : listing.name;
  const markets = listing.markets === '*' ? [t('card.anyMarket')] : listing.markets.map(coinOf);
  const way = hireWayOf({ runnable: standing === 'open', mode, canRun: open && AGENTS.package !== null, ask: MCP_HOSTED });
  const followable = FOLLOW && standing === 'open' && mode === 'trade';
  const trades = replay ? tradesOf(replay.recent) : [];
  const history = replay && DEMO_HISTORY[listing.id] ? DEMO_HISTORY[listing.id]! : null;

  // What it does now, under a light: its replay's word, else its runs at work.
  const state = replay ? nowOf(replay) : null;
  const nowLine = !replay
    ? standing !== 'open'
      ? null
      : passport.runs.now > 0
        ? t('passport.running', { n: passport.runs.now })
        : null
    : state!.kind === 'holding'
      ? w('demo.holds', { side: replay.open[0]!.long ? 'long' : 'short', coin: coinOf(replay.open[0]!.coin), pnl: pnlOf(micro(replay.open[0]!.pnlUsd), f) })
      : state!.kind === 'watching'
        ? `${w('profile.watching', { markets: listOf(markets, locale) })} · ${state!.lastAt === null ? w('demo.lastNone') : w('demo.last', { ago: agoOf(state!.lastAt, now, f) })}`
        : statusOf(replay, now, w, f);
  const active = replay ? state!.kind === 'holding' || state!.kind === 'watching' : passport.runs.now > 0;

  return (
    <div className={`${s.page} ${p.page}`}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>

      <SiteHeader here="agents" back={AGENTS_PATH} />

      <div className={`${s.hero} ${p.hero}`}>
        <div className={s.sky} aria-hidden="true">
          <Art desk={spaceDesk} phone={spacePhone} alt="" sizes={['100vw', '100vw']} priority />
        </div>
        <div className={`${s.heroIn} ${p.head}`}>
          <span className={`${h.av} ${p.av}`} data-hue={hueOf(listing.id)} aria-hidden="true">
            {initialsOf(name)}
          </span>
          <div className={p.title}>
            <p className={`${s.eyebrow} ${p.eyebrow}`}>
              <a href={localePath(locale, AGENTS_PATH)}>{t('market.eyebrow')}</a> ·{' '}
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
            <h1 className={`${s.h1} ${p.h1}`}>{name}</h1>
            <p className={p.pitch}>{own ? own.pitch : t('passport.removedLine')}</p>
            <ul className={p.tags}>
              {result.kind === 'live' || result.kind === 'new' ? (
                <li className={`${h.tag} ${result.kind === 'live' ? h.tagLive : h.tagNew}`}>{result.kind === 'live' ? w('hub.card.live') : t('card.fresh')}</li>
              ) : replay ? (
                <li className={`${h.tag} ${h.tagDemo}`}>{w('demo.badge')}</li>
              ) : null}
              {standing !== 'open' ? <li className={`${h.tag} ${h.tagNew}`}>{t('card.withdrawn')}</li> : null}
              <li className={p.tag}>{w('hub.card.risk', { level: riskWordOf({ maxLeverage: listing.maxLeverage, live, replay }) })}</li>
              <li className={p.tag}>{markets.join(' · ')}</li>
              {mode === 'trade' || replay ? <li className={p.tag}>{t('agent.leverageUpTo', { lev: listing.maxLeverage })}</li> : null}
            </ul>
          </div>
          {nowLine ? (
            <p className={p.now} data-active={active ? 'yes' : 'no'}>
              <span className={p.dot} aria-hidden="true" />
              {nowLine}
            </p>
          ) : null}
        </div>
      </div>

      <main className={`${s.main} ${p.main}`}>
        <div className={p.layout}>
          <Result result={result} replay={replay} gone={gone} mode={mode} lev={listing.maxLeverage} takesRuns={standing === 'open'} w={w} t={t} f={f} />

          <aside className={p.side} aria-label={t('run.noOrders')}>
            <Use locale={locale} way={way} view={view} standing={standing} selfAt={selfAt} replay={replay} open={open} strategy={own?.strategy ?? ''} markets={markets} now={now} w={w} t={t} f={f} />
            <p className={p.age}>{t('passport.ageValue', { n: passport.ageDays, day: dayOf(passport.published, f) })}</p>
          </aside>

          <div className={p.rest}>
            {replay && replay.open.length ? (
              <section className={`${s.card} ${p.block}`} aria-labelledby="agent-positions">
                <h2 className={p.h2} id="agent-positions">
                  {w('profile.positions')} <span className={p.count}>{f.number(replay.open.length)}</span>
                </h2>
                <ul className={p.rows}>
                  {replay.open.map((o) => {
                    const plan = planOf(exitPlanOf(agent), w, f);
                    return (
                      <li key={o.coin} className={p.row}>
                        <div className={p.rowHead}>
                          <Side long={o.long} w={w} />
                          <strong className={p.coin}>{coinOf(o.coin)}</strong>
                        </div>
                        <dl className={p.cells}>
                          <div>
                            <dt>{w('profile.colEntry')}</dt>
                            <dd>{priceOf(o.entry, f)}</dd>
                          </div>
                          <div>
                            <dt>{w('profile.colNow')}</dt>
                            <dd>{priceOf(o.price, f)}</dd>
                          </div>
                          <div>
                            <dt>{w('profile.colSize')}</dt>
                            <dd>{cents(o.size * o.price, f)}</dd>
                          </div>
                          <div>
                            <dt>{w('profile.colPnl')}</dt>
                            <dd className={toneOf(o.pnlUsd)}>{pnlOf(micro(o.pnlUsd), f)}</dd>
                          </div>
                        </dl>
                        {plan ? (
                          <details className={p.why}>
                            <summary>{w('profile.exitPlan')}</summary>
                            <p>{plan}</p>
                          </details>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}

            {replay && result.kind === 'demo' && trades.length ? <Trades trades={trades} agent={agent} w={w} f={f} /> : null}
            {result.kind === 'live' && live ? <Weeks weeks={live.weeks} w={w} f={f} /> : null}


            {own ? (
              <details className={`${s.card} ${p.fold}`}>
                <summary>
                  <span className={p.foldTitle}>{t('agent.strategy')}</span>
                  <span className={p.foldMeta}>{rules ? w('profile.rules', { n: rules.length }) : listing.creator ? t('agent.creatorsWords') : t('card.rxn')}</span>
                </summary>
                <div className={p.foldBody}>
                  {rules ? (
                    <ol className={d.rules}>
                      {rules.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ol>
                  ) : (
                    <p className={p.text}>{own.strategy}</p>
                  )}
                  {rules ? (
                    <details className={s.more}>
                      <summary>{w('demo.detailsStrategy')}</summary>
                      <p className={d.technical}>{own.strategy}</p>
                    </details>
                  ) : null}
                  {versions !== null && listing.creator ? (
                    <div className={s.openCode}>
                      <OpenCode locale={locale} versions={versions} />
                    </div>
                  ) : null}
                  <ul className={`${s.moreList} ${p.fine}`}>
                    {mode === 'trade' ? (
                      <>
                        <li>{t('agent.detailsMandate')}</li>
                        <li>{listing.creator ? t('agent.detailsShare', { share: shareOf(AGENT.creatorShareBps, f) }) : t('agent.detailsHouse')}</li>
                      </>
                    ) : null}
                    <li>{t('agent.detailsRisk')}</li>
                  </ul>
                </div>
              </details>
            ) : null}

            {history ? <History id={listing.id} history={history} w={w} f={f} /> : null}

            {/* Its passport: what its runs really did on Hyperliquid — only for one that places orders or has filled. */}
            {mode === 'trade' || passport.all.fills > 0 ? (
              <details id="passport" className={`${s.card} ${p.fold}`}>
                <summary>
                  <span className={p.foldTitle}>{t('passport.title')}</span>
                  <span className={p.foldMeta}>{passport.proof.level === 'read' ? t('passport.read') : passport.proof.level === 'partial' ? t('passport.partial') : t('passport.stated', { who: creatorOf(listing.creator) })}</span>
                </summary>
                <div className={p.foldBody}>
                  <Passport
                    locale={locale}
                    listing={listing}
                    passport={passport}
                    standing={standing}
                    bare
                    share={!removed && results && (results.weeks || results.all) ? <ResultsButton source={{ kind: 'agent', agent: listing.id, weeks: results.weeks?.weeks ?? results.rankWeeks, spans: { weeks: results.weeks, all: results.all } }} /> : null}
                  />
                </div>
              </details>
            ) : null}

            {/* «Follow»: the accounts that run it, to copy — only an agent that places orders, only with `RXN_FOLLOW`. */}
            {followable ? <FollowAgent agent={listing.n} name={listing.name} rates={followRatesOf()} /> : null}
          </div>
        </div>
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}

/**
 * The one result: its period and how it is counted under ⓘ, the big number with what it is in dollars, the agent's line
 * beside just holding, one curve with its start and end, and the pairs. «New» and nothing are said in one line.
 */
function Result({ result, replay, gone, mode, lev, takesRuns, w, t, f }: { result: ProfileResult; replay: DemoReplay | null; gone: boolean; mode: 'trade' | 'practice' | 'research'; lev: number; takesRuns: boolean; w: Words; t: AgentWords; f: Format }) {
  const id = replay || gone ? 'demo' : 'result';
  if (result.kind === 'new' || result.kind === 'none') {
    const line = gone
      ? w('demo.gone')
      : result.kind === 'new'
        ? w('hub.card.newLine', { n: result.fills, min: AGENT.rankMinTrades })
        : replay
          ? w('demo.starts', { day: dayOf(replay.from, f) })
          : mode === 'practice'
            ? t('passport.modePracticeLine')
            : mode === 'research'
              ? t('passport.modeResearchLine')
              : takesRuns
                ? t('agent.freshLong')
                : null;
    return (
      <section id={id} className={`${s.card} ${p.perf}`} aria-labelledby="agent-result">
        <p className={p.period} id="agent-result">
          {result.kind === 'new' ? t('card.fresh') : mode === 'practice' ? t('passport.modePractice') : mode === 'research' ? t('passport.modeResearch') : w('hub.card.fresh')}
        </p>
        {line ? <p className={p.quiet}>{line}</p> : null}
      </section>
    );
  }
  const demo = result.kind === 'demo' ? result : null;
  const lv = result.kind === 'live' ? result : null;
  const period = demo ? w('profile.demoSince', { day: dayOf(demo.from, f) }) : lv!.span === 'recent' ? w('profile.liveWeeks', { weeks: lv!.weeks }) : w('profile.liveSince', { day: lv!.from === null ? '—' : dayOf(lv!.from, f) });
  const vs = result.curve.map((pt) => pt[1]);
  const hs = demo ? demo.hold.map((pt) => pt[1]) : [];
  const first = result.curve[0]?.[0];
  const last = result.curve.at(-1)?.[0];
  const pairs: readonly Readonly<{ key: string; label: string; value: string; tone?: string; sub?: string; words?: boolean }>[] = demo
    ? [
        { key: 'net', label: t('passport.net'), value: pnlOf(micro(demo.netUsd), f), tone: toneOf(demo.netUsd) },
        { key: 'win', label: w('profile.winRate'), value: winRateOf(demo.trades, demo.wins) === null ? '—' : f.percent(winRateOf(demo.trades, demo.wins)!, { maximumFractionDigits: 0 }), sub: demo.trades ? w('demo.split', { wins: demo.wins, losses: demo.trades - demo.wins }) : undefined },
        { key: 'trades', label: w('hub.card.trades'), value: f.number(demo.trades) },
        { key: 'drop', label: w('hub.card.drop'), value: dropOf(demo.drawdownBps, f), tone: demo.drawdownBps > 0 ? p.down : '' },
        { key: 'fees', label: w('col.fees'), value: cents(demo.feesUsd, f) },
        { key: 'lev', label: t('agent.leverage'), value: t('agent.leverageUpTo', { lev }), words: true },
      ]
    : [
        { key: 'net', label: t('passport.net'), value: pnlOf(micro(lv!.netUsd), f), tone: toneOf(lv!.netUsd) },
        { key: 'fills', label: t('passport.fills'), value: f.number(lv!.fills) },
        { key: 'drop', label: w('hub.card.drop'), value: dropOf(lv!.drawdownBps, f), tone: lv!.drawdownBps ? p.down : '' },
        { key: 'fees', label: w('col.fees'), value: cents(lv!.feesUsd, f) },
        { key: 'stops', label: t('passport.stops'), value: f.number(lv!.stops) },
      ];
  return (
    <section id={id} className={`${s.card} ${p.perf}`} aria-labelledby="agent-result">
      <div className={p.perfHead}>
        <p className={p.period} id="agent-result">
          {period}
        </p>
        <HubInfo label={w('demo.details')}>
          {demo ? (
            <ul>
              <li>{w('demo.detailsReplay')}</li>
              <li>{w('demo.detailsHold')}</li>
              <li>{w('demo.detailsLimit')}</li>
              <li>{w('demo.detailsNot')}</li>
            </ul>
          ) : (
            <ul>
              <li>{t('agent.detailsResults')}</li>
              <li>{t('passport.howNet')}</li>
            </ul>
          )}
        </HubInfo>
      </div>
      <div className={p.top}>
        <div className={p.figure}>
          <span className={`${p.big} ${toneOf(result.returnBps)}`}>{returnOf(result.returnBps, f)}</span>
          <span className={p.figureLine}>{demo ? w('profile.onBudget', { pnl: pnlOf(micro(demo.netUsd), f), budget: dollarsOf(demo.budgetUsd, f) }) : w('profile.afterFees', { pnl: pnlOf(micro(result.netUsd), f) })}</span>
        </div>
        {demo && demo.holdBps !== null ? (
          <ul className={p.legend}>
            <li>
              <i className={p.keyAgent} data-tone={demo.netUsd >= 0 ? 'up' : 'down'} aria-hidden="true" />
              {w('demo.history.agent')}
              <b className={toneOf(demo.returnBps)}>{returnOf(demo.returnBps, f)}</b>
            </li>
            <li>
              <i className={p.keyHold} aria-hidden="true" />
              {w('demo.history.hold')}
              <b>{returnOf(demo.holdBps, f)}</b>
            </li>
          </ul>
        ) : null}
      </div>
      <div className={p.chart}>
        <Curve points={result.curve} label={period} high={pnlOf(micro(Math.max(0, ...vs, ...hs)), f)} low={pnlOf(micro(Math.min(0, ...vs, ...hs)), f)} hold={demo ? demo.hold : []} />
        {first !== undefined && last !== undefined ? (
          <p className={p.axis} aria-hidden="true">
            <span>{dayOf(first, f)}</span>
            <span>{dayOf(last, f)}</span>
          </p>
        ) : null}
      </div>
      <dl className={p.pairs}>
        {pairs.map((x) => (
          <div key={x.key}>
            <dt>{x.label}</dt>
            <dd className={`${x.tone ?? ''} ${x.words ? p.pairWords : ''}`}>{x.value}</dd>
            {x.sub ? <dd className={p.pairSub}>{x.sub}</dd> : null}
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Last trades: side, market, entry → exit, how long, the result after fees, its day — and why, folded. */
function Trades({ trades, agent, w, f }: { trades: readonly ProfileTrade[]; agent: ReturnType<typeof demoAgentOf>; w: Words; f: Format }) {
  return (
    <section className={`${s.card} ${p.block}`} aria-labelledby="agent-trades">
      <h2 className={p.h2} id="agent-trades">
        {w('profile.trades')}
      </h2>
      {trades.length === 0 ? (
        <p className={p.quiet}>{w('profile.tradesNone')}</p>
      ) : (
        <ul className={p.rows}>
          {trades.map((x) => {
            const why = whyOf(agent, x);
            const reasons = [why.entry, why.exit].filter((r): r is Why => r !== null);
            return (
              <li key={`${x.coin}-${x.closedAt}-${x.exit}`} className={p.row}>
                <div className={p.rowHead}>
                  <Side long={x.long} w={w} />
                  <strong className={p.coin}>{coinOf(x.coin)}</strong>
                  <time className={p.when} dateTime={new Date(x.closedAt).toISOString()}>
                    {w('feed.at', { time: hourOf(x.closedAt, f) })}
                  </time>
                </div>
                <dl className={p.cells}>
                  <div>
                    <dt>{w('profile.colEntry')}</dt>
                    <dd>{x.entry === null ? '—' : priceOf(x.entry, f)}</dd>
                  </div>
                  <div>
                    <dt>{w('profile.colExit')}</dt>
                    <dd>{priceOf(x.exit, f)}</dd>
                  </div>
                  <div>
                    <dt>{w('profile.colHeld')}</dt>
                    <dd>{heldOf(heldHoursOf(x), w)}</dd>
                  </div>
                  <div>
                    <dt>{w('profile.colPnl')}</dt>
                    <dd className={toneOf(x.pnlUsd)}>{pnlOf(micro(x.pnlUsd), f)}</dd>
                  </div>
                </dl>
                {reasons.length ? (
                  <details className={p.why}>
                    <summary>{w('profile.whyTitle')}</summary>
                    {reasons.map((r) => (
                      <p key={r.key}>{reasonOf(r, w, f)}</p>
                    ))}
                  </details>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** A live record's weeks, newest first: each statement's days and its net after every fee and funding. */
function Weeks({ weeks, w, f }: { weeks: readonly (readonly [number, number, number])[]; w: Words; f: Format }) {
  const DAY = 86_400_000;
  return (
    <section className={`${s.card} ${p.block}`} aria-labelledby="agent-weeks">
      <h2 className={p.h2} id="agent-weeks">
        {w('profile.weeks')}
      </h2>
      <ul className={p.weeks}>
        {[...weeks]
          .reverse()
          .slice(0, 8)
          .map(([from, to, net]) => (
            <li key={from}>
              <span>{w('demo.history.span', { from: dayOf(from, f), to: dayOf(to - DAY, f) })}</span>
              <b className={toneOf(net)}>{pnlOf(micro(net), f)}</b>
            </li>
          ))}
      </ul>
    </section>
  );
}

/** Its test on history, folded: the two spans' results in its summary, each span beside just holding inside. */
function History({ id, history, w, f }: { id: string; history: AgentHistory; w: Words; f: Format }) {
  const earlier = EARLIER_RULES.returnBps[id];
  const spans = [
    { key: 'chosen', title: w('demo.history.chosen'), span: history.chosen },
    { key: 'checked', title: w('demo.history.checked'), span: history.checked },
  ] as const;
  return (
    <details className={`${s.card} ${p.fold}`}>
      <summary>
        <span className={p.foldTitle}>{w('demo.history.title')}</span>
        <span className={p.foldMeta}>
          {spans.map(({ key, title, span }) => (
            <span key={key} className={p.mini}>
              {title} <b className={toneOf(span.returnBps)}>{returnOf(span.returnBps, f)}</b>
            </span>
          ))}
        </span>
      </summary>
      <div className={p.foldBody}>
        <p className={d.historyLine}>{w('demo.history.line')}</p>
        {earlier !== undefined ? <p className={d.historyLine}>{w('demo.history.earlier', { from: dayOf(EARLIER_RULES.from, f), day: dayOf(EARLIER_RULES.withdrawn, f), result: returnOf(earlier, f) })}</p> : null}
        <div className={`${d.history} ${p.historyOne}`}>
          {spans.map(({ key, title, span }) => (
            <div key={key} className={d.span}>
              <p className={d.spanHead}>
                <strong>{title}</strong>
                <span>{w('demo.history.span', { from: dayOf(span.from, f), to: dayOf(span.to, f) })}</span>
              </p>
              <dl className={d.spanFigures}>
                <div>
                  <dt>{w('demo.history.agent')}</dt>
                  <dd className={span.returnBps >= 0 ? s.up : s.down}>{returnOf(span.returnBps, f)}</dd>
                </div>
                <div>
                  <dt>{w('demo.history.hold')}</dt>
                  <dd>{returnOf(span.holdBps, f)}</dd>
                </div>
                <div>
                  <dt>{w('demo.history.fall')}</dt>
                  <dd>{f.percent(span.drawdownBps / 10_000, { maximumFractionDigits: 1 })}</dd>
                </div>
                <div>
                  <dt>{span.buys !== undefined ? w('demo.history.buys') : w('demo.history.trades')}</dt>
                  <dd>{f.number(span.buys ?? span.trades)}</dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
      </div>
    </details>
  );
}

/**
 * «Use this agent» by the way open now (`hireWayOf`): a run — «Run this agent», as it was; one's own AI asking before each
 * trade (`UseAgent`); Demo for an agent on paper; research only; closed — the run card's own words; withdrawn — why.
 */
function Use({ locale, way, view, standing, selfAt, replay, open, strategy, markets, now, w, t, f }: { locale: Locale; way: ReturnType<typeof hireWayOf>; view: Card; standing: Card['standing']; selfAt: number | null; replay: DemoReplay | null; open: boolean; strategy: string; markets: readonly string[]; now: number; w: Words; t: AgentWords; f: Format }) {
  const { listing } = view;
  const mode = modeOf(listing);
  if (way === 'run' || way === 'closed' || way === 'research') {
    return <RunAgent listing={{ id: listing.id, name: listing.name, markets: listing.markets, maxLeverage: listing.maxLeverage, lossUsd: listing.lossUsd, days: listing.days, mode }} strategy={strategy} open={open} watch={Boolean(replay)} />;
  }
  if (way === 'ask') {
    const c = messagesOf(locale).arena.hub.create;
    const words: UseWords = {
      title: t('run.noOrders'),
      line: w('profile.useLine'),
      loss: c.loss,
      leverage: c.leverage,
      runs: c.runs,
      days: c.days,
      markets: c.markets,
      marketList: markets.join(' · '),
      start: c.start,
      next: c.next,
      nextLine: c.nextLine,
      copy: c.copy,
      copied: c.copied,
      step1: c.askStep1,
      step2: c.askStep2,
      safe: c.safeAsk,
      edit: w('profile.useEdit'),
    };
    // RXN's own agents hand the AI their English words; a creator's, their own.
    return <UseAgent locale={locale} words={words} agent={{ id: listing.id, name: listing.name, strategy: listing.strategy, markets: listing.markets, lossUsd: listing.lossUsd, maxLeverage: listing.maxLeverage, days: listing.days }} sentence={SETUP_SENTENCE} />;
  }
  if (way === 'demo') {
    return (
      <section id="run" className={`${s.card} ${p.use}`} aria-labelledby="agent-use">
        <h2 className={p.useTitle} id="agent-use">
          {t('run.noOrders')}
        </h2>
        <p className={p.useLine}>{w('profile.usePractice')}</p>
        <a className={s.go} href={localePath(locale, `${TERMINAL}?practice=1`)}>
          {t('run.openPractice')}
        </a>
        <Facts listing={listing} markets={markets} t={t} f={f} />
      </section>
    );
  }
  const self = selfAt !== null;
  return (
    <section id="run" className={`${s.card} ${p.use}`} aria-labelledby="agent-use">
      <div className={p.useHead}>
        <h2 className={p.useTitle} id="agent-use">
          {t('run.noOrders')}
        </h2>
        <span className={s.who}>{t('card.withdrawn')}</span>
      </div>
      <p className={p.useLine}>{self && replay && withdrewItself(replay) ? statusOf(replay, now, w, f) : self ? w('demo.selfWithdrawn', { day: dayOf(selfAt, f) }) : standing === 'removed' || listing.withdrawnAt === undefined ? t('run.removed') : t('run.withdrawn', { day: dayOf(listing.withdrawnAt, f) })}</p>
      <Facts listing={listing} markets={markets} t={t} f={f} />
    </section>
  );
}

/** Its limits as facts: markets, leverage, the budget it is replayed on — the most it may lose. */
function Facts({ listing, markets, t, f }: { listing: Card['listing']; markets: readonly string[]; t: AgentWords; f: Format }) {
  return (
    <dl className={p.facts}>
      <div>
        <dt>{t('agent.markets')}</dt>
        <dd>{markets.join(' · ')}</dd>
      </div>
      <div>
        <dt>{t('agent.leverage')}</dt>
        <dd>{t('agent.leverageUpTo', { lev: listing.maxLeverage })}</dd>
      </div>
      <div>
        <dt>{t('agent.budget')}</dt>
        <dd>{dollarsOf(listing.lossUsd, f)}</dd>
      </div>
    </dl>
  );
}

