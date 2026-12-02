import { localePath, type Locale } from '@/i18n/config';
import type { CupPageView } from '@/lib/cup/page';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import s from '../account/page.module.css';
import k from '../competitions/community.module.css';
import { PortfolioRoot, PortfolioWallet } from '../portfolio/Wallet';
import c from './cup.module.css';
import { CupClaim } from './CupClaim';
import { CupPick } from './CupPick';
import { Head, Terms } from './Head';

const TRADES = process.env.NEXT_PUBLIC_RXN_TRADING === 'on';

/**
 * rxn.gg/cup: the cup's one table — the teams by score, the ones short of wallets that count under
 * them with why — the daily streak, the disqualifications with their reasons, the payout record, and a winner's claim
 * once the table is final. While the teams gather before the first day: the teams to choose and the join itself, the
 * clock to the start and the terms — no table, no prize. Every figure is the server's (`lib/cup/page.ts`); the browser
 * adds only the wallet.
 */
export function CupPage({ view, locale }: { view: CupPageView; locale: Locale }) {
  const L = view.labels;
  // The join needs the wallet in the bar, as a team's page has it.
  const wallet = TRADES && (view.claim || view.gather);
  if (view.gather)
    return (
      <div className={s.page}>
        <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
        <SiteHeader here={null} wallet={wallet ? <PortfolioWallet /> : undefined} />
        {wallet && <PortfolioRoot />}
        <main className={s.main}>
          <Head head={view.head} name={view.head.name} facts={view.facts} countdown={view.countdown} />
          <CupPick view={view.gather} note={view.notes.join(' · ') || undefined} aside={<Terms head={view.head} locale={locale} table={false} />} />
          <p className={c.risk}>{view.head.risk}</p>
        </main>
        <SiteFooter locale={locale} />
      </div>
    );
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={null} wallet={wallet ? <PortfolioWallet /> : undefined} />
      {wallet && <PortfolioRoot />}

      <main className={s.main}>
        <Head head={view.head} name={view.head.name} facts={view.facts} countdown={view.countdown} />

        <div className={c.top}>
          <section className={`${s.card} ${k.board}`}>
            <div className={c.sectionHead}>
              <h2 className={c.sectionTitle}>{L.teams}</h2>
            </div>
            {view.teams.length === 0 ? (
              <div className={s.empty}>
                <p className={s.emptyTitle}>{L.empty}</p>
              </div>
            ) : (
              <div className={s.scroll}>
                <table className={k.table}>
                  <thead>
                    <tr>
                      <th className={k.rankCell}>{L.rank}</th>
                      <th className={k.left}>{L.team}</th>
                      <th className={k.lead}>{L.score}</th>
                      <th>{L.wallets}</th>
                      <th className={k.wide}>{L.volume}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.teams.map((t) => (
                      <tr key={t.code} data-unranked={t.why ? '' : undefined}>
                        <td className={k.rankCell}>{t.rank}</td>
                        <td className={k.left}>
                          <a className={c.teamLink} href={localePath(locale, t.href)}>
                            {t.name}
                          </a>
                          {t.why && <span className={k.why}>{t.why}</span>}
                        </td>
                        <td className={`${k.lead} ${t.up === true ? s.up : t.up === false ? s.down : ''}`}>{t.score}</td>
                        <td>{t.wallets}</td>
                        <td className={k.wide}>{t.volume}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {view.notes.length > 0 && <p className={k.notes}>{view.notes.join(' · ')}</p>}
          </section>
          <Terms head={view.head} locale={locale} table={false} />
        </div>

        {view.claim && <CupClaim view={view.claim} />}

        <section className={`${s.card} ${k.board} ${c.section}`}>
          <div className={c.sectionHead}>
            <h2 className={c.sectionTitle}>{L.streak}</h2>
          </div>
          {view.streak.length === 0 ? (
            <div className={s.empty}>
              <p>{L.streakNone}</p>
            </div>
          ) : (
            <div className={s.scroll}>
              <table className={k.table}>
                <thead>
                  <tr>
                    <th className={k.rankCell}>{L.rank}</th>
                    <th className={k.left}>{L.trader}</th>
                    <th className={k.wide}>{L.team}</th>
                    <th className={k.lead}>{L.points}</th>
                    <th className={k.wide}>{L.days}</th>
                  </tr>
                </thead>
                <tbody>
                  {view.streak.map((r) => (
                    <tr key={r.trader} data-unranked={r.why ? '' : undefined}>
                      <td className={k.rankCell}>{r.rank}</td>
                      <td className={k.left}>
                        <span className={k.trader}>{r.trader}</span>
                        {r.why && <span className={k.why}>{r.why}</span>}
                      </td>
                      <td className={k.wide}>{r.team}</td>
                      <td className={k.lead}>{r.points}</td>
                      <td className={k.wide}>{r.days}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {view.dq.length > 0 && (
          <section className={`${s.card} ${k.board} ${c.section}`}>
            <div className={c.sectionHead}>
              <h2 className={c.sectionTitle}>{L.dq}</h2>
              <p className={c.sectionLine}>{L.dqLine}</p>
            </div>
            <div className={s.scroll}>
              <table className={k.table}>
                <thead>
                  <tr>
                    <th className={k.left}>{L.trader}</th>
                    <th className={k.left}>{L.reason}</th>
                    <th className={k.wide}>{L.team}</th>
                    <th className={k.wide}>{L.date}</th>
                  </tr>
                </thead>
                <tbody>
                  {view.dq.map((d) => (
                    <tr key={d.trader}>
                      <td className={k.left}>
                        <span className={k.trader}>{d.trader}</span>
                      </td>
                      <td className={`${k.left} ${c.reason}`}>{d.reason}</td>
                      <td className={k.wide}>{d.team}</td>
                      <td className={k.wide}>{d.date}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {view.final && (
          <section className={`${s.card} ${k.board} ${c.section}`}>
            <div className={c.sectionHead}>
              <h2 className={c.sectionTitle}>{L.paid}</h2>
            </div>
            {view.paid.length === 0 ? (
              <div className={s.empty}>
                <p>{L.paidEmpty}</p>
              </div>
            ) : (
              <div className={s.scroll}>
                <table className={k.table}>
                  <thead>
                    <tr>
                      <th className={k.left}>{L.trader}</th>
                      <th className={k.left}>{L.track}</th>
                      <th>{L.amount}</th>
                      <th className={k.wide}>{L.tx}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.paid.map((p) => (
                      <tr key={p.tx}>
                        <td className={k.left}>
                          <span className={k.trader}>{p.trader}</span>
                        </td>
                        <td className={k.left}>{p.track}</td>
                        <td>{p.amount}</td>
                        <td className={k.wide}>
                          <a className={c.txLink} href={p.href} target="_blank" rel="noopener noreferrer">
                            {p.tx} ↗
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        <p className={c.risk}>{view.head.risk}</p>
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}
