'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { alignmentOf, PLAN, type EntryAlignment, type Mirror, type MirrorBucket, type PlanEntry } from '../../engine/plan.ts';
import type { JournalRow } from '../../engine/trade-journal.ts';
import { TREND_FRAMES, type TrendFrame, type TrendWay } from '../../engine/trend.ts';
import type { ReplayTarget } from '../../engine/replay.ts';
import { useFormat, useLocale, useT } from '@/i18n/client';
import { entriesOf, useJournalEntries } from '@/lib/portfolio/journal-entries';
import { notesOf, useJournalNotes } from '@/lib/portfolio/journal-notes';
import { deviceOffset, gapOf, mirrorOfRows, rowsOf, useTraderJournal, visitShelf, weekUnfunded, type FundingState, type Headline } from '@/lib/portfolio/trader-journal';
import { fundingWhole, planVerdictSettled, resultLine } from '@/lib/portfolio/journal-result';
import { coinWord, priceWord, usdWord } from '@/lib/portfolio/view';
import { REPLAY } from '@/lib/replay/flag';
import type { ReplayOwner } from '../replay/ReplayButton';
import { Info } from '../Info';
import s from '../account/page.module.css';
import r from './receipt.module.css';
import j from './journal.module.css';

/** «Replay» on a closed trade: its own chunk, fetched only where the build names `NEXT_PUBLIC_RXN_REPLAY`. */
const ReplayButton = dynamic(() => import('../replay/ReplayButton').then((m) => m.ReplayButton), { ssr: false });

const FRAME_KEY = { '1h': 'h1', '4h': 'h4', '1d': 'd1' } as const satisfies Record<TrendFrame, string>;
const ARROW: Readonly<Record<TrendWay, string>> = { up: '↑', down: '↓', flat: '→' };
const WAY_TONE: Readonly<Record<TrendWay, string>> = { up: j.up, down: j.down, flat: j.flat };

const tone = (n: number) => (Math.abs(n) < 0.005 ? undefined : n > 0 ? s.up : s.down);

/** The journal of the account on screen: read once a visit, for the mirror and the list alike. */
function useJournal(address: string) {
  const locale = useLocale();
  const load = useTraderJournal((st) => st.load);
  useEffect(() => load(address, locale), [load, address, locale]);
  return useTraderJournal();
}

/** A count and what it made: «3» and «−$190.10» beside it. `pending` — not a verdict yet: a dash and why, no count. */
function Cell({ label, bucket, pending }: { label: string; bucket: MirrorBucket; pending?: string }) {
  if (pending)
    return (
      <div data-testid="mirror-plan-pending">
        <dt>{label}</dt>
        <dd>
          <span className={s.dim}>—</span>
          <small className={s.dim}>{pending}</small>
        </dd>
      </div>
    );
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {bucket.count}
        <small className={bucket.count ? tone(bucket.netUsd) : s.dim}>{bucket.count ? usdWord(bucket.netUsd, { sign: true }) : '—'}</small>
      </dd>
    </div>
  );
}

/**
 * The week's mirror on rxn.gg/portfolio: this week's closed trades in facts — with the trend and against it,
 * after the Guard, the plan kept and broken once there are plans — each a count and what it made after every fee and the
 * funding. Numbers only; how they are counted behind the «i». Drawn once every trade it counts is read.
 */
export function WeekMirror({ address }: { address: string }) {
  const t = useT('journal');
  const tp = useT('portfolio');
  const st = useJournal(address);
  const account = st.account;
  const plans = useJournalEntries((x) => x.kept);
  const entries = useMemo(() => entriesOf(plans, address), [plans, address]);
  /* The journal's rows, made once: the mirror counts them, and the plan's verdict asks which of them still wait. */
  const rows = useMemo(() => (account && account !== 'unread' ? rowsOf(account, st.ready, st.headlines ?? [], {}, visitShelf, entries) : null), [account, st.ready, st.headlines, entries]);
  const mirror: Mirror | null = useMemo(() => (account && account !== 'unread' && rows ? mirrorOfRows(account, st.ready, rows, st.at) : null), [account, st.ready, rows, st.at]);
  const gap = useMemo(() => (account && account !== 'unread' ? gapOf(account, st.at) : null), [account, st.at]);
  const unfunded = useMemo(() => (account && account !== 'unread' ? weekUnfunded(account, st.at) : null), [account, st.at]);
  const f = useFormat();
  const reading = !!account && account !== 'unread' && account.funding === 'reading';
  /* «Plan kept / broken» only once no planned trade of the week waits for its funding — a plan broken by its size waits
     for nothing: a verdict never turns after. */
  const settled = useMemo(() => !account || account === 'unread' || !rows || planVerdictSettled(rows, account.funded, account.funding, st.at, deviceOffset), [account, rows, st.at]);
  /* «After fees and funding» only once every trade the week counts carries its funding. */
  const withFunding = !reading && !!unfunded && unfunded.hip3 + unfunded.unread === 0;
  const about = (
    <Info label={t('mirror.about')} wide>
      {[t('mirror.about1'), t('mirror.about2'), t(withFunding ? 'mirror.about3' : 'mirror.about3Fees'), t('mirror.about5', { times: String(PLAN.brokenLoss) }), t('mirror.about4')].map((line) => (
        <span key={line} className={j.aboutLine}>
          {line}
        </span>
      ))}
    </Info>
  );
  const head = (sum: ReactNode = null) => (
    <div className={j.mirrorHead}>
      <h2 className={j.mirrorTitle}>{t('mirror.title')}</h2>
      {about}
      {sum}
    </div>
  );
  if (account === 'unread')
    return (
      <section className={`${s.card} ${j.mirror}`} data-testid="week-mirror">
        {head()}
        <p className={j.none}>{tp('unread')}</p>
      </section>
    );
  if (!mirror)
    return (
      <section className={`${s.card} ${j.mirror}`} aria-busy="true" data-testid="week-mirror">
        {head()}
        <div className={`${s.wait} ${j.wait}`} />
      </section>
    );
  const planned = mirror.kept.count + mirror.broken.count > 0;
  const missing = unfunded ? unfunded.hip3 + unfunded.unread : 0;
  const rest = [
    ['mixed', mirror.trend.mixed],
    ['unread', mirror.trend.unread],
  ] as const;
  return (
    <section className={`${s.card} ${j.mirror}`} data-testid="week-mirror">
      {head(
        <span className={j.mirrorSum} data-testid="mirror-sum">
          {t('mirror.closed')} <b>{mirror.closed.count}</b> · <b className={tone(mirror.closed.netUsd)}>{usdWord(mirror.closed.netUsd, { sign: true })}</b>
          {mirror.closed.count > 0 && (reading || missing > 0) && (
            <>
              {' '}
              <span className={`${j.chip} ${reading ? '' : j.warn}`} data-testid={reading ? 'mirror-funding-reading' : 'mirror-no-funding'}>
                {reading ? t('mirror.reading') : missing >= mirror.closed.count ? t('beforeFunding') : t('mirror.unfunded', { count: missing })}
              </span>
            </>
          )}
          {mirror.open > 0 && (
            <>
              {' '}
              · {t('mirror.open')} <b>{mirror.open}</b>
            </>
          )}
        </span>,
      )}
      {mirror.closed.count === 0 ? (
        <p className={j.none}>{t('mirror.none')}</p>
      ) : (
        <>
          <dl className={j.cells}>
            <Cell label={t('mirror.with')} bucket={mirror.trend.with} />
            <Cell label={t('mirror.against')} bucket={mirror.trend.against} />
            <Cell label={t('mirror.afterGuard')} bucket={mirror.afterGuard} />
            {planned && <Cell label={t('mirror.kept')} bucket={mirror.kept} pending={settled ? undefined : t('mirror.planPending')} />}
            {planned && <Cell label={t('mirror.broken')} bucket={mirror.broken} pending={settled ? undefined : t('mirror.planPending')} />}
          </dl>
          {rest.some(([, b]) => b.count > 0) && (
            <p className={j.rest}>
              {rest
                .filter(([, b]) => b.count > 0)
                .map(([k, b]) => (
                  <span key={k}>
                    {t(`mirror.${k}`)} {b.count} · <span className={tone(b.netUsd)}>{usdWord(b.netUsd, { sign: true })}</span>
                  </span>
                ))}
            </p>
          )}
        </>
      )}
      {(reading || missing > 0 || (gap && (gap.trades > 0 || gap.before !== null))) && (
        <p className={j.gap} data-testid="mirror-gap">
          {reading && <span>{t('fundingReading')}</span>}
          {!reading && unfunded && unfunded.unread > 0 && <span>{t('noFunding')}</span>}
          {!reading && unfunded && unfunded.hip3 > 0 && <span>{t('hip3Funding')}</span>}
          {gap && gap.trades > 0 && <span>{t('mirror.outside', { count: gap.trades })}</span>}
          {gap && gap.before !== null && <span>{t('mirror.before', { date: f.date(gap.before, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) })}</span>}
        </p>
      )}
    </section>
  );
}

/** The three lights of an entry: each frame's way as it stood, or a dot where it was not read. */
function Lights({ entry }: { entry: PlanEntry }) {
  const t = useT('journal');
  return (
    <span className={j.lights} role="img" aria-label={TREND_FRAMES.map((f) => `${t(`frames.${FRAME_KEY[f]}`)} ${t(`way.${entry.trend[f]?.way ?? 'unread'}`)}`).join(', ')}>
      {TREND_FRAMES.map((f) => {
        const way = entry.trend[f]?.way ?? null;
        return (
          <span key={f} className={j.light} aria-hidden="true">
            <b className={way ? WAY_TONE[way] : undefined}>{way ? ARROW[way] : '·'}</b>
            {t(`frames.${FRAME_KEY[f]}`)}
          </span>
        );
      })}
    </span>
  );
}

const ALIGN_TONE: Readonly<Record<EntryAlignment, string | undefined>> = { with: undefined, against: j.warn, mixed: undefined, unread: undefined };

/** The person's own line: one line, kept on this device by the wallet; empty takes it away. */
function NoteEditor({ address, row, onDone }: { address: string; row: JournalRow; onDone: () => void }) {
  const t = useT('journal');
  const write = useJournalNotes((st) => st.write);
  const [text, setText] = useState(row.entry.note ?? '');
  return (
    <form
      className={j.editor}
      onSubmit={(event) => {
        event.preventDefault();
        write(address, row.noteId, text, row.noteFrom);
        onDone();
      }}
    >
      <input className={j.input} value={text} maxLength={PLAN.noteMax} onChange={(event) => setText(event.target.value)} placeholder={t('placeholder')} aria-label={t('note')} autoFocus data-testid="journal-note-input" />
      <button type="submit" className={j.textBtn} data-testid="journal-note-save">
        {t('save')}
      </button>
      <button type="button" className={j.textBtn} onClick={onDone}>
        {t('cancel')}
      </button>
    </form>
  );
}

/** An entry opened: the market at the entry, the checks that stood, the plan, the hour's headlines, the replay and the line. */
function EntryCard({ row, address, own, replay, headlines, funded, funding }: { row: JournalRow; address: string; own: ReplayOwner | null; replay: ReplayTarget | null; headlines: ReadonlyMap<string, Headline>; funded: ReadonlySet<string>; funding: FundingState }) {
  const t = useT('journal');
  const saved = useJournalNotes((st) => st.saved);
  const [editing, setEditing] = useState(false);
  const { entry, trade } = row;
  const align = alignmentOf(entry.side, entry.trend);
  const news = entry.news.map((id) => headlines.get(id)).filter((h): h is Headline => !!h);
  return (
    <div className={j.card} data-testid="journal-entry">
      <dl className={j.facts}>
        <div>
          <dt>{t('entry')}</dt>
          <dd>{priceWord(entry.price)}</dd>
        </div>
        <div>
          <dt>{t('funding')}</dt>
          <dd>{entry.fundingHourly === null ? '—' : t('fundingRate', { rate: `${(entry.fundingHourly * 100).toFixed(4)}%` })}</dd>
        </div>
        <div>
          <dt>{t('trend')}</dt>
          <dd>
            {TREND_FRAMES.map((f) => {
              const read = entry.trend[f];
              return (
                <span key={f} className={read ? WAY_TONE[read.way] : j.flat}>
                  {t(`frames.${FRAME_KEY[f]}`)} {read ? ARROW[read.way] : '·'}
                </span>
              );
            })}
          </dd>
        </div>
        {trade.closedAt !== null && (
          <div className={j.planFact} data-testid="journal-result">
            <dt>{t('result')}</dt>
            <dd>{resultLine(t, trade, funded, funding)}</dd>
          </div>
        )}
        <div className={j.planFact}>
          <dt>{t('plan')}</dt>
          <dd>{entry.plan ? t('planLine', { why: t(`why.${entry.plan.why}`), stop: priceWord(entry.plan.stop), risk: usdWord(entry.plan.riskUsd) }) : <span className={s.dim}>{t('noPlan')}</span>}</dd>
        </div>
      </dl>
      <div className={j.chips}>
        <span className={`${j.chip} ${ALIGN_TONE[align] ?? ''}`} data-testid="journal-align">
          {t(`align.${align}`)}
        </span>
        {entry.checks
          .filter((c) => c !== 'AGAINST_TREND')
          .map((c) => (
            <span key={c} className={`${j.chip} ${j.warn}`}>
              {t(`checks.${c}`)}
            </span>
          ))}
      </div>
      <div>
        <p className={j.label}>{t('news')}</p>
        {news.length ? (
          <ul className={j.news}>
            {news.map((h) => (
              <li key={h.id}>
                {h.href ? (
                  <a href={h.href} data-ref>
                    {h.title}
                  </a>
                ) : (
                  <span>{h.title}</span>
                )}
                {h.sources.length > 0 && (
                  <span className={j.source}>
                    {h.sources.map((src, i) =>
                      src.url ? (
                        <a key={`${i}:${src.url}`} href={src.url} target="_blank" rel="noopener noreferrer">
                          {src.name}
                        </a>
                      ) : (
                        <span key={`${i}:${src.name}`}>{src.name}</span>
                      ),
                    )}
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className={j.quiet}>{t('noNews')}</p>
        )}
      </div>
      {entry.note && !editing && (
        <div>
          <p className={j.label}>{t('note')}</p>
          <p className={j.mine} data-testid="journal-note">
            {entry.note}
          </p>
        </div>
      )}
      {editing ? (
        <NoteEditor address={address} row={row} onDone={() => setEditing(false)} />
      ) : (
        (own || (REPLAY && replay)) && (
          <div className={j.actions}>
            {REPLAY && own && replay ? <ReplayButton owner={own} target={replay} /> : null}
            {own && (
              <button type="button" className={j.textBtn} onClick={() => setEditing(true)} data-testid="journal-note-add">
                {entry.note ? t('edit') : t('add')}
              </button>
            )}
          </div>
        )
      )}
      {editing && !saved && <p className={j.foot}>{t('notSaved')}</p>}
    </div>
  );
}

/**
 * The Journal's «Trades» on rxn.gg/portfolio: the person's own trades of the last 30 days, newest first —
 * wherever they were made — each with the market at its entry: the trend on every frame, the price, the hour's funding
 * and headlines. A tap opens the entry; on one's own account a line of one's own may be added, kept on this device.
 * `own` — the account is the person's own (never one looked up): only then the line and «Replay».
 */
export function TraderJournalList({ address, own }: { address: string; own: ReplayOwner | null }) {
  const t = useT('journal');
  const tp = useT('portfolio');
  const f = useFormat();
  const st = useJournal(address);
  const kept = useJournalNotes((x) => x.kept);
  const [open, setOpen] = useState<string | null>(null);
  const account = st.account;
  const notes = useMemo(() => (own ? notesOf(kept, address) : {}), [kept, address, own]);
  /* The plan each trade was opened with, as the ticket kept it at the press on this device. */
  const plans = useJournalEntries((x) => x.kept);
  const entries = useMemo(() => entriesOf(plans, address), [plans, address]);
  const rows = useMemo(() => (account && account !== 'unread' ? new Map(rowsOf(account, st.ready, st.headlines ?? [], notes, visitShelf, entries).map((row) => [row.trade.id, row])) : null), [account, st.ready, st.headlines, notes, entries]);
  const headlines = useMemo(() => new Map((st.headlines ?? []).map((h) => [h.id, h])), [st.headlines]);
  if (account === 'unread') return <p className={r.empty}>{tp('unread')}</p>;
  if (!account || !rows) return <p className={r.empty} aria-busy="true" />;
  if (!account.own.length) return <p className={r.empty}>{t('empty')}</p>;
  const shown = account.own.slice(0, st.shown);
  return (
    <div className={`${r.list} ${r.framed}`} data-testid="trader-journal">
      <p className={r.lead}>
        {t('lead')} {own && <span className={r.dim}>{t('device')}</span>}
      </p>
      {account.funding === 'reading' && (
        <p className={j.foot} data-testid="journal-funding-reading">
          {t('fundingReading')}
        </p>
      )}
      {account.funding === 'partial' && (
        <p className={j.alert} data-testid="journal-no-funding">
          {t('noFunding')}
        </p>
      )}
      <ul className={r.items}>
        {shown.map(({ trade }) => {
          const row = rows.get(trade.id);
          if (!row) return <li key={trade.id} className={r.item}><div className={`${s.wait} ${j.skeleton}`} aria-busy="true" /></li>;
          const isOpen = open === trade.id;
          return (
            <li key={trade.id} className={r.item} data-testid="journal-row">
              <button type="button" className={`${r.summary} ${j.row}`} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : trade.id)}>
                <span className={r.market}>
                  <span className={`${r.mark} ${trade.side === 'short' ? r.markShort : ''}`} aria-hidden="true" />
                  {coinWord(trade.coin)}
                  <span className={r.dim}>{tp(trade.side)}</span>
                </span>
                <span className={`${r.when} ${j.rowWhen}`}>{f.date(trade.openedAt, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                <Lights entry={row.entry} />
                <span className={j.net}>
                  {trade.closedAt === null ? (
                    <span className={j.openWord}>{t('open')}</span>
                  ) : (
                    <>
                      <span className={`${j.netValue} ${tone(trade.net) ?? ''}`}>{usdWord(trade.net, { sign: true })}</span>
                      {!fundingWhole(trade, account.funded) && account.funding !== 'reading' && (
                        <small className={j.unfunded} data-testid="journal-before-funding">
                          {t('beforeFunding')}
                        </small>
                      )}
                    </>
                  )}
                </span>
              </button>
              {row.entry.note && !isOpen && <p className={j.noteLine}>{row.entry.note}</p>}
              {isOpen && <EntryCard row={row} address={address} own={own} replay={account.replays.get(trade.id) ?? null} headlines={headlines} funded={account.funded} funding={account.funding} />}
            </li>
          );
        })}
      </ul>
      {account.own.length > st.shown && (
        <button type="button" className={r.more} onClick={st.more}>
          {t('more')} · {shown.length} / {account.own.length}
        </button>
      )}
      {st.partial && <p className={j.foot}>{t('partial')}</p>}
      {account.capped && <p className={j.foot}>{t('capped')}</p>}
    </div>
  );
}
