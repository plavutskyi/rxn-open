'use client';

import { useCallback, useEffect, useState } from 'react';
import { LOCALE_INFO, type Locale } from '@/i18n/config';
import { formatOf } from '@/i18n/format';
import { format } from '@/i18n/icu';
import { agentsReading, aggState, STATUS_PARTS, STATUS_TONE, tradingStates, type RegistryState, type StatusPart, type StatusState } from '@/lib/company/model';
import { HL } from '@/lib/network';
import s from './company.module.css';

/** The words the board says, handed down by the page: the company's words never ride in the browser's dictionary. */
export type BoardWords = Readonly<{
  parts: Readonly<Record<StatusPart, Readonly<{ name: string; line: string }>>>;
  states: Readonly<Record<StatusState, string>>;
  summary: Readonly<Record<'checking' | 'ok' | 'limited' | 'down', string>>;
  through: string;
  checked: string;
  again: string;
  /** The registry's words (`docs.states`): «AI agents» says its state in them. */
  registry: Readonly<Record<RegistryState, string>>;
}>;

type Reading = Readonly<{ state: StatusState; detail?: string; label?: string }>;
type Board = Readonly<Record<StatusPart, Reading>>;

/** How long a check may take before it counts as not answering. */
const WAIT_MS = 8_000;

async function timed(input: string, init: RequestInit = {}): Promise<{ status: number; body: unknown }> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), WAIT_MS);
  try {
    const response = await fetch(input, { cache: 'no-store', ...init, signal: stop.signal });
    const type = response.headers.get('content-type') ?? '';
    const body = type.includes('json') ? await response.json().catch(() => null) : null;
    return { status: response.status, body };
  } finally {
    clearTimeout(timer);
  }
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * rxn.gg/status's board: each part checked from the reader's browser as the page opens — rxn.gg itself, RXN's
 * server on trading and agents, Hyperliquid's API with a book, AGG with a read through RXN's server, the season's snapshot — and
 * Predictions as this build offers them. A check that fails or takes longer than `WAIT_MS` says «not answering»; nothing
 * is assumed. «Check again» runs them all once more.
 */
export function StatusBoard({ locale, words, predictions, agents }: { locale: Locale; words: BoardWords; predictions: StatusState; agents: RegistryState }) {
  const intl = LOCALE_INFO[locale].intl;
  const f = formatOf(locale);
  const waiting: Board = Object.fromEntries(STATUS_PARTS.map((part) => [part, { state: part === 'predictions' ? predictions : 'checking' }])) as Board;
  const [board, setBoard] = useState<Board>(waiting);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const [running, setRunning] = useState(false);

  const run = useCallback(async () => {
    setRunning(true);
    setBoard(waiting);
    const put = (part: StatusPart, reading: Reading) => setBoard((b) => ({ ...b, [part]: reading }));
    const down: Reading = { state: 'down' };
    await Promise.all([
      timed('/', { method: 'HEAD' }).then(
        (r) => put('site', r.status < 400 ? { state: 'up' } : down),
        () => put('site', down),
      ),
      timed('/api/trading?op=config').then(
        (r) => {
          const states = tradingStates(r.status, r.body);
          put('trading', { state: states.trading });
          const said = agentsReading(states.agents, agents);
          put('agents', { state: said.state, label: said.registry ? words.registry[said.registry] : undefined });
        },
        () => {
          put('trading', down);
          put('agents', down);
        },
      ),
      timed(HL.info, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'l2Book', coin: 'BTC' }) }).then(
        (r) => {
          const levels = (r.body as { levels?: unknown } | null)?.levels;
          put('hyperliquid', r.status === 200 && Array.isArray(levels) ? { state: 'up' } : down);
        },
        () => put('hyperliquid', down),
      ),
      predictions === 'off'
        ? Promise.resolve(put('agg', { state: 'off' }))
        : timed('/api/predictions/agg/status').then(
            async (r) => {
              const state = aggState(r.status, r.body);
              if (state !== 'open' && state !== 'read') return put('agg', { state });
              // RXN's server says AGG is on: AGG itself must answer a read too, through the same route a page reads.
              try {
                const probe = await timed('/api/predictions/agg/categories');
                put('agg', probe.status === 200 ? { state } : down);
              } catch {
                put('agg', down);
              }
            },
            () => put('agg', down),
          ),
      timed('/points/latest.json').then(
        (r) => {
          const to = (r.body as { to?: unknown } | null)?.to;
          // No snapshot yet (204, `lib/points/publish.ts`) is no failure: the season's first week is not scored — the points page says so too.
          if (r.status === 204 || r.status === 404) return put('points', { state: 'soon' });
          put('points', r.status === 200 && typeof to === 'string' && DAY.test(to) ? { state: 'up', detail: format(words.through, { date: f.date(`${to}T12:00:00Z`, { day: 'numeric', month: 'short' }) }, intl) } : down);
        },
        () => put('points', down),
      ),
    ]);
    setCheckedAt(new Date());
    setRunning(false);
    // `waiting` and the words are the page's own and never change while it is open.
  }, []);

  useEffect(() => {
    void run();
  }, [run]);

  const states = STATUS_PARTS.map((part) => board[part].state);
  const summary = states.includes('checking') ? 'checking' : states.includes('down') ? 'down' : states.some((st) => STATUS_TONE[st] === 'limited') ? 'limited' : 'ok';
  const time = checkedAt ? f.date(checkedAt, { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) : null;

  return (
    <div className={s.board}>
      <div className={s.summary} data-tone={summary === 'checking' ? 'wait' : summary === 'limited' ? 'limited' : summary} role="status" aria-live="polite">
        <span className={s.light} aria-hidden="true" />
        <b>{words.summary[summary]}</b>
        <span className={s.when}>{time ? format(words.checked, { time }, intl) : ''}</span>
        <button type="button" className={s.again} onClick={() => void run()} disabled={running}>
          {words.again}
        </button>
      </div>
      <ul className={s.parts}>
        {STATUS_PARTS.map((part) => {
          const { state, detail, label } = board[part];
          return (
            <li key={part} data-tone={STATUS_TONE[state]}>
              <span className={s.light} aria-hidden="true" />
              <span className={s.partName}>
                <b>{words.parts[part].name}</b>
                <span>{words.parts[part].line}</span>
              </span>
              <span className={s.partState}>
                <b>{label ?? words.states[state]}</b>
                {detail && <span>{detail}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
