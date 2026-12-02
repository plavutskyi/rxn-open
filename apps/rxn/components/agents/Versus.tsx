import { Fragment } from 'react';
import { VERSUS } from '@/engine/versus';
import { localePath, type Locale } from '@/i18n/config';
import type { Format } from '@/i18n/format';
import { messagesOf } from '@/i18n/messages';
import { getFormat, getT } from '@/i18n/server';
import { dayOf, pnlOf, returnOf } from '@/lib/agents/format';
import { AGENTS_PATH } from '@/lib/places';
import { heldWords, langOf } from '@/lib/replay/page';
import { REPLAY } from '@/lib/replay/flag';
import { SITE } from '@/lib/site';
import type { VersusRow, VersusShown } from '@/lib/versus/board';
import { LIMITS } from '@/lib/versus/limits';
import { cardPathOf, telegramLinkOf, weekPathOf, xLinkOf, type VersusPage, type VersusPrize } from '@/lib/versus/page';
import { noteIn } from '@/lib/versus/prize';
import { PRIZE } from '@/engine/versus-prize';
import type { VersusWait } from '@/engine/versus';
import spaceDesk from '@/public/landing/space-desk.jpg';
import spacePhone from '@/public/landing/space-phone.jpg';
import { Art } from '../landing/Art';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { ArenaTabs } from './ArenaTabs';
import { VersusCopy } from './VersusCopy';
import { micro, pct, scoreOf } from './versus-figures';
import { VersusPlay, type PlayWords } from './VersusPlay';
import { VersusYou } from './VersusYou';
import s from './agents.module.css';
import a from './arena.module.css';
import v from './versus.module.css';

type Words = ReturnType<typeof getT<'versus'>>;

const timeOf = (ms: number, f: Format) => f.date(ms, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });
const listOf = (items: readonly string[], locale: Locale) => {
  try {
    return new Intl.ListFormat(locale === 'zh' ? 'zh-CN' : locale, { style: 'long', type: 'conjunction' }).format(items);
  } catch {
    return items.join(', ');
  }
};

/**
 * Why an agent has no order this week yet: its rule, then the trend of each of its markets — each kept on one line. A
 * trend with no side to open is in a range; one whose markets have no reading yet says so (`unread`), never «sideways».
 */
function Idle({ wait, t }: { wait: VersusWait; t: Words }) {
  const rule = wait.kind === 'trend' ? t('idle.trend', { side: wait.side ?? 'range' }) : t(`idle.${wait.kind}`);
  return (
    <span className={`${a.note} ${v.idle}`}>
      {rule}{' '}
      {wait.markets.map((m, i) => (
        <Fragment key={m.coin}>
          {i ? ' · ' : null}
          <span className={v.idleMarket}>{t('idle.market', { coin: m.coin, regime: m.regime ?? 'none' })}</span>
        </Fragment>
      ))}
    </span>
  );
}

/** A prize's amount as the page writes it: whole dollars, or cents when it has them. */
const prizeUsd = (usdc: number, f: Format) => f.usd(usdc, { minimumFractionDigits: Number.isInteger(usdc) ? 0 : 2, maximumFractionDigits: 2 });
/** A day of a prize's rules in words, the month written out: a sentence may end on it. */
const dayLong = (ms: number, f: Format) => f.date(ms, { month: 'long', day: 'numeric', timeZone: 'UTC' });

/** One row of the week: who — a person, or an agent's replay — its place, result, deepest fall, trades and score. */
function Row({ locale, row, t, f, inLine }: { locale: Locale; row: VersusRow; t: Words; f: Format; inLine: string | null }) {
  const r = row.run;
  const tone = r.returnBps > 0 ? s.up : r.returnBps < 0 ? s.down : '';
  // An agent with no order yet: its row says why in one line, and its figures stand as dashes, never a row of zeros.
  const idle = row.kind === 'agent' && r.orders === 0 && r.trades === 0 && !r.ended;
  const dash = t('table.none');
  return (
    <tr className={r.ended ? a.unranked : ''} data-kind={row.kind}>
      <td className={a.place} data-label={t('table.place')}>
        {row.place}
      </td>
      <th scope="row" className={a.agent}>
        {row.kind === 'agent' ? (
          <a href={localePath(locale, `${AGENTS_PATH}/${row.id}`)} className={a.name}>
            {row.name}
          </a>
        ) : (
          <span className={v.person}>{row.name}</span>
        )}
        <span className={a.chips}>
          <span className={`${a.chip} ${row.kind === 'agent' ? v.chipAgent : v.chipPerson}`}>{row.kind === 'agent' ? t('table.agent') : t('table.person')}</span>
          {row.signed ? <span className={a.chip}>{t('table.signed')}</span> : null}
          {row.beat ? (
            <span className={`${a.chip} ${v.chipBeat}`} title={t('table.beatHint')}>
              {t('table.beat')}
            </span>
          ) : null}
          {inLine !== null ? <span className={`${a.chip} ${v.chipPrize}`}>{inLine}</span> : null}
        </span>
        {r.ended ? <span className={a.note}>{t('table.stopped', { end: r.ended })}</span> : null}
        {row.kind === 'agent' && row.wait && r.orders === 0 ? <Idle wait={row.wait} t={t} /> : null}
      </th>
      <td className={`${a.figure} ${a.result}`} data-label={t('table.result')}>
        {idle ? (
          dash
        ) : (
          <>
            <span className={tone}>{returnOf(r.returnBps, f)}</span>
            <span className={a.sub}>{pnlOf(micro(r.netUsd), f)}</span>
          </>
        )}
      </td>
      <td className={a.figure} data-label={t('table.drawdown')}>
        {idle ? (
          dash
        ) : (
          <>
            {pct(r.drawdownBps, f)}
            <span className={a.sub}>{f.usd(r.drawdownUsd, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </>
        )}
      </td>
      <td className={`${a.figure} ${v.tradesCol}`} data-label={t('table.trades')}>
        {idle ? dash : f.number(r.trades)}
        {r.trades ? <span className={a.sub}>{t('table.split', { wins: r.wins, losses: r.losses })}</span> : null}
      </td>
      <td className={`${a.figure} ${a.sortino}`} data-label={t('table.score')}>
        {idle || r.score === null ? dash : scoreOf(r.score, f)}
      </td>
    </tr>
  );
}

/** The best or the worst trade: who, the market and side, how long, its net — and its replay, a link away. */
function Trade({ locale, kind, shown, budget, t, f }: { locale: Locale; kind: 'best' | 'worst'; shown: VersusShown; budget: string; t: Words; f: Format }) {
  const tone = shown.netUsd > 0 ? s.up : shown.netUsd < 0 ? s.down : '';
  const held = heldWords(shown.closedAt - shown.openedAt, true, langOf(locale));
  return (
    <article className={`${s.card} ${v.trade}`} aria-labelledby={`versus-${kind}`}>
      <h3 className={v.tradeHead} id={`versus-${kind}`}>
        {t(`trades.${kind}`)}
      </h3>
      <p className={v.tradeWho}>{t('trades.who', { name: shown.name })}</p>
      <p className={`${s.big} ${tone}`}>{pnlOf(micro(shown.netUsd), f)}</p>
      <p className={s.bigLabel}>
        {returnOf(shown.returnBps, f)} {t('table.resultNote', { usd: budget })} · {t('trades.after')}
      </p>
      <p className={v.tradeLine}>{t('trades.line', { symbol: shown.coin, side: shown.side, held })}</p>
      {shown.replay ? (
        <a className={s.ghost} href={localePath(locale, `/replay/${shown.replay}`)}>
          {t('trades.watch')}
        </a>
      ) : REPLAY ? (
        <p className={s.hint}>{t('trades.soon')}</p>
      ) : null}
    </article>
  );
}

/**
 * The week's prize, only when the operator set one: its amounts and close, who may take it and how, then who holds
 * its places — before the close as the table of the hour stands, after it as the close decided, each with its claim and
 * its payout. Every amount and date from the setting and the engine's rules, never written here.
 */
function Prize({ locale, prize, t, f }: { locale: Locale; prize: VersusPrize; t: Words; f: Format }) {
  const p = prize.prize;
  const time = timeOf(p.close, f);
  const until = timeOf(prize.until, f);
  const usd = (n: number) => prizeUsd(n, f);
  const note = noteIn(p, locale);
  const before = prize.phase === 'before';
  // A claim is said before the phase: a claimed place still holds after the claims close, and one whose wallet Hyperliquid
  // could not date (`pending`) is checked by hand, not read again.
  const statusOf = (r: VersusPrize['places'][number]) => {
    if (r.paidAt !== null) return t('prize.status.paid', { date: dayLong(r.paidAt, f) });
    if (r.claimedAt !== null) return r.line.status === 'won' ? t('prize.status.claimed') : t('prize.status.checking');
    if (prize.phase === 'over') return t('prize.status.expired');
    return r.line.status === 'pending' ? t('prize.status.pending', { until }) : t('prize.status.won', { until });
  };
  return (
    <section className={`${s.card} ${a.board} ${v.prize}`} aria-labelledby="versus-prize">
      <div className={a.boardHead}>
        <h2 className={s.h2} id="versus-prize">
          {t('prize.title')}
        </h2>
        <span className={`${s.proof} ${s.proofStated}`}>{t('prize.badge')}</span>
      </div>
      <p className={v.prizeLine}>{p.usdc.length === 1 ? t('prize.one', { usd: usd(p.usdc[0]!), time }) : t('prize.many', { amounts: listOf(p.usdc.map(usd), locale), time })}</p>
      {note ? <p className={v.prizeNote}>{note}</p> : null}
      <ul className={v.prizeRules}>
        <li>{t('prize.who', { cutoff: dayLong(prize.cutoff, f) })}</li>
        <li>{t('prize.how', { until, days: PRIZE.payDays })}</li>
      </ul>
      <div className={v.prizeStand}>
        <h3 className={v.prizeHead}>{before ? t('prize.now') : t('prize.decided', { time: timeOf(prize.close?.at ?? p.close, f) })}</h3>
        {!before && !prize.close ? (
          <p className={s.hint}>{t('prize.counting')}</p>
        ) : prize.places.length ? (
          <ol className={v.prizePlaces}>
            {prize.places.map((r) => (
              <li key={r.person.id}>
                <span className={v.prizeWho}>{t('prize.row', { usd: usd(p.usdc[r.line.prize!]!), name: r.person.name })}</span>
                {before ? null : <span className={v.prizeState}>{statusOf(r)}</span>}
              </li>
            ))}
          </ol>
        ) : (
          <p className={s.hint}>{before ? t('prize.nobody') : t('prize.nobodyDecided')}</p>
        )}
      </div>
    </section>
  );
}

/**
 * rxn.gg/agents/arena/versus: the week — its dates, its day, its mandate — then one's own entry (`VersusPlay`),
 * the table of people and RXN's agents side by side with just holding beside them — its top `page.top` rows, RXN's agents
 * wherever they stand, and one's own row under them (`VersusYou`) — the week's best and worst trade with their replays,
 * the week's card for X and Telegram and how it counts behind «Details». All paper, said over the table and on every
 * agent's row. Every word — `i18n/messages/en/versus.ts`.
 */
export function Versus({ locale, page, now = Date.now() }: { locale: Locale; page: VersusPage; now?: number }) {
  const t = getT(locale, 'versus');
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
          <div className={a.season}>
            <VersusFacts locale={locale} page={page} />
          </div>
        </div>
      </div>

      <main className={s.main}>
        <ArenaTabs locale={locale} here="versus" />

        <VersusBody locale={locale} page={page} now={now} />
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}

/** The week's three facts — its dates, its day, its entrants — as the head of Versus says them. */
export function VersusFacts({ locale, page }: { locale: Locale; page: VersusPage }) {
  const t = getT(locale, 'versus');
  const f = getFormat(locale);
  const budget = f.usd(page.mandate.budgetUsd, { maximumFractionDigits: 0 });
  const from = dayOf(page.week.from, f);
  const to = dayOf(page.week.to - 86_400_000, f);
  return (
    <dl className={a.seasonFacts}>
      <div>
        <dt>{t('week', { from, to })}</dt>
        <dd>{page.over ? t('overLine') : t('ends')}</dd>
      </div>
      <div>
        <dt>{page.over ? t('over') : t('day', { day: page.day })}</dt>
        <dd>{t('badge')}</dd>
      </div>
      <div>
        <dt>{t('entrants', { n: page.entrants })}</dt>
        <dd>{t('mandate.budget', { usd: budget })}</dd>
      </div>
    </dl>
  );
}

/**
 * Versus apart from the page around it: the prize, one's own entry, the table, the week's best and worst trade,
 * the week's card and how it counts. The Versus page draws it under its tabs; the agents page under «Human vs Agent» —
 * its link to the week before goes where `weekHref` says (by default, the Versus page's own), and its card for X and
 * Telegram waits folded with `foldShare`.
 */
export function VersusBody({ locale, page, now = Date.now(), weekHref, foldShare = false }: { locale: Locale; page: VersusPage; now?: number; weekHref?: (week: NonNullable<VersusPage['before']>) => string; foldShare?: boolean }) {
  const t = getT(locale, 'versus');
  const f = getFormat(locale);
  const m = page.mandate;
  const markets = listOf(m.markets, locale);
  const budget = f.usd(m.budgetUsd, { maximumFractionDigits: 0 });
  const loss = f.usd(m.lossUsd, { maximumFractionDigits: 0 });
  const ceiling = f.usd(m.ceilingUsd, { maximumFractionDigits: 0 });
  const from = dayOf(page.week.from, f);
  const url = `${SITE}${localePath(locale, weekPathOf(page.week, now))}`;
  // Before a prize's close, the rows holding its places say so, with their amount.
  const inLineOf = (id: string): string | null => {
    const place = page.prize?.inLine.get(id);
    return place === undefined ? null : t('table.inLine', { usd: prizeUsd(page.prize!.prize.usdc[place]!, f) });
  };
  const post = page.post ? t('share.post', { from, leader: page.post.leader, result: returnOf(page.post.returnBps, f), hold: page.post.holdBps === null ? t('table.none') : returnOf(page.post.holdBps, f) }) : t('share.postEmpty');
  // The entry card's words in the page's language, handed to it whole: the browser carries no Versus dictionary.
  const own = messagesOf(locale).versus;
  const words: PlayWords = { join: own.join, play: own.play, table: own.table };
  // One's own entry hears the prize from the server; the page only says the week has one.
  const prized = page.prize !== null && page.current;
  return (
    <>
      {page.prize ? <Prize locale={locale} prize={page.prize} t={t} f={f} /> : null}

      <section className={`${s.card} ${a.board}`} aria-labelledby="versus-entry">
        <div className={a.boardHead}>
          <h2 className={s.h2} id="versus-entry">
            {t('join.title')}
          </h2>
          <span className={`${s.proof} ${s.proofStated}`}>{t('badge')}</span>
        </div>
        <ul className={v.mandate} aria-label={t('rules.title')}>
          <li>{t('mandate.budget', { usd: budget })}</li>
          <li>{t('mandate.markets', { markets })}</li>
          <li>{t('mandate.lever', { x: m.maxLeverage })}</li>
          <li>{t('mandate.stops', { loss, ceiling })}</li>
        </ul>
        {page.current ? (
          <VersusPlay locale={locale} week={page.week.key} over={page.over} words={words} markets={m.markets} budgetUsd={m.budgetUsd} maxLeverage={m.maxLeverage} minOrderUsd={VERSUS.minOrderUsd} perHour={VERSUS.perHour} prized={prized} />
        ) : (
          <p className={s.lead}>{t('join.over')}</p>
        )}
      </section>

      <section className={`${s.card} ${a.board}`} aria-labelledby="versus-table">
        <div className={a.boardHead}>
          <h2 className={s.h2} id="versus-table">
            {t('table.title')}
          </h2>
          <span className={`${s.proof} ${s.proofStated}`}>{t('badge')}</span>
        </div>
        {page.table === 'unread' ? <p className={a.notice}>{t('table.unread')}</p> : null}
        {page.table === 'starts' ? <p className={s.lead}>{t('table.starts')}</p> : null}
        {page.table === 'table' ? (
          <>
            <p className={a.boardLine}>{t('table.line', { time: timeOf(page.at!, f), usd: budget })}</p>
            {page.stale ? <p className={a.readLine}>{t('table.stale', { time: timeOf(page.at!, f) })}</p> : null}
            {page.ranked > page.top ? <p className={a.readLine}>{t('table.top', { top: f.number(page.top), n: f.number(page.ranked) })}</p> : null}
            <div className={a.tableWrap}>
              <table className={`${a.table} ${v.table}`} aria-label={t('table.title')}>
                <thead>
                  <tr>
                    <th scope="col" className={a.place}>
                      {t('table.place')}
                    </th>
                    <th scope="col" className={a.agent}>
                      {t('table.who')}
                    </th>
                    <th scope="col">
                      {t('table.result')}
                      <span className={a.sub}>{t('table.resultNote', { usd: budget })}</span>
                    </th>
                    <th scope="col">{t('table.drawdown')}</th>
                    <th scope="col">{t('table.trades')}</th>
                    <th scope="col">{t('table.score')}</th>
                  </tr>
                </thead>
                <tbody>
                  {page.rows.map((row, i) => (
                    <Fragment key={row.id}>
                      {/* The rows the table does not list, between those it does. */}
                      {i > 0 && row.place > page.rows[i - 1]!.place + 1 ? (
                        <tr className={v.gap} aria-hidden="true">
                          <td colSpan={6}>…</td>
                        </tr>
                      ) : null}
                      <Row locale={locale} row={row} t={t} f={f} inLine={inLineOf(row.id)} />
                    </Fragment>
                  ))}
                </tbody>
                {page.current ? <VersusYou locale={locale} top={page.top} words={words.table} /> : null}
                <tbody>
                  {page.hold ? (
                    <tr className={v.hold}>
                      <td className={a.place} data-label={t('table.place')}>
                        {t('table.none')}
                      </td>
                      <th scope="row" className={a.agent}>
                        <span className={v.person}>{t('table.hold', { markets })}</span>
                        <span className={a.note}>{t('table.holdNote', { usd: budget })}</span>
                      </th>
                      <td className={`${a.figure} ${a.result}`} data-label={t('table.result')}>
                        <span className={page.hold.returnBps > 0 ? s.up : page.hold.returnBps < 0 ? s.down : ''}>{returnOf(page.hold.returnBps, f)}</span>
                        <span className={a.sub}>{pnlOf(micro(page.hold.netUsd), f)}</span>
                      </td>
                      <td className={a.figure} data-label={t('table.drawdown')}>
                        {pct(page.hold.drawdownBps, f)}
                      </td>
                      <td className={`${a.figure} ${v.tradesCol}`} data-label={t('table.trades')}>
                        {t('table.none')}
                      </td>
                      <td className={`${a.figure} ${a.sortino}`} data-label={t('table.score')}>
                        {page.hold.score === null ? t('table.none') : scoreOf(page.hold.score, f)}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            {page.waiting ? <p className={a.readLine}>{t('table.waiting', { n: page.waiting })}</p> : null}
    </>
      ) : null}
    </section>

    <section className={v.trades} aria-label={`${t('trades.best')} · ${t('trades.worst')}`}>
      {page.best ? <Trade locale={locale} kind="best" shown={page.best} budget={budget} t={t} f={f} /> : null}
      {page.worst ? <Trade locale={locale} kind="worst" shown={page.worst} budget={budget} t={t} f={f} /> : null}
      {page.trades !== 'both' ? <p className={`${s.lead} ${v.tradesNone}`}>{page.trades === 'one' ? t('trades.one') : t('trades.none')}</p> : null}
    </section>

    {/* The week's card for X and Telegram: open on the Versus page; folded under one line on the agents page (`foldShare`). */}
    {foldShare ? (
      <details className={`${s.more} ${a.rules}`}>
        <summary>{t('share.title')}</summary>
        <section className={`${s.card} ${v.share}`} aria-labelledby="versus-share">
          <div>
            <h2 className={s.h2} id="versus-share">
              {t('share.title')}
            </h2>
            <p className={s.lead}>{t('share.line')}</p>
            <div className={v.shareActions}>
              <a className={s.ghost} href={xLinkOf(url, post)} target="_blank" rel="noopener noreferrer">
                {t('share.x')}
              </a>
              <a className={s.ghost} href={telegramLinkOf(url, post)} target="_blank" rel="noopener noreferrer">
                {t('share.telegram')}
              </a>
              <VersusCopy url={url} copy={t('share.copy')} copied={t('share.copied')} />
            </div>
          </div>
          {/* The card itself, as X and Telegram show it: drawn on the server from this very board. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={v.shareCard} src={cardPathOf(page.week)} width={600} height={315} alt={t('share.alt', { from })} loading="lazy" decoding="async" />
        </section>
      </details>
    ) : (
      <section className={`${s.card} ${v.share}`} aria-labelledby="versus-share">
        <div>
          <h2 className={s.h2} id="versus-share">
            {t('share.title')}
          </h2>
          <p className={s.lead}>{t('share.line')}</p>
          <div className={v.shareActions}>
            <a className={s.ghost} href={xLinkOf(url, post)} target="_blank" rel="noopener noreferrer">
              {t('share.x')}
            </a>
            <a className={s.ghost} href={telegramLinkOf(url, post)} target="_blank" rel="noopener noreferrer">
              {t('share.telegram')}
            </a>
            <VersusCopy url={url} copy={t('share.copy')} copied={t('share.copied')} />
          </div>
        </div>
        {/* The card itself, as X and Telegram show it: drawn on the server from this very board. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={v.shareCard} src={cardPathOf(page.week)} width={600} height={315} alt={t('share.alt', { from })} loading="lazy" decoding="async" />
      </section>
    )}

    <details className={`${s.more} ${a.rules}`}>
      <summary>{t('rules.title')}</summary>
      <ul className={s.moreList}>
        <li>{t('rules.week', { usd: budget })}</li>
        <li>{t('rules.same', { markets, x: m.maxLeverage })}</li>
        <li>{t('rules.stops', { loss, ceiling })}</li>
        <li>{t('rules.fills')}</li>
        <li>{t('rules.agents')}</li>
        <li>{t('rules.order')}</li>
        <li>{t('rules.marks')}</li>
        <li>{t('rules.one')}</li>
        <li>{t('rules.room', { entries: f.number(LIMITS.join.week), anon: f.number(LIMITS.join.anonWeek), top: f.number(page.top) })}</li>
        <li>{t('rules.beat')}</li>
        <li>{t('rules.idle')}</li>
        <li>{page.prize ? t('rules.nothingPrize') : t('rules.nothing')}</li>
      </ul>
      {page.before ? (
        <a className={s.ghost} href={weekHref ? weekHref(page.before) : localePath(locale, weekPathOf(page.before, now))}>
          {t('week', { from: dayOf(page.before.from, f), to: dayOf(page.before.to - 86_400_000, f) })}
        </a>
      ) : null}
      <a className={s.ghost} href={localePath(locale, '/docs/arena#versus')}>
        {t('rules.docs')}
      </a>
    </details>
    </>
  );
}
