import type { Locale } from '@/i18n/config';
import type { JoinWords } from '@/lib/competitions/page';
import type { PageView } from '@/lib/competitions/view';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import s from '../account/page.module.css';
import { Live } from './Live';
import c from './community.module.css';

/**
 * rxn.gg/c/<code> — a community's own competition: its name and dates over the page, one action («Join» — a
 * signature, no money), the table of the traders who joined, the rules behind «i». The server draws it whole from the
 * table it read (`lib/competitions/page.ts`); the browser adds only the wallet: the join, and the reader's own row.
 */
export function Community({ view, words, locale }: { view: PageView; words: JoinWords; locale: Locale }) {
  return (
    <div className={s.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={null} quiet />

      <main className={s.main}>
        <header className={c.head}>
          <p className={c.kicker}>{view.kicker}</p>
          {/* The community's own words, as written. */}
          <h1 className={c.name}>{view.name}</h1>
          <p className={c.facts}>
            <span className={`${c.status} ${c[view.phase]}`}>{view.status}</span>
            <span>{view.period}</span>
            <span>{view.people}</span>
            <span>{view.rankedBy}</span>
            {view.host && <span>{view.host}</span>}
          </p>
        </header>

        <Live view={view} words={words} />

        <details className={s.details}>
          <summary>
            <span className={s.i} aria-hidden="true">
              i
            </span>
            {view.rulesTitle}
          </summary>
          <ul>
            {view.rules.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
        <p className={c.past}>{view.past}</p>
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}
