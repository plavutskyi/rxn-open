import { localePath, type Locale } from '@/i18n/config';
import type { CupHead } from '@/lib/cup/view';
import k from '../competitions/community.module.css';
import c from './cup.module.css';
import { Countdown, type CountdownWords } from './Countdown';

const PHASE: Readonly<Record<CupHead['phase'], string>> = { soon: 'soon', held: 'ended', live: 'live', review: 'ended', final: 'ended' };

/** The head of every page of the cup: kicker, name, its state with the clock, the facts, the one line it is about. */
export function Head({ head, name, facts, countdown }: { head: CupHead; name: string; facts: readonly string[]; countdown: CountdownWords }) {
  return (
    <header className={k.head}>
      <p className={k.kicker}>{head.kicker}</p>
      {/* A team's name is its community's own words, as written. */}
      <h1 className={k.name}>{name}</h1>
      <p className={k.facts}>
        <span className={`${k.status} ${k[PHASE[head.phase]] ?? ''}`}>{head.status}</span>
        {head.countdown && <Countdown to={head.countdown.to} mode={head.countdown.mode} words={countdown} />}
        <span>{head.period}</span>
        {facts.map((f) => (
          <span key={f}>{f}</span>
        ))}
      </p>
      <p className={c.hook}>{head.hook}</p>
      {/* Before the first day — what the cup needs to start; held — why it did not. */}
      {head.start && <p className={c.start}>{head.start}</p>}
    </header>
  );
}

/**
 * The prize — or the plain line that there is none, or nothing while the teams gather — and the terms in short, with the
 * way to the rules and the table.
 */
export function Terms({ head, locale, table = true }: { head: CupHead; locale: Locale; table?: boolean }) {
  return (
    <aside className={`${c.terms}`} aria-label={head.termsTitle}>
      {head.prize === null ? null : 'none' in head.prize ? (
        <p className={c.noPrize}>{head.prize.none}</p>
      ) : (
        <div className={c.prize}>
          <strong>{head.prize.title}</strong>
          {head.prize.lines.map((line) => (
            <span key={line} className={c.prizeLine}>
              {line}
            </span>
          ))}
          <span className={k.fine}>{head.prize.paid}</span>
        </div>
      )}
      <p className={c.termsTitle}>{head.termsTitle}</p>
      <ul>
        {head.terms.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p className={c.links}>
        <a href={localePath(locale, head.links.rules.href)}>{head.links.rules.label} →</a>
        {table && <a href={localePath(locale, head.links.table.href)}>{head.links.table.label} →</a>}
      </p>
    </aside>
  );
}
