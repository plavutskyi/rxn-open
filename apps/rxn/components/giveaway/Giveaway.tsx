import type { PageView, RoundView } from '@/lib/giveaway/page';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import a from '../account/page.module.css';
import s from './giveaway.module.css';

/**
 * rxn.gg/giveaway — the monthly giveaway on X: what to do to enter and one button to RXN's X; the rounds not
 * drawn yet with their days, prize, the seed's hash and the beacon's drand round (and once frozen, the list and its
 * hash); how the winner is drawn, the formula behind one tap; the past winners, each round's seed, beacon, list, check
 * and protocol behind one tap; where it does not run; the rules behind «i». Drawn whole on the server
 * (`lib/giveaway/page.ts`): no script, nothing of the reader's.
 */

function Hash({ label, value }: { label: string; value: string }) {
  return (
    <div className={s.hash}>
      <span className={s.hashLabel}>{label}</span>
      <code className={s.mono}>{value}</code>
    </div>
  );
}

function Round({ r, view, lead }: { r: RoundView; view: PageView; lead: boolean }) {
  const { labels } = view;
  return (
    <section className={`${a.card} ${s.round} ${lead ? s.lead : ''}`} aria-label={r.name}>
      <div className={s.roundHead}>
        <h2 className={s.roundName}>{r.name}</h2>
        <span className={`${s.chip} ${r.phase === 'open' ? s.chipOn : ''}`}>{r.phaseLabel}</span>
      </div>
      <dl className={s.facts}>
        <div>
          <dt>{r.dates}</dt>
          <dd>{r.closes ?? r.entries ?? '—'}</dd>
          {r.closes && r.entries ? <dd className={s.sub}>{r.entries}</dd> : null}
        </div>
        <div>
          <dt>{labels.prize}</dt>
          <dd className={s.prize}>{r.prize}</dd>
        </div>
        {r.winners.length > 0 ? (
          <div>
            <dt>{r.winners.length > 1 ? labels.winners : labels.winner}</dt>
            <dd className={s.winners}>
              {r.winners.map((w) => (
                <a key={w.handle} href={w.href} target="_blank" rel="noopener noreferrer" title={w.place}>
                  {w.handle}
                </a>
              ))}
            </dd>
          </div>
        ) : null}
      </dl>
      {r.passed.map((line) => (
        <p key={line.text} className={s.passed}>
          {line.text}
          {line.proof ? (
            <>
              {' '}
              <a className={s.proof} href={line.proof} target="_blank" rel="noopener noreferrer nofollow">
                {labels.proof} ↗
              </a>
            </>
          ) : null}
        </p>
      ))}
      <Hash label={labels.commit} value={r.commit} />
      <div className={s.hash}>
        <span className={s.hashLabel}>{labels.beacon}</span>
        <a className={s.beaconLink} href={r.beaconHref} target="_blank" rel="noopener noreferrer">
          {r.beacon} ↗
        </a>
      </div>
      {!r.seed && r.listHash ? <Hash label={labels.listHash} value={r.listHash} /> : null}
      {!r.seed && r.list ? (
        <p className={s.listLink}>
          <a href={r.list} target="_blank" rel="noopener">
            {labels.list} ↗
          </a>
          {r.entries && <span> · {r.entries}</span>}
        </p>
      ) : null}
      {(r.seed || r.protocol.length > 0) && (
        <details className={s.more}>
          <summary>{labels.protocol}</summary>
          <div className={s.moreBody}>
            {r.seed && <Hash label={labels.seed} value={r.seed} />}
            {r.beaconValue && <Hash label={labels.beaconValue} value={r.beaconValue} />}
            {r.seed && r.listHash && <Hash label={labels.listHash} value={r.listHash} />}
            {r.seed && r.list && (
              <p className={s.listLink}>
                <a href={r.list} target="_blank" rel="noopener">
                  {labels.list} ↗
                </a>
                {r.entries && <span> · {r.entries}</span>}
              </p>
            )}
            {r.check && (
              <>
                <p className={`${s.hashLabel} ${s.checkTitle}`}>{labels.check}</p>
                <pre className={s.code}>{r.check}</pre>
              </>
            )}
            <ol className={s.notes}>
              {r.protocol.map((n, i) => (
                <li key={i}>
                  <span className={s.noteAt}>{n.at}</span>
                  <span className={s.noteText}>{n.text}</span>
                </li>
              ))}
            </ol>
            {r.holds && <p className={s.holds}>{r.holds}</p>}
          </div>
        </details>
      )}
    </section>
  );
}

export function Giveaway({ view }: { view: PageView }) {
  return (
    <div className={a.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={null} quiet />

      <main className={a.main}>
        <header className={s.head}>
          <p className={s.kicker}>{view.kicker}</p>
          <h1 className={s.title}>{view.title}</h1>
          <p className={s.lead}>{view.lead}</p>
          <a className={`${a.go} ${s.cta}`} href={view.xHref} target="_blank" rel="noopener noreferrer">
            {view.openX} ↗
          </a>
        </header>

        {view.current.length > 0 ? (
          view.current.map((r) => <Round key={r.month} r={r} view={view} lead />)
        ) : (
          <section className={`${a.card} ${s.round}`}>
            <p className={s.empty}>{view.noRound}</p>
          </section>
        )}

        <section className={s.section} aria-labelledby="how">
          <h2 id="how" className={s.h2}>
            {view.how.title}
          </h2>
          <ol className={s.steps}>
            {view.how.steps.map((step, i) => (
              <li key={step.title} className={`${a.card} ${s.step}`}>
                <span className={s.num} aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <b>{step.title}</b>
                <span className={s.dim}>{step.line}</span>
              </li>
            ))}
          </ol>
          <p className={s.oneDay}>{view.how.oneDay}</p>
        </section>

        <section className={`${a.card} ${s.fair}`} aria-labelledby="fair">
          <h2 id="fair" className={s.h2}>
            {view.fair.title}
          </h2>
          {view.fair.lines.map((line) => (
            <p key={line} className={s.para}>
              {line}
            </p>
          ))}
          <details className={s.more}>
            <summary>{view.fair.formulaTitle}</summary>
            <div className={s.moreBody}>
              <pre className={s.code}>{view.fair.formula}</pre>
              <p className={s.para}>
                <b>{view.fair.checkTitle}.</b> {view.fair.checkLine}
              </p>
              <pre className={s.code}>{view.fair.check}</pre>
            </div>
          </details>
        </section>

        <section className={s.section} aria-labelledby="past">
          <h2 id="past" className={s.h2}>
            {view.past.title}
          </h2>
          {view.past.rounds.length === 0 ? (
            <p className={s.dim}>{view.past.none}</p>
          ) : (
            <div className={s.past}>
              {view.past.rounds.map((r) => (
                <Round key={r.month} r={r} view={view} lead={false} />
              ))}
            </div>
          )}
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

        <details className={a.details}>
          <summary>
            <span className={a.i} aria-hidden="true">
              i
            </span>
            {view.rules.title}
          </summary>
          <ul>
            {view.rules.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
      </main>

      <SiteFooter />
    </div>
  );
}
