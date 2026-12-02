'use client';

import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { DAY_LIMIT_NONE, dayLimitText, sameDayLimit } from '../../engine/day-limit.ts';
import { useFormat, useT } from '@/i18n/client';
import { DAY_LIMIT, SAFETY } from '@/lib/network';
import { changedRules, count, defaultRisk, digits, formNotes, formOf, ownOfRules, PAUSE_HOURS, rulesOfForm, STREAK_LOSSES, STREAK_PAUSE_HOURS, type RuleKey, type RulesForm } from '@/lib/plan/rules-form';
import { rulesWith } from '@/lib/plan/rules-kept';
import { ruleUsd } from './glance';
import { useRules } from './useRules';
import r from './rules.module.css';

/**
 * «My rules»: one screen of the person's own limits for this wallet on this device — money first (the week's
 * budget, one trade's risk, the account's day limit, the same the ticket shows), then habits («Plan only», off unless
 * turned on; «Warn against the trend», on; a pause after the Guard). A label, a few words and a field each; the rest
 * behind «Why?». Every number is the engine's reading of what was typed (`lib/plan/rules-form.ts`): the screen only says
 * it. A stricter rule holds at once, a looser one waits — the screen says which and until when. The same dialog opens
 * from the portfolio, the ticket, the desk and a phone's Me, over the whole page (`createPortal`): a way in inside a
 * closed sheet never hides it. With the safety catch (`RXN_SAFETY`) a third group: «Strict», trades a day, losses
 * in a row and their pause — and, always in sight, what a limit does not do.
 */
export default function RulesDialog({ owner, onClose, suggest = null }: { owner: string; onClose: () => void; suggest?: Partial<RulesForm> | null }) {
  const t = useT('plan');
  const ts = useT('safety');
  const f = useFormat();
  const box = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const held = useRules((st) => st.owner);
  const mine = (held ?? '').toLowerCase() === owner.toLowerCase();
  const kept = useRules((st) => (mine ? st.kept : null));
  const day = useRules((st) => (mine ? st.day : null));
  const [form, setForm] = useState<RulesForm | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    useRules.getState().read(owner);
  }, [owner]);
  useEffect(() => {
    const dialog = box.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  /* The fields: what the person asked for last — a looser change still waiting, else what holds. */
  const shownDay = DAY_LIMIT ? (day?.next ?? day?.limit ?? DAY_LIMIT_NONE) : DAY_LIMIT_NONE;
  useEffect(() => {
    /* A rule a way in suggests (the journal's «Make it a rule») stands picked over the fields: the person saves it or not. */
    if (kept && form === null) setForm({ ...formOf(kept.next ?? kept.rules, shownDay), ...(suggest ?? {}) });
  }, [kept, form, shownDay, suggest]);

  const rules = useMemo(() => (form ? rulesOfForm(form) : null), [form]);
  const notes = form && rules ? formNotes(form, rules) : [];
  const fallback = rules ? defaultRisk(rules) : null;
  const usd = ruleUsd(f.usd);
  const when = (at: number) => f.date(at, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const name: Record<RuleKey, string> = { budget: t('budget.label'), risk: t('risk.label'), day: t('day.label'), planOnly: t('planOnly.label'), warnAgainstTrend: t('trend.label'), pause: t('pause.label'), safety: SAFETY ? ts('group') : t('title') };

  /* What waits: the rules looser than those in force, and the moment each holds. */
  const waiting: { rules: string; when: string }[] = [];
  if (kept?.next && kept.from !== null) {
    const keys = changedRules(rulesWith(kept.rules, DAY_LIMIT_NONE), rulesWith(kept.next, DAY_LIMIT_NONE));
    if (keys.length) waiting.push({ rules: keys.map((k) => name[k]).join(', '), when: when(kept.from) });
  }
  if (DAY_LIMIT && day?.next && day.from !== null) waiting.push({ rules: name.day, when: when(day.from) });

  const patch = (next: Partial<RulesForm>) => setForm((was) => (was ? { ...was, ...next } : was));
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!rules) return;
    const dayChanged = DAY_LIMIT && !sameDayLimit(rules.dayLimit, shownDay);
    useRules.getState().save(owner, ownOfRules(rules), dayChanged ? rules.dayLimit : null);
    onClose();
  };
  const agentLine = rules ? `RXN_MCP_DAY_LIMIT=${dayLimitText(rules.dayLimit)}` : '';

  const dialog = (
    <dialog
      ref={box}
      className={r.dialog}
      aria-labelledby={titleId}
      data-testid="plan-rules"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <form className={r.body} onSubmit={save}>
        <div className={r.head}>
          <h2 id={titleId} className={r.title}>
            {t('title')}
          </h2>
          <button type="button" className={r.x} aria-label={t('close')} onClick={onClose}>
            ×
          </button>
        </div>
        <p className={r.lead}>{t('lead')}</p>

        {form && rules ? (
          <>
            <Group title={t('money')}>
              <Row label={t('budget.label')} hint={t('budget.hint')}>
                <Money testId="plan-budget" label={t('budget.label')} value={form.budget} placeholder={t('budget.empty')} onChange={(budget) => patch({ budget })} />
              </Row>
              <Row label={t('risk.label')} hint={notes.includes('RISK_OVER_BUDGET') ? null : t('risk.hint')} warn={notes.includes('RISK_OVER_BUDGET') ? t('risk.capped', { usd: usd(rules.riskPerTradeUsd ?? 0) }) : null}>
                <Money testId="plan-risk" label={t('risk.label')} value={form.risk} placeholder={fallback ? t('risk.default', { usd: usd(fallback.usd), share: f.percent(fallback.share) }) : t('risk.empty')} onChange={(risk) => patch({ risk })} />
              </Row>
              {DAY_LIMIT && (
                <Row label={t('day.label')} hint={t('day.hint')} wide>
                  <div className={r.dayFields}>
                    <Small testId="plan-day-loss" label={t('day.loss')} value={form.dayLoss} placeholder={t('day.empty')} onChange={(dayLoss) => patch({ dayLoss })} />
                    <Small testId="plan-day-volume" label={t('day.volume')} value={form.dayVolume} placeholder={t('day.empty')} onChange={(dayVolume) => patch({ dayVolume })} />
                    <Small testId="plan-day-leverage" label={t('day.leverage')} value={form.dayLeverage} placeholder={t('day.empty')} onChange={(dayLeverage) => patch({ dayLeverage })} />
                  </div>
                </Row>
              )}
            </Group>

            <Group title={t('habits')}>
              <Row label={t('planOnly.label')} hint={t('planOnly.hint')}>
                <Switch testId="plan-only" label={t('planOnly.label')} on={form.planOnly} words={[t('toggle.off'), t('toggle.on')]} onChange={(planOnly) => patch({ planOnly })} />
              </Row>
              <Row label={t('trend.label')} hint={t('trend.hint')}>
                <Switch testId="plan-trend" label={t('trend.label')} on={form.warnAgainstTrend} words={[t('toggle.off'), t('toggle.on')]} onChange={(warnAgainstTrend) => patch({ warnAgainstTrend })} />
              </Row>
              <Row label={t('pause.label')} hint={t('pause.hint')}>
                <div className={r.seg} role="radiogroup" aria-label={t('pause.label')} data-testid="plan-pause">
                  {([null, ...PAUSE_HOURS] as const).map((hours) => (
                    <button key={hours ?? 'off'} type="button" role="radio" aria-checked={form.pause === hours} onClick={() => patch({ pause: hours })}>
                      {hours === null ? t('pause.off') : t('pause.hours', { n: hours })}
                    </button>
                  ))}
                </div>
              </Row>
            </Group>

            {SAFETY && (
              <Group title={ts('group')} testId="plan-safety">
                <Row label={ts('strict.label')} hint={ts('strict.hint')}>
                  <Switch testId="plan-strict" label={ts('strict.label')} on={form.strict} words={[t('toggle.off'), t('toggle.on')]} onChange={(strict) => patch({ strict })} />
                </Row>
                <Row label={ts('trades.label')} hint={ts('trades.hint')}>
                  <Count testId="plan-trades" label={ts('trades.label')} value={form.trades} placeholder={ts('trades.empty')} onChange={(trades) => patch({ trades })} />
                </Row>
                <Row label={ts('streak.label')} hint={ts('streak.hint')}>
                  <div className={r.seg} role="radiogroup" aria-label={ts('streak.label')} data-testid="plan-streak">
                    {([null, ...STREAK_LOSSES] as const).map((n) => (
                      <button key={n ?? 'off'} type="button" role="radio" aria-checked={form.streak === n} onClick={() => patch({ streak: n })}>
                        {n === null ? ts('streak.off') : f.number(n)}
                      </button>
                    ))}
                  </div>
                </Row>
                {form.streak !== null && (
                  <Row label={ts('streak.pause')} hint={null}>
                    <div className={r.seg} role="radiogroup" aria-label={ts('streak.pause')} data-testid="plan-streak-pause">
                      {STREAK_PAUSE_HOURS.map((h) => (
                        <button key={h} type="button" role="radio" aria-checked={form.streakPause === h} onClick={() => patch({ streakPause: h })}>
                          {ts('streak.hours', { h })}
                        </button>
                      ))}
                    </div>
                  </Row>
                )}
                <p className={r.note} data-testid="plan-safety-honest">
                  {ts('warns')} {ts('honest')}
                </p>
              </Group>
            )}

            {waiting.map((w) => (
              <p key={w.rules} className={r.waiting} data-testid="plan-waiting">
                {t('waiting', w)}
              </p>
            ))}

            <details className={r.why}>
              <summary>{t('why.title')}</summary>
              <ul>
                <li>{t('why.stricter')}</li>
                <li>{t('why.exits')}</li>
                <li>{t('why.device')}</li>
              </ul>
              {DAY_LIMIT && (
                <div className={r.agent}>
                  <span>{t('why.agent')}</span>
                  <code data-testid="plan-agent-line">{agentLine}</code>
                  <button
                    type="button"
                    className={r.quiet}
                    onClick={() => {
                      void navigator.clipboard?.writeText(agentLine).then(
                        () => setCopied(true),
                        () => undefined,
                      );
                    }}
                  >
                    {copied ? t('why.copied') : t('why.copy')}
                  </button>
                </div>
              )}
            </details>

            <div className={r.acts}>
              <button type="submit" className={r.save} data-testid="plan-save">
                {t('save')}
              </button>
              <button type="button" className={r.quiet} onClick={onClose}>
                {t('cancel')}
              </button>
            </div>
          </>
        ) : (
          <div className={r.wait} />
        )}
      </form>
    </dialog>
  );
  return typeof document === 'undefined' ? null : createPortal(dialog, document.body);
}

function Group({ title, children, testId }: { title: string; children: ReactNode; testId?: string }) {
  const id = useId();
  return (
    <section className={r.group} aria-labelledby={id} data-testid={testId}>
      <h3 id={id} className={r.groupTitle}>
        {title}
      </h3>
      {children}
    </section>
  );
}

function Row({ label, hint, warn = null, wide = false, children }: { label: string; hint: string | null; warn?: string | null; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`${r.row} ${wide ? r.rowWide : ''}`}>
      <div className={r.say}>
        <b>{label}</b>
        {warn ? (
          <small className={r.warn} role="status">
            {warn}
          </small>
        ) : (
          hint && <small>{hint}</small>
        )}
      </div>
      <div className={r.control}>{children}</div>
    </div>
  );
}

function Money({ testId, label, value, placeholder, onChange }: { testId: string; label: string; value: string; placeholder: string; onChange: (value: string) => void }) {
  return (
    <span className={r.money}>
      <i aria-hidden="true">$</i>
      <input inputMode="decimal" autoComplete="off" spellCheck={false} aria-label={label} placeholder={placeholder} value={value} data-testid={testId} onChange={(e) => onChange(digits(e.target.value))} />
    </span>
  );
}

/** A whole number of things — trades a day — as typed: digits only. */
function Count({ testId, label, value, placeholder, onChange }: { testId: string; label: string; value: string; placeholder: string; onChange: (value: string) => void }) {
  return (
    <span className={r.money}>
      <input inputMode="numeric" autoComplete="off" spellCheck={false} aria-label={label} placeholder={placeholder} value={value} data-testid={testId} onChange={(e) => onChange(count(e.target.value))} />
    </span>
  );
}

function Small({ testId, label, value, placeholder, onChange }: { testId: string; label: string; value: string; placeholder: string; onChange: (value: string) => void }) {
  return (
    <label className={r.small}>
      <span>{label}</span>
      <input inputMode="decimal" autoComplete="off" spellCheck={false} placeholder={placeholder} value={value} data-testid={testId} onChange={(e) => onChange(digits(e.target.value))} />
    </label>
  );
}

function Switch({ testId, label, on, words, onChange }: { testId: string; label: string; on: boolean; words: readonly [off: string, on: string]; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={r.switch} data-testid={testId} onClick={() => onChange(!on)}>
      <span>{on ? words[1] : words[0]}</span>
      <i aria-hidden="true" />
    </button>
  );
}
