'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { AGENT_MANDATE, agentNotionalCap, draftAgentMandate, type AgentNetwork, type SignedAgentMandate } from '../../engine/agent-mandate.ts';
import type { ApprovedAgent } from '../../engine/info.ts';
import { fromLinkOf, LIMIT_KEYS, type LimitKey } from '@/lib/agents/limits';
import { askConnect } from '@/lib/connect';
import { HL } from '@/lib/network';
import { readApprovals } from '@/lib/trading/account';
import {
  addressTail,
  agentInputOf,
  apiPageOf,
  CHECK_TAIL,
  codeCommandOf,
  CONNECT_DEFAULTS,
  CONNECT_MARKETS,
  DAY_CHOICES,
  handBack,
  LEVERAGE_CHOICES,
  linkOf,
  LOSS_CHOICES,
  lossOf,
  NAMED_KEYS,
  pollDelay,
  signMandate,
  slotsOf,
  type AgentInput,
  type SignRefusal,
} from '@/lib/trading/agent-connect';
import { shortAddress } from '@/lib/wallet/providers';
import { useWallet } from '@/lib/wallet/store';
import { ConnectWallet } from '../ConnectWallet';
import a from '../agents/agents.module.css';
import c from './agent-connect.module.css';

/**
 * rxn.gg/agents/connect: the person's own agent, connected by its key's address. Four steps, one orange
 * button at a time — the address checked by the person, the key approved on Hyperliquid, the limits signed, the code
 * back to the agent — and beside them the account's keys, each with «Remove on Hyperliquid». The key itself never comes
 * here: only its address, from the agent's link — and a link is anyone's to send, so the address goes no further until
 * the person checks its last characters against their own terminal and says the key is theirs. The flow's rules are
 * `lib/trading/agent-connect.ts`, the mandate the engine's (`engine/agent-mandate.ts`). Every word —
 * `i18n/messages/en/connect.ts`.
 */

type Stage = 'agent' | 'wallet' | 'approve' | 'limits' | 'done';
type Problem = Exclude<AgentInput, { ok: true }>['why'] | 'LINK_KEY';

function useCopy(): [string | null, (key: string, text: string) => void] {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = useCallback((key: string, text: string) => {
    void navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopied(key);
        setTimeout(() => setCopied((now) => (now === key ? null : now)), 1_600);
      })
      .catch(() => {});
  }, []);
  return [copied, copy];
}

function Step({ n, title, state, children }: { n: number; title: string; state: 'now' | 'done' | 'later'; children?: ReactNode }) {
  return (
    <section className={`${a.card} ${c.step}`} data-state={state} aria-label={title}>
      <h2 className={c.stepHead}>
        <span className={c.num} aria-hidden="true">
          {state === 'done' ? '✓' : n}
        </span>
        {title}
      </h2>
      {state === 'later' ? null : children}
    </section>
  );
}

export default function AgentConnect({ pkg }: { pkg: string | null }) {
  const t = useT('connect');
  const f = useFormat();
  const address = useWallet((s) => s.address);
  const wallet = useWallet((s) => s.wallet);
  const owner = address?.toLowerCase() ?? null;

  /* The agent: from the link, or pasted — and the person's own word that it is theirs, checked by its last characters. */
  const [agent, setAgent] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [linkNetwork, setLinkNetwork] = useState<AgentNetwork>(HL.network);
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);

  /* The limits: the page's own start, or those the link carries — set on rxn.gg/agents «Create agent», only
     the page's own choices (`linkOf`); the person sees each one here, is told they came from the link and which it asked
     for that the page does not offer, and signs what they see. */
  const [lossUsd, setLossUsd] = useState<number>(CONNECT_DEFAULTS.lossUsd);
  const [lossText, setLossText] = useState('');
  const [leverage, setLeverage] = useState<number>(CONNECT_DEFAULTS.leverage);
  const [days, setDays] = useState<number>(CONNECT_DEFAULTS.days);
  const [markets, setMarkets] = useState<readonly string[]>(CONNECT_DEFAULTS.markets);
  const [fromLink, setFromLink] = useState(false);
  const [refused, setRefused] = useState<readonly LimitKey[]>([]);

  /* The link, read once and whole — the agent, its network and its limits — before a key in it empties the address bar. */
  const linkRead = useRef(false);
  useEffect(() => {
    if (linkRead.current) return;
    linkRead.current = true;
    const link = linkOf(window.location.search);
    if (link.agent) setAgent(link.agent);
    else if (link.why === 'KEY') {
      /* A private key in the link is exposed already: out of the address bar and the history entry, and said so. */
      window.history.replaceState(null, '', window.location.pathname);
      setProblem('LINK_KEY');
    } else if (link.why) setProblem('ADDRESS');
    setLinkNetwork(link.network);
    const { limits } = link.limits;
    if (limits.lossUsd !== undefined) {
      if ((LOSS_CHOICES as readonly number[]).includes(limits.lossUsd)) setLossUsd(limits.lossUsd);
      else setLossText(String(limits.lossUsd));
    }
    if (limits.leverage !== undefined) setLeverage(limits.leverage);
    if (limits.days !== undefined) setDays(limits.days);
    if (limits.markets !== undefined) setMarkets(limits.markets);
    setFromLink(fromLinkOf(link.limits));
    setRefused(link.limits.refused);
  }, []);
  const take = () => {
    const input = agentInputOf(typed);
    if (input.ok) {
      setAgent(input.agent);
      setProblem(null);
      setTyped('');
    } else {
      setProblem(input.why);
      /* A private key pasted by mistake is not kept, not even in the field. */
      if (input.why === 'KEY') setTyped('');
    }
  };
  /* Another address, another check. */
  useEffect(() => setConfirmed(false), [agent]);
  const wrongNetwork = linkNetwork !== HL.network;
  const self = agent !== null && owner !== null && agent === owner;

  /* The account's keys, read from Hyperliquid (weight 20). */
  const [agents, setAgents] = useState<readonly ApprovedAgent[] | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const attempt = useRef(0);
  /* «Check again», coming back to the tab: at once, and the waits start over. */
  const refresh = useCallback(() => {
    attempt.current = 0;
    setTick((n) => n + 1);
  }, []);
  useEffect(() => {
    if (!owner) {
      setAgents(null);
      return;
    }
    const abort = new AbortController();
    readApprovals(owner, null, abort.signal)
      .then((read) => {
        setAgents(read.agents);
        setReadFailed(false);
      })
      .catch(() => {
        if (!abort.signal.aborted) setReadFailed(true);
      });
    return () => abort.abort();
  }, [owner, tick]);
  const now = Date.now();
  const slots = slotsOf(agents ?? [], agent, now);
  const approval = slots.approval;

  const stage: Stage = !agent || self || wrongNetwork || !confirmed ? 'agent' : !owner ? 'wallet' : !approval ? 'approve' : 'limits';

  /*
   * Asked again only while something is awaited — the approval at its step, a removal the person started, a read that
   * failed — and only while the page is seen: 5 s, then twice as long each time, a minute at most (`pollDelay`).
   */
  const awaiting = owner !== null && ((stage === 'approve' && !approval) || (removing !== null && slots.rows.some((r) => r.address === removing)) || readFailed);
  useEffect(() => {
    attempt.current = 0;
  }, [stage, removing]);
  useEffect(() => {
    if (!awaiting) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const plan = () => {
      if (timer) clearTimeout(timer);
      timer = null;
      if (document.hidden) return;
      timer = setTimeout(() => {
        attempt.current += 1;
        setTick((n) => n + 1);
      }, pollDelay(attempt.current));
    };
    const seen = () => {
      if (document.hidden) return plan();
      refresh();
    };
    plan();
    document.addEventListener('visibilitychange', seen);
    window.addEventListener('focus', seen);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', seen);
      window.removeEventListener('focus', seen);
    };
  }, [awaiting, tick, refresh]);
  useEffect(() => {
    if (removing && agents && !agents.some((r) => r.address.toLowerCase() === removing)) setRemoving(null);
  }, [agents, removing]);

  const typedLoss = lossText ? lossOf(lossText) : null;
  const loss = lossText ? typedLoss : lossUsd;
  const lossOk = loss !== null && loss >= AGENT_MANDATE.minLossUsd && loss <= AGENT_MANDATE.maxLossUsd;
  const toggle = (coin: string) => setMarkets((now) => (now.includes(coin) ? now.filter((m) => m !== coin) : now.length >= AGENT_MANDATE.maxMarkets ? now : [...now, coin]));

  /* The mandate as it would be signed at a moment: the days from then, cut at the end of the key's approval. */
  const draftAt = (at: number) =>
    agent && owner && lossOk
      ? draftAgentMandate({ account: owner, agent, network: HL.network, chainId: 1, maxLossUsd: loss!, maxLeverage: leverage, markets: CONNECT_MARKETS.filter((m) => markets.includes(m)), days, now: at, keyValidUntil: approval?.validUntil ?? null })
      : null;
  const draft = draftAt(now);

  /* The signature, and what goes back — only while it is the account's, for this agent, under a key still approved. */
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<SignRefusal | null>(null);
  const [signedAs, setSigned] = useState<SignedAgentMandate | null>(null);
  const signed = signedAs && owner === signedAs.account && agent === signedAs.agent && approval && stage === 'limits' ? signedAs : null;
  useEffect(() => {
    if (signedAs && !signed) setSigned(null);
  }, [signedAs, signed]);
  const sign = async () => {
    const fresh = draftAt(Date.now());
    if (!wallet || !owner || !fresh) return;
    setBusy(true);
    setRefusal(null);
    /* The chain is the wallet's own: `signMandate` asks it. */
    const { chainId: _any, ...unsigned } = fresh;
    const out = await signMandate(wallet.provider, owner, unsigned);
    setBusy(false);
    if (out.ok) setSigned(out.signed);
    else setRefusal(out.reason);
  };
  const back = useMemo(() => (signed ? handBack(signed) : null), [signed]);
  const [download, setDownload] = useState<string | null>(null);
  useEffect(() => {
    if (!back) return setDownload(null);
    const url = URL.createObjectURL(new Blob([back.file], { type: 'application/json' }));
    setDownload(url);
    return () => URL.revokeObjectURL(url);
  }, [back]);
  const [copied, copy] = useCopy();

  const shown: Stage = signed ? 'done' : stage;
  const order: readonly Stage[] = ['agent', 'wallet', 'approve', 'limits', 'done'];
  const stateOf = (s: Stage): 'now' | 'done' | 'later' => (order.indexOf(s) < order.indexOf(shown) ? 'done' : s === shown ? 'now' : 'later');
  const apiPage = apiPageOf(HL.app);
  const day = (ms: number) => f.date(ms, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const usd = (n: number) => f.usd(n, { maximumFractionDigits: Number.isInteger(n) ? 0 : 2 });
  const netName = (n: AgentNetwork) => (n === 'testnet' ? 'Testnet' : 'Mainnet');
  /* What the page put in place of a limit the link asked for and it does not offer: its own start. */
  const startOf = (key: LimitKey) =>
    key === 'lossUsd' ? usd(CONNECT_DEFAULTS.lossUsd) : key === 'leverage' ? `${CONNECT_DEFAULTS.leverage}×` : key === 'markets' ? CONNECT_DEFAULTS.markets.join(', ') : t('limits.daysN', { n: CONNECT_DEFAULTS.days });
  const command = back ? codeCommandOf(pkg, HL.network, back.code) : null;
  const split = agent ? addressTail(agent) : null;

  return (
    <div className={c.layout}>
      <div className={c.flow}>
        <Step n={1} title={t('agent.title')} state={stage === 'agent' ? 'now' : 'done'}>
          {agent && split && !self && !wrongNetwork ? (
            <>
              <div className={c.agentRow}>
                <code className={c.address}>
                  {split.head}
                  <mark className={c.tail}>{split.tail}</mark>
                </code>
                <button type="button" className={a.copy} onClick={() => setAgent(null)}>
                  {t('agent.change')}
                </button>
              </div>
              {confirmed ? null : (
                <>
                  <p className={c.check}>
                    {t('agent.check', { n: CHECK_TAIL })} <strong className={c.tailBig}>…{split.tail}</strong>
                  </p>
                  <p className={c.warn} role="note">
                    {t('agent.warn')}
                  </p>
                </>
              )}
              {/* Stays in sight once ticked: the person's word can be taken back, and every step after it stops. */}
              <label className={c.confirm}>
                <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                <span>{t('agent.mine')}</span>
              </label>
            </>
          ) : (
            <>
              <p className={a.lead}>{t('agent.lead')}</p>
              <form
                className={c.paste}
                onSubmit={(e) => {
                  e.preventDefault();
                  take();
                }}
              >
                <label className={c.label} htmlFor="agent-address">
                  {t('agent.label')}
                </label>
                <div className={c.pasteRow}>
                  <input id="agent-address" className={c.input} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t('agent.placeholder')} autoComplete="off" spellCheck={false} inputMode="text" />
                  <button type="submit" className={a.go}>
                    {t('agent.use')}
                  </button>
                </div>
              </form>
              {self ? <p className={a.error}>{t('agent.self')}</p> : null}
              {wrongNetwork && agent ? <p className={a.error}>{t('agent.network', { network: netName(linkNetwork), here: netName(HL.network) })}</p> : null}
              {problem === 'EMPTY' ? <p className={a.error}>{t('agent.empty')}</p> : null}
              {problem === 'KEY' ? <p className={a.error}>{t('agent.key')}</p> : null}
              {problem === 'LINK_KEY' ? <p className={a.error}>{t('agent.keyInLink')}</p> : null}
              {problem === 'ADDRESS' ? <p className={a.error}>{t('agent.bad')}</p> : null}
            </>
          )}
        </Step>

        <Step n={2} title={t('approve.title')} state={stateOf('approve') === 'done' ? 'done' : stage === 'wallet' || stage === 'approve' ? 'now' : 'later'}>
          {!owner ? (
            <>
              <p className={a.stepTitle}>{t('wallet.title')}</p>
              <p className={a.lead}>{t('wallet.lead')}</p>
              <ConnectWallet onClick={askConnect} />
            </>
          ) : approval ? (
            <p className={a.ok}>
              {approval.validUntil === null ? t('approve.doneNoEnd', { name: approval.name }) : approval.name ? t('approve.done', { name: approval.name, until: day(approval.validUntil) }) : t('approve.doneUnnamed', { until: day(approval.validUntil) })}
            </p>
          ) : (
            <>
              {slots.misnamed ? <p className={a.error}>{t('approve.rxnName')}</p> : null}
              <p className={a.lead}>{t('approve.lead')}</p>
              <div className={c.actions}>
                <a className={a.go} href={apiPage} target="_blank" rel="noopener noreferrer" onClick={() => agent && copy('approve', agent)}>
                  {t('approve.open')} ↗
                </a>
                <button type="button" className={a.ghost} onClick={() => agent && copy('approve', agent)}>
                  {copied === 'approve' ? t('approve.copied') : t('approve.copy')}
                </button>
              </div>
              <p className={c.wait} role="status">
                <span className={c.dot} aria-hidden="true" />
                {readFailed ? t('errors.READ') : t('approve.waiting')}
                <button type="button" className={c.link} onClick={refresh}>
                  {t('approve.check')}
                </button>
              </p>
              {slots.full ? <p className={a.error}>{t('approve.full', { max: NAMED_KEYS })}</p> : null}
            </>
          )}
        </Step>

        <Step n={3} title={t('limits.title')} state={signed ? 'done' : stage === 'limits' ? 'now' : 'later'}>
          {signed ? (
            <p className={a.line}>{t('limits.summary', { loss: usd(signed.maxLossUsd), held: usd(agentNotionalCap(signed)), lev: signed.maxLeverage, markets: signed.markets.join(', '), until: day(signed.validUntil) })}</p>
          ) : (
            <>
              {/* A link is anyone's to send: limits it filled in are said so, and any it asked for that the page does not
                  offer — dropped — are named with what stands instead. */}
              {fromLink ? (
                <p className={a.hint} data-testid="limits-from-link">
                  {t('limits.fromLink')}
                </p>
              ) : null}
              {refused.map((key) => (
                <p key={key} className={a.error} data-testid="limits-refused">
                  {t('limits.refused', { what: LIMIT_KEYS[key], value: startOf(key) })}
                </p>
              ))}
              <div className={a.step}>
                <p className={a.stepTitle}>{t('limits.loss')}</p>
                <div className={a.chips}>
                  {LOSS_CHOICES.map((b) => (
                    <button key={b} type="button" className={a.chip} aria-pressed={!lossText && lossUsd === b} onClick={() => (setLossUsd(b), setLossText(''))}>
                      {usd(b)}
                    </button>
                  ))}
                  <input className={`${c.input} ${c.other}`} value={lossText} onChange={(e) => setLossText(e.target.value)} placeholder={t('limits.other')} inputMode="decimal" aria-label={`${t('limits.loss')} — ${t('limits.other')}`} aria-invalid={Boolean(lossText) && !lossOk} />
                </div>
                {lossText && !lossOk ? <p className={a.error}>{t('limits.lossBad', { min: usd(AGENT_MANDATE.minLossUsd), max: usd(AGENT_MANDATE.maxLossUsd) })}</p> : null}
              </div>
              <div className={a.step}>
                <p className={a.stepTitle}>
                  {t('limits.markets')} <span className={c.hintInline}>{t('limits.marketsHint', { max: AGENT_MANDATE.maxMarkets })}</span>
                </p>
                <div className={a.chips}>
                  {CONNECT_MARKETS.map((m) => (
                    <button key={m} type="button" className={a.chip} aria-pressed={markets.includes(m)} onClick={() => toggle(m)}>
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div className={c.pair}>
                <div className={a.step}>
                  <p className={a.stepTitle}>{t('limits.leverage')}</p>
                  <div className={a.chips}>
                    {LEVERAGE_CHOICES.map((l) => (
                      <button key={l} type="button" className={`${a.chip} ${c.small}`} aria-pressed={leverage === l} onClick={() => setLeverage(l)}>
                        {l}×
                      </button>
                    ))}
                  </div>
                </div>
                <div className={a.step}>
                  <p className={a.stepTitle}>{t('limits.days')}</p>
                  <div className={a.chips}>
                    {DAY_CHOICES.map((d) => (
                      <button key={d} type="button" className={`${a.chip} ${c.small}`} aria-pressed={days === d} onClick={() => setDays(d)}>
                        {t('limits.daysN', { n: d })}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              {draft && markets.length ? (
                <p className={a.line}>{t('limits.summary', { loss: usd(draft.maxLossUsd), held: usd(agentNotionalCap(draft)), lev: draft.maxLeverage, markets: draft.markets.join(', '), until: day(draft.validUntil) })}</p>
              ) : null}
              <button type="button" className={a.go} disabled={busy || !draft || !markets.length} onClick={() => void sign()}>
                {busy ? t('limits.busy') : t('limits.sign')}
              </button>
              {refusal ? <p className={a.error}>{t(`errors.${refusal}`, { account: owner ? shortAddress(owner) : '' })}</p> : null}
              <p className={a.fine}>{t('limits.fine')}</p>
            </>
          )}
        </Step>

        {signed && back ? (
          <Step n={4} title={t('done.title')} state="now">
            <p className={a.ok}>{t('done.lead')}</p>
            {command ? (
              <div className={a.step}>
                <p className={a.stepTitle}>{t('done.command')}</p>
                <div className={`${a.cmd} ${c.clip}`}>
                  <code title={command}>{command}</code>
                  <button type="button" className={a.copy} onClick={() => copy('command', command)}>
                    {copied === 'command' ? t('done.copied') : t('done.copy')}
                  </button>
                </div>
              </div>
            ) : null}
            <div className={a.step}>
              <p className={a.stepTitle}>{t('done.code')}</p>
              <div className={`${a.cmd} ${c.clip}`}>
                <code title={back.code}>{back.code}</code>
                <button type="button" className={command ? a.copy : `${a.copy} ${c.copyMain}`} onClick={() => copy('code', back.code)}>
                  {copied === 'code' ? t('done.copied') : t('done.copy')}
                </button>
              </div>
            </div>
            <div className={c.actions}>
              {download ? (
                <a className={a.ghost} href={download} download={back.fileName}>
                  {t('done.download', { file: back.fileName })}
                </a>
              ) : null}
              <button type="button" className={a.ghost} onClick={() => setSigned(null)}>
                {t('done.again')}
              </button>
            </div>
            <p className={a.fine}>{t('done.file')}</p>
          </Step>
        ) : null}
      </div>

      <aside className={`${a.card} ${c.keys}`} aria-label={t('list.title')}>
        <h2 className={c.stepHead}>{t('list.title')}</h2>
        <p className={a.fine}>{t('list.lead')}</p>
        {!owner ? (
          <p className={a.hint}>{t('list.connectFirst')}</p>
        ) : agents === null ? (
          readFailed ? <p className={a.error}>{t('errors.READ')}</p> : <p className={a.hint}>…</p>
        ) : slots.rows.length === 0 ? (
          <p className={a.hint}>{t('list.empty')}</p>
        ) : (
          <ul className={c.rows}>
            {slots.rows.map((row) => (
              <li key={row.address} className={c.row} data-mine={row.mine || undefined}>
                <div className={c.rowHead}>
                  <span className={c.name}>{row.name || t('list.unnamed')}</span>
                  {row.mine ? <span className={a.badge}>{t('list.mine')}</span> : row.rxn ? <span className={a.who}>{t('list.rxn')}</span> : null}
                </div>
                <span className={c.meta}>
                  <code>{shortAddress(row.address)}</code> · {row.validUntil === null ? t('list.noEnd') : t('list.until', { date: day(row.validUntil) })}
                </span>
                {row.rxn && !row.mine ? (
                  <span className={c.meta}>{t('list.rxnOff')}</span>
                ) : removing === row.address ? (
                  <p className={c.revokeHow} role="status">
                    {t('list.revokeHow')}
                  </p>
                ) : (
                  /* It opens Hyperliquid's API page, where the wallet removes the key: RXN removes nothing itself. */
                  <a
                    className={c.revoke}
                    href={apiPage}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      copy(`remove:${row.address}`, row.address);
                      setRemoving(row.address);
                    }}
                  >
                    {t('list.revoke')} ↗
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
        {owner && agents ? <p className={a.fine}>{t('approve.slots', { n: slots.named, max: NAMED_KEYS })}</p> : null}
      </aside>
    </div>
  );
}
