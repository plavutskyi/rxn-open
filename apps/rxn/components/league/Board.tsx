'use client';

import { useEffect, useMemo, useState } from 'react';
import { format, type Values } from '@/i18n/icu';
import { formatOf } from '@/i18n/format';
import { joinPractice, loadKept, loadMe, loadState, refusedOf, signWord, step, syncPractice, type Kept, type LeagueAccount, type LeagueError, type Refused } from '@/lib/league/client';
import type { ChallengeView, GroupView, MeView, PlaceView, RowView } from '@/lib/league/http';
import type { LeagueWords, PageView } from '@/lib/league/page';
import { useAccount } from '../account/useAccount';
import s from '../account/page.module.css';
import m from './league.module.css';

/**
 * The part of rxn.gg/rewards/league the browser adds: the Practice league joined with one tap (no wallet) and
 * the live league with one signature; the person's group this week — the line that goes up and the line that goes down —
 * their own week, last week's result and the RXN Challenge. The server counts and keeps everything (`lib/league/http.ts`);
 * this device keeps only its keys, and says the orders placed and cancelled on Demo as they happen (`syncPractice`) — the
 * league's own account of them (RXN's fills from Hyperliquid's prices) shows beside, with the orders it did not take.
 *
 * Nothing empty is drawn as a figure: a week with no trade says so in words instead of «0%», a row without one shows
 * dashes, a group where no one has traded yet is one line instead of a table of dashes, and a Challenge just started says
 * it counts from now instead of «$0 / $800». How many move is the group's own count, never a fixed number; a prize shows
 * only on a day one is set for, in its own words.
 */

type Tab = 'practice' | 'live';

export function Board({ view, words }: { view: PageView; words: LeagueWords }) {
  const say = (message: string, values?: Values) => format(message, values, view.intl);
  const f = useMemo(() => formatOf(view.locale), [view.locale]);
  const account = useAccount();
  const [kept, setKept] = useState<Kept>({ practice: null, live: null, wallet: null });
  const [me, setMe] = useState<MeView>({ practice: null, live: null });
  const [tab, setTab] = useState<Tab>('practice');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<LeagueError | null>(null);
  const [wantSign, setWantSign] = useState(false);
  const [league, setLeague] = useState<LeagueAccount | null>(null);
  const [refused, setRefused] = useState<readonly Refused[]>([]);
  /** After a sync: the league's account, and what it did not take. */
  const look = async (k: Kept) => {
    if (!k.practice) return;
    await syncPractice(k);
    setLeague(await loadState(k));
    setRefused(refusedOf());
  };

  const errorOf = (e: LeagueError) => (words.errors as Record<string, string>)[e] ?? words.errors.noAnswer;
  const pct = (x: number, signed = true) => f.percent(x, { maximumFractionDigits: 2, ...(signed ? { signDisplay: 'exceptZero' } : {}) });
  const tierName = (t: string) => (words.tiers as Record<string, string>)[t] ?? t;
  const statusWords = words.status as Record<string, string>;

  const refresh = async (k: Kept) => {
    const r = await loadMe(k);
    if (r.ok) {
      setKept(r.kept);
      setMe(r.me);
    }
    return r;
  };

  useEffect(() => {
    const k = loadKept();
    void refresh(k).then((r) => {
      if (r.ok && r.kept.practice) void look(r.kept);
      if (r.ok && r.me.live && !r.me.practice) setTab('live');
      setReady(true);
    });
    // Back on the page: what this browser's Demo did meanwhile goes to the server, then the numbers come again.
    const tick = setInterval(() => {
      const now = loadKept();
      if (now.practice) void look(now);
    }, 20_000);
    return () => clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const act = async (name: string, run: () => Promise<{ ok: true; me: MeView; kept: Kept } | { ok: false; error: LeagueError }>) => {
    setBusy(name);
    setError(null);
    const r = await run();
    setBusy(null);
    if (!r.ok) return setError(r.error);
    setKept(r.kept);
    setMe(r.me);
    if (r.kept.practice) void look(r.kept);
  };

  // The Challenge needs a Practice player: one tap makes it and starts the Challenge.
  const startChallenge = async () => {
    let k = kept;
    if (!k.practice) {
      const joined = await joinPractice(k);
      if (!joined.ok) return joined;
      k = joined.kept;
    }
    return step(k, 'challenge');
  };

  const who = account.whose?.how === 'wallet' && account.whose.wallet ? { address: account.whose.address, provider: account.whose.wallet.provider } : null;

  const signJoin = async () => {
    if (!who) return setWantSign(true);
    await act('sign', () => signWord(kept, 'join', who.provider, who.address, me.practice?.id ?? null));
    setWantSign(false);
  };

  // A wallet connected from the card signs at once: one tap meant both.
  useEffect(() => {
    if (wantSign && who && busy === null && !me.live) void signJoin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantSign, who?.address]);

  const signCard = (label: string) => (
    <div className={m.actions}>
      {wantSign && !who ? (
        account.wallets.length ? (
          account.wallets.map((w) => (
            <button key={w.info.id} type="button" className={s.go} disabled={account.busy} onClick={() => void account.connect(w)}>
              {w.info.icon ? <img src={w.info.icon} alt="" width={18} height={18} /> : null}
              {say(words.connectWith, { name: w.info.name })}
            </button>
          ))
        ) : (
          <p className={m.line}>{words.noWallet}</p>
        )
      ) : (
        <button type="button" className={s.go} disabled={!ready || busy !== null} onClick={() => void signJoin()}>
          {busy === 'sign' ? words.checkWallet : label}
        </button>
      )}
      <p className={m.fine}>{words.signFine}</p>
    </div>
  );

  const days = (r: { activeDays: number; daysAll: boolean }) => (!r.daysAll ? say(words.daysMore, { n: r.activeDays }) : r.activeDays >= view.rules.minActiveDays ? say(words.daysEnough, { n: r.activeDays }) : say(words.days, { n: r.activeDays, need: view.rules.minActiveDays }));
  const statusOf = (status: string | null) => (status ? say(statusWords[status] ?? '', { need: view.rules.minActiveDays, pct: pct(view.rules.maxDrawdown, false) }) : statusWords.unread);

  const table = (g: GroupView) => {
    const rows: React.ReactNode[] = [];
    const sep = (key: string, text: string, kind: 'up' | 'down') => (
      <tr key={key} className={kind === 'up' ? m.lineUp : m.lineDown}>
        <td colSpan={6}>{text}</td>
      </tr>
    );
    g.rows.forEach((r: RowView, i) => {
      const traded = r.activeDays > 0;
      if (g.downFrom !== null && r.rank === g.downFrom) rows.push(sep('down', say(words.downLine, { n: g.rows.filter((x) => x.zone === 'down').length }), 'down'));
      rows.push(
        <tr key={`${r.name}-${i}`} className={`${r.you ? m.you : ''} ${r.zone === 'up' ? m.zoneUp : r.zone === 'down' ? m.zoneDown : ''}`} aria-current={r.you ? 'true' : undefined}>
          <td className={m.rank}>{r.rank ?? '—'}</td>
          <td className={m.who}>
            <span className={m.mono}>{r.name}</span>
            {r.you && <span className={m.youChip}>{words.you}</span>}
          </td>
          <td className={!traded || r.returnPct === null ? s.dim : r.returnPct >= 0 ? s.up : s.down}>{!traded || r.returnPct === null ? '—' : pct(r.returnPct)}</td>
          <td className={`${m.wide} ${traded && r.drawdownPct ? s.down : s.dim}`}>{!traded || r.drawdownPct === null ? '—' : r.drawdownPct > 0 ? `−${pct(r.drawdownPct, false)}` : pct(0, false)}</td>
          <td className={`${m.wide} ${s.dim}`}>{!traded ? '—' : r.daysAll ? r.activeDays : `${r.activeDays}+`}</td>
          <td className={m.scoreCell}>{r.status === 'in' && r.score !== null ? f.number(r.score, { maximumSignificantDigits: 3 }) : <span className={m.state} title={statusOf(r.status)}><span className={m.stateLong}>{statusOf(r.status)}</span><span className={m.stateShort} aria-hidden="true">—</span></span>}</td>
        </tr>,
      );
      if (g.upTo !== null && r.rank === g.upTo) rows.push(sep('up', say(words.upLine, { n: g.upTo }), 'up'));
    });
    return (
      <div className={s.scroll}>
        <table className={m.table}>
          <thead>
            <tr>
              <th scope="col">{words.rank}</th>
              <th scope="col">{words.name}</th>
              <th scope="col">{words.return}</th>
              <th scope="col" className={m.wide}>
                {words.drawdown}
              </th>
              <th scope="col" className={m.wide}>
                {words.challengeDays}
              </th>
              <th scope="col">{words.score}</th>
            </tr>
          </thead>
          <tbody>{rows}</tbody>
        </table>
      </div>
    );
  };

  const lastOf = (p: PlaceView) => {
    const r = p.last;
    if (!r) return null;
    const moved = r.zone === 'up' ? say(words.lastUp, { tier: tierName(r.next) }) : r.zone === 'down' ? say(words.lastDown, { tier: tierName(r.next) }) : say(words.lastStay, { tier: tierName(r.next) });
    const where = r.farm ? say(words.lastFarm, { tier: tierName(r.tier) }) : r.rank !== null ? say(words.lastRank, { rank: r.rank, of: r.of, tier: tierName(r.tier) }) : say(words.lastQuiet, { tier: tierName(r.tier) });
    return (
      <p className={m.last}>
        {where} · {moved}
      </p>
    );
  };

  const place = (p: PlaceView, league: Tab, extra: React.ReactNode) => {
    const g = p.group;
    const w = p.week;
    return (
      <section className={`${s.card} ${m.pad}`} aria-label={words.yourWeek}>
        <div className={m.head2}>
          <div>
            <p className={s.label}>{g ? say(words.group, { tier: tierName(g.tier), n: g.n }) : tierName(p.tier)}</p>
            <h2 className={m.h2}>
              <span className={`${m.tier} ${m[`tier_${p.tier}`] ?? ''}`} aria-hidden="true" />
              {say(words.youAre, { name: p.name })}
            </h2>
          </div>
          {g && <p className={m.fine}>{say(words.weekEnds, { date: f.date(g.to - 1, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) })}</p>}
        </div>
        {extra}
        {!w || w.activeDays === 0 ? (
          <p className={m.line}>{w ? say(words.emptyWeek, { need: view.rules.minActiveDays }) : words.notYet}</p>
        ) : (
          <>
            <div className={m.stats}>
              <div>
                <p className={s.label}>{words.return}</p>
                <p className={`${s.figure} ${w.returnPct === null ? s.dim : w.returnPct >= 0 ? s.up : s.down}`}>{w.returnPct === null ? '—' : pct(w.returnPct)}</p>
              </div>
              <div>
                <p className={s.label}>{words.drawdown}</p>
                <p className={`${s.figure} ${w.drawdownPct ? s.down : s.dim}`}>{w.drawdownPct === null ? '—' : w.drawdownPct > 0 ? `−${pct(w.drawdownPct, false)}` : pct(0, false)}</p>
              </div>
              <div>
                <p className={s.label}>{words.score}</p>
                <p className={s.figure}>{w.status === 'in' && w.score !== null ? f.number(w.score, { maximumSignificantDigits: 3 }) : '—'}</p>
              </div>
            </div>
            <p className={m.facts}>
              <span>{days(w)}</span>
              <span className={w.status === 'in' ? m.okText : w.status === 'deep' || w.status === 'farm' ? m.badText : undefined}>{statusOf(w.status)}</span>
            </p>
            <p className={m.fine}>{words.scoreLine}</p>
          </>
        )}
        {lastOf(p)}
        {g ? (
          <>
            {g.rows.some((r) => r.activeDays > 0) ? (
              <>
                {table(g)}
                <p className={m.fine}>
                  {statusOf('quiet')} · {statusOf('deep')}
                </p>
              </>
            ) : (
              <p className={m.line}>{words.groupQuiet}</p>
            )}
            <p className={m.fine}>
              {g.zone > 0 ? say(words.zoneNow, { n: g.zone }) : words.zoneNone}
              {g.tier === 'hyper' ? ` · ${words.noUp}` : ''}
              {g.tier === 'bronze' ? ` · ${words.noDown}` : ''}
              {g.readAt ? ` · ${say(words.counted, { date: f.date(g.readAt, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) })}` : ''}
            </p>
          </>
        ) : (
          <p className={m.line}>{words.drawing}</p>
        )}
        <div className={m.actions}>
          <button type="button" className={s.ghost} disabled={busy !== null} onClick={() => void act(`leave-${league}`, () => step(kept, 'leave', league))}>
            {busy === `leave-${league}` ? words.leaving : words.leave}
          </button>
        </div>
      </section>
    );
  };

  const challengeCard = (c: ChallengeView | null) => {
    const ch = view.challenge;
    const rules = say(words.challengeRules, { target: pct(ch.target), targetUsd: f.usd(ch.base * ch.target, { maximumFractionDigits: 0 }), limit: pct(-ch.dayLimit), limitUsd: f.usd(ch.base * ch.dayLimit, { maximumFractionDigits: 0 }), days: ch.minDays, share: pct(ch.topShare, false) });
    const missing = words.missing as Record<string, string>;
    const state = c?.state ?? 'none';
    // Just started, nothing traded since: words, not «$0 / $800».
    const fresh = c !== null && state === 'running' && c.days === 0 && c.profit === 0;
    return (
      <section className={`${s.card} ${m.pad} ${state === 'passed' ? m.passedCard : ''}`} aria-label={words.challengeTitle}>
        <div className={m.head2}>
          <h2 className={m.h2}>{words.challengeTitle}</h2>
          {state === 'passed' && <span className={m.mark}>{words.passed}</span>}
          {state === 'failed' && <span className={`${m.mark} ${m.markOff}`}>{words.failed}</span>}
        </div>
        <p className={m.line}>{words.challengeFree}</p>
        <p className={m.fine}>{rules}</p>
        {fresh && <p className={m.line}>{words.challengeEmpty}</p>}
        {c && state !== 'none' && !fresh && (
          <dl className={m.progress}>
            <div>
              <dt>{words.challengeProfit}</dt>
              <dd className={c.profit >= 0 ? s.up : s.down}>
                {f.usd(c.profit, { maximumFractionDigits: 0 })} / {f.usd(ch.base * ch.target, { maximumFractionDigits: 0 })}
              </dd>
              <span className={m.meter} aria-hidden="true">
                <span style={{ width: `${Math.max(0, Math.min(100, (c.profit / (ch.base * ch.target)) * 100))}%` }} />
              </span>
            </div>
            <div>
              <dt>{words.challengeDays}</dt>
              <dd>
                {c.days} / {ch.minDays}
              </dd>
            </div>
            <div>
              <dt>{words.challengeWorst}</dt>
              <dd className={c.worstDay < 0 ? s.down : s.dim}>{f.usd(c.worstDay, { maximumFractionDigits: 0 })}</dd>
            </div>
            <div>
              <dt>{words.challengeTop}</dt>
              <dd>{c.topShare === null ? '—' : pct(c.topShare, false)}</dd>
            </div>
          </dl>
        )}
        {c && state === 'running' && !fresh && c.missing.length > 0 && (
          <ul className={m.missing}>
            {c.missing.map((x) => (
              <li key={x}>{say(missing[x] ?? '', { share: pct(ch.topShare, false) })}</li>
            ))}
          </ul>
        )}
        {c && c.unchecked > 0 && <p className={m.fine}>{say(words.challengeChecking, { n: c.unchecked })}</p>}
        {state === 'passed' && (
          <>
            <p className={m.line}>{words.passedLine}</p>
            {!me.live && signCard(words.liveJoin)}
          </>
        )}
        {state === 'failed' && <p className={m.line}>{c?.why === 'farm' ? words.failedFarm : say(words.failedLine, { limit: pct(-ch.dayLimit) })}</p>}
        {state !== 'passed' && (
          <div className={m.actions}>
            <button type="button" className={state === 'none' && me.practice ? s.go : s.ghost} disabled={!ready || busy !== null} onClick={() => void act('challenge', () => startChallenge())}>
              {state === 'none' ? words.challengeStart : words.challengeAgain}
            </button>
          </div>
        )}
      </section>
    );
  };

  const ladder = (tier: string | null) => (
    <ol className={m.ladder} aria-label={words.kicker}>
      {[...view.tiers].reverse().map((t) => (
        <li key={t} className={t === tier ? m.here : undefined}>
          <span className={`${m.tier} ${m[`tier_${t}`] ?? ''}`} aria-hidden="true" />
          {tierName(t)}
        </li>
      ))}
    </ol>
  );

  const practiceTab = () => {
    const p = me.practice;
    if (!p) {
      return (
        <section className={`${s.card} ${m.pad} ${m.start}`} aria-label={words.practiceTitle}>
          <h2 className={m.h2}>{words.practiceTitle}</h2>
          <p className={m.line}>{words.practiceLine}</p>
          <div className={m.actions}>
            <button type="button" className={s.go} disabled={!ready || busy !== null} onClick={() => void act('practice', () => joinPractice(kept))}>
              {words.practiceJoin}
            </button>
            <a className={s.ghost} href={view.practice}>
              {words.practiceOpen}
            </a>
          </div>
        </section>
      );
    }
    if (!p.inLeague) {
      return (
        <section className={`${s.card} ${m.pad}`}>
          <p className={m.line}>{words.practiceOut}</p>
          <div className={m.actions}>
            <button type="button" className={s.ghost} disabled={busy !== null} onClick={() => void act('join', () => step(kept, 'join'))}>
              {words.practiceBack}
            </button>
          </div>
        </section>
      );
    }
    return (
      <>
        {place(
          p,
          'practice',
          <p className={m.fine}>
            {words.synced}{' '}
            <a href={view.practice}>{words.practiceOpen} →</a>
          </p>,
        )}
        {serverCard()}
      </>
    );
  };

  // The league's own account of the Practice player — RXN's fills, which the table counts — and what it did not take.
  const serverCard = () => {
    if (!league) return null;
    const why = words.refused as Record<string, string>;
    return (
      <section className={`${s.card} ${m.pad}`} aria-label={words.serverTitle}>
        <p className={s.label}>{words.serverTitle}</p>
        <p className={m.line}>
          {say(words.serverValue, { value: f.usd(league.value, { maximumFractionDigits: 0 }) })}
          {' · '}
          {league.positions.length
            ? league.positions.map((x) => `${x.coin} ${x.size > 0 ? '+' : ''}${f.number(x.size, { maximumFractionDigits: 5 })}`).join(', ')
            : words.serverFlat}
          {' · '}
          {say(words.serverResting, { n: league.resting })}
        </p>
        {refused.length > 0 && (
          <details>
            <summary className={m.fine}>{say(words.refusedTitle, { n: refused.length })}</summary>
            <ul className={m.fine}>
              {refused.map((r, i) => (
                <li key={`${r.at}-${i}`}>
                  {r.coin ? `${r.coin} — ` : ''}
                  {why[r.why] ?? r.why}
                </li>
              ))}
            </ul>
          </details>
        )}
        <p className={m.fine}>{words.serverNote}</p>
      </section>
    );
  };

  const liveTab = () => {
    const l = me.live;
    if (!l) {
      return (
        <section className={`${s.card} ${m.pad} ${m.start}`} aria-label={words.liveTitle}>
          <h2 className={m.h2}>{words.liveTitle}</h2>
          <p className={m.line}>{say(words.liveLine, { days: view.rules.youngDays })}</p>
          {signCard(words.liveJoin)}
        </section>
      );
    }
    return place(
      l,
      'live',
      <p className={m.fine}>
        {say(words.liveAs, { wallet: l.wallet })}
        {l.level ? (
          <>
            {' · '}
            {view.missions ? <a href={view.missions}>{say(words.level, { n: l.level.n })}</a> : say(words.level, { n: l.level.n })} — {words.levelLine}
          </>
        ) : null}
      </p>,
    );
  };

  const tierNow = tab === 'practice' ? (me.practice?.inLeague ? me.practice.tier : null) : (me.live?.tier ?? null);

  // A prize only on a day one is set for, and only beside its league.
  const prize = view.prize && (view.prize.league === 'both' || view.prize.league === tab) ? view.prize : null;

  return (
    <div className={m.layout}>
      <div className={s.tabs} role="tablist" aria-label={words.kicker}>
        {(['practice', 'live'] as const).map((t) => (
          <button key={t} type="button" role="tab" className={s.tab} aria-selected={tab === t} onClick={() => (setTab(t), setError(null))}>
            {t === 'practice' ? words.practiceTab : words.liveTab}
          </button>
        ))}
      </div>
      {error && (
        <p className={s.wrong} role="alert">
          {errorOf(error)}
        </p>
      )}
      <div className={m.grid}>
        <div className={m.main}>{tab === 'practice' ? practiceTab() : liveTab()}</div>
        <aside className={m.side}>
          {prize && (
            <section className={`${s.card} ${m.pad} ${m.prize}`} aria-label={words.prizeTitle}>
              <p className={s.label}>{say(words.prizeDay, { date: f.date(Date.parse(`${prize.day}T12:00:00Z`), { month: 'short', day: 'numeric' }) })}</p>
              <h2 className={m.h2}>{words.prizeTitle}</h2>
              <p className={m.line}>{prize.text}</p>
            </section>
          )}
          {tab === 'practice' ? challengeCard(me.practice?.challenge ?? null) : null}
          <section className={`${s.card} ${m.pad}`}>{ladder(tierNow)}</section>
        </aside>
      </div>
    </div>
  );
}

