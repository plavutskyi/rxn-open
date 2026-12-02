'use client';

import { useEffect, useMemo, useState } from 'react';
import { format, type Values } from '@/i18n/icu';
import { formatOf } from '@/i18n/format';
import type { Me } from '@/lib/daily/http';
import { accept, invite, loadKept, loadMe, sendAnswer, signIn, unpair, type Answered, type DailyError, type Kept } from '@/lib/daily/client';
import { answersShown } from '@/lib/daily/floor';
import type { CardWords, PageView } from '@/lib/daily/page';
import { useAccount } from '../account/useAccount';
import { Info } from '../Info';
import s from '../account/page.module.css';
import d from './daily.module.css';

/**
 * The part of rxn.gg/daily the browser adds: the answer — one tap, no trade, no wallet needed — the streak on
 * this device or the wallet's, the wallet's signature once to keep it anywhere, and the streak together with one friend
 * by an invitation. The server keeps it all (`lib/daily/http.ts`); this device keeps only its key.
 */

type Busy = null | 'answer' | 'sign' | 'invite' | 'accept' | 'unpair';

const Up = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 10l5-5 5 5" />
  </svg>
);
const Down = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 6l5 5 5-5" />
  </svg>
);

/** «4 hr 12 min» in the language's own short units («4 год 12 хв»), never the narrow letters; under a minute — «1 min». */
function leftOf(ms: number, intl: string): string {
  const total = Math.max(1, Math.ceil(ms / 60_000));
  const h = Math.floor(total / 60);
  const m = total % 60;
  const unit = (n: number, u: 'hour' | 'minute') => new Intl.NumberFormat(intl, { style: 'unit', unit: u, unitDisplay: 'short' }).format(n);
  return h > 0 ? `${unit(h, 'hour')} ${unit(m, 'minute')}` : unit(m, 'minute');
}

export function Play({ view, words }: { view: PageView; words: CardWords }) {
  const say = (message: string, values?: Values) => format(message, values, view.intl);
  const f = useMemo(() => formatOf(view.locale), [view.locale]);
  const usd = (n: number) => f.usd(n, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const account = useAccount();
  const [kept, setKept] = useState<Kept | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<DailyError | null>(null);
  const [cheer, setCheer] = useState<string | null>(null);
  const [link, setLink] = useState<{ url: string; until: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [wantSign, setWantSign] = useState(false);
  const [added, setAdded] = useState(0);
  const open = view.open && (now === null || now < view.closes);

  useEffect(() => {
    const k = loadKept();
    setKept(k);
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    void loadMe(k).then((r) => {
      if (r.ok) setMe(r.me);
      setReady(true);
    });
    return () => clearInterval(tick);
  }, []);

  const q = view.question;
  const picks = q?.kind === 'outcome' ? (['yes', 'no'] as const) : (['higher', 'lower'] as const);
  const labelOf = (pick: string) => (q?.kind === 'outcome' ? (pick === 'yes' ? q.sides[0] : q.sides[1]) : pick === 'higher' ? words.higher : words.lower);

  const answer = async (pick: string) => {
    setBusy('answer');
    setError(null);
    const r = await sendAnswer(kept, pick);
    setBusy(null);
    if (!r.ok) return setError(r.error);
    setKept(r.kept);
    setMe(r.answered.me);
    setAdded(1);
    setCheer(cheerOf(r.answered));
  };

  const cheerOf = (a: Answered): string | null => {
    if (a.milestone) return words[`m${a.milestone}` as 'm3' | 'm7' | 'm30'];
    if (a.spent) return say(words.spent, { n: a.spent });
    if (a.earned) return words.earned;
    if (a.broke) return words.broke;
    return null;
  };

  const who = account.whose?.how === 'wallet' && account.whose.wallet ? { address: account.whose.address, provider: account.whose.wallet.provider } : null;

  const sign = async () => {
    if (!who) return setWantSign(true);
    setBusy('sign');
    setError(null);
    const r = await signIn(who.provider, who.address, kept);
    setBusy(null);
    setWantSign(false);
    if (!r.ok) return setError(r.error);
    setKept(r.kept);
    setMe(r.me);
  };

  // A wallet connected from the card signs at once: one tap meant both.
  useEffect(() => {
    if (wantSign && who && busy === null) void sign();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantSign, who?.address]);

  const makeInvite = async () => {
    if (!kept) return;
    setBusy('invite');
    setError(null);
    const r = await invite(kept);
    setBusy(null);
    if (!r.ok) return setError(r.error);
    setLink({ url: `${location.origin}${location.pathname}?pair=${r.code}`, until: r.until });
  };

  const join = async () => {
    if (!kept || !view.pair) return;
    setBusy('accept');
    setError(null);
    const r = await accept(kept, view.pair);
    setBusy(null);
    if (!r.ok) return setError(r.error);
    setMe(r.me);
    history.replaceState(null, '', location.pathname);
  };

  const part = async () => {
    if (!kept) return;
    setBusy('unpair');
    const r = await unpair(kept);
    setBusy(null);
    if (r.ok) setMe(r.me);
    else setError(r.error);
  };

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2_000);
    } catch {
      /* the field stays selectable */
    }
  };

  const mine = me?.answer ?? null;
  const said = mine
    ? q?.kind === 'outcome'
      ? say(words.yoursOutcome, { pick: labelOf(mine.pick), chance: f.percent(mine.ref, { maximumFractionDigits: 0 }) })
      : say(words.yours, { pick: labelOf(mine.pick), price: usd(mine.ref) })
    : null;
  const yesterday = me?.yesterday ? (me.yesterday.verdict === 'hit' ? words.hit : me.yesterday.verdict === 'miss' ? words.miss : me.yesterday.verdict === 'flat' ? words.flat : words.pending) : null;
  const streak = me?.streak;
  const errorLine = error ? <p className={s.wrong} role="alert">{words.errors[error] ?? words.errors.noAnswer}</p> : null;

  return (
    <div className={d.grid}>
      <section className={`${s.card} ${d.pad}`} aria-label={view.kicker}>
        <h2 className={d.ask}>{view.asks}</h2>
        {view.line && <p className={d.price}>{view.line}</p>}
        {view.now && <p className={d.price}>{view.now}</p>}

        {said ? (
          <div className={d.said} aria-live="polite">
            <p>{said}</p>
            <p>{view.settles}</p>
          </div>
        ) : open && q ? (
          <div className={d.picks}>
            {picks.map((pick, i) => (
              <button key={pick} type="button" className={`${d.pick} ${i === 0 ? d.higher : d.lowerPick}`} disabled={busy !== null || !ready} onClick={() => void answer(pick)}>
                {i === 0 ? <Up /> : <Down />}
                {busy === 'answer' ? words.answering : labelOf(pick)}
              </button>
            ))}
          </div>
        ) : (
          <div className={d.said}>
            <p>{words.closed}</p>
          </div>
        )}
        {cheer && (
          <p className={d.cheer} role="status">
            {cheer}
          </p>
        )}
        {!said && errorLine}

        <p className={d.meta}>
          {open && now !== null && <span>{say(words.closes, { time: '23:00 UTC', left: leftOf(view.closes - now, view.intl) })}</span>}
          {/* The count of answers only from its floor up; under it, a fact of the market in its place (`lib/daily/floor.ts`). */}
          {answersShown(view.count + added) ? <span>{say(words.count, { n: view.count + added })}</span> : view.opened ? <span>{view.opened}</span> : null}
        </p>
      </section>

      <div className={d.side}>
        <section className={`${s.card} ${d.pad}`} aria-label={words.streak}>
          {/* How a freeze works, one press away beside the streak's name — not a grey line under the figure. */}
          <div className={d.labelRow}>
            <p className={s.label}>{words.streak}</p>
            <Info label={words.streak} align="end">
              {words.freezeLine}
            </Info>
          </div>
          <p className={d.big}>{say(words.days, { n: streak?.current ?? 0 })}</p>
          {me && (
            <ol className={d.dots} aria-label={me.week.map((x) => `${x.day}: ${words[x.mark]}`).join(', ')}>
              {me.week.map((x) => (
                <li key={x.day} className={d.dot} data-mark={x.mark} title={`${x.day} · ${words[x.mark]}`} />
              ))}
            </ol>
          )}
          {streak ? (
            <p className={d.facts}>
              <span>{say(words.best, { n: streak.best })}</span>
              <span>{say(words.freezes, { n: streak.freezes })}</span>
              {streak.next !== null && <span>{say(words.next, { n: streak.next })}</span>}
            </p>
          ) : (
            <p className={d.line}>{words.start}</p>
          )}
          {streak?.atRisk && !mine && <p className={d.warn}>{streak.covering ? say(words.covering, { n: streak.covering }) : words.atRisk}</p>}
          {yesterday && (
            <p className={d.facts}>
              <span>
                {words.yesterday}: {yesterday}
              </span>
            </p>
          )}

          {me?.kind === 'wallet' && (
            <div className={d.who}>
              <p>{say(words.playing, { wallet: me.player })}</p>
            </div>
          )}
          {me?.kind === 'guest' && (
            <div className={d.who}>
              <p>
                <strong>{words.guest}.</strong> {words.guestLine}
              </p>
              {wantSign && !who ? (
                account.wallets.length ? (
                  <div className={d.wallets}>
                    {account.wallets.map((w) => (
                      <button key={w.info.id} type="button" className={s.ghost} disabled={account.busy} onClick={() => void account.connect(w)}>
                        {w.info.icon ? <img src={w.info.icon} alt="" width={18} height={18} /> : null}
                        {say(words.connectWith, { name: w.info.name })}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p>{words.noWallet}</p>
                )
              ) : (
                <div className={d.wallets}>
                  <button type="button" className={s.ghost} disabled={busy !== null} onClick={() => void sign()}>
                    {busy === 'sign' ? words.checkWallet : words.keep}
                  </button>
                </div>
              )}
              <p className={d.fine}>{words.fine}</p>
            </div>
          )}
          {said && errorLine}
        </section>

        {(me || view.pair) && (
          <section className={`${s.card} ${d.pad}`} aria-label={words.pair}>
            <h2 className={d.h2}>{words.pair}</h2>
            {me?.pair ? (
              <>
                <p className={d.line}>{say(words.with, { name: me.pair.with === 'Guest' ? words.guestName : me.pair.with })}</p>
                <p className={d.big}>{say(words.together, { n: me.pair.current })}</p>
                <div className={d.row}>
                  <button type="button" className={s.ghost} disabled={busy !== null} onClick={() => void part()}>
                    {words.unpair}
                  </button>
                </div>
              </>
            ) : view.pair ? (
              <>
                <p className={d.line}>{words.acceptLine}</p>
                {me ? (
                  <div className={d.row}>
                    <button type="button" className={s.ghost} disabled={busy !== null} onClick={() => void join()}>
                      {words.accept}
                    </button>
                  </div>
                ) : (
                  <p className={d.line}>{words.firstAnswer}</p>
                )}
              </>
            ) : link ? (
              <>
                <p className={d.line}>{say(words.inviteLine, { until: f.date(link.until, { month: 'short', day: 'numeric' }) })}</p>
                <div className={d.row}>
                  <input className={d.link} readOnly value={link.url} aria-label={words.invite} onFocus={(e) => e.currentTarget.select()} />
                  <button type="button" className={s.ghost} onClick={() => void copy()}>
                    {copied ? words.copied : words.copy}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className={d.line}>{words.pairLine}</p>
                <div className={d.row}>
                  <button type="button" className={s.ghost} disabled={busy !== null} onClick={() => void makeInvite()}>
                    {words.invite}
                  </button>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
