'use client';

import { useState } from 'react';
import { signAndSend } from '@/lib/agents/client';
import { dayOf, dollarsOf } from '@/lib/agents/format';
import { AGENTS } from '@/lib/docs';
import { readOnlyConnectOf, startOf } from '@/lib/agents/start';
import { TERMINAL } from '@/lib/places';
import type { AgentMode, Listing } from '@/lib/agents/listing';
import { useFormat, useHref, useT } from '@/i18n/client';
import { Connect, sayOf, shortAddress, useWallet } from './Wallet';
import s from './agents.module.css';

/**
 * «Run this agent»: pick the budget and the days, sign one line in the wallet — then the agent starts on the
 * person's computer through RXN's MCP: the mandate their wallet signs, the key that cannot withdraw. Words signed
 * here, never money; the commands sit behind one step each, ready to copy. An agent that places no orders
 * takes no run: a research one is RXN's MCP read only and its strategy to hand over; a practice one opens RXN Practice.
 * Every command runs RXN's agent package (`AGENTS.package`); until the operator publishes it the card gives no command and
 * says so (`run.packageSoon`). Every word — `i18n/messages/en/agents.ts`.
 */


const BUDGETS = [25, 50, 100, 250] as const;
const DAYS = [1, 7, 14, 30] as const;

export function Copy({ text }: { text: string }) {
  const t = useT('agents');
  const [done, setDone] = useState(false);
  return (
    <div className={s.cmd}>
      <code title={text}>{text}</code>
      <button
        type="button"
        className={s.copy}
        onClick={() => {
          void navigator.clipboard
            ?.writeText(text)
            .then(() => {
              setDone(true);
              setTimeout(() => setDone(false), 1_600);
            })
            .catch(() => {});
        }}
      >
        {done ? t('run.copied') : t('run.copy')}
      </button>
    </div>
  );
}

type Started = Readonly<{ lossUsd: number; days: number; until: number }>;

/** An agent that places no orders: what the person does with it instead of a run. */
function NoOrders({ mode, strategy, watch }: { mode: Exclude<AgentMode, 'trade'>; strategy: string; watch: boolean }) {
  const t = useT('agents');
  const href = useHref();
  const pkg = AGENTS.package;
  return (
    <section id="run" className={`${s.card} ${s.sheet}`} aria-label={t('run.noOrders')}>
      <div className={s.cardHead}>
        <h2 className={s.h2}>{t('run.noOrders')}</h2>
        <span className={s.who}>{mode === 'research' ? t('passport.modeResearch') : t('passport.modePractice')}</span>
      </div>
      {mode === 'research' ? (
        <>
          <p className={s.lead}>{t('run.researchLead')}</p>
          {pkg === null ? (
            <>
              <p className={s.fine}>{t('run.packageSoon')}</p>
              <a className={s.ghost} href="/agents.md">
                {t('run.readSetup')}
              </a>
            </>
          ) : (
            <ol className={s.steps}>
              <li>
                <span>{t('run.stepRead')}</span>
                <Copy text={readOnlyConnectOf(pkg)} />
              </li>
              <li>
                <span>{t('run.stepStrategy')}</span>
                <Copy text={strategy} />
              </li>
              <li>
                <span>{t('run.stepSay')}</span>
                <Copy text={t('run.researchSay')} />
              </li>
            </ol>
          )}
        </>
      ) : (
        <>
          <p className={s.lead}>{watch ? t('run.practiceWatch') : t('run.practiceLead')}</p>
          {/* The page's one orange action is above; here a quiet way to Demo. */}
          <a className={watch ? s.ghost : s.go} href={href(`${TERMINAL}?practice=1`)}>
            {t('run.openPractice')}
          </a>
        </>
      )}
    </section>
  );
}

/**
 * `watch` — the agent has a replay in the Demo league on this page (`#demo`): while no run can start, the card
 * leads there; without one, to RXN Demo. It never ends on a line with nothing to press.
 */
export function RunAgent({ listing, strategy, open, watch = false }: { listing: Pick<Listing, 'id' | 'name' | 'markets' | 'maxLeverage' | 'lossUsd' | 'days'> & Readonly<{ mode: AgentMode }>; strategy: string; open: boolean; watch?: boolean }) {
  if (listing.mode !== 'trade') return <NoOrders mode={listing.mode} strategy={strategy} watch={watch} />;
  return <Trade listing={listing} open={open} watch={watch} />;
}

function Trade({ listing, open, watch }: { listing: Pick<Listing, 'id' | 'name' | 'markets' | 'maxLeverage' | 'lossUsd' | 'days'>; open: boolean; watch: boolean }) {
  const t = useT('agents');
  const href = useHref();
  const f = useFormat();
  const [connected, setConnected] = useWallet();
  const [lossUsd, setLossUsd] = useState<number>(listing.lossUsd);
  const [span, setSpan] = useState<number>(listing.days);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState<Started | null>(null);
  const budgets = [...new Set([...BUDGETS, listing.lossUsd])].sort((a, b) => a - b);
  const dayChoices = [...new Set([...DAYS, listing.days])].sort((a, b) => a - b);
  const markets = (any: string) => (listing.markets === '*' ? any : listing.markets.join(', '));

  const run = async () => {
    if (!connected) return;
    setBusy(true);
    setError(null);
    const sent = await signAndSend(connected.wallet.provider, { kind: 'run', agent: listing.id, lossUsd, days: span }, connected.address, sayOf(t));
    setBusy(false);
    if (sent.ok) {
      const r = sent.value.run as { until?: number } | undefined;
      setStarted({ lossUsd, days: span, until: typeof r?.until === 'number' ? r.until : Date.now() + span * 86_400_000 });
    } else setError(sent.error);
  };

  /* Runs closed, or no package to run them with: nothing to sign for yet — a signed run with no command would lead nowhere. */
  const pkg = AGENTS.package;
  if (!open || pkg === null) {
    return (
      <section id="run" className={`${s.card} ${s.sheet}`} aria-label={t('run.title')}>
        <div className={s.cardHead}>
          <h2 className={s.h2}>{t('run.title')}</h2>
        </div>
        <p className={s.lead}>{!open ? t('run.soon') : watch ? t('run.demoLead') : t('run.demoLeadPlain')}</p>
        {watch ? (
          <a className={s.ghost} href="#demo">
            {t('run.watch')}
          </a>
        ) : (
          <a className={s.ghost} href={href(`${TERMINAL}?practice=1`)}>
            {t('run.openPractice')}
          </a>
        )}
      </section>
    );
  }

  if (started && connected) {
    const start = startOf(listing, { account: connected.address, lossUsd: started.lossUsd, days: started.days }, pkg);
    return (
      <section id="run" className={`${s.card} ${s.sheet}`} aria-label={t('run.start', { name: listing.name })}>
        <div className={s.cardHead}>
          <h2 className={s.h2}>{t('run.start', { name: listing.name })}</h2>
          <span className={s.who}>{shortAddress(connected.address)}</span>
        </div>
        <p className={s.ok}>{t('run.signed', { usd: dollarsOf(started.lossUsd, f), until: dayOf(started.until, f) })}</p>
        <ol className={s.steps}>
          <li>
            <span>{t('run.stepKey')}</span>
            <a className={s.ghost} href="https://app.hyperliquid.xyz/API" target="_blank" rel="noreferrer noopener">
              {t('run.openApi')}
            </a>
          </li>
          <li>
            <span>{t('run.stepMandate')}</span>
            <Copy text={start.mandate} />
          </li>
          <li>
            <span>{t('run.stepConnect')}</span>
            <Copy text={start.connect} />
          </li>
          <li>
            <span>{t('run.stepSay')}</span>
            <Copy text={t('run.say', { name: listing.name })} />
          </li>
        </ol>
        <details className={s.more}>
          <summary>{t('run.details')}</summary>
          <ul className={s.moreList}>
            <li>{t('run.detailsRun')}</li>
            <li>{t('run.detailsMandate', { usd: dollarsOf(started.lossUsd, f), lev: listing.maxLeverage, markets: markets(t('run.perps')) })}</li>
            <li>{t('run.detailsStop')}</li>
            <li>{t('run.detailsSoon')}</li>
          </ul>
        </details>
      </section>
    );
  }

  return (
    <section id="run" className={`${s.card} ${s.sheet}`} aria-label={t('run.title')}>
      <div className={s.cardHead}>
        <h2 className={s.h2}>{t('run.title')}</h2>
        {connected ? <span className={s.who}>{shortAddress(connected.address)}</span> : null}
      </div>
      <div className={s.step}>
        <p className={s.stepTitle}>{t('run.budget')}</p>
        <div className={s.chips}>
          {budgets.map((b) => (
            <button key={b} type="button" className={s.chip} aria-pressed={lossUsd === b} onClick={() => setLossUsd(b)}>
              {dollarsOf(b, f)}
            </button>
          ))}
        </div>
      </div>
      <div className={s.step}>
        <p className={s.stepTitle}>{t('run.for')}</p>
        <div className={s.chips}>
          {dayChoices.map((d) => (
            <button key={d} type="button" className={s.chip} aria-pressed={span === d} onClick={() => setSpan(d)}>
              {t('agent.days', { n: d })}
            </button>
          ))}
        </div>
      </div>
      <p className={s.line}>{t('run.line', { lev: listing.maxLeverage, markets: markets(t('run.anyMarket')) })}</p>
      {!connected ? (
        <Connect onConnected={setConnected} />
      ) : (
        <button type="button" className={s.go} disabled={busy} onClick={() => void run()}>
          {busy ? t('run.busy') : t('run.go', { usd: dollarsOf(lossUsd, f) })}
        </button>
      )}
      {error && <p className={s.error}>{error}</p>}
      <p className={s.fine}>{t('run.fine')}</p>
    </section>
  );
}
