import type { CreatorPageView } from '@/lib/creator-program/page';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import a from '../account/page.module.css';
import s from './giveaway.module.css';

/**
 * rxn.gg/creators — the creator programme: paid for traders, never for posts. The title and one button to the
 * partner cabinet, where the application is signed; what a creator gets and who can be one, side by side; the three
 * steps; the rules; where it does not run. Drawn whole on the server (`lib/creator-program/page.ts`), no script.
 */
export function CreatorProgram({ view }: { view: CreatorPageView }) {
  return (
    <div className={a.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={null} quiet />

      <main className={a.main}>
        <header className={s.head}>
          <p className={s.kicker}>{view.kicker}</p>
          <h1 className={s.title}>{view.title}</h1>
          <p className={s.lead}>{view.lead}</p>
          <a className={`${a.go} ${s.cta}`} href={view.applyHref}>
            {view.apply}
          </a>
          <p className={s.dim}>{view.applyLine}</p>
        </header>

        <div className={s.two}>
          <section className={a.card} aria-labelledby="get">
            <h2 id="get" className={s.h2}>
              {view.get.title}
            </h2>
            <ul className={`${s.gets} ${s.firstStrong}`}>
              {view.get.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
          <section className={a.card} aria-labelledby="who">
            <h2 id="who" className={s.h2}>
              {view.who.title}
            </h2>
            <ul className={s.gets}>
              {view.who.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        </div>

        <section className={s.section} aria-labelledby="steps">
          <h2 id="steps" className={s.h2}>
            {view.steps.title}
          </h2>
          <ol className={s.steps}>
            {view.steps.list.map((step, i) => (
              <li key={step.title} className={`${a.card} ${s.step}`}>
                <span className={s.num} aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <b>{step.title}</b>
                <span className={s.dim}>{step.line}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className={`${a.card} ${s.fair}`} aria-labelledby="rules">
          <h2 id="rules" className={s.h2}>
            {view.rules.title}
          </h2>
          <ul className={s.gets}>
            {view.rules.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>

        <section className={`${a.card} ${s.closed}`} aria-labelledby="closed">
          <h2 id="closed" className={s.h2}>
            {view.closed.title}
          </h2>
          <p className={s.para}>{view.closed.line}</p>
          <ul className={s.places}>
            {view.closed.places.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p className={s.dim}>
            {view.closed.law}
            {view.closed.gap}
            <a href={view.closed.href}>{view.closed.link}</a>
            {view.closed.end}
          </p>
        </section>

        <p className={`${s.dim} ${s.oneDay}`}>{view.fine}</p>
      </main>

      <SiteFooter />
    </div>
  );
}
