import type { DemoAgent, DemoOrder, DemoReplay } from '@/engine/demo-league';
import type { DemoLeague } from '@/lib/agents/demo';
import type { VersusWait } from '@/engine/versus';
import { demoFeed, thin, DEMO_LEAGUE } from '@/engine/demo-league';
import { PRO } from '@/engine/agent-pro';
import { connectOpen } from '@/lib/agents/connect';
import { demoAgentOf, EARLIER_RULES } from '@/lib/agents/demo-agents';
import type { AgentHistory } from '@/lib/agents/demo-history';
import { createOpenOf, exampleOf } from '@/lib/agents/hub';
import { MCP_HOSTED } from '@/lib/network';
import { dayOf, dollarsOf, pnlOf, returnOf } from '@/lib/agents/format';
import { AGENTS_PATH } from '@/lib/places';
import { localePath, type Locale } from '@/i18n/config';
import type { Format } from '@/i18n/format';
import { getFormat, getT } from '@/i18n/server';
import { Curve } from './Curve';
import { ExampleCard } from './ExampleCard';
import s from './agents.module.css';
import a from './arena.module.css';
import d from './demo.module.css';
import h from './hub.module.css';

type Words = ReturnType<typeof getT<'arena'>>;

const micro = (usd: number) => Math.round(usd * 1_000_000);
/** A card's sparkline: the whole replay, from the league's start to its last hour, in `DEMO_LEAGUE.spark` points. */
export const sparkOf = (replay: DemoReplay) => thin(replay.curve, DEMO_LEAGUE.spark);
/** An agent's page: the same span, in `DEMO_LEAGUE.curve` points. */
export const curveOf = (replay: DemoReplay) => thin(replay.curve, DEMO_LEAGUE.curve);
/** Just holding the same coins, thinned the same way: the dashed line beside the agent's own. */
const holdOf = (replay: DemoReplay, n: number) => thin(replay.holdCurve, n);
/** A share of the budget as the page says it: «1%», «0.5%», «15%». */
const shareOf = (share: number, f: Format) => f.percent(share, { maximumFractionDigits: 1 });
/** A trade's risk in dollars: whole dollars when it is whole («$1»), else in cents («$0.25») — never rounded to «$0». */
export const riskUsdOf = (usd: number, f: Format) => (Number.isInteger(Math.round(usd * 100) / 100) ? dollarsOf(usd, f) : f.usd(usd, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
/** A fall, said as a share of the budget: «1.5%». */
const fallOf = (bps: number, f: Format) => f.percent(bps / 10_000, { maximumFractionDigits: 1 });
/** Before its first candle closed: a record that has not started (the league's start). */
export const notStarted = (replay: DemoReplay) => replay.through <= replay.from;
/** The hour a board goes to, as the feed says its times: «Nov 11, 14:00» (UTC). */
const hourOf = (at: number, f: Format) => f.date(at, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });
const usd = (n: number, f: Format) => f.usd(n, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** «12 minutes ago», «3 hours ago», «2 days ago» — in the page's language. */
export function agoOf(at: number, now: number, f: Format): string {
  const minutes = Math.max(0, Math.round((now - at) / 60_000));
  if (minutes < 60) return f.relative(-minutes, 'minute');
  const hours = Math.round(minutes / 60);
  // Past a day, in days: «yesterday», «3 days ago» — never «35 hours ago».
  if (hours < 24) return f.relative(-hours, 'hour');
  return f.relative(-Math.round(hours / 24), 'day');
}

/** «Last traded 12 minutes ago», or that it has not traded yet. */
export const lastOf = (replay: DemoReplay, now: number, t: Words, f: Format): string => (replay.lastOrderAt === null ? t('demo.lastNone') : t('demo.last', { ago: agoOf(replay.lastOrderAt, now, f) }));

/** Where it stands now, in one line: not started, withdrew itself, stopped for good — or when it last traded. */
export function statusOf(replay: DemoReplay, now: number, t: Words, f: Format): string {
  if (notStarted(replay)) return t('demo.starts', { day: dayOf(replay.from, f) });
  const day = dayOf(replay.endedAt ?? replay.through, f);
  if (replay.ended === 'CEILING') return t('demo.ceiling', { pct: shareOf(demoAgentOf(replay.agent)?.ceilingShare ?? 0, f), day });
  if (replay.ended === 'LOSS_LIMIT') return t('demo.limit', { day });
  if (replay.ended === 'STOP_LINE') return t('demo.stopped', { day });
  return lastOf(replay, now, t, f);
}

/**
 * Why one of RXN's agents has no order yet, in one line: its rule, then each of its markets' trend — Versus's own words
 * (`versus.idle`), from the same reading of the candles its replay traded by (`versusWaitOf`).
 */
export function waitLineOf(wait: VersusWait, locale: Locale): string {
  const v = getT(locale, 'versus');
  const rule = wait.kind === 'trend' ? v('idle.trend', { side: wait.side ?? 'range' }) : v(`idle.${wait.kind}`);
  return [rule, wait.markets.map((m) => v('idle.market', { coin: m.coin, regime: m.regime ?? 'none' })).join(' · ')].filter(Boolean).join(' ');
}

const listOf = (items: readonly string[], locale: Locale) => {
  try {
    return new Intl.ListFormat(locale === 'zh' ? 'zh-CN' : locale, { style: 'long', type: 'conjunction' }).format(items);
  } catch {
    return items.join(', ');
  }
};

/** An agent's rules in plain lines, from the very numbers the league runs it on (`lib/agents/demo-agents.ts`). */
export function rulesOf(agent: DemoAgent, locale: Locale): readonly string[] {
  const t = getT(locale, 'arena');
  const f = getFormat(locale);
  const b = agent.bot;
  const pct = (share: number) => shareOf(share, f);
  const markets = listOf(agent.markets.map((m) => m.coin), locale);
  const ceiling = agent.ceilingShare ? [t('demo.rule.ceiling', { pct: pct(agent.ceilingShare) })] : [];
  if (b.kind === 'dca' || b.kind === 'proDca') {
    const coin = agent.markets[0]!.coin;
    return [
      t('demo.rule.dcaBuy', { usd: dollarsOf(b.amountUsd, f), coin }),
      t('demo.rule.dcaBudget', { n: b.buys, usd: dollarsOf(Math.min(b.amountUsd * b.buys, agent.budgetUsd), f) }),
      t('demo.rule.dcaStop', { pct: pct(b.stopShare) }),
      ...ceiling,
    ];
  }
  if (b.kind === 'grid') {
    return [t('demo.rule.gridWhen', { markets }), t('demo.rule.gridHow', { n: b.grid.slots }), t('demo.rule.gridRisk', { pct: pct(b.riskShare * PRO.gridRiskTrades) }), t('demo.rule.gridTrend'), ...ceiling];
  }
  // A trade's risk: a professional's is its own; the old league split one share over its markets.
  const risk = b.kind === 'proTrend' ? b.riskShare : b.riskShare / agent.markets.length;
  return [
    t('demo.rule.look', { frame: b.frame === '4h' ? 'h4' : 'h1', markets }),
    b.mode === 'cross' ? t('demo.rule.cross') : t('demo.rule.breakout'),
    ...(b.kind === 'proTrend' ? [t('demo.rule.regime')] : []),
    // In cents when it is under a whole dollar's step: 0.5 % of $50 is $0.25, never «$0».
    t('demo.rule.risk', { usd: riskUsdOf(agent.budgetUsd * risk, f), pct: pct(risk), lev: b.leverage }),
    t('demo.rule.trail'),
    ...ceiling,
  ];
}

/** One order of the replay: when, what, its size, and — for a close — its result after both fees. */
function Order({ order, name, href, t, f }: { order: DemoOrder; name?: string; href?: string; t: Words; f: Format }) {
  const side = order.long ? 'long' : 'short';
  const coin = order.coin.replace(/^xyz:/, '');
  const tone = order.pnlUsd === null ? '' : order.pnlUsd >= 0 ? s.up : s.down;
  return (
    <li className={a.event}>
      <time className={a.when} dateTime={new Date(order.at).toISOString()}>
        {t('feed.at', { time: f.date(order.at, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' }) })}
      </time>
      <span className={a.what}>
        {name && href ? (
          <>
            <a href={href} className={a.feedName}>
              {name}
            </a>{' '}
          </>
        ) : null}
        {/* A stop that closed in profit (a stop moved past the entry) is not a loss: red is kept for the stops that cost. */}
        <span className={order.action === 'stop' && order.pnlUsd !== null && order.pnlUsd >= 0 ? undefined : a[`act_${order.action}`]}>{t(`feed.${order.action}`, { side, coin })}</span>
      </span>
      <span className={a.how}>
        {t('feed.size', { usd: usd(order.notionalUsd, f) })}
        {order.pnlUsd !== null ? (
          <>
            {' · '}
            <span className={tone}>{t('feed.pnl', { pnl: pnlOf(micro(order.pnlUsd), f) })}</span>
          </>
        ) : null}
      </span>
    </li>
  );
}

/**
 * The replay's own figures: the result on the budget, net — and beside it just holding the same coins, its deepest fall,
 * its trades won and lost. Before its start, only the day it starts.
 */
function Figures({ replay, t, f }: { replay: DemoReplay; t: Words; f: Format }) {
  if (notStarted(replay)) return <p className={d.starts}>{t('demo.starts', { day: dayOf(replay.from, f) })}</p>;
  const tone = replay.netUsd >= 0 ? s.up : s.down;
  return (
    <div className={d.figures}>
      <div className={d.result}>
        <span className={`${s.big} ${tone}`}>{returnOf(replay.returnBps, f)}</span>
        <span className={s.bigLabel}>
          {pnlOf(micro(replay.netUsd), f)} · {t('demo.result', { day: dayOf(replay.from, f) })}
        </span>
      </div>
      <ul className={d.facts}>
        {replay.hold ? <li className={d.versus}>{t('demo.hold', { pct: returnOf(replay.hold.returnBps, f) })}</li> : null}
        <li>{t('demo.drawdown', { pct: fallOf(replay.drawdownBps, f) })}</li>
        {/* A DCA closes nothing until it ends: no «0 trades». */}
        {replay.trades > 0 ? (
          <li>
            {t('demo.trades', { n: replay.trades })}
            {replay.wins + replay.losses ? ` · ${t('demo.split', { wins: replay.wins, losses: replay.losses })}` : ''}
          </li>
        ) : null}
      </ul>
    </div>
  );
}

/**
 * rxn.gg/agents/arena's Demo league: every agent of RXN's whose replay has traded, with its curve, result,
 * deepest fall and when it last traded — each a card that opens its page. Said as a replay over the board and on every
 * card's line, never as fills. One that has not placed an order yet stands under them in one line with what its
 * rule waits for (`waitLineOf`) — a quiet board is the market, not a broken league — and one line offers to make one's
 * own; the latest orders, losses too, and how it counts wait one tap away. With no agent to show at all, one example card
 * stands in their place (`ExampleCard`), never a row of «No trade yet».
 */
export function DemoBoard({ locale, league, names, now = Date.now() }: { locale: Locale; league: DemoLeague | null; names: Readonly<Record<string, string>>; now?: number }) {
  const t = getT(locale, 'arena');
  const f = getFormat(locale);
  const page = (id: string) => localePath(locale, `${AGENTS_PATH}/${id}`);
  const traded = league ? league.replays.filter((r) => r.orders > 0) : [];
  // RXN's agents with no order yet, each with what its rule waits for: said in one line, never hidden.
  const waiting = league ? league.replays.filter((r) => r.orders === 0 && !notStarted(r) && league.waits?.[r.agent]) : [];
  const way = exampleOf(createOpenOf({ ask: MCP_HOSTED, own: connectOpen() }));
  const orders = league ? demoFeed(league.replays, 10) : [];
  return (
    <section id="demo" className={`${s.card} ${a.board}`} aria-labelledby="arena-demo">
      <div className={a.boardHead}>
        <h2 className={s.h2} id="arena-demo">
          {t('demo.title')}
        </h2>
        <span className={`${s.proof} ${s.proofStated}`}>{t('demo.badge')}</span>
      </div>
      <p className={a.boardLine}>{t('demo.line')}</p>
      {!league ? (
        <p className={a.notice}>{t('demo.unavailable')}</p>
      ) : (
        <>
          {traded.length || waiting.length ? (
            <ol className={d.board}>
              {traded.map((r) => (
                <li key={r.agent} className={d.row}>
                  <div className={d.rowName}>
                    <a href={page(r.agent)} className={d.rowLink}>
                      {names[r.agent] ?? r.agent}
                    </a>
                    <span className={d.rowSub}>{t('demo.budget', { usd: dollarsOf(r.budgetUsd, f) })}</span>
                  </div>
                  <Curve points={sparkOf(r)} label={t('demo.curve', { day: dayOf(r.from, f) })} small hold={holdOf(r, DEMO_LEAGUE.spark)} />
                  <Figures replay={r} t={t} f={f} />
                  {notStarted(r) ? null : <p className={d.last}>{statusOf(r, now, t, f)}</p>}
                </li>
              ))}
              {waiting.map((r) => (
                <li key={r.agent} className={`${d.row} ${d.rowWait}`} data-agent={r.agent}>
                  <div className={d.rowName}>
                    <a href={page(r.agent)} className={d.rowLink}>
                      {names[r.agent] ?? r.agent}
                    </a>
                    <span className={d.rowSub}>{t('demo.budget', { usd: dollarsOf(r.budgetUsd, f) })}</span>
                  </div>
                  <span className={d.waitTag}>{t('demo.waiting')}</span>
                  <p className={d.waitWhy}>{waitLineOf(league.waits![r.agent]!, locale)}</p>
                </li>
              ))}
            </ol>
          ) : null}
          {traded.length || waiting.length ? (
            <div className={d.yours}>
              <p>{t('demo.yours')}</p>
              <a className={s.ghost} href={localePath(locale, way.path)} data-agent-action={way.action}>
                {way.action === 'create' ? t('hub.create.title') : t('hub.connect')}
              </a>
            </div>
          ) : (
            <div className={d.example}>
              <ul className={h.cards}>
                <ExampleCard locale={locale} href={localePath(locale, way.path)} action={way.action} />
              </ul>
            </div>
          )}
          {/* An agent with no replay because a candle its record needs is no longer to be had — said, never left out silently. */}
          {(league.gone ?? []).map((id) => (
            <p key={id} className={a.notice}>
              {t('demo.goneOf', { name: names[id] ?? id })}
            </p>
          ))}
          {/* Every order of the replay, losses too — one tap away, so the board reads at a glance. */}
          {orders.length ? (
            <details className={`${s.more} ${a.rules}`}>
              <summary>{t('demo.orders')}</summary>
              <p className={a.boardLine}>{t('demo.ordersLine')}</p>
              <ol className={a.feed}>
                {orders.map((o, i) => (
                  <Order key={i} order={o} name={names[o.agent] ?? o.agent} href={page(o.agent)} t={t} f={f} />
                ))}
              </ol>
            </details>
          ) : null}
          <details className={`${s.more} ${a.rules}`}>
            <summary>{t('demo.details')}</summary>
            <ul className={s.moreList}>
              <li>{t('demo.since', { day: dayOf(league.from, f), through: hourOf(league.at, f) })}</li>
              <li>{t('demo.detailsReplay')}</li>
              <li>{t('demo.detailsHold')}</li>
              <li>{t('demo.detailsRank')}</li>
              <li>{t('demo.detailsLimit')}</li>
              <li>{t('demo.detailsRules', { day: dayOf(DEMO_LEAGUE.before, f), start: dayOf(DEMO_LEAGUE.start, f) })}</li>
              <li>{t('demo.detailsNot')}</li>
            </ul>
          </details>
        </>
      )}
    </section>
  );
}

/**
 * An agent page's Demo league when the agent has no replay because a candle its record needs is no longer to be had
 * (`goneOf`): the section, and the plain reason — in place of a curve that cannot be drawn.
 */
export function DemoGone({ locale }: { locale: Locale }) {
  const t = getT(locale, 'arena');
  return (
    <section id="demo" className={`${s.card} ${d.section}`} aria-labelledby="agent-demo">
      <div className={s.cardHead}>
        <h2 className={s.h2} id="agent-demo">
          {t('demo.title')}
        </h2>
        <span className={`${s.proof} ${s.proofStated}`}>{t('demo.badge')}</span>
      </div>
      <p className={a.notice}>{t('demo.gone')}</p>
    </section>
  );
}

/**
 * A card's Demo line on rxn.gg/agents: its sparkline beside just holding, its result, holding's and its deepest fall, its
 * trades and where it stands. Before its start, the day it starts.
 */
export function DemoCardFoot({ locale, replay, now }: { locale: Locale; replay: DemoReplay; now: number }) {
  const t = getT(locale, 'arena');
  const f = getFormat(locale);
  if (notStarted(replay)) return <p className={`${s.freshFoot} ${d.starts}`}>{t('demo.starts', { day: dayOf(replay.from, f) })}</p>;
  const tone = replay.netUsd >= 0 ? s.up : s.down;
  return (
    <div className={d.cardFoot}>
      <Curve points={sparkOf(replay)} label={t('demo.curve', { day: dayOf(replay.from, f) })} small hold={holdOf(replay, DEMO_LEAGUE.spark)} />
      <div className={s.cardFoot}>
        <div>
          <span className={`${s.big} ${tone}`}>{returnOf(replay.returnBps, f)}</span>
          <span className={s.bigLabel}>{t('demo.cardLabel', { day: dayOf(replay.from, f) })}</span>
        </div>
        <div className={s.meta}>
          {replay.trades > 0 ? (
            <>
              {t('demo.trades', { n: replay.trades })}
              <br />
            </>
          ) : null}
          {statusOf(replay, now, t, f)}
        </div>
      </div>
      <p className={d.cardVs}>
        {[replay.hold ? t('demo.hold', { pct: returnOf(replay.hold.returnBps, f) }) : null, t('demo.drawdown', { pct: fallOf(replay.drawdownBps, f) })].filter(Boolean).join(' · ')}
      </p>
    </div>
  );
}

/**
 * An agent's Demo on its page: its curve, its result, its deepest fall, what it holds, its latest orders —
 * losses too — and how the replay is counted behind «Details».
 */
export function DemoSection({ locale, replay, now }: { locale: Locale; replay: DemoReplay; now: number }) {
  const t = getT(locale, 'arena');
  const f = getFormat(locale);
  const vs = replay.curve.map((p) => p[1]);
  const hs = replay.holdCurve.map((p) => p[1]);
  const day = dayOf(replay.from, f);
  return (
    <section id="demo" className={`${s.card} ${d.section}`} aria-labelledby="agent-demo">
      <div className={s.cardHead}>
        <h2 className={s.h2} id="agent-demo">
          {t('demo.title')}
        </h2>
        <span className={`${s.proof} ${s.proofStated}`}>{t('demo.badge')}</span>
      </div>
      <div className={d.split}>
        <div>
          <Curve points={curveOf(replay)} label={t('demo.curve', { day })} high={pnlOf(micro(Math.max(0, ...vs, ...hs)), f)} low={pnlOf(micro(Math.min(0, ...vs, ...hs)), f)} hold={holdOf(replay, DEMO_LEAGUE.curve)} />
          {replay.holdCurve.length > 1 ? <p className={d.legend}>{t('demo.curveHold')}</p> : null}
          {notStarted(replay) ? null : <p className={d.last}>{statusOf(replay, now, t, f)}</p>}
        </div>
        <div>
          <Figures replay={replay} t={t} f={f} />
          {replay.open.length ? (
            <ul className={d.holds}>
              {replay.open.map((o) => (
                <li key={o.coin}>{t('demo.holds', { side: o.long ? 'long' : 'short', coin: o.coin, pnl: pnlOf(micro(o.pnlUsd), f) })}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
      {replay.recent.length ? (
        <>
          <h3 className={d.ordersHead}>{t('demo.orders')}</h3>
          <ol className={a.feed}>
            {replay.recent.slice(0, 8).map((o, i) => (
              <Order key={i} order={o} t={t} f={f} />
            ))}
          </ol>
        </>
      ) : null}
      <details className={s.more}>
        <summary>{t('demo.details')}</summary>
        <ul className={s.moreList}>
          <li>{t('demo.since', { day, through: hourOf(replay.through, f) })}</li>
          <li>{t('demo.detailsReplay')}</li>
          <li>{t('demo.detailsHold')}</li>
          <li>{t('demo.detailsLimit')}</li>
          <li>{t('demo.detailsRules', { day: dayOf(DEMO_LEAGUE.before, f), start: dayOf(DEMO_LEAGUE.start, f) })}</li>
          <li>{t('demo.detailsNot')}</li>
        </ul>
      </details>
    </section>
  );
}

/**
 * An agent's test on history: its rules on the span they were chosen on — before the old league began — and on
 * the weeks after, which the choice never saw; each beside just holding, with its deepest fall and its trades (a DCA's
 * buys: it closes nothing until its stop). Said as a test on history, never as its record: that starts on the league's
 * day (`DemoSection`). One that had earlier rules says, in one line, when they were withdrawn and the result they left.
 */
export function DemoHistory({ locale, id, history }: { locale: Locale; id: string; history: AgentHistory }) {
  const t = getT(locale, 'arena');
  const f = getFormat(locale);
  const earlier = EARLIER_RULES.returnBps[id];
  const spans = [
    { key: 'chosen', title: t('demo.history.chosen'), span: history.chosen },
    { key: 'checked', title: t('demo.history.checked'), span: history.checked },
  ] as const;
  return (
    <section className={`${s.card} ${d.section}`} aria-labelledby="agent-history">
      <div className={s.cardHead}>
        <h2 className={s.h2} id="agent-history">
          {t('demo.history.title')}
        </h2>
        <span className={`${s.proof} ${s.proofStated}`}>{t('demo.history.badge')}</span>
      </div>
      <p className={d.historyLine}>{t('demo.history.line')}</p>
      {earlier !== undefined ? <p className={d.historyLine}>{t('demo.history.earlier', { from: dayOf(EARLIER_RULES.from, f), day: dayOf(EARLIER_RULES.withdrawn, f), result: returnOf(earlier, f) })}</p> : null}
      <div className={d.history}>
        {spans.map(({ key, title, span }) => (
          <div key={key} className={d.span}>
            <p className={d.spanHead}>
              <strong>{title}</strong>
              <span>{t('demo.history.span', { from: dayOf(span.from, f), to: dayOf(span.to, f) })}</span>
            </p>
            <dl className={d.spanFigures}>
              <div>
                <dt>{t('demo.history.agent')}</dt>
                <dd className={span.returnBps >= 0 ? s.up : s.down}>{returnOf(span.returnBps, f)}</dd>
              </div>
              <div>
                <dt>{t('demo.history.hold')}</dt>
                <dd>{returnOf(span.holdBps, f)}</dd>
              </div>
              <div>
                <dt>{t('demo.history.fall')}</dt>
                <dd>{fallOf(span.drawdownBps, f)}</dd>
              </div>
              <div>
                <dt>{span.buys !== undefined ? t('demo.history.buys') : t('demo.history.trades')}</dt>
                <dd>{f.number(span.buys ?? span.trades)}</dd>
              </div>
            </dl>
          </div>
        ))}
      </div>
    </section>
  );
}
