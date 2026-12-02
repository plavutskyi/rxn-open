'use client';

import type { ReactNode } from 'react';
import { useFormat, useT } from '@/i18n/client';
import type { DcaParams } from '@/engine/bots/dca';
import { journalWhole, type JournalLine } from '@/lib/pilot/journal';
import { lineWords } from '@/lib/pilot/journal-words';
import type { PilotRun } from '@/lib/pilot/runner';
import { money } from '../grid/GridPanel';
import s from '../account/page.module.css';
import p from './pilot.module.css';

/**
 * What a bot's card is made of, live or in shadow — figures, not sentences (no wall of text,
 * no technical text on the page): the loss limit as a meter with its two parts and the costs
 * as four small figures; the journal as what happened, in the reader's words — the executor's own record, with its codes
 * and the chain of hashes, one press deeper.
 */

type Loss = Readonly<{ usd: number; share: number; lost: number; risk: number }>;

/** The loss limit used — a meter — and under it four figures: the deepest loss, what stands at risk to the stop, fees, funding. */
export function Stats({ loss, limit, fees, funding }: { loss: Loss; limit: number; fees: number; funding: number }) {
  const t = useT('pilot');
  const tb = useT('bots');
  const share = Math.round(loss.share * 100);
  return (
    <>
      <div>
        <p className={p.meterHead}>
          <span>{t('lossUsed')}</span>
          <b data-testid="pilot-loss-used">{t('lossUsedValue', { used: money(loss.usd), limit: money(limit) })}</b>
        </p>
        <div className={p.meter} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share} aria-label={t('lossUsed')}>
          <span style={{ width: `${share}%` }} />
        </div>
      </div>
      <dl className={p.stats} data-testid="pilot-stats">
        <div>
          <dt>{t('statLost')}</dt>
          <dd>{money(loss.lost)}</dd>
        </div>
        <div>
          <dt>{t('statRisk')}</dt>
          <dd className={loss.risk > 0 ? p.risk : undefined} data-testid="pilot-stat-risk">
            {money(loss.risk)}
          </dd>
        </div>
        <div>
          <dt>{tb('fees')}</dt>
          <dd>{money(fees)}</dd>
        </div>
        <div>
          <dt>{tb('funding')}</dt>
          <dd className={funding < -0.005 ? s.down : funding > 0.005 ? s.up : undefined}>{money(funding, true)}</dd>
        </div>
      </dl>
    </>
  );
}

/** A journal line in the reader's words, or null — a line of the executor's own bookkeeping (`lib/pilot/journal-words.ts`). */
function useLineText(run: PilotRun): (line: JournalLine) => string | null {
  const t = useT('pilot');
  const tb = useT('bots');
  const f = useFormat();
  const stopLine = run.bot === 'dca' ? (run.params as DcaParams).stopLine : null;
  const figure = (n: number) => f.number(n, { maximumFractionDigits: 8 });
  return (line) => {
    const words = lineWords(line, { bot: run.bot, stopLine });
    if (!words) return null;
    const values: Record<string, string | number> = {};
    for (const [key, value] of Object.entries(words.values)) {
      if (key === 'result') values[key] = money(Number(value), true);
      else if (key === 'fees') values[key] = money(Number(value));
      else if (key === 'price' || key === 'stop' || key === 'size') values[key] = figure(Number(value));
      else if (key === 'code' && words.key === 'lines.mandate') values[key] = tb('limitCode', { code: String(value) });
      else values[key] = value;
    }
    return words.ns === 'bots' ? tb(words.key as 'lines.start', values) : t(words.key as 'lines.settled', values);
  };
}

/**
 * The journal on a card: what happened, newest first, in words; and — one press deeper — every line as the executor
 * recorded it, each chained to the one before. A chain broken on this device is said at once.
 */
export function Journal({ run, children }: { run: PilotRun; children?: ReactNode }) {
  const t = useT('pilot');
  const f = useFormat();
  const say = useLineText(run);
  const time = (ms: number) => f.date(ms, { hour: '2-digit', minute: '2-digit' });
  const whole = journalWhole(run);
  /* The milestones the chain let go of — the start, the fills, the stops — are still what happened. */
  const earlier = run.marks.filter((m) => !run.journal.some((l) => l.hash === m.hash));
  const said = [...earlier, ...run.journal]
    .sort((a, b) => b.t - a.t)
    .flatMap((line) => {
      const text = say(line);
      return text ? [{ line, text }] : [];
    })
    .slice(0, 60);
  return (
    <details className={p.journal} data-testid="pilot-journal">
      <summary>
        {t('journal')} · {said.length}
      </summary>
      {!whole && <p className={p.warn}>{t('journalBroken')}</p>}
      {children}
      <ol>
        {said.map(({ line, text }) => (
          <li key={line.hash} data-what={line.what}>
            <time dateTime={new Date(line.t).toISOString()}>{time(line.t)}</time>
            <span>{text}</span>
          </li>
        ))}
      </ol>
      <details className={p.raw} data-testid="pilot-journal-raw">
        <summary>{t('journalRaw', { n: run.journal.length })}</summary>
        {whole && <p className={p.quiet}>{t('journalWhole')}</p>}
        <ol>
          {[...run.journal]
            .reverse()
            .slice(0, 60)
            .map((line) => (
              <li key={line.hash}>
                <time dateTime={new Date(line.t).toISOString()}>{time(line.t)}</time>
                <span>
                  {line.what}
                  {Object.keys(line.detail).length > 0 &&
                    ` · ${Object.entries(line.detail)
                      .filter(([, v]) => v !== null)
                      .map(([k, v]) => `${k} ${v}`)
                      .join(', ')}`}
                </span>
              </li>
            ))}
          {[...earlier].reverse().map((line) => (
            <li key={`m-${line.hash}`} className={p.mark}>
              <time dateTime={new Date(line.t).toISOString()}>{time(line.t)}</time>
              <span>
                {line.what} · {t('earlier')}
              </span>
            </li>
          ))}
        </ol>
      </details>
    </details>
  );
}

/** The last thing that held an order back, in the reader's words — never the signer's own English. */
export function LastRefusal({ run }: { run: PilotRun }) {
  const say = useLineText(run);
  if (!run.lastRefusal || run.status === 'stopped') return null;
  const line = [...run.journal].reverse().find((l) => l.what === 'refused' || l.what === 'stop_kept');
  const text = line ? say(line) : null;
  return text ? <p className={p.quiet}>{text}</p> : null;
}
