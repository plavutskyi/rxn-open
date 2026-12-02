import type { ReactNode } from 'react';
import type { ArenaRow, FeedEvent } from '@/engine/arena';
import { ARENA, DAY_MS, tableSummary } from '@/engine/arena';
import { arenaPageOf, runnableOf, type ArenaData, type ArenaPage } from '@/lib/agents/arena-page';
import { creatorOf, dayOf, pnlOf, returnOf, usdOf } from '@/lib/agents/format';
import type { DemoLeague } from '@/lib/agents/demo';
import { AGENTS } from '@/lib/docs';
import { AGENTS_PATH } from '@/lib/places';
import { FOLLOW, VERSUS_ON } from '@/lib/network';
import { SEASON } from '@/lib/points/view';
import { localePath, type Locale } from '@/i18n/config';
import type { Format } from '@/i18n/format';
import { getFormat, getT } from '@/i18n/server';
import spaceDesk from '@/public/landing/space-desk.jpg';
import spacePhone from '@/public/landing/space-phone.jpg';
import { Art } from '../landing/Art';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { DemoBoard } from './Demo';
import s from './agents.module.css';
import a from './arena.module.css';

export type { ArenaData };

type Words = ReturnType<typeof getT<'arena'>>;

const timeOf = (ms: number, f: Format) => f.date(ms, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });
/** Fees past ten times the result before them are said as «>999%»: a result near zero makes any share huge. */
const FEE_SHARE_SAID = 99_900;
/** Lines of the feed shown at once; the rest one tap away. */
const FEED_SHOWN = 10;
const pct = (bps: number, f: Format) => f.percent(bps / 10_000, { maximumFractionDigits: Math.abs(bps) >= 10_000 ? 0 : 1 });

/**
 * Where a row's agent stands: its name, its maker, whether a run of it can start now — on the market, trading, and RXN's
 * agent package published (no «Run» that leads to «not public yet»).
 */
function who(agents: ArenaData['agents'], id: string) {
  const known = agents[id];
  const removed = !known || known.standing === 'removed';
  return { known, removed, runnable: runnableOf(agents, id) && AGENTS.package !== null };
}

function Row({ locale, row, agents, idle, t, f }: { locale: Locale; row: ArenaRow; agents: ArenaData['agents']; idle: ArenaPage['idle']; t: Words; f: Format }) {
  const { known, removed, runnable } = who(agents, row.agent);
  const page = localePath(locale, `${AGENTS_PATH}/${row.agent}`);
  const counted = row.daysAtWork > 0;
  const tone = row.returnBps === null ? '' : row.returnBps >= 0 ? s.up : s.down;
  const notes: string[] = [];
  if (row.why === 'orders') notes.push(row.fills ? t('row.freshLine', { n: row.orders, min: ARENA.minOrders }) : t(idle));
  if (row.why === 'runners') notes.push(t('row.runnersLine', { n: row.runners, min: ARENA.minRunners }));
  if (row.why === 'budget') notes.push(t('row.budgetLine', { usd: usdOf(row.budgetMicro, f), min: f.usd(ARENA.minBudgetUsd, { maximumFractionDigits: 0 }) }));
  if (row.why === 'exposure') notes.push(t('row.overLine', { x: f.number(row.exposure ?? 0, { maximumFractionDigits: 1 }), max: ARENA.maxExposure }));
  if (row.openMicro !== 0) notes.push(t('row.openLine', { usd: pnlOf(row.openMicro, f) }));
  if (row.unvalued) notes.push(t('row.unvaluedLine', { n: row.unvalued }));
  if (row.proof === 'partial' && row.unread) notes.push(t('row.partialLine', { unread: row.unread, accounts: row.accounts }));
  if (row.left) notes.push(t('row.leftLine', { n: row.left }));
  return (
    <tr className={row.standing === 'ranked' ? '' : a.unranked}>
      <td className={a.place} data-label={t('col.place')}>
        {row.place ?? t('row.none')}
      </td>
      <th scope="row" className={a.agent}>
        <a href={page} className={a.name}>
          {removed ? t('row.removedName') : known.listing.name}
        </a>
        <span className={a.by}>{removed ? `rxn.gg/agents/${row.agent}` : t('row.by', { who: creatorOf(known.listing.creator) })}</span>
        <span className={a.chips}>
          {row.standing === 'new' ? <span className={`${a.chip} ${a.chipNew}`}>{t('row.fresh')}</span> : null}
          {row.standing === 'over' ? <span className={a.chip}>{t('row.over')}</span> : null}
          {row.proof === 'partial' ? <span className={`${a.chip} ${a.chipPartial}`}>{t('row.partial')}</span> : null}
          {known?.standing === 'withdrawn' ? <span className={a.chip}>{t('row.withdrawn')}</span> : null}
          {removed ? <span className={a.chip}>{t('row.removed')}</span> : null}
        </span>
        {notes.length ? <span className={a.note}>{notes.join(' · ')}</span> : null}
      </th>
      <td className={`${a.figure} ${a.result}`} data-label={t('col.result')}>
        <span className={tone}>{row.returnBps === null ? t('row.none') : returnOf(row.returnBps, f)}</span>
        {counted ? <span className={a.sub}>{pnlOf(row.netMicro, f)}</span> : null}
      </td>
      <td className={a.figure} data-label={t('col.drawdown')}>
        {row.drawdownBps === null ? t('row.none') : pct(row.drawdownBps, f)}
        {counted ? <span className={a.sub}>{usdOf(row.drawdownMicro, f)}</span> : null}
      </td>
      <td className={a.figure} data-label={t('col.perDay')}>
        {row.fillsPerDay === null ? t('row.none') : f.number(row.fillsPerDay, { maximumFractionDigits: 1 })}
      </td>
      <td className={a.figure} data-label={t('col.fees')}>
        {row.feeShareBps === null || !counted ? t('row.none') : row.feeShareBps > FEE_SHARE_SAID ? `>${pct(FEE_SHARE_SAID, f)}` : pct(row.feeShareBps, f)}
        {counted ? <span className={a.sub}>{usdOf(row.feesMicro, f)}</span> : null}
      </td>
      <td className={`${a.figure} ${a.sortino}`} data-label={t('col.sortino')}>
        {row.sortino === null ? t('row.none') : f.number(row.sortino, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      </td>
      <td className={a.action}>
        {runnable ? (
          <>
            <a className={`${s.ghost} ${a.run}`} href={`${page}#run`}>
              {t('row.run')}
            </a>
            {/* «Follow»: to the agent's page, where its leaders are — only with `RXN_FOLLOW`. */}
            {FOLLOW ? (
              <a className={`${s.ghost} ${a.run}`} href={`${page}#follow`} data-testid="arena-follow">
                {getT(locale, 'follow')('button')}
              </a>
            ) : null}
          </>
        ) : (
          <a className={`${s.ghost} ${a.run}`} href={page}>
            {t('row.open')}
          </a>
        )}
      </td>
    </tr>
  );
}

function Table({ locale, rows, agents, idle, label, t, f }: { locale: Locale; rows: readonly ArenaRow[]; agents: ArenaData['agents']; idle: ArenaPage['idle']; label: string; t: Words; f: Format }) {
  return (
    <div className={a.tableWrap}>
      <table className={a.table} aria-label={label}>
        <thead>
          <tr>
            <th scope="col" className={a.place}>
              {t('col.place')}
            </th>
            <th scope="col" className={a.agent}>
              {t('col.agent')}
            </th>
            <th scope="col">
              {t('col.result')}
              <span className={a.sub}>{t('col.resultNote')}</span>
            </th>
            <th scope="col">{t('col.drawdown')}</th>
            <th scope="col">{t('col.perDay')}</th>
            <th scope="col">
              {t('col.fees')}
              <span className={a.sub}>{t('col.feesNote')}</span>
            </th>
            <th scope="col">{t('col.sortino')}</th>
            <th scope="col" className={a.action}>
              <span className={a.hidden}>{t('col.run')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <Row key={row.agent} locale={locale} row={row} agents={agents} idle={idle} t={t} f={f} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Feed({ locale, feed, agents, empty, t, f }: { locale: Locale; feed: readonly FeedEvent[]; agents: ArenaData['agents']; empty: ArenaPage['feedEmpty']; t: Words; f: Format }) {
  if (!feed.length) return <p className={s.lead}>{t(empty)}</p>;
  const line = (e: FeedEvent, i: number) => {
    const { known, removed } = who(agents, e.agent);
    const side = e.long ? 'long' : 'short';
    const coin = e.coin.replace(/^xyz:/, '');
    const tone = e.pnlMicro === null ? '' : e.pnlMicro >= 0 ? s.up : s.down;
    return (
      <li key={i} className={a.event}>
        <time className={a.when} dateTime={new Date(e.at).toISOString()}>
          {t('feed.at', { time: timeOf(e.at, f) })}
        </time>
        <span className={a.what}>
          <a href={localePath(locale, `${AGENTS_PATH}/${e.agent}`)} className={a.feedName}>
            {removed ? t('row.removedName') : known.listing.name}
          </a>{' '}
          <span className={a[`act_${e.action}`]}>{t(`feed.${e.action}`, { side, coin })}</span>
        </span>
        <span className={a.how}>
          {e.runs > 1 ? `${t('feed.runs', { n: e.runs })} · ` : ''}
          {t('feed.size', { usd: usdOf(e.notionalMicro, f) })}
          {e.pnlMicro !== null ? (
            <>
              {' · '}
              <span className={tone}>{t('feed.pnl', { pnl: pnlOf(e.pnlMicro, f) })}</span>
            </>
          ) : null}
        </span>
      </li>
    );
  };
  const rest = feed.slice(FEED_SHOWN);
  return (
    <>
      <ol className={a.feed}>{feed.slice(0, FEED_SHOWN).map(line)}</ol>
      {rest.length ? (
        <details className={`${s.more} ${a.feedMore}`}>
          <summary>{t('feed.more', { n: rest.length })}</summary>
          <ol className={a.feed}>{rest.map((e, i) => line(e, FEED_SHOWN + i))}</ol>
        </details>
      ) : null}
    </>
  );
}

/**
 * rxn.gg/agents/arena — the season's public tables of agents: Live, from real fills on Hyperliquid,
 * and Practice, on paper — two tables, never one. Each row says what the agent's runs did after every fee and funding,
 * with its fall, its pace, its fees and Sortino beside it, and why it is not ranked when it is not; losses stay. Each
 * row runs its agent through the market's own flow (`/agents/<id>#run`) — no row is pushed above the others: backing a
 * leader is a task of its own. Under them, every order as it filled, and how the arena counts behind «Details».
 * Every word — `i18n/messages/en/arena.ts`.
 *
 * The Demo league (`demo`) — RXN's agents replayed on Hyperliquid's candles, said as a replay — stands in the
 * place of the paper table. Live stands only once it has a table of real fills (or says it could not be read): the page
 * is never a board of «nothing yet».
 */
export function Arena({ locale, view, demo = null, tabs = null }: { locale: Locale; view: ArenaData | null; demo?: DemoLeague | null; tabs?: ReactNode }) {
  const t = getT(locale, 'arena');
  const f = getFormat(locale);
  const snap = view?.snapshot ?? null;
  const live = snap?.board.live ?? [];
  const sum = tableSummary(live);
  // What the page says (`lib/agents/arena-page.ts`): the season only once RXN's is open, an untouched board
  // as one action, Demo's table only with something counted.
  const say = arenaPageOf(view);
  const season = say.head;
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>

      <SiteHeader here="agents" back={AGENTS_PATH} />

      <div className={`${s.hero} ${s.heroSmall}`}>
        <div className={s.sky} aria-hidden="true">
          <Art desk={spaceDesk} phone={spacePhone} alt="" sizes={['100vw', '100vw']} priority />
        </div>
        <div className={`${s.heroIn} ${a.hero}`}>
          <div>
            <p className={s.eyebrow}>
              <a href={localePath(locale, AGENTS_PATH)}>{t('eyebrow')}</a>
            </p>
            <h1 className={s.h1}>{t('title')}</h1>
            <p className={s.sub}>{t('sub')}</p>
          </div>
          {season ? (
            <div className={a.season}>
              <dl className={a.seasonFacts}>
                <div>
                  <dt>{t('season', { n: season.n })}</dt>
                  <dd>{t('seasonDays', { from: dayOf(season.from, f), to: dayOf(season.to - DAY_MS, f) })}</dd>
                </div>
                <div>
                  <dt>{t('day', { day: season.day, days: season.days })}</dt>
                  <dd>{t('dayLine')}</dd>
                </div>
                <div>
                  <dt>{t('ranked', { n: sum.ranked })}</dt>
                  <dd>{sum.ranked ? t('split', { up: sum.up, down: sum.down }) : t('noneYet', { min: ARENA.minOrders })}</dd>
                </div>
              </dl>
            </div>
          ) : null}
        </div>
      </div>

      <main className={s.main}>
        {/* Versus: the arena's second tab, only in a build that has it — without it, no tabs, as before. */}
        {VERSUS_ON ? tabs : null}
        <ArenaBoards locale={locale} view={view} demo={demo} />
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}

/**
 * The arena's boards, apart from the page around them: the Demo league above Live while Live has no table yet,
 * Live from real fills once it has a table — an untouched board is not drawn, never a board that says nobody ran an
 * agent — Live's own orders once something filled, and how the arena counts behind «Details». The arena's page draws
 * them under its heading; the agents page draws them under Top agents, without the Demo league's board
 * (`demoBoard`), whose agents stand there as cards.
 */
export function ArenaBoards({ locale, view, demo = null, demoBoard = true }: { locale: Locale; view: ArenaData | null; demo?: DemoLeague | null; demoBoard?: boolean }) {
  const t = getT(locale, 'arena');
  const f = getFormat(locale);
  const snap = view?.snapshot ?? null;
  const live = snap?.board.live ?? [];
  const say = arenaPageOf(view);
  const names: Record<string, string> = Object.fromEntries(Object.entries(view?.agents ?? {}).filter(([, k]) => k.standing !== 'removed').map(([id, k]) => [id, k.listing.name]));
  const board = demoBoard ? <DemoBoard locale={locale} league={demo} names={names} /> : null;
  const demoFirst = say.live !== 'table';
  return (
    <>
      {demoFirst ? board : null}
      {say.live === 'table' || say.live === 'unavailable' ? (
        <section className={`${s.card} ${a.board}`} aria-labelledby="arena-live">
          <div className={a.boardHead}>
            <h2 className={s.h2} id="arena-live">
              {t('live.title')}
            </h2>
            <span className={`${s.proof} ${s.proofRead}`}>{t('live.badge')}</span>
          </div>
          <p className={a.boardLine}>{t('live.line')}</p>
          {say.live === 'unavailable' ? <p className={a.notice}>{t('live.unavailable')}</p> : <Table locale={locale} rows={live} agents={view!.agents} idle={say.idle} label={t('live.title')} t={t} f={f} />}
        </section>
      ) : null}

      {/* Live's own orders: only once something filled — the Demo league above has its own. */}
      {snap?.board.feed.length ? (
        <section className={`${s.card} ${a.board}`} aria-labelledby="arena-feed">
        <div className={a.boardHead}>
          <h2 className={s.h2} id="arena-feed">
            {t('feed.title')}
          </h2>
        </div>
        {snap?.board.feed.length ? <p className={a.boardLine}>{t('feed.line')}</p> : null}
        <Feed locale={locale} feed={snap?.board.feed ?? []} agents={view?.agents ?? {}} empty={say.feedEmpty} t={t} f={f} />
      </section>
      ) : null}

      {/* Demo: the league's replay in the place of a paper table nobody's record could fill. */}
      {demoFirst ? null : board}

      <details className={`${s.more} ${a.rules}`}>
        <summary>{t('rules.title')}</summary>
        {/* When the board was read and from how many accounts: here, not over the table. */}
        {say.read ? (
          <p className={a.readLine}>
            {t('live.read', { time: `${timeOf(say.read.at, f)} UTC`, accounts: say.read.accounts })}
            {say.read.unread ? ` · ${t('live.waiting', { n: say.read.unread })}` : ''}
            {say.read.checked ? ` · ${t('live.checked', { day: dayOf(say.read.checked, f) })}` : ''}
          </p>
        ) : null}
        <ul className={s.moreList}>
          <li>{say.rule === 'rules.season' ? t('rules.season', { weeks: SEASON.weeks }) : t('rules.before')}</li>
          <li>{t('rules.result')}</li>
          <li>{t('rules.beside')}</li>
          <li>{t('rules.floor', { min: ARENA.minOrders, runners: ARENA.minRunners, budget: f.usd(ARENA.minBudgetUsd, { maximumFractionDigits: 0 }), max: ARENA.maxExposure })}</li>
          <li>{t('rules.fills')}</li>
          <li>{t('rules.farm')}</li>
          <li>{t('rules.partial')}</li>
          <li>{t('rules.read')}</li>
          <li>{t('rules.nothing')}</li>
        </ul>
        <a className={s.ghost} href={localePath(locale, '/docs/arena')}>
          {t('rules.docs')}
        </a>
      </details>
    </>
  );
}
