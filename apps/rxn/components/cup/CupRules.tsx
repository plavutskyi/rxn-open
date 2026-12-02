import { localePath, type Locale } from '@/i18n/config';
import { CUP_PATH } from '@/lib/cup/flag';
import type { CupHead, RulesView } from '@/lib/cup/view';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import s from '../account/page.module.css';
import k from '../competitions/community.module.css';
import c from './cup.module.css';

/**
 * rxn.gg/cup/rules: the whole of the cup's rules on one page, in the reader's language — organiser, period, who
 * may take part, how to join, how it is counted, prizes (or that there are none), fair play, changes, risk, taxes, data,
 * disputes — with the rules' own numbers and the cup's dates in, and the dated changes at the end.
 */
export function CupRules({ head, rules, locale }: { head: CupHead; rules: RulesView; locale: Locale }) {
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={null} back={localePath(locale, CUP_PATH)} />
      <main className={s.main}>
        <header className={k.head}>
          <p className={k.kicker}>
            <a href={localePath(locale, CUP_PATH)} style={{ color: 'inherit', textDecoration: 'none' }}>
              {head.kicker}
            </a>
          </p>
          <h1 className={k.name}>{rules.title}</h1>
          <p className={k.facts}>
            <span>{head.status}</span>
            <span>{head.period}</span>
          </p>
          <p className={c.hook}>{rules.lead}</p>
        </header>
        <article className={c.rules}>
          {rules.sections.map((sec) => (
            <section key={sec.id} id={sec.id}>
              <h2>{sec.h}</h2>
              {sec.ps.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </section>
          ))}
          <section id="changes-log">
            <h2>{rules.changesTitle}</h2>
            {rules.changes.length === 0 ? (
              <p>{rules.noChanges}</p>
            ) : (
              <ul className={c.changes}>
                {rules.changes.map((ch) => (
                  <li key={`${ch.date}${ch.note}`}>
                    <strong>{ch.date}</strong> — {ch.note}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </article>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
