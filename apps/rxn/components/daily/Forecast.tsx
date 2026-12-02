'use client';

import { useEffect, useMemo, useState } from 'react';
import { format, type Values } from '@/i18n/icu';
import { formatOf } from '@/i18n/format';
import { loadKept, type Kept } from '@/lib/daily/client';
import type { LeagueMe } from '@/lib/daily/league/http';
import { joinMoney, leaveMoney, loadLeagueMe, sendForecast, type LeagueError } from '@/lib/daily/league/client';
import type { LeagueView, LeagueWords } from '@/lib/daily/league/page';
import s from '../account/page.module.css';
import d from './daily.module.css';
import l from './league.module.css';

/**
 * The part of rxn.gg/daily/league the browser adds: a chance named for one live market — pick the market, set
 * the chance, one button — and the reader's own score: the free league's beside the market's, how many of the 10 settled
 * markets the table needs are in («3 of 10») and what else is missing, Daily Call's accuracy apart, and the money league
 * to join or leave. It needs Daily Call's signed
 * wallet on this device (`rxn.daily.v1`); without one it says where to sign in. Nothing here trades.
 */

type Busy = null | 'forecast' | 'join' | 'leave';

export function Forecast({ view, words }: { view: LeagueView; words: LeagueWords }) {
  const say = (message: string, values?: Values) => format(message, values, view.intl);
  const f = useMemo(() => formatOf(view.locale), [view.locale]);
  const pct = (x: number) => f.percent(x, { maximumFractionDigits: 0 });
  const score = (x: number) => f.number(x, { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  const beat = (x: number) => f.number(x, { minimumFractionDigits: 3, maximumFractionDigits: 3, signDisplay: 'exceptZero' });
  const edge = (x: number) => f.number(x, { minimumFractionDigits: 3, maximumFractionDigits: 3, signDisplay: 'exceptZero' });
  const [kept, setKept] = useState<Kept | null>(null);
  const [me, setMe] = useState<LeagueMe | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<LeagueError | null>(null);
  const [chosen, setChosen] = useState<number | null>(view.markets[0]?.market ?? null);
  const [percent, setPercent] = useState(50);

  useEffect(() => {
    const k = loadKept();
    setKept(k);
    void loadLeagueMe(k).then((r) => {
      if (r.ok) setMe(r.me);
      else setError(r.error);
      setReady(true);
    });
  }, []);

  // A guest is told once, where a chance is named, to sign in on Daily Call: no score card says it a second time.
  const guest = ready && !me;
  const named = new Map((me?.forecasts ?? []).map((x) => [x.market, x]));
  const market = view.markets.find((m) => m.market === chosen) ?? null;
  const mineHere = market ? named.get(market.market) : undefined;

  const send = async () => {
    if (!kept || !market) return;
    setBusy('forecast');
    setError(null);
    const r = await sendForecast(kept, market.market, percent);
    setBusy(null);
    if (!r.ok) return setError(r.error);
    setMe(r.me);
  };
  const money = async (join: boolean) => {
    if (!kept) return;
    setBusy(join ? 'join' : 'leave');
    setError(null);
    const r = join ? await joinMoney(kept) : await leaveMoney(kept);
    setBusy(null);
    if (!r.ok) return setError(r.error);
    setMe(r.me);
  };

  const errorLine = error ? (
    <p className={s.wrong} role="alert">
      {words.errors[error] ?? words.errors.noAnswer}
    </p>
  ) : null;
  const toGo = (need: { markets: number; days: number }) => {
    const parts = [need.markets > 0 ? say(words.needMarkets, { n: need.markets }) : null, need.days > 0 ? say(words.needDays, { n: need.days }) : null].filter(Boolean);
    return parts.length ? say(words.toGo, { what: parts.join(' · ') }) : null;
  };

  // The chance and its one button sit under the market they are for.
  const action =
    view.closed || !ready || !me || !market ? null : mineHere ? (
      <div className={l.named} aria-live="polite">
        <p>{say(words.named, { chance: pct(mineHere.p), market: mineHere.marketP === null ? '—' : pct(mineHere.marketP) })}</p>
      </div>
    ) : (
      <div className={l.form}>
        <label className={l.chanceLabel} htmlFor="league-chance">
          {say(words.yourChance, { side: market.sides[0] })}
          <output className={l.chance} htmlFor="league-chance">
            {pct(percent / 100)}
          </output>
        </label>
        <input id="league-chance" className={l.slider} type="range" min={1} max={99} step={1} value={percent} onChange={(e) => setPercent(Number(e.target.value))} />
        <button type="button" className={`${s.go} ${l.send}`} disabled={busy !== null} onClick={() => void send()}>
          {busy === 'forecast' ? words.sending : say(words.send, { chance: pct(percent / 100) })}
        </button>
      </div>
    );

  return (
    <div className={`${d.grid} ${guest ? l.alone : ''}`}>
      <section className={`${s.card} ${d.pad}`} aria-label={words.name}>
        <h2 className={d.h2}>{words.name}</h2>
        <p className={d.line}>{words.nameLine}</p>

        {view.markets.length ? (
          <ul className={l.markets}>
            {view.markets.map((m) => {
              const mine = named.get(m.market);
              return (
                <li key={m.market}>
                  <button type="button" className={l.market} aria-pressed={m.market === chosen} onClick={() => setChosen(m.market)}>
                    <span className={l.marketTitle}>{m.title}</span>
                    <span className={l.marketFacts}>
                      <span>{m.due}</span>
                      <span>{say(words.marketNow, { chance: m.chanceText })}</span>
                      {mine && <span className={l.mark}>{pct(mine.p)}</span>}
                    </span>
                  </button>
                  {m.market === chosen && action}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={d.empty}>{view.marketsRead ? words.noMarkets : words.noVenue}</p>
        )}

        {view.closed ? (
          <div className={d.said}>
            <p>{words.closed}</p>
          </div>
        ) : guest ? (
          <div className={d.said}>
            <p>{words.signIn}</p>
            <p>
              <a className={s.ghost} href={view.dailyHref}>
                {words.toDaily}
              </a>
            </p>
          </div>
        ) : null}
        {errorLine}
      </section>

      {!guest && (
        <div className={d.side}>
          <section className={`${s.card} ${d.pad}`} aria-label={words.you}>
            <p className={s.label}>{words.you}</p>
            {me ? (
              <>
                <p className={d.big}>{me.free.beat === null ? (me.free.brier === null ? '—' : say(words.brier, { score: score(me.free.brier) })) : beat(me.free.beat)}</p>
                {me.free.beat !== null && <p className={d.line}>{words.beat}</p>}
                {me.free.brier !== null && me.free.beat !== null && <p className={d.line}>{say(words.brier, { score: score(me.free.brier) })}</p>}
                {me.free.marketBrier !== null && <p className={d.line}>{say(words.marketSame, { score: score(me.free.marketBrier) })}</p>}
                <p className={d.facts}>
                  {/* While the record is not in the table, «Settled: N of 10» below says how many settled. */}
                  {me.free.qualifies && <span>{say(words.settledN, { n: me.free.n })}</span>}
                  {me.free.pending > 0 && <span>{say(words.pendingN, { n: me.free.pending })}</span>}
                  {me.free.place !== null && <span>{say(words.place, { n: me.free.place })}</span>}
                </p>
                {!me.free.qualifies && (
                  <div className={l.progress}>
                    <p className={l.progressText}>{say(words.progress, { n: Math.min(me.free.n, me.free.goal), goal: me.free.goal })}</p>
                    <progress className={l.bar} max={me.free.goal} value={Math.min(me.free.n, me.free.goal)} aria-label={say(words.progress, { n: Math.min(me.free.n, me.free.goal), goal: me.free.goal })} />
                    <p className={d.warn}>{toGo(me.free)}</p>
                  </div>
                )}
                <div className={d.who}>
                  <p>{me.daily.share === null ? words.dailyNone : say(words.dailyAcc, { hits: me.daily.hits, judged: me.daily.hits + me.daily.misses, share: pct(me.daily.share) })}</p>
                  <p className={d.fine}>{words.dailyApart}</p>
                </div>
                <div className={d.who}>
                  <p className={l.moneyHead}>{me.money.joined ? words.joined : words.money}</p>
                  {me.money.joined ? (
                    <>
                      {me.money.edge !== null ? (
                        <p className={d.facts}>
                          <span>{say(words.edge, { edge: edge(me.money.edge) })}</span>
                          <span>{say(words.settledN, { n: me.money.n })}</span>
                          {me.money.pending > 0 && <span>{say(words.pendingN, { n: me.money.pending })}</span>}
                          {me.money.status && <span>{say(words.statusIs, { status: words[me.money.status === 'sharp' ? 'statusSharp' : me.money.status === 'sound' ? 'statusSound' : 'statusFair'] })}</span>}
                          {me.money.place !== null && <span>{say(words.placeMoney, { n: me.money.place })}</span>}
                        </p>
                      ) : (
                        <p>{me.money.read ? words.moneyNone : words.moneyReading}</p>
                      )}
                      {me.money.edge !== null && !me.money.qualifies && <p className={d.warn}>{toGo(me.money)}</p>}
                      <p>
                        <button type="button" className={s.ghost} disabled={busy !== null} onClick={() => void money(false)}>
                          {words.leave}
                        </button>
                      </p>
                    </>
                  ) : (
                    <>
                      <p>{words.moneyLine}</p>
                      {!view.closed && (
                        <p>
                          <button type="button" className={s.ghost} disabled={busy !== null} onClick={() => void money(true)}>
                            {words.join}
                          </button>
                        </p>
                      )}
                    </>
                  )}
                  <p className={d.fine}>{words.moneyFine}</p>
                </div>
              </>
            ) : (
              <p className={d.line}>…</p>
            )}
          </section>

          {me && me.forecasts.length > 0 && (
            <section className={`${s.card} ${d.pad}`} aria-label={words.mine}>
              <h2 className={d.h2}>{words.mine}</h2>
              <ol className={l.mine}>
                {me.forecasts.map((x) => (
                  <li key={x.market}>
                    <span className={l.mineTitle}>{x.title}</span>
                    <span className={l.mineFacts}>
                      <span>{say(words.mineRow, { side: x.sides[0], chance: pct(x.p), market: x.marketP === null ? '—' : pct(x.marketP) })}</span>
                      <span>{x.void ? words.void : x.o === null ? words.waiting : say(words.outcome, { side: x.o === 1 ? x.sides[0] : x.sides[1] })}</span>
                      {x.brier !== null && <span className={l.num}>{say(words.brier, { score: score(x.brier) })}</span>}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
