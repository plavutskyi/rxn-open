import type { Locale } from '@/i18n/config';
import type { BoardWords, PageView } from '@/lib/missions/page';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { PortfolioRoot, PortfolioWallet } from '../portfolio/Wallet';
import s from '../account/page.module.css';
import { Board } from './Board';
import m from './missions.module.css';

/** A build that trades has the terminal's wallet in the bar; one that does not keeps the bar's own Connect. */
const TRADES = process.env.NEXT_PUBLIC_RXN_TRADING === 'on';

/**
 * rxn.gg/rewards/missions — missions, XP and levels, under the title and one line the account pages
 * share (Earn, Rewards): the level and its XP bar on top, the missions in their groups (Start · Learn · Daily · Invite)
 * each one row with its Verify, the ones the server cannot check yet one quiet line, then what levels unlock, the rewards
 * that are «soon» and the XP journal behind one disclosure and the rules behind «i». The server draws the missions for
 * everyone (`lib/missions/page.ts`); the browser adds only the wallet's own (`Board`). The bar carries the terminal's own
 * wallet, as on rxn.gg/bots: the sign-in's wallet window is its window — the browser's wallets and WalletConnect. No
 * trade is asked for anywhere on it.
 */
export function Missions({ view, words, locale }: { view: PageView; words: BoardWords; locale: Locale }) {
  return (
    <div className={s.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. The
          page's one orange action is «Sign in with wallet»: the bar's Deposit stays, quiet, while it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}.rb .rb-dep{background:rgba(238,241,255,.05);color:#eef1ff!important;box-shadow:inset 0 0 0 1px rgba(238,241,255,.14)}.rb .rb-dep:hover{filter:none;background:rgba(238,241,255,.1)}'}</style>
      <SiteHeader here={null} wallet={TRADES ? <PortfolioWallet /> : undefined} />
      {TRADES && <PortfolioRoot />}

      <main className={s.main}>
        <div className={s.top}>
          <div>
            <h1 className={s.h1}>{words.kicker}</h1>
            <p className={s.sub}>{words.lead}</p>
          </div>
        </div>

        <Board view={view} words={words} />

        <details className={`${s.details} ${m.rules}`}>
          <summary>
            <span className={s.i} aria-hidden="true">
              i
            </span>
            {words.rules}
          </summary>
          <ul>
            {[words.rule1, words.rule2, words.rule3, words.rule4, words.rule5].map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}
