'use client';

import { useRef, useState } from 'react';
import { LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import { useFormat } from '@/i18n/client';
import { format, type Values } from '@/i18n/icu';
import type messages from '@/i18n/messages/en/arena';
import { askFreeOf, askStartOf, CREATE, createCapOf, createProblemOf, setupOf, signLinkOf, usdOf, type CreateDraft, type CreateModes, type CreateProblem } from '@/lib/agents/hub';
import { POSITION_PER_LOSS } from '@/lib/agents/limits';
import { HubInfo } from './HubInfo';
import s from './agents.module.css';
import h from './hub.module.css';

type Shape<T> = { [K in keyof T]: T[K] extends string ? string : Shape<T[K]> };
/** The form's words in the page's language, handed over whole by the server: the browser carries no arena dictionary. */
export type CreateWords = Shape<(typeof messages)['hub']['create']>;

/** A shield: the line about the key that cannot withdraw. */
function Shield() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

/**
 * «Create agent»: a goal in the person's own words and only the limits a signed mandate keeps — the most it may
 * lose, the highest leverage, its markets and how long it runs (`lib/agents/hub.ts` `CREATE`), with the most it may then
 * hold beside the loss, and the loss as the form read it — and «Ask me before each trade», on by default where it is
 * open: the safer way. Nothing is signed, started or sent from here: «Continue» checks the draft and hands back the words
 * for the person's own AI, and the steps that follow. Asking before each trade, every order comes to rxn.gg as a link
 * they check and send (RXN's hosted MCP), and the limits are only the AI's instructions; on a key of its own, the AI
 * sends a link to rxn.gg/agents/connect that carries these very limits, where their wallet signs them and the agent's
 * program keeps them — a gap or an outage can lose more, and the steps say so — and the form's own link opens that page
 * with them too. A way that is not open on this deployment is not offered; with none open, the page does not draw the
 * form at all (`Hub.tsx`).
 */
export function HubCreate({ locale, words: w, modes, sentence, network = 'mainnet' }: { locale: Locale; words: CreateWords; modes: CreateModes; sentence: string; network?: 'mainnet' | 'testnet' }) {
  const f = useFormat();
  const intl = LOCALE_INFO[locale].intl;
  const say = (text: string, values?: Values) => format(text, values, intl);
  const money = (usd: number) => f.usd(usd, { maximumFractionDigits: Number.isInteger(usd) ? 0 : 2 });
  const [goal, setGoal] = useState('');
  const [loss, setLoss] = useState(String(CREATE.start.lossUsd));
  const [leverage, setLeverage] = useState<number>(CREATE.start.leverage);
  const [markets, setMarkets] = useState<readonly string[]>(CREATE.start.markets);
  const [days, setDays] = useState<number>(CREATE.start.days);
  const [ask, setAsk] = useState(askStartOf(modes));
  const [problem, setProblem] = useState<CreateProblem | null>(null);
  const [handed, setHanded] = useState<CreateDraft | null>(null);
  const [copied, setCopied] = useState(false);
  const goalRef = useRef<HTMLTextAreaElement>(null);

  const draft: CreateDraft = { goal, lossUsd: usdOf(loss), leverage, markets, days, ask };
  const problemWords = (p: CreateProblem) =>
    say(w.problem[p], { max: p === 'GOAL_LONG' ? CREATE.goalMax : p === 'MARKETS' ? CREATE.maxMarkets : money(CREATE.maxUsd), min: money(CREATE.minUsd) });
  const cap = createCapOf(draft.lossUsd);
  /* Once «Start» was pressed, the problem follows the draft: fixed — gone; another — said instead. */
  const shownProblem = problem ? createProblemOf(draft) : null;
  const times = (n: number) => `${f.number(n)}×`;

  if (handed) {
    const text = setupOf(handed, sentence);
    const list = new Intl.ListFormat(intl, { style: 'long', type: 'conjunction' }).format(handed.markets);
    return (
      <>
        <div className={h.headRow}>
          <h2>{w.next}</h2>
          <HubInfo label={w.next}>
            <p>{w.nextLine}</p>
          </HubInfo>
        </div>
        <pre className={h.setup} data-testid="agent-setup">
          {text}
        </pre>
        <button
          type="button"
          className={`${s.go} ${h.start}`}
          onClick={() => {
            void navigator.clipboard
              ?.writeText(text)
              .then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1_600);
              })
              .catch(() => {});
          }}
        >
          {copied ? w.copied : w.copy}
        </button>
        <ol className={h.steps}>
          {handed.ask ? (
            <>
              <li>{w.askStep1}</li>
              <li>{w.askStep2}</li>
            </>
          ) : (
            <>
              <li>{w.ownStep1}</li>
              <li>{say(w.ownStep2, { loss: money(handed.lossUsd), leverage: times(handed.leverage), markets: list, days: say(w.days, { n: handed.days }) })}</li>
            </>
          )}
        </ol>
        {/* On its own key: the signing page with these very limits — the person pastes their agent's address there. */}
        {handed.ask ? null : (
          <a className={`${s.ghost} ${h.wrap}`} href={localePath(locale, signLinkOf(handed, network))} data-testid="agent-sign-link">
            {w.openSign} →
          </a>
        )}
        <p className={h.safe}>
          <Shield />
          {handed.ask ? w.safeAsk : w.safe}
        </p>
        <button type="button" className={s.ghost} onClick={() => setHanded(null)}>
          {w.edit}
        </button>
      </>
    );
  }

  return (
    <form
      className={h.form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const p = createProblemOf(draft);
        setProblem(p);
        if (p === 'GOAL' || p === 'GOAL_LONG') goalRef.current?.focus();
        if (!p) setHanded(draft);
      }}
    >
      <h2>{w.title}</h2>
      <div>
        <div className={h.labelRow}>
          <label className={h.label} htmlFor="agent-goal">
            {w.goal}
          </label>
          <HubInfo label={w.goal}>
            <p>{w.goalHint}</p>
          </HubInfo>
        </div>
        <textarea ref={goalRef} id="agent-goal" className={h.goal} value={goal} maxLength={CREATE.goalMax + 40} placeholder={w.goalExample} onChange={(e) => setGoal(e.target.value)} />
      </div>
      <div>
        <label className={h.label} htmlFor="agent-loss">
          {w.loss}
        </label>
        <div className={h.money}>
          <input id="agent-loss" inputMode="decimal" autoComplete="off" value={loss} onChange={(e) => setLoss(e.target.value)} aria-describedby="agent-cap" />
          <span>USDC</span>
        </div>
        {/* The loss as the form read it — a phone's decimal comma is a decimal point — in either way, and what it lets
            the agent hold: the mandate's own rule; asking before each trade, the person is the limit. */}
        <p className={h.hint} id="agent-cap" data-testid="agent-cap">
          {cap === null
            ? ask
              ? w.capAskNone
              : say(w.capNone, { n: POSITION_PER_LOSS })
            : ask
              ? say(w.capAsk, { loss: money(draft.lossUsd) })
              : say(w.cap, { loss: money(draft.lossUsd), usd: money(cap), n: POSITION_PER_LOSS })}
        </p>
      </div>
      <div role="group" aria-labelledby="agent-leverage">
        <p className={h.label} id="agent-leverage">
          {w.leverage}
        </p>
        <div className={h.seg}>
          {CREATE.leverage.map((n) => (
            <button key={n} type="button" aria-pressed={leverage === n} onClick={() => setLeverage(n)}>
              {times(n)}
            </button>
          ))}
        </div>
      </div>
      <div role="group" aria-labelledby="agent-markets">
        <p className={h.label} id="agent-markets">
          {w.markets}
        </p>
        <div className={h.chips}>
          {CREATE.markets.map((m) => {
            const on = markets.includes(m);
            return (
              <button key={m} type="button" className={h.chip} aria-pressed={on} onClick={() => setMarkets((now) => (on ? now.filter((x) => x !== m) : now.length >= CREATE.maxMarkets ? now : [...now, m]))}>
                {m}
              </button>
            );
          })}
        </div>
      </div>
      <div role="group" aria-labelledby="agent-days">
        <p className={h.label} id="agent-days">
          {w.runs}
        </p>
        <div className={h.seg}>
          {CREATE.days.map((n) => (
            <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)}>
              {say(w.days, { n })}
            </button>
          ))}
        </div>
      </div>
      <div className={h.switchRow}>
        <button type="button" role="switch" className={h.switch} aria-checked={ask} disabled={!askFreeOf(modes)} onClick={() => setAsk((now) => !now)}>
          <span className={h.knob} aria-hidden="true" />
          {w.ask}
        </button>
        {/* Only one way open here: the switch holds it, and why waits under the icon. */}
        {!askFreeOf(modes) ? (
          <HubInfo label={w.ask}>
            <p>{ask ? w.askOnly : w.ownOnly}</p>
          </HubInfo>
        ) : null}
      </div>
      {/* Off is a choice with a cost: said in one line, not left to guess. */}
      {ask ? null : <p className={h.hint}>{w.askOff}</p>}
      {shownProblem ? (
        <p className={h.problem} role="alert">
          {problemWords(shownProblem)}
        </p>
      ) : null}
      {/* It signs and starts nothing: it checks the draft and shows the words for the AI — so it says «Continue». */}
      <button type="submit" className={`${s.go} ${h.start}`} data-testid="agent-start">
        {w.start}
      </button>
      <p className={h.safe}>
        <Shield />
        {ask ? w.safeAsk : w.safe}
      </p>
    </form>
  );
}
