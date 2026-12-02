'use client';

import { useEffect, useState } from 'react';
import { useFormat, useT } from '@/i18n/client';
import type { Format } from '@/i18n/format';
import { NETWORK } from '@/lib/network';
import { followCardOf, type FollowCard } from '@/lib/pilot/follow';
import { useFollow } from '@/lib/pilot/follow-store';
import { signCopyable, signWithdraw } from '@/lib/pilot/follow-sign';
import { useTrading } from '@/lib/trading/store';
import { useWallet } from '@/lib/wallet/store';
import s from '../agents/agents.module.css';
import w from '../agents/follow.module.css';

const SKIP_CODES = new Set(['STOPPED', 'MARKET', 'DAY_LOSS', 'NO_CAPITAL', 'LEADER_CLOSED', 'PRICE_MOVED', 'BELOW_LOT', 'BELOW_MINIMUM', 'POSITION', 'LEVERAGE', 'NO_POSITION', 'MIXED', 'NOT_COPYABLE', 'NO_STOP', 'UNREAD', 'OFF', 'SIGNER', 'DUST', 'CLOSE_FIRST']);
/** Why a close after the leader did not fill, in words: `closeOutcome`'s, the signer's, Hyperliquid's minimum. */
const EXIT_WHY = new Set(['BOOK', 'ORACLE', 'VENUE', 'SIGNER', 'DUST']);
/** A leader's word not saved, in words: the wallet's and RXN's answers (`lib/pilot/follow-sign.ts`, `lib/follow/http.ts`). */
const LEADER_FAILED = new Set(['DECLINED', 'ACCOUNT', 'WALLET', 'NETWORK', 'NO_RUN', 'STALE', 'busy']);

/** When a close goes again, in the page's language: «in 45 seconds», «in 4 minutes» — «now» once its wait is over (the next look). */
function againOf(at: number, now: number, f: Format): string {
  const ms = at - now;
  return ms >= 60_000 ? f.relative(Math.ceil(ms / 60_000), 'minute') : f.relative(Math.max(0, Math.ceil(ms / 1_000)), 'second');
}

/** One copy: its state, its result after every fee with what is open at the mark, its most loss used, what it copied and skipped and why. */
function Card({ card }: { card: FollowCard }) {
  const t = useT('follow');
  const f = useFormat();
  const usd = (n: number) => f.usd(n, { maximumFractionDigits: 2 });
  const tone = card.netUsd > 0 ? w.up : card.netUsd < 0 ? w.down : '';
  /* The card is drawn again on every look of the copy: «now» moves with it. */
  const now = Date.now();
  /* Why it ended — and, at its loss limit, whether it has closed what it held or is still closing it, and when that close goes again. */
  const closing = card.closing && (card.end === 'LOSS' || card.end === 'SPENT') ? t(`closing.${card.end}`) : null;
  const ended = !card.end ? null : closing ? (card.closeNextAt !== null ? `${closing} ${t('nextTry', { when: againOf(card.closeNextAt, now, f) })}` : closing) : t(`ends.${card.end}`);
  return (
    <li className={w.run} data-testid="follow-run">
      <div className={w.runHead}>
        <strong>{card.name ?? `${card.leader.slice(0, 6)}…${card.leader.slice(-4)}`}</strong>
        <span className={s.who}>{t(`status.${card.status}`)}</span>
      </div>
      <dl className={w.facts}>
        <div>
          <dt>{t('net')}</dt>
          <dd className={tone}>{usd(card.netUsd)}</dd>
        </div>
        <div>
          <dt>{t('lost')}</dt>
          <dd>{t('lostOf', { used: usd(card.lostUsd), max: usd(card.maxLossUsd) })}</dd>
        </div>
        <div>
          <dt>{t('budget')}</dt>
          <dd>{usd(card.budgetUsd)}</dd>
        </div>
      </dl>
      <p className={w.note}>
        {t('copied', { n: card.copied })} · {t('skipped', { n: card.skippedTotal })}
        {card.topSkips.length ? ` — ${card.topSkips.map((x) => `${SKIP_CODES.has(x.code) ? t(`skips.${x.code}` as 'skips.OFF') : x.code} (${x.n})`).join(', ')}` : ''}
      </p>
      {card.holding.length ? <p className={w.note}>{t('holding', { what: card.holding.map((h) => `${f.number(h.coins, { maximumFractionDigits: 6 })} ${h.coin}`).join(', ') })}</p> : null}
      {card.mixed.length ? <p className={w.note}>{t('mixed', { coins: card.mixed.join(', ') })}</p> : null}
      {/* A close after the leader still owed: tried until it fills, and when it goes again — or, stopped, what it left and why. */}
      {card.exits.map((e) => {
        const what = `${f.number(e.coins, { maximumFractionDigits: 6 })} ${e.coin}`;
        const why = e.why && EXIT_WHY.has(e.why) ? t(`exitWhy.${e.why}` as 'exitWhy.BOOK') : null;
        const line = card.status === 'running' ? t('exitOwed', { what, n: e.tries }) : t('exitLeft', { what });
        const again = card.status === 'running' && e.nextAt !== null ? t('nextTry', { when: againOf(e.nextAt, now, f) }) : null;
        return (
          <p key={e.coin} className={w.note} data-testid="follow-exit">
            {[line, why, again].filter(Boolean).join(' ')}
          </p>
        );
      })}
      <p className={w.note}>
        {t('rxnFees', { usd: usd(card.rxnFeesUsd) })} · {card.status === 'running' ? t('until', { day: f.date(card.until, { day: 'numeric', month: 'short' }) }) : ended}
      </p>
      {/* A copy that still holds something is not removed: its stops are taken off only by the page that holds it. */}
      {card.status === 'running' || card.holding.length === 0 ? (
        <div className={w.runActions}>
          {card.status === 'running' ? (
            <button type="button" className={s.ghost} onClick={() => useFollow.getState().stop(card.runId)}>
              {t('stop')}
            </button>
          ) : (
            <button type="button" className={s.ghost} onClick={() => useFollow.getState().dismiss(card.runId)}>
              {t('dismiss')}
            </button>
          )}
        </div>
      ) : null}
    </li>
  );
}

/**
 * A leader's own word, signed in their wallet: «Copyable» — as a trader of their own (`agent` 0, on the portfolio), or as
 * the runner of agent n (on that agent's page: RXN's server lists it only from an account with a run of it) — or its
 * withdrawal. One word an account: a new one replaces the one before it.
 */
function Leader({ owner, agent = 0, name = null }: { owner: string; agent?: number; name?: string | null }) {
  const t = useT('follow');
  const f = useFormat();
  const wallet = useWallet((st) => st.wallet);
  const [standing, setStanding] = useState<{ listed: boolean; validUntil: number; agent: number } | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const read = () =>
    fetch(`/api/follow?leader=${owner}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { leader?: { listed?: boolean; validUntil?: number; agent?: number } | null } | null) =>
        setStanding(b?.leader ? { listed: b.leader.listed === true, validUntil: Number(b.leader.validUntil), agent: Number(b.leader.agent) || 0 } : { listed: false, validUntil: 0, agent: 0 }),
      )
      .catch(() => setStanding(null));
  useEffect(() => {
    void read();
  }, [owner]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Listed for what this card signs (on the portfolio — whatever it is): withdraw. Else — sign this card's word, in place of any other. */
  const listedHere = standing?.listed === true && (agent === 0 || standing.agent === agent);
  const act = async () => {
    if (!wallet) return;
    setBusy(true);
    setSaid(null);
    const answer = listedHere ? await signWithdraw(wallet.provider, owner) : await signCopyable(wallet.provider, owner, { agent, network: NETWORK });
    setBusy(false);
    if (!answer.ok) setSaid(t(`leaderFailed.${LEADER_FAILED.has(answer.code) ? answer.code : 'other'}` as 'leaderFailed.other'));
    void read();
  };
  const day = (at: number) => f.date(at, { day: 'numeric', month: 'short' });
  const status = !standing?.listed ? t('leaderOff') : standing.agent === 0 ? t('leaderOn', { day: day(standing.validUntil) }) : t('leaderOnAgent', { n: standing.agent, day: day(standing.validUntil) });
  const title = agent > 0 && name ? t('leaderTitleAgent', { name }) : t('leaderTitle');
  return (
    <section className={`${s.card} ${w.leader}`} aria-label={title} data-testid="follow-leader">
      <div className={s.cardHead}>
        <h2 className={s.h2}>{title}</h2>
        <span className={s.who}>{status}</span>
      </div>
      <p className={s.lead}>{agent > 0 && name ? t('leaderLeadAgent', { name }) : t('leaderLead')}</p>
      <button type="button" className={s.ghost} disabled={!wallet || busy || standing === null} onClick={() => void act()}>
        {listedHere ? t('leaderWithdraw') : agent > 0 && name ? t('leaderSignAgent', { name }) : t('leaderSign')}
      </button>
      {said ? <p className={w.note}>{said}</p> : null}
    </section>
  );
}

/**
 * The person's copies on the portfolio and on the autopilot's page, behind the trading door: each copy's card,
 * «Stop», and the person's own «Copyable». Where the autopilot drives (the desktop app) the copies run from this very
 * store (`lib/pilot/follow-store.ts`); elsewhere their cards show what was kept. `leaderOf` — on an agent's page: only
 * the person's «Copyable» as that agent's runner.
 */
export default function FollowRuns({ leaderOf }: { leaderOf?: Readonly<{ agent: number; name: string }> } = {}) {
  const t = useT('follow');
  const owner = useTrading((st) => st.owner);
  const runs = useFollow((st) => st.runs);
  useEffect(() => {
    useFollow.getState().follow(owner);
  }, [owner]);
  if (!owner) return null;
  if (leaderOf) return <Leader owner={owner} agent={leaderOf.agent} name={leaderOf.name} />;
  const cards = [...runs].sort((a, b) => b.startedAt - a.startedAt).map(followCardOf);
  return (
    <div className={w.runs} data-testid="follow-runs">
      <section className={s.card} aria-label={t('runsTitle')}>
        <div className={s.cardHead}>
          <h2 className={s.h2}>{t('runsTitle')}</h2>
        </div>
        {cards.length ? (
          <ul className={w.runList}>
            {cards.map((c) => (
              <Card key={c.runId} card={c} />
            ))}
          </ul>
        ) : (
          <p className={s.lead}>{t('runsNone')}</p>
        )}
      </section>
      <Leader owner={owner} />
    </div>
  );
}
