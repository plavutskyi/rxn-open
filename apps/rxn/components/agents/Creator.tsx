'use client';

import { useEffect, useState } from 'react';
import { signAndSend, type Mine, type PublicAgent } from '@/lib/agents/client';
import { dayOf, dollarsOf, headlineOf, usdOf } from '@/lib/agents/format';
import { LIMITS, MODES, type AgentMode } from '@/lib/agents/listing';
import { creatorPath } from '@/lib/agents/creator';
import { AGENT, payoutMinUsd, shareOf } from '@/lib/agents/rules';
import type { Version } from '@/lib/agents/source';
import { useFormat, useHref, useT } from '@/i18n/client';
import { CodeForm, latestLine, type CodeWords } from './CodeForm';
import { rich } from './rich';
import { Connect, sayOf, shortAddress, useWallet, type Connected } from './Wallet';
import s from './agents.module.css';

/**
 * The creator's one card: publish an agent — its words, limits and mode, signed by the wallet that will be paid
 * — see what your agents earned, and withdraw one (no new runs, its record stays). With the creators' pages
 * (`code` given): sign where each agent's code is, and open your creator page. Words signed, never money.
 * Every word — `i18n/messages/en/agents.ts` (the code's, handed over by the server: `creators.ts`).
 */

function Publish({ connected, onDone, go }: { connected: Connected; onDone: (agent: PublicAgent) => void; go: string }) {
  const t = useT('agents');
  const [f, setF] = useState({ name: '', id: '', pitch: '', strategy: '', markets: '', maxLeverage: '3', lossUsd: '50', days: '7', mode: 'trade' as AgentMode });
  const [idTouched, setIdTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((now) => ({ ...now, [k]: e.target.value }));
  const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20).replace(/-+$/, '');

  const send = async () => {
    setBusy(true);
    setError(null);
    const markets: readonly string[] | '*' = f.markets.trim() === '*' ? '*' : f.markets.split(',').map((m) => m.trim()).filter(Boolean);
    const draft = { id: f.id, name: f.name, pitch: f.pitch, strategy: f.strategy, markets, maxLeverage: Number(f.maxLeverage), lossUsd: Number(f.lossUsd), days: Number(f.days), ...(f.mode === 'trade' ? {} : { mode: f.mode }) };
    const sent = await signAndSend(connected.wallet.provider, { kind: 'publish', draft }, connected.address, sayOf(t));
    setBusy(false);
    if (sent.ok && sent.value.agent) onDone(sent.value.agent as PublicAgent);
    else setError(sent.ok ? t('wallet.noAnswer') : sent.error);
  };

  return (
    <form
      className={s.form}
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <label>
        {t('creator.name')}
        <input
          value={f.name}
          maxLength={LIMITS.name[1]}
          onChange={(e) => {
            const name = e.target.value;
            setF((now) => ({ ...now, name, id: idTouched ? now.id : slug(name) }));
          }}
          placeholder="Basis Sniper"
          required
        />
      </label>
      <label>
        {t('creator.address')}
        <input
          value={f.id}
          maxLength={20}
          onChange={(e) => {
            setIdTouched(true);
            setF((now) => ({ ...now, id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') }));
          }}
          spellCheck={false}
          required
        />
      </label>
      <label>
        {t('creator.pitch')}
        <input value={f.pitch} maxLength={LIMITS.pitch[1]} onChange={set('pitch')} placeholder={t('creator.pitchHint')} required />
      </label>
      <label>
        {t('creator.strategy')}
        <textarea value={f.strategy} maxLength={LIMITS.strategy[1]} onChange={set('strategy')} placeholder={t('creator.strategyHint')} required />
      </label>
      <label>
        {t('creator.markets')}
        <input value={f.markets} onChange={set('markets')} placeholder="BTC, ETH, xyz:TSLA" spellCheck={false} required />
      </label>
      <label>
        {t('creator.mode')}
        <select value={f.mode} onChange={(e) => setF((now) => ({ ...now, mode: e.target.value as AgentMode }))}>
          {MODES.map((m) => (
            <option key={m} value={m}>
              {m === 'trade' ? t('passport.modeTrade') : m === 'practice' ? t('passport.modePractice') : t('passport.modeResearch')}
            </option>
          ))}
        </select>
      </label>
      <div className={s.row3}>
        <label>
          {t('creator.leverage')}
          <input inputMode="numeric" value={f.maxLeverage} onChange={set('maxLeverage')} />
        </label>
        <label>
          {t('creator.budget')}
          <input inputMode="numeric" value={f.lossUsd} onChange={set('lossUsd')} />
        </label>
        <label>
          {t('creator.days')}
          <input inputMode="numeric" value={f.days} onChange={set('days')} />
        </label>
      </div>
      <button type="submit" className={go} disabled={busy}>
        {busy ? t('wallet.busy') : t('creator.sign')}
      </button>
      {error && <p className={s.error}>{error}</p>}
      <p className={s.fine}>{t('creator.fine')}</p>
    </form>
  );
}

function MyAgents({ mine, connected, code }: { mine: Mine; connected: Connected; code: CodeWords | null }) {
  const t = useT('agents');
  const f = useFormat();
  const share = shareOf(AGENT.creatorShareBps, f);
  const href = useHref();
  const w = mine.wallet;
  const [gone, setGone] = useState<Readonly<Record<string, number>>>({});
  // The versions of each agent's code as this card last heard them, and the agent whose form is open.
  const [versions, setVersions] = useState<Readonly<Record<string, readonly Version[]>>>(() => Object.fromEntries(mine.agents.map((a) => [a.id, a.versions ?? []])));
  const [coding, setCoding] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const takeOff = async (id: string) => {
    setBusy(id);
    setError(null);
    const sent = await signAndSend(connected.wallet.provider, { kind: 'withdraw', agent: id }, connected.address, sayOf(t));
    setBusy(null);
    const at = (sent.ok ? (sent.value.agent as PublicAgent | undefined)?.withdrawnAt : null) ?? null;
    if (sent.ok && typeof at === 'number') setGone((now) => ({ ...now, [id]: at }));
    else setError(sent.ok ? t('wallet.noAnswer') : sent.error);
  };
  return (
    <>
      <dl className={s.figures}>
        <div>
          <dt>{t('creator.toPay')}</dt>
          <dd>{usdOf(w?.owedMicro ?? 0, f)}</dd>
        </div>
        <div>
          <dt>{t('creator.earned')}</dt>
          <dd>{usdOf(mine.earnedMicro, f)}</dd>
        </div>
        <div>
          <dt>{t('creator.paid')}</dt>
          <dd>{usdOf(w?.paidMicro ?? 0, f)}</dd>
        </div>
      </dl>
      {mine.agents.length ? (
        <ul className={s.mine}>
          {mine.agents.map((a) => {
            const out = gone[a.id] ?? a.withdrawnAt ?? null;
            return (
              <li key={a.id}>
                <span className={s.mineName}>
                  <a href={href(`/agents/${a.id}`)}>{a.name}</a>
                  <span className={s.count}>{t('creator.row', { head: headlineOf(a.record, t, f, a.mode ?? 'trade').value, n: a.runs, earned: usdOf(a.record?.earnedMicro ?? 0, f) })}</span>
                  {code ? <span className={s.count}>{latestLine(versions[a.id] ?? [], code)}</span> : null}
                </span>
                <span className={s.wallets}>
                  {code ? (
                    <button type="button" className={s.ghost} aria-expanded={coding === a.id} onClick={() => setCoding(coding === a.id ? null : a.id)}>
                      {code.open}
                    </button>
                  ) : null}
                  {out !== null ? (
                    <span className={s.who}>{t('creator.withdrawnOn', { day: dayOf(out, f) })}</span>
                  ) : (
                    <button type="button" className={s.ghost} disabled={busy !== null} onClick={() => void takeOff(a.id)}>
                      {busy === a.id ? t('wallet.busy') : t('creator.withdraw')}
                    </button>
                  )}
                </span>
                {code && coding === a.id ? <CodeForm agent={a.id} connected={connected} words={code} say={sayOf(t)} onDone={(next) => setVersions((now) => ({ ...now, [a.id]: next }))} /> : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={s.lead}>{t('creator.none')}</p>
      )}
      {mine.agents.length ? <p className={s.fine}>{t('creator.withdrawFine')}</p> : null}
      {code && mine.agents.length ? (
        <p className={s.hint}>
          <a href={href(creatorPath(connected.address))}>{code.page} →</a>
        </p>
      ) : null}
      {error && <p className={s.error}>{error}</p>}
      <details className={s.more}>
        <summary>{t('creator.details')}</summary>
        <ul className={s.moreList}>
          <li>{t('creator.detailsShare', { share })}</li>
          <li>{t('creator.detailsPaid', { min: dollarsOf(payoutMinUsd, f) })}</li>
        </ul>
      </details>
    </>
  );
}

/**
 * `quiet` — on the new agents page, beside «Create agent»'s open form, whose button is the page's one orange
 * action: the card's own buttons (a wallet, «Publish», its signature) stand back. The market's page leaves it off.
 */
export function Creator({ open, code = null, quiet = false }: { open: boolean; code?: CodeWords | null; quiet?: boolean }) {
  const t = useT('agents');
  const go = quiet ? s.ghost : s.go;
  const share = shareOf(AGENT.creatorShareBps, useFormat());
  const href = useHref();
  const [connected, setConnected] = useWallet();
  const [mode, setMode] = useState<'idle' | 'publish' | 'mine'>('idle');
  const [mine, setMine] = useState<Mine | null>(null);
  const [published, setPublished] = useState<PublicAgent | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setMine(null), [connected?.address]);

  const view = async () => {
    if (!connected) return;
    setMode('mine');
    setBusy(true);
    setError(null);
    const sent = await signAndSend(connected.wallet.provider, { kind: 'view' }, connected.address, sayOf(t));
    setBusy(false);
    if (sent.ok) setMine(sent.value as unknown as Mine);
    else setError(sent.error);
  };

  if (!open && !code) return null;

  return (
    <section className={s.card} aria-label={t('creator.title', { share })}>
      <div className={s.cardHead}>
        <h2 className={s.h2}>{t('creator.title', { share })}</h2>
        {connected ? <span className={s.who}>{shortAddress(connected.address)}</span> : <span className={s.badge}>{t('creator.noToken')}</span>}
      </div>
      <p className={s.lead}>{t('creator.lead', { share })}</p>
      {published ? (
        <p className={s.ok}>
          {rich(t('creator.published', { id: published.id }), { link: (chunk) => <a href={href(`/agents/${published.id}`)}>{chunk}</a> })}
        </p>
      ) : null}
      {!connected ? (
        <Connect onConnected={setConnected} quiet={quiet} />
      ) : mode === 'publish' && open ? (
        <Publish
          go={go}
          connected={connected}
          onDone={(agent) => {
            setPublished(agent);
            setMode('idle');
          }}
        />
      ) : mode === 'mine' && mine ? (
        <MyAgents mine={mine} connected={connected} code={code} />
      ) : (
        <div className={s.wallets}>
          {open ? (
            <button type="button" className={go} onClick={() => setMode('publish')}>
              {t('creator.publish')}
            </button>
          ) : null}
          <button type="button" className={s.ghost} disabled={busy} onClick={() => void view()}>
            {busy ? t('wallet.busy') : t('creator.mine')}
          </button>
        </div>
      )}
      {error && <p className={s.error}>{error}</p>}
    </section>
  );
}
