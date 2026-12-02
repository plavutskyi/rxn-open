import { bpsOf, creatorOf, dayOf, periodOf, pnlOf, returnOf } from '@/lib/agents/format';
import type { Listing } from '@/lib/agents/listing';
import type { Passport as PassportData, Span } from '@/lib/agents/passport';
import { AGENT } from '@/lib/agents/rules';
import type { Standing } from '@/lib/agents/view';
import type { Locale } from '@/i18n/config';
import { getFormat, getT } from '@/i18n/server';
import s from './agents.module.css';

/**
 * The agent's passport: what its runs really did on Hyperliquid — how it was checked first, in plain words;
 * the mode it works in, its age and what it does now; then every figure from fills, each under the days it covers: the
 * ranking's span and its whole record. Losses, stops and liquidations are said as plainly as the rest. One that places
 * no orders has no figures to show, and says so. Every word — `i18n/messages/en/agents.ts`, `passport`.
 */
export function Passport({ locale, listing, passport, standing, share, bare = false }: { locale: Locale; listing: Listing; passport: PassportData; standing: Standing; share?: React.ReactNode; bare?: boolean }) {
  const t = getT(locale, 'agents');
  const f = getFormat(locale);
  const { proof, recent, all, mode } = passport;
  const tone = (n: number) => (n > 0 ? s.up : n < 0 ? s.down : undefined);
  const proofWords =
    proof.level === 'read'
      ? { badge: t('passport.read'), line: t('passport.readLine') }
      : proof.level === 'partial'
        ? { badge: t('passport.partial'), line: t('passport.partialLine', { weeks: proof.unreadWeeks }) }
        : { badge: t('passport.stated', { who: creatorOf(listing.creator) }), line: mode === 'trade' ? t('passport.statedLine') : t('passport.statedNoOrders') };
  const modeWords = { trade: [t('passport.modeTrade'), t('passport.modeTradeLine')], practice: [t('passport.modePractice'), t('passport.modePracticeLine')], research: [t('passport.modeResearch'), t('passport.modeResearchLine')] }[mode];
  const now =
    standing === 'removed'
      ? t('passport.removed')
      : standing === 'withdrawn' && listing.withdrawnAt !== undefined
        ? t('passport.withdrawn', { day: dayOf(listing.withdrawnAt, f) })
        : passport.runs.now > 0
          ? t('passport.running', { n: passport.runs.now })
          : t('passport.idle');
  const none = t('passport.none');
  const has = (x: Span) => x.weeks > 0;
  const cell = (x: Span, value: (x: Span) => string, className?: string) => (has(x) ? <td className={className}>{value(x)}</td> : <td className={s.dim}>{none}</td>);

  const rows: readonly Readonly<{ key: string; label: string; note?: string; cells: (x: Span) => React.ReactNode }>[] = [
    { key: 'net', label: t('passport.net'), note: t('passport.netNote'), cells: (x) => cell(x, (y) => pnlOf(y.netMicro, f), tone(x.netMicro)) },
    { key: 'budget', label: t('passport.onBudget'), note: t('passport.onBudgetNote'), cells: (x) => (has(x) && x.returnBps !== null ? <td className={tone(x.returnBps)}>{returnOf(x.returnBps, f)}</td> : <td className={s.dim}>{none}</td>) },
    { key: 'drawdown', label: t('passport.drawdown'), note: t('passport.drawdownNote'), cells: (x) => cell(x, (y) => pnlOf(-y.drawdownMicro, f), x.drawdownMicro > 0 ? s.down : undefined) },
    { key: 'fills', label: t('passport.fills'), note: t('passport.fillsNote'), cells: (x) => <td>{f.number(x.fills)}</td> },
    { key: 'runs', label: t('passport.runs'), cells: (x) => <td>{f.number(x === recent ? passport.runs.recent : passport.runs.all)}</td> },
    { key: 'stops', label: t('passport.stops'), cells: (x) => cell(x, (y) => f.number(y.stops)) },
    { key: 'liquidations', label: t('passport.liquidations'), cells: (x) => cell(x, (y) => f.number(y.liquidations), x.liquidations > 0 ? s.down : undefined) },
    { key: 'slippage', label: t('passport.slippage'), note: t('passport.slippageNote'), cells: (x) => (has(x) && x.slipBps !== null ? <td>{t('passport.bps', { n: bpsOf(x.slipBps, f) })}</td> : <td className={s.dim}>{none}</td>) },
  ];
  const spans: readonly (readonly [Span, string])[] = [
    [recent, t('passport.recent', { weeks: AGENT.rankWeeks })],
    [all, t('passport.all')],
  ];

  return (
    // `bare`: inside a fold of the agent's new page, which carries the title and the badge itself.
    <section id={bare ? undefined : 'passport'} className={bare ? undefined : `${s.card} ${s.passport}`} aria-label={t('passport.title')}>
      {bare ? null : (
        <div className={s.cardHead}>
          <div>
            <h2 className={s.h2}>{t('passport.title')}</h2>
            <p className={s.passportSub}>{t('passport.sub')}</p>
          </div>
          <span className={`${s.proof} ${proof.level === 'read' ? s.proofRead : proof.level === 'partial' ? s.proofPartial : s.proofStated}`}>{proofWords.badge}</span>
        </div>
      )}
      <p className={s.lead}>{proofWords.line}</p>
      {/* Its results as a card, from these very statements. */}
      {share}

      <dl className={s.facts}>
        <div>
          <dt>{t('passport.mode')}</dt>
          <dd>{modeWords[0]}</dd>
          <dd className={s.factLine}>{modeWords[1]}</dd>
        </div>
        <div>
          <dt>{t('passport.age')}</dt>
          <dd>{t('passport.ageValue', { n: passport.ageDays, day: dayOf(passport.published, f) })}</dd>
        </div>
        <div>
          <dt>{t('passport.now')}</dt>
          <dd>{now}</dd>
        </div>
      </dl>

      {/* No statement yet: no table of dashes and zeros — the line under it says it is new. */}
      {mode === 'trade' && (has(recent) || has(all)) ? (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">{t('passport.title')}</span>
                </th>
                {spans.map(([x, name]) => (
                  <th key={name} scope="col">
                    {name}
                    <span className={s.periodDays}>{periodOf(x, t, f)}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <th scope="row">
                    {r.label}
                    {r.note ? <span className={s.rowNote}>{r.note}</span> : null}
                  </th>
                  {r.cells(recent)}
                  {r.cells(all)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {passport.fresh && mode === 'trade' ? <p className={s.hint}>{t('passport.fresh', { n: AGENT.rankMinTrades })}</p> : null}
      {all.olderThrough ? <p className={s.hint}>{t('passport.older', { day: dayOf(all.olderThrough, f) })}</p> : null}

      <details className={s.more}>
        <summary>{t('passport.how')}</summary>
        <ul className={s.moreList}>
          {mode === 'trade' ? (
            <>
              <li>{t('passport.howFills')}</li>
              <li>{t('passport.howNet')}</li>
              <li>{t('passport.howDrawdown')}</li>
              <li>{t('passport.howStops')}</li>
              <li>{t('passport.howSlippage')}</li>
              {passport.tag ? <li>{t('passport.howTag', { tag: passport.tag })}</li> : null}
            </>
          ) : null}
          <li>{t('passport.howWeeks')}</li>
        </ul>
      </details>
    </section>
  );
}
