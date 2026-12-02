import { LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import { getFormat, getT } from '@/i18n/server';
import type { Format } from '@/i18n/format';
import { CUP_POOL } from '@/engine/cup-pool';
import type { Board, BoardRow } from '@/lib/cup-pool/board';
import type { CommunityCup } from '@/lib/cup-pool/communities';
import { CUP_POOL_PATH } from '@/lib/cup-pool/flag';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { CupPoolJoin, type JoinWords } from './CupPoolJoin';
import a from '../account/page.module.css';
import r from '../partners/referrals.module.css';
import s from './cup-pool.module.css';

/**
 * rxn.gg/cup and a community's rxn.gg/cup/<code>: the season and where it stands, the prize pool in large type
 * with the step it is on its way to, one action — join with one signature, then trade on RXN (`CupPoolJoin`, the page's
 * one script) —, the two tables — by volume, and quality from the trades through RXN — and the rules behind «i». Every
 * figure is the engine's (`lib/cup-pool/board.ts`), drawn by the cup's clock.
 */

type T = ReturnType<typeof getT<'cupPool'>>;

const MICRO = 1_000_000;
const usd = (f: Format, micro: number, digits = 0) => f.usd(micro / MICRO, { minimumFractionDigits: digits, maximumFractionDigits: digits });
const big = (f: Format, micro: number) => f.compact(micro / MICRO, { style: 'currency', currency: 'USD', maximumFractionDigits: 1 });
const day = (f: Format, ms: number) => f.date(ms, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const pct = (f: Format, bps: number) => f.percent(bps / 10_000, { maximumFractionDigits: 1 });
const short = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;
const SHOWN = 50;

/** How long ago the oldest reading was, as a span: «12 min», «3 h». */
function span(f: Format, ms: number, now: number): string {
  const minutes = Math.max(1, Math.round((now - ms) / 60_000));
  return minutes < 90 ? f.number(minutes, { style: 'unit', unit: 'minute', unitDisplay: 'short' }) : f.number(Math.round(minutes / 60), { style: 'unit', unit: 'hour', unitDisplay: 'short' });
}

function VolumeRow({ row, f, t }: { row: BoardRow; f: Format; t: T }) {
  const why =
    row.miss === 'volume'
      ? t('miss.volume', { min: usd(f, CUP_POOL.gate.minVolumeMicro) })
      : row.miss === 'days'
        ? t('miss.days', { days: CUP_POOL.gate.minDays })
        : row.miss === 'excluded'
          ? t('miss.excluded')
          : row.miss === 'incomplete'
            ? t('miss.incomplete')
            : null;
  return (
    <tr className={row.place === null ? s.out : undefined}>
      <td className={s.place}>{row.place ?? '—'}</td>
      <td className={a.left}>
        <code className={s.wallet}>{short(row.address)}</code>
        {why && <span className={s.why}>{why}</span>}
      </td>
      <td>
        {usd(f, row.volumeMicro)}
        {row.unprovenMicro >= MICRO && <span className={s.why}>{t('pending', { volume: usd(f, row.unprovenMicro), why: t(`why.${row.why ?? 'unread'}`) })}</span>}
      </td>
      <td className={s.hideNarrow}>{f.number(row.days)}</td>
      <td className={s.prize}>{row.prizeMicro > 0 ? usd(f, row.prizeMicro, 2) : '—'}</td>
    </tr>
  );
}

export function CupPoolPage({ board, locale, community, communities, fixtures, now }: { board: Board; locale: Locale; community: CommunityCup | null; communities: readonly CommunityCup[]; fixtures: boolean; now: number }) {
  const t = getT(locale, 'cupPool');
  const f = getFormat(locale);
  const { pool, perMillion } = board;
  const rules = CUP_POOL;
  const step = usd(f, rules.stepMicro);
  // The share the joined wallets are counted at; a new join only while a share is set here.
  const shareOn = board.shareBps > 0;
  const joinOn = board.joinShareBps > 0;
  const placed = board.rows.filter((row) => row.place !== null);
  const out = board.rows.filter((row) => row.place === null);
  // The table's first rows: the places — or, before anyone holds one, the wallets on their way to the gate.
  const top = placed.length > 0 ? placed.slice(0, SHOWN) : out.slice(0, SHOWN);
  const rest = board.rows.filter((row) => !top.includes(row));
  const quality = board.rows.filter((row) => row.qualityPlace !== null).sort((x, y) => (x.qualityPlace ?? 0) - (y.qualityPlace ?? 0));
  const stepVolume = pool.stepVolumeMicro ?? perMillion.stepVolumeMicro;
  const progress = pool.toNextMicro === null ? 1 : Math.min(1, Math.max(0, (rules.stepMicro - pool.toNextMicro) / rules.stepMicro));
  const errors = Object.fromEntries((['closed', 'bad', 'busy', 'over', 'full', 'region', 'sanctioned', 'unknown', 'stale', 'signer', 'other', 'declined', 'noAnswer'] as const).map((k) => [k, t(`join.errors.${k}`)])) as JoinWords['errors'];
  const joinWords: JoinWords = { connect: t('join.connect'), go: t('join.go'), check: t('join.check'), joined: t('join.joined'), trade: t('join.trade'), line: t('join.line'), fine: t('join.fine', { share: pct(f, board.joinShareBps) }), other: t('join.other'), errors };
  const phase = board.phase === 'soon' ? t('phase.soon', { day: day(f, board.start) }) : t(`phase.${board.phase}`);
  const [first, second, third] = rules.placeBands;
  const place = (bps: number) => pct(f, (bps * rules.split.placeBps) / 10_000);
  return (
    <div className={a.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={null} quiet />
      <main className={a.main}>
        {fixtures && <p className={s.fixtures}>{t('fixtures')}</p>}
        <section className={s.hero}>
          <div className={s.intro}>
            <p className={s.eyebrow}>
              <span className={board.phase === 'live' ? `${s.phase} ${s.live}` : s.phase}>{phase}</span>
              <span>{t('season', { from: day(f, board.start), to: day(f, board.end - 1) })}</span>
            </p>
            <h1 className={`${a.h1} ${s.title}`}>{community ? t('communityH1', { name: community.name }) : t('h1')}</h1>
            {community && <p className={s.region}>{t('region', { region: community.region, lang: LOCALE_INFO[community.lang].name })}</p>}
            <p className={`${a.sub} ${s.lead}`}>{t('sub')}</p>
            {board.closedAt !== null && <p className={s.note}>{t('closed', { day: day(f, board.closedAt) })}</p>}
            <CupPoolJoin cup={community?.code ?? null} lang={locale} words={joinWords} open={joinOn && board.closedAt === null && (board.phase === 'soon' || board.phase === 'live')} />
            {community?.telegram && (
              <a className={s.quiet} href={community.telegram} target="_blank" rel="noopener noreferrer">
                {t('telegram')} ↗
              </a>
            )}
          </div>
          <div className={`${a.card} ${s.pool}`} aria-label={t('pool.label')}>
            {shareOn || pool.poolMicro > 0 ? (
              <>
                <p className={a.label}>{t('pool.label')}</p>
                <p className={s.poolFigure}>{usd(f, pool.poolMicro)}</p>
                {shareOn && (
                  <div className={s.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                    <span style={{ width: `${Math.round(progress * 100)}%` }} />
                  </div>
                )}
                {shareOn && (
                  <p className={s.next}>
                    {pool.toNextMicro === null
                      ? t('pool.cap')
                      : pool.toNextVolumeMicro !== null
                        ? t('pool.next', { step, volume: big(f, pool.toNextVolumeMicro) })
                        : stepVolume !== null
                          ? t('pool.every', { step, volume: big(f, stepVolume) })
                          : null}
                  </p>
                )}
                {shareOn && <p className={s.share}>{t('pool.share', { share: pct(f, board.shareBps) })}</p>}
                {pool.heldMicro >= MICRO && <p className={s.share}>{t('pool.held', { held: usd(f, pool.heldMicro) })}</p>}
                {pool.cutMicro >= MICRO && <p className={s.share}>{t('pool.cut', { cut: usd(f, pool.cutMicro) })}</p>}
              </>
            ) : (
              <>
                <p className={s.noneTitle}>{t(board.joinClosed ? 'pool.closedNone' : 'pool.none')}</p>
                {!board.joinClosed && <p className={s.share}>{t('pool.noneLine')}</p>}
              </>
            )}
          </div>
        </section>

        {/* Nothing counted yet: one card that says when it fills — no row of zeros, no empty tables. */}
        {board.rows.length === 0 ? (
          <section className={`${a.card} ${s.table}`} aria-label={t('table.volume')}>
            <p className={s.empty}>{board.phase === 'soon' ? t(joinOn ? 'empty.soon' : board.joinClosed ? 'empty.joinClosed' : 'empty.soonNoPool', { day: day(f, board.start) }) : t('empty.live')}</p>
            {board.waiting > 0 && <p className={s.note}>{t('waiting', { n: board.waiting })}</p>}
          </section>
        ) : (
          <>
          <dl className={`${r.tiles} ${s.tiles}`}>
            <div className={`${a.card} ${r.tile}`}>
              <dt>{t('tiles.volume')}</dt>
              <dd>{big(f, pool.volumeMicro)}</dd>
            </div>
            <div className={`${a.card} ${r.tile}`}>
              <dt>{t('tiles.placed')}</dt>
              <dd>{f.number(board.placed)}</dd>
            </div>
            <div className={`${a.card} ${r.tile}`}>
              <dt>{t('tiles.through')}</dt>
              <dd>{board.phase === 'soon' || board.through <= board.start ? '—' : day(f, board.through - 1)}</dd>
            </div>
          </dl>

          <div className={s.tables}>
            <section className={`${a.card} ${s.table}`} aria-labelledby="cup-volume">
              <header className={s.head}>
                <h2 id="cup-volume">{t('table.volume')}</h2>
                {board.oldestAt !== null && <span className={a.dim}>{t('fresh', { span: span(f, board.oldestAt, now) })}</span>}
              </header>
              <div className={a.scroll}>
                  <table className={s.board}>
                    <thead>
                      <tr>
                        <th>{t('table.place')}</th>
                        <th className={a.left}>{t('table.wallet')}</th>
                        <th>{t('table.volumeCol')}</th>
                        <th className={s.hideNarrow}>{t('table.days')}</th>
                        <th>{t('table.prize')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {top.map((row) => (
                        <VolumeRow key={row.address} row={row} f={f} t={t} />
                      ))}
                    </tbody>
                  </table>
                  {rest.length > 0 && (
                    <details className={s.rest}>
                      <summary>{t('more', { n: board.rows.length })}</summary>
                      <table className={s.board}>
                        <tbody>
                          {rest.map((row) => (
                            <VolumeRow key={row.address} row={row} f={f} t={t} />
                          ))}
                        </tbody>
                      </table>
                    </details>
                  )}
                </div>
              {board.waiting > 0 && <p className={s.note}>{t('waiting', { n: board.waiting })}</p>}
              {board.rows.some((row) => row.unprovenMicro >= MICRO) && <p className={s.note}>{t('pendingLine')}</p>}
            </section>

            <section className={`${a.card} ${s.table}`} aria-labelledby="cup-quality">
              <header className={s.head}>
                <h2 id="cup-quality">{t('table.quality')}</h2>
              </header>
              <p className={s.line}>{t('table.qualityLine')}</p>
              {quality.length === 0 ? (
                <p className={s.empty}>{t('empty.quality', { days: rules.quality.minDays })}</p>
              ) : (
                <div className={a.scroll}>
                  <table className={s.board}>
                    <thead>
                      <tr>
                        <th>{t('table.place')}</th>
                        <th className={a.left}>{t('table.wallet')}</th>
                        <th>{t('table.ret')}</th>
                        <th>{t('table.dd')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {quality.slice(0, 20).map((row) => (
                        <tr key={row.address}>
                          <td className={s.place}>{row.qualityPlace}</td>
                          <td className={a.left}>
                            <code className={s.wallet}>{short(row.address)}</code>
                          </td>
                          <td className={a.up}>{f.usd(row.pnlMicro / MICRO, { signDisplay: 'exceptZero', maximumFractionDigits: 0 })}</td>
                          <td>{usd(f, row.drawdownMicro)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
          </>
        )}

        {!community && communities.length > 0 && (
          <section className={s.communities} aria-label={t('communities')}>
            <h2>{t('communities')}</h2>
            <ul>
              {communities.map((c) => (
                <li key={c.code}>
                  <a className={`${a.card} ${s.community}`} href={localePath(c.lang, `${CUP_POOL_PATH}/${c.code}`)}>
                    <b>{c.name}</b>
                    <span className={a.dim}>{t('region', { region: c.region, lang: LOCALE_INFO[c.lang].name })}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <details className={r.more}>
          <summary>
            <span className={a.i} aria-hidden="true">
              i
            </span>
            {t('how.title')}
          </summary>
          <ol className={s.how}>
            <li>{t('how.one')}</li>
            <li>{t('how.two', { share: shareOn ? pct(f, board.shareBps) : '0 %', step })}</li>
            <li>
              {t('how.three', {
                place: pct(f, rules.split.placeBps),
                first: place(first.bps),
                second: place(second.bps),
                third: place(third.bps),
                root: pct(f, rules.split.rootBps),
                quality: pct(f, rules.split.qualityBps),
              })}
            </li>
            <li>{t('how.four', { min: usd(f, rules.gate.minVolumeMicro), days: rules.gate.minDays, day: usd(f, rules.gate.minDayVolumeMicro) })}</li>
            <li>{t('how.five')}</li>
            <li>{t('how.six')}</li>
            <li>{t('how.seven')}</li>
            <li>
              {t('how.eight')}{' '}
              <a className={s.link} href={localePath(locale, '/restricted')}>
                rxn.gg/restricted
              </a>
            </li>
          </ol>
        </details>
        <p className={r.fine}>{t('foot')}</p>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
