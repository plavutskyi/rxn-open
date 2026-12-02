import type { Locale } from '@/i18n/config';
import type { LeagueWords, PageView } from '@/lib/league/page';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import s from '../account/page.module.css';
import { Board } from './Board';
import m from './league.module.css';

/**
 * rxn.gg/rewards/league — leagues and the free RXN Challenge: two tabs, the Practice league (on Demo, no
 * wallet) and the live league (the person's own Hyperliquid account, one signature); the person's group this week with
 * the lines that go up and down, their own week and the Challenge beside it; the tiers; the rules behind «i». The server
 * draws the rules for everyone (`lib/league/page.ts`); the browser adds only the person's own (`Board`). A prize is named
 * only on a day one is set for; no trade is asked for anywhere on it.
 */
export function League({ view, words, locale }: { view: PageView; words: LeagueWords; locale: Locale }) {
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, k: string) => (k in values ? String(values[k]) : all));
  return (
    <div className={s.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={null} quiet />

      <main className={s.main}>
        <header className={m.headTop}>
          <p className={m.kicker}>{words.kicker}</p>
          <h1 className={m.title}>{words.title}</h1>
          <p className={m.lead}>{words.lead}</p>
        </header>

        <Board view={view} words={words} />

        <details className={s.details}>
          <summary>
            <span className={s.i} aria-hidden="true">
              i
            </span>
            {words.rules}
          </summary>
          <ul>
            {[
              fill(words.rule1, { size: view.rules.groupSize }),
              words.rule2,
              fill(words.rule3, { days: view.rules.minActiveDays }),
              fill(words.rule4, { pct: pct(view.rules.maxDrawdown) }),
              fill(words.rule5, { up: view.rules.up }),
              words.rule6,
              words.rule7,
              words.rule8,
            ].map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}
