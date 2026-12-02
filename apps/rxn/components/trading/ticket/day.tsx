'use client';

import { useEffect, useId, useState } from 'react';
import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { DAY_LIMIT_NONE, dayLimitCheck, dayLimitCounts, dayLimitSet, dayLimitText, sanitizeDayLimit, tallyIsToday, type DayLimit, type DayLimitProblem } from '../../../engine/day-limit.ts';
import { useFormat, useT } from '@/i18n/client';
import type { T } from '@/i18n/t';
import { DAY_LIMIT } from '@/lib/network';
import { dayLimitKept, saveDayLimit, type DayLimitKept } from '@/lib/trading/day-limit-kept';
import { useTrading } from '@/lib/trading/store';
import type { DayView } from '@/lib/trading/tools/day';
import { useAway } from '../../away';
import d from './day.module.css';

/**
 * The account's day limit in the ticket, behind `RXN_DAY_LIMIT`: one line before the button — what is left
 * today, or «Off» with «Set» — and, a tap away, the limit itself: the most the account may lose in a day, trade in a
 * day, and the highest leverage, for this account on this device, with the line an agent's configuration takes
 * (`RXN_MCP_DAY_LIMIT`). Reached, a box says why in numbers, what happens at midnight and what still works; the ticket's
 * button stops on the same check (`useDayStop`). Nothing here decides: the check is the engine's (`engine/day-limit.ts`),
 * asked by the trade tools before every order that opens (`lib/trading/tools/day.ts`) — the line only says what they
 * read. Words: `i18n/messages/*\/limit.ts`.
 */

/** How often the day is read again while the ticket is in sight: the tools keep a read 15 s; a line needs no more. */
const READ_EVERY_MS = 30_000;

type DayState = Readonly<{
  owner: string | null;
  kept: DayLimitKept | null;
  view: DayView | null;
  reading: boolean;
  read: () => Promise<void>;
  save: (limit: DayLimit) => void;
}>;

/** The limit kept for the connected account and the day as the trade tools read it — one per page. */
export const useDay = create<DayState>((set, get) => ({
  owner: null,
  kept: null,
  view: null,
  reading: false,
  async read() {
    const owner = useTrading.getState().owner;
    if (!owner) return set({ owner: null, kept: null, view: null, reading: false });
    const kept = dayLimitKept(owner);
    set({ owner, kept, ...(get().owner !== owner ? { view: null } : {}) });
    const tools = useTrading.getState().tools();
    if (!tools || !dayLimitSet(kept.limit)) return set({ view: null, reading: false });
    set({ reading: true });
    const view = await tools.dayLimit().catch(() => null);
    if (useTrading.getState().owner === owner) set({ view, reading: false });
  },
  save(limit) {
    const owner = useTrading.getState().owner;
    if (!owner) return;
    set({ kept: saveDayLimit(owner, limit) });
    void get().read();
  },
}));

/** The kept limit and the day as last read — taken where the ticket's hooks are, before it knows its order. */
export function useDayLimitState(): Readonly<{ kept: DayLimitKept | null; view: DayView | null }> {
  return useDay(useShallow((st) => ({ kept: st.kept, view: st.view })));
}

/**
 * Whether the ticket's order stops on the day limit — the engine's check on the day the tools last read. Before the day is
 * read only the leverage ceiling is said here: the press asks the tools, which never let an unread day through.
 */
export function dayStopOf(state: Readonly<{ kept: DayLimitKept | null; view: DayView | null }>, action: Readonly<{ opens: boolean; valueUsd: number | null; leverage: number | null }>): DayLimitProblem | null {
  const { kept, view } = state;
  if (!DAY_LIMIT || !kept || !action.opens || !dayLimitSet(kept.limit)) return null;
  const now = Date.now();
  const tally = view?.tally ?? null;
  const limit = dayLimitCounts(kept.limit) && !tallyIsToday(tally, now) ? { ...DAY_LIMIT_NONE, leverage: kept.limit.leverage } : kept.limit;
  return dayLimitCheck(limit, tally, action, now).problem;
}

/** A limit's parts in words: «lose at most $100 a day · trade at most $50,000 a day · up to 5×». */
function partsOf(t: T<'limit'>, usd: (n: number) => string, limit: DayLimit): string {
  const parts = [limit.lossUsd !== null ? t('part.loss', { usd: usd(limit.lossUsd) }) : null, limit.volumeUsd !== null ? t('part.volume', { usd: usd(limit.volumeUsd) }) : null, limit.leverage !== null ? t('left.leverage', { x: `${limit.leverage}×` }) : null];
  return parts.filter(Boolean).join(' · ') || t('form.none');
}

export function DayLimitLine() {
  const t = useT('limit');
  const f = useFormat();
  const owner = useTrading((st) => st.owner);
  const agent = useTrading((st) => st.agent);
  const fills = useTrading((st) => st.fills);
  const { kept, view, reading } = useDay(useShallow((st) => ({ kept: st.kept, view: st.view, reading: st.reading })));
  const away = useAway();
  const [editing, setEditing] = useState(false);
  const panel = useId();
  /* Read again with a new account, a new key, and after every trade the page sees. */
  useEffect(() => void useDay.getState().read(), [owner, agent, fills]);
  useEffect(() => {
    if (away) return;
    const id = setInterval(() => void useDay.getState().read(), READ_EVERY_MS);
    return () => clearInterval(id);
  }, [away]);
  if (!owner) return null;
  /* A limit typed in whole dollars reads whole («$200»); what the day came to, to the cent; past $1 000, whole. */
  const usd = (n: number) => f.usd(n, Number.isInteger(n) || Math.abs(n) >= 1_000 ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {});
  const limit = kept?.limit ?? DAY_LIMIT_NONE;
  const set = dayLimitSet(limit);
  const standing = view?.standing ?? null;
  const counts = dayLimitCounts(limit);
  let line: string;
  if (!set) line = t('off');
  else if (counts && standing?.read && view?.tally) {
    const parts = [standing.lossLeft !== null ? t('left.loss', { usd: usd(standing.lossLeft) }) : null, standing.volumeLeft !== null ? t('left.volume', { usd: usd(standing.volumeLeft) }) : null, limit.leverage !== null ? t('left.leverage', { x: `${limit.leverage}×` }) : null];
    line = parts.filter(Boolean).join(' · ');
  } else if (counts && view && !standing?.read) line = t('unread');
  else if (counts && reading && agent) line = t('reading');
  else line = partsOf(t, usd, limit);
  const reached = standing?.reached ?? null;
  return (
    <div className={d.box} data-testid="day-limit">
      <div className={`${d.line} ${reached ? d.lineReached : ''}`}>
        <span className={d.say} data-testid="day-limit-say">
          <b>{t('title')}</b> <i aria-hidden="true">·</i> {line}
        </span>
        <button type="button" className={d.toggle} aria-expanded={editing} aria-controls={panel} data-testid="day-limit-edit" onClick={() => setEditing((on) => !on)}>
          {set ? t('edit') : t('set')}
        </button>
      </div>
      {reached && standing && (
        <div className={d.reached} role="status" data-testid="day-limit-reached">
          <b>{t('reached.title')}</b>
          <p>{reached === 'DAY_LOSS' ? t('reached.loss', { result: usd(standing.result ?? 0), limit: usd(limit.lossUsd ?? 0) }) : t('reached.volume', { volume: usd(standing.volume ?? 0), limit: usd(limit.volumeUsd ?? 0) })}</p>
          <p>{t('reached.tomorrow')}</p>
          <p className={d.quiet}>{t('reached.resting')}</p>
        </div>
      )}
      {kept?.next && <p className={d.quiet} data-testid="day-limit-waiting">{t('form.waiting', { parts: partsOf(t, usd, kept.next) })}</p>}
      {editing && <DayLimitForm id={panel} limit={kept?.next ?? limit} onDone={() => setEditing(false)} />}
    </div>
  );
}

const typed = (value: number | null) => (value === null ? '' : String(value));
/** What a field holds: digits and one point, as the ticket's own fields take them. */
const digits = (value: string) => value.replace(/,/g, '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');

function DayLimitForm({ id, limit, onDone }: { id: string; limit: DayLimit; onDone: () => void }) {
  const t = useT('limit');
  const [loss, setLoss] = useState(typed(limit.lossUsd));
  const [volume, setVolume] = useState(typed(limit.volumeUsd));
  const [leverage, setLeverage] = useState(typed(limit.leverage));
  const [copied, setCopied] = useState(false);
  const wanted = sanitizeDayLimit({ lossUsd: loss, volumeUsd: volume, leverage });
  const agentLine = `RXN_MCP_DAY_LIMIT=${dayLimitText(wanted)}`;
  const save = (next: DayLimit) => {
    useDay.getState().save(next);
    onDone();
  };
  const fields = [
    ['loss', t('form.loss'), loss, setLoss],
    ['volume', t('form.volume'), volume, setVolume],
    ['leverage', t('form.leverage'), leverage, setLeverage],
  ] as const;
  return (
    <section id={id} className={d.form} aria-label={t('form.title')} data-testid="day-limit-form">
      <h3>{t('form.title')}</h3>
      <p className={d.lead}>{t('form.lead')}</p>
      <div className={d.fields}>
        {fields.map(([name, label, value, onChange]) => (
          <label key={name} className={d.field}>
            <span>{label}</span>
            <input inputMode="decimal" autoComplete="off" spellCheck={false} placeholder={t('form.empty')} value={value} data-testid={`day-limit-${name}`} onChange={(e) => onChange(digits(e.target.value))} />
          </label>
        ))}
      </div>
      <ul className={d.notes}>
        <li>{t('form.counts')}</li>
        <li>{t('form.only')}</li>
        <li>{t('form.later')}</li>
      </ul>
      <div className={d.agent}>
        <span>{t('form.agent')}</span>
        <code data-testid="day-limit-agent-line">{agentLine}</code>
        <button
          type="button"
          className={d.quietButton}
          onClick={() => {
            void navigator.clipboard?.writeText(agentLine).then(
              () => setCopied(true),
              () => undefined,
            );
          }}
        >
          {copied ? t('form.copied') : t('form.copy')}
        </button>
      </div>
      <div className={d.acts}>
        <button type="button" className={d.save} data-testid="day-limit-save" onClick={() => save(wanted)}>
          {t('form.save')}
        </button>
        <button type="button" className={d.quietButton} onClick={onDone}>
          {t('form.cancel')}
        </button>
        {dayLimitSet(limit) && (
          <button type="button" className={d.quietButton} data-testid="day-limit-off" onClick={() => save(DAY_LIMIT_NONE)}>
            {t('form.turnOff')}
          </button>
        )}
      </div>
    </section>
  );
}
