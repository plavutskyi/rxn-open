import type { Locale } from '@/i18n/config';
import type { LandingView } from '@/lib/cup/page';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import s from '../account/page.module.css';
import k from '../competitions/community.module.css';
import { PortfolioRoot, PortfolioWallet } from '../portfolio/Wallet';
import c from './cup.module.css';
import { CupJoin } from './CupJoin';
import { Head, Terms } from './Head';

const TRADES = process.env.NEXT_PUBLIC_RXN_TRADING === 'on';

/**
 * A team's rxn.gg/c/<code> while it is a team of the Community Cup: the landing of the cup for the people its
 * captain brings — the team's name, the cup's state and clock, one action by where the person stands (`CupJoin`), the
 * prize (or that there is none) and the terms in short, then the team's own table: every wallet that joined, the ones
 * that count first, the rest with why — while the teams gather before the first day, only who joined: no table, no
 * prize. The server draws it whole (`lib/cup/page.ts`); the browser adds the wallet. In a
 * build that trades, the bar holds the terminal's own wallet, so a phone connects here as it does in the terminal.
 */
export function CupLanding({ view, locale }: { view: LandingView; locale: Locale }) {
  const L = view.labels;
  return (
    <div className={s.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={null} wallet={TRADES ? <PortfolioWallet /> : undefined} />
      {TRADES && <PortfolioRoot />}

      <main className={s.main}>
        <Head head={view.head} name={view.team.name} facts={view.team.facts} countdown={view.countdown} />

        <div className={c.top}>
          <CupJoin code={view.code} words={view.join} block={view.block} members={view.members.map((m) => m.trader)} />
          <Terms head={view.head} locale={locale} />
        </div>

        <section className={`${s.card} ${k.board} ${c.section}`}>
          <div className={c.sectionHead}>
            <h2 className={c.sectionTitle}>{L.members}</h2>
          </div>
          {view.members.length === 0 ? (
            <div className={s.empty}>
              <p className={s.emptyTitle}>{L.empty}</p>
              <p>{L.emptyLine}</p>
            </div>
          ) : view.roster ? (
            // Gathering: who joined, shortened — results start with the cup.
            <ul className={c.roster}>
              {view.roster.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          ) : (
            <div className={s.scroll}>
              <table className={k.table}>
                <thead>
                  <tr>
                    <th className={k.rankCell}>{L.rank}</th>
                    <th className={k.left}>{L.trader}</th>
                    <th className={k.lead}>{L.ret}</th>
                    <th className={k.wide}>{L.pnl}</th>
                    <th className={k.wide}>{L.capital}</th>
                    <th className={k.wide}>{L.volume}</th>
                    <th className={k.wide}>{L.points}</th>
                  </tr>
                </thead>
                <tbody>
                  {view.members.map((m) => {
                    const tone = m.up === true ? s.up : m.up === false ? s.down : '';
                    return (
                      <tr key={m.trader} data-unranked={m.why ? '' : undefined}>
                        <td className={k.rankCell}>{m.rank}</td>
                        <td className={k.left}>
                          <span className={k.trader}>{m.trader}</span>
                          {m.why && <span className={k.why}>{m.reason ? `${m.why}: ${m.reason}` : m.why}</span>}
                        </td>
                        <td className={`${k.lead} ${tone}`}>{m.ret}</td>
                        <td className={`${k.wide} ${tone}`}>{m.pnl}</td>
                        <td className={k.wide}>{m.capital}</td>
                        <td className={k.wide}>{m.volume}</td>
                        <td className={k.wide}>{m.points}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {view.notes.length > 0 && <p className={k.notes}>{view.notes.join(' · ')}</p>}
        </section>

        <p className={c.risk}>{view.head.risk}</p>
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}
