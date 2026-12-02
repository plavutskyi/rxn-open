'use client';

import { useState } from 'react';
import { LOCALE_INFO, type Locale } from '@/i18n/config';
import { useFormat } from '@/i18n/client';
import { format, type Values } from '@/i18n/icu';
import { CREATE, hireLeverageOf, hireLossesOf, hireSetupOf, hireStartOf, type HireLimits } from '@/lib/agents/hub';
import { HubInfo } from './HubInfo';
import s from './agents.module.css';
import h from './hub.module.css';
import p from './profile.module.css';

/** The card's words in the page's language, handed over by the server: the browser carries no arena dictionary. */
export type UseWords = Readonly<{
  title: string;
  line: string;
  loss: string;
  leverage: string;
  runs: string;
  /** ICU: `{n, plural, …}`. */
  days: string;
  markets: string;
  /** The agent's markets as the page says them. */
  marketList: string;
  start: string;
  next: string;
  nextLine: string;
  copy: string;
  copied: string;
  step1: string;
  step2: string;
  safe: string;
  edit: string;
}>;

/** A shield: nothing trades without the person. */
function Shield() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

/**
 * «Use this agent» (the agent's page with `RXN_AGENTS2`): the person's own AI follows this agent's strategy within
 * the limits picked here — the most it may lose, the highest leverage up to the agent's own, how long — on the agent's own
 * markets, and asks before each trade: every order comes to rxn.gg as a link the person checks and sends (RXN's hosted
 * MCP). Nothing is signed, started or sent from here: «Continue» hands back the words for the AI (`lib/agents/hub.ts`
 * `hireSetupOf`) with Copy, and the two steps that follow. The limits are the AI's instructions; each send is the person's.
 */
export function UseAgent({ locale, words: w, agent, sentence }: { locale: Locale; words: UseWords; agent: Readonly<{ id: string; name: string; strategy: string; markets: readonly string[] | '*'; lossUsd: number; maxLeverage: number; days: number }>; sentence: string }) {
  const f = useFormat();
  const intl = LOCALE_INFO[locale].intl;
  const say = (text: string, values?: Values) => format(text, values, intl);
  const money = (usd: number) => f.usd(usd, { maximumFractionDigits: Number.isInteger(usd) ? 0 : 2 });
  const [limits, setLimits] = useState<HireLimits>(() => hireStartOf(agent));
  const [handed, setHanded] = useState<HireLimits | null>(null);
  const [copied, setCopied] = useState(false);
  const set = (part: Partial<HireLimits>) => setLimits((now) => ({ ...now, ...part }));

  if (handed) {
    const text = hireSetupOf(agent, handed, sentence);
    return (
      <section id="run" className={`${s.card} ${p.use}`} aria-label={w.title}>
        <div className={h.headRow}>
          <h2 className={p.useTitle}>{w.next}</h2>
          <HubInfo label={w.next}>
            <p>{w.nextLine}</p>
          </HubInfo>
        </div>
        <pre className={`${h.setup} ${p.setup}`} data-testid="use-setup">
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
          <li>{w.step1}</li>
          <li>{w.step2}</li>
        </ol>
        <p className={h.safe}>
          <Shield />
          {w.safe}
        </p>
        <button type="button" className={`${s.ghost} ${p.edit}`} onClick={() => setHanded(null)}>
          {w.edit}
        </button>
      </section>
    );
  }

  return (
    <section id="run" className={`${s.card} ${p.use}`} aria-label={w.title}>
      <h2 className={p.useTitle}>{w.title}</h2>
      <p className={p.useLine}>{w.line}</p>
      <form
        className={p.useForm}
        onSubmit={(e) => {
          e.preventDefault();
          setHanded(limits);
        }}
      >
        <div role="group" aria-labelledby="use-loss">
          <p className={h.label} id="use-loss">
            {w.loss}
          </p>
          <div className={h.chips}>
            {hireLossesOf(agent.lossUsd).map((n) => (
              <button key={n} type="button" className={h.chip} aria-pressed={limits.lossUsd === n} onClick={() => set({ lossUsd: n })}>
                {money(n)}
              </button>
            ))}
          </div>
        </div>
        <div role="group" aria-labelledby="use-leverage">
          <p className={h.label} id="use-leverage">
            {w.leverage}
          </p>
          <div className={h.seg}>
            {hireLeverageOf(agent.maxLeverage).map((n) => (
              <button key={n} type="button" aria-pressed={limits.leverage === n} onClick={() => set({ leverage: n })}>
                {`${f.number(n)}×`}
              </button>
            ))}
          </div>
        </div>
        <div role="group" aria-labelledby="use-days">
          <p className={h.label} id="use-days">
            {w.runs}
          </p>
          <div className={h.seg}>
            {CREATE.days.map((n) => (
              <button key={n} type="button" aria-pressed={limits.days === n} onClick={() => set({ days: n })}>
                {say(w.days, { n })}
              </button>
            ))}
          </div>
        </div>
        <p className={p.useMarkets}>
          <span>{w.markets}</span>
          <strong>{w.marketList}</strong>
        </p>
        <button type="submit" className={`${s.go} ${h.start}`} data-testid="use-start">
          {w.start}
        </button>
        <p className={h.safe}>
          <Shield />
          {w.safe}
        </p>
      </form>
    </section>
  );
}
