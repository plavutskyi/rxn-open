'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { format, type Values } from '@/i18n/icu';
import { formatOf } from '@/i18n/format';
import { accept, invite, loadKept, loadMe, signIn, verify, type Kept, type MissionsError, type Verified } from '@/lib/missions/client';
import type { MeView } from '@/lib/missions/http';
import type { BoardWords, MissionView, PageView } from '@/lib/missions/page';
import { loginFromHash, loginUrlOf } from '@/lib/missions/telegram-link';
import { useAccount } from '../account/useAccount';
import s from '../account/page.module.css';
import m from './missions.module.css';
import { barOf, dropIntent, faceOf, keepIntent, readIntent, sessionStore, type Pending } from './sign-state';
import { openForSignIn, TERMINAL, useTerminalWallet, useWindowShut, type Connected } from './terminal';

/**
 * The part of rxn.gg/rewards/missions the browser adds: the level and its XP bar on top — level 1 and
 * an empty bar for a guest — with the page's one orange action, «Sign in with wallet»; then the missions in their
 * groups, each one row: its mark, its name, its XP and its state (✓ or Verify), one line under it and the rest behind
 * the row's own disclosure. A lesson opens from its row before any sign-in; a Verify pressed before it asks for the
 * wallet first and runs once the wallet signed. The wallet comes from the terminal's own window (the bar's Connect: the
 * browser's wallets, WalletConnect's code at a desk and the wallet apps on a phone; no Demo, which signs nothing); a
 * build that does not trade lists the browser's wallets in place. The signature is always a press: once a wallet is
 * connected the one button says «Continue — sign in», and one press asks for one `personal_sign` — a phone's browser
 * opens the wallet app for a press, not for a page's own step. What the press before the sign-in asked for waits in this
 * tab's session storage (`sign-state.ts`), so a page the phone dropped while the person was in the wallet app still knows
 * it; the wallet window closed with no wallet ends it. What levels unlock (each «Soon» while it does not work), the
 * rewards that are «soon» and the XP journal wait behind one disclosure under the missions. The server checks and keeps
 * everything (`lib/missions/http.ts`); this device keeps only its key.
 */

type Outcome = Readonly<{ kind: 'ok' | 'no' | 'error'; text: string }>;

/** Friends an invitation counts at most (`engine/missions.ts`). */
const FRIENDS_MOST = 5;

const Check = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3.5 8.5l3 3 6-7" />
  </svg>
);

const Chevron = () => (
  <svg className={m.chev} viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4.5 6.5L8 10l3.5-3.5" />
  </svg>
);

/** Each mission's mark, by what it asks for. */
const MARKS: Readonly<Record<string, ReactNode>> = {
  stop: (
    <>
      <path d="M8.6 3.5h6.8l5.1 5.1v6.8l-5.1 5.1H8.6l-5.1-5.1V8.6z" />
      <path d="M8.5 12h7" />
    </>
  ),
  guard: (
    <>
      <path d="M12 3.5l7 2.7v5.3c0 4.3-2.9 7.6-7 9-4.1-1.4-7-4.7-7-9V6.2z" />
      <path d="M9 12.2l2.1 2.1 4-4.3" />
    </>
  ),
  telegram: <path d="M20.5 4.5L3.5 11.2l5.6 2 2 6.3 3.2-4 4.6 3.3z M9.1 13.2l11.4-8.7" />,
  lesson: (
    <>
      <path d="M4 5.5A1.5 1.5 0 015.5 4H11v16H5.5A1.5 1.5 0 014 18.5z" />
      <path d="M20 5.5A1.5 1.5 0 0018.5 4H13v16h5.5a1.5 1.5 0 001.5-1.5z" />
    </>
  ),
  today: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 9.5h16M8.5 3v4M15.5 3v4M9.2 14.6l1.9 1.9 3.8-4" />
    </>
  ),
  streak: <path d="M12 3c.6 3.2 4.8 4.9 4.8 10.2a4.8 4.8 0 01-9.6 0c0-2.3 1.1-3.9 2.3-5 .3 1.7 1 2.8 2.1 3.4.2-2.9-.4-5.8.4-8.6z" />,
  week: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 12.3l2.4 2.4 4.6-5" />
    </>
  ),
  invite: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
      <path d="M17 8v6M14 11h6" />
    </>
  ),
  other: <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />,
};

function markOf(mv: MissionView): string {
  if (mv.id === 'first-stop') return 'stop';
  if (mv.id === 'first-guard') return 'guard';
  if (mv.id === 'telegram') return 'telegram';
  if (mv.questions) return 'lesson';
  if (mv.id === 'daily-today') return 'today';
  if (mv.id === 'daily-7') return 'streak';
  if (mv.id === 'week-clean') return 'week';
  if (mv.repeat === 'per-friend') return 'invite';
  return 'other';
}

const Mark = ({ mv }: { mv: MissionView }) => (
  <span className={m.mark} aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {MARKS[markOf(mv)]}
    </svg>
  </span>
);

export function Board({ view, words }: { view: PageView; words: BoardWords }) {
  const say = (message: string, values?: Values) => format(message, values, view.intl);
  const f = useMemo(() => formatOf(view.locale), [view.locale]);
  const account = useAccount();
  const terminal = useTerminalWallet();
  const [kept, setKept] = useState<Kept | null>(null);
  const [me, setMe] = useState<MeView | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<MissionsError | null>(null);
  const [wantSign, setWantSign] = useState(false);
  const pending = useRef<Pending | null>(null);
  const [outcomes, setOutcomes] = useState<Readonly<Record<string, Outcome>>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [quiz, setQuiz] = useState<string | null>(null);
  const [answers, setAnswers] = useState<readonly (number | null)[]>([null, null, null]);
  const [link, setLink] = useState<{ url: string; until: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState('https://rxn.gg');

  const errorOf = (e: MissionsError) => (words.errors as Record<string, string>)[e] ?? words.errors.noAnswer;
  const reasonOf = (reason: string, have: number | null, need: number | null) => say((words.reasons as Record<string, string>)[reason] ?? words.notYet, { have: have ?? 0, need: need ?? 0 });

  const outcome = (id: string, o: Outcome) => setOutcomes((was) => ({ ...was, [id]: o }));

  const onVerified = (id: string, v: Verified) => {
    if (v.result === 'credited') {
      setMe(v.me);
      outcome(id, { kind: 'ok', text: say(v.freeze ? words.creditedFreeze : words.credited, { n: v.entry.xp }) });
    } else if (v.result === 'already') {
      setMe(v.me);
      outcome(id, { kind: 'ok', text: words.already });
    } else outcome(id, { kind: 'no', text: reasonOf(v.reason, v.have, v.need) });
  };

  // The wallet that signs: the terminal's own (a browser wallet or one over WalletConnect), else a wallet of this browser
  // the account pages found connected.
  const who: Connected | null = terminal ?? (account.whose?.how === 'wallet' && account.whose.wallet ? { address: account.whose.address, signer: account.whose.wallet.provider } : null);

  /**
   * The sign-in, from a press: the wallet at hand signs at once; with none, the intent is kept and the wallet window
   * opens — once it connected, the button asks for the signature with the next press.
   */
  const startSign = (then: Pending | null = null) => {
    pending.current = then;
    setError(null);
    if (who) return void sign(who);
    keepIntent(sessionStore(), then, Date.now());
    setWantSign(true);
    if (TERMINAL) void openForSignIn();
  };

  /** The sign-in is over without a signature: nothing waits for one any more. */
  const endIntent = () => {
    dropIntent(sessionStore());
    pending.current = null;
    setWantSign(false);
  };

  // The wallet window closed with no wallet: a later Connect from the bar asks for nothing more.
  useWindowShut(endIntent);

  const run = async (id: string, extra: Readonly<Record<string, unknown>> = {}, as: Kept | null = kept) => {
    if (!as) return startSign({ id, extra });
    setBusy(id);
    const r = await verify(as, id.startsWith('invite:') ? 'invite' : id, extra);
    setBusy(null);
    if (!r.ok) return outcome(id, { kind: 'error', text: errorOf(r.error) });
    onVerified(id, r.verified);
    if (id === quiz && r.verified.result !== 'not-yet') setQuiz(null);
  };

  useEffect(() => {
    setOrigin(location.origin);
    // A sign-in this tab began before the page was drawn again (a phone back from its wallet app): what it was for.
    const intent = readIntent(sessionStore(), Date.now());
    if (intent) {
      pending.current = intent.then;
      setWantSign(true);
    }
    const k = loadKept();
    setKept(k);
    void loadMe(k).then((r) => {
      if (r.ok) {
        setMe(r.me);
        if (!r.me) setKept(null);
        else if (intent) endIntent();
      }
      setReady(true);
      // Back from Telegram's login: its answer is in the address — checked on the server, then taken out of the address.
      const login = loginFromHash(location.hash);
      if (login) {
        history.replaceState(null, '', location.pathname + location.search);
        if (k && r.ok && r.me) void run('telegram', { login }, k);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sign = async (w: Connected) => {
    setBusy('sign');
    setError(null);
    const r = await signIn(w.signer, w.address);
    setBusy(null);
    const then = pending.current;
    endIntent();
    if (!r.ok) return setError(r.error);
    setKept(r.kept);
    setMe(r.me);
    if (!then) return;
    if (then.id === 'invite-make') void makeLink(r.kept);
    else void run(then.id, then.extra, r.kept);
  };

  const makeLink = async (as: Kept | null = kept) => {
    if (!as) return startSign({ id: 'invite-make' });
    setBusy('invite-make');
    const r = await invite(as);
    setBusy(null);
    if (!r.ok) return setError(r.error);
    setLink({ url: `${location.origin}${location.pathname}?invite=${r.code}`, until: r.until });
  };

  useEffect(() => {
    if (me?.invite && !link) setLink({ url: `${origin}${typeof location === 'undefined' ? '' : location.pathname}?invite=${me.invite.code}`, until: me.invite.until });
  }, [me?.invite, link, origin]);

  const take = async () => {
    if (!kept || !view.invite) return;
    setBusy('accept');
    setError(null);
    const r = await accept(kept, view.invite);
    setBusy(null);
    if (!r.ok) return setError(r.error);
    setMe(r.me);
    history.replaceState(null, '', location.pathname);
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

  const stateOf = (id: string) => me?.states.find((x) => x.id === id) ?? null;
  const list = words.list as Record<string, string>;
  const titleOf = (id: string) => list[id] ?? id;
  const lineOf = (mv: MissionView) => (mv.id === 'telegram' ? say(words.list.telegramLine, { channel: view.telegram?.channel ?? '@rxn_gg' }) : mv.questions ? words.list.lessonLine : (list[`${mv.id}Line`] ?? ''));
  const repeatOf = (mv: MissionView) => (mv.repeat === 'once' ? words.once : mv.repeat === 'daily' ? words.daily : mv.repeat === 'weekly' ? words.weekly : words.perFriend);
  const doneWord = (mv: MissionView) => (mv.repeat === 'daily' ? words.doneToday : mv.repeat === 'weekly' ? words.doneWeek : words.done);
  const levelName = (n: number) => (words.levels as Record<string, string>)[String(n)] ?? '';
  const lessons = words.lessons as Record<string, Record<string, string>>;
  const groupWords = words.groups as Record<string, string>;
  const doneOf = (mv: MissionView) => Boolean(stateOf(mv.id)?.done) && mv.repeat !== 'per-friend';

  // The level: the wallet's own once signed in, its bar the engine's share of the way to the next level; a guest's is
  // level 1 with an empty bar.
  const bar = barOf(me?.level ?? null, view.levels);
  const share = bar.share;
  const levelLine = bar.next ? say(words.levelLine, { n: bar.n, have: f.number(bar.xp), need: f.number(bar.next.from) }) : `${say(words.level, { n: bar.n })} · ${words.top}`;

  const toggle = (id: string) => {
    setOpen((was) => (was === id ? null : id));
    if (quiz !== null && quiz !== id) setQuiz(null);
  };

  const action = (mv: MissionView) => {
    if (doneOf(mv)) {
      return (
        <span className={m.done}>
          <Check />
          <span className={m.doneWord}>{doneWord(mv)}</span>
        </span>
      );
    }
    if (mv.repeat === 'per-friend') {
      return (
        <button type="button" className={s.ghost} aria-expanded={open === mv.id} onClick={() => toggle(mv.id)}>
          {words.inviteButton}
        </button>
      );
    }
    if (mv.id === 'telegram' && view.telegram && kept) {
      const back = `${origin}${typeof location === 'undefined' ? '' : location.pathname}`;
      return (
        <a className={s.ghost} href={loginUrlOf(view.telegram.botId, origin, back)}>
          {busy === 'telegram' ? words.checking : words.verify}
        </a>
      );
    }
    if (mv.questions) {
      // A lesson's questions open before any sign-in; the wallet is asked for when the answers are sent.
      return (
        <button
          type="button"
          className={s.ghost}
          disabled={busy !== null}
          aria-expanded={quiz === mv.id}
          onClick={() => {
            const shut = quiz === mv.id;
            setQuiz(shut ? null : mv.id);
            setOpen(shut ? null : mv.id);
            setAnswers([null, null, null]);
          }}
        >
          {words.verify}
        </button>
      );
    }
    return (
      <button type="button" className={s.ghost} disabled={busy !== null} onClick={() => void (mv.id === 'telegram' ? startSign() : run(mv.id))}>
        {busy === mv.id ? words.checking : words.verify}
      </button>
    );
  };

  const quizOf = (mv: MissionView) => {
    const q = lessons[mv.id];
    if (!q || quiz !== mv.id) return null;
    const all = answers.every((a) => a !== null);
    return (
      <form
        className={m.quiz}
        onSubmit={(e) => {
          e.preventDefault();
          if (all) void run(mv.id, { answers });
        }}
      >
        {[1, 2, 3].map((n, qi) => (
          <fieldset key={n} className={m.question}>
            <legend>{q[`q${n}`]}</legend>
            {[0, 1, 2].map((ai) => (
              <label key={ai} className={m.option}>
                <input type="radio" name={`${mv.id}-q${n}`} checked={answers[qi] === ai} onChange={() => setAnswers((was) => was.map((x, i) => (i === qi ? ai : x)))} />
                <span>{q[`q${n}a${ai}`]}</span>
              </label>
            ))}
          </fieldset>
        ))}
        <div className={m.buttons}>
          <button type="submit" className={s.ghost} disabled={!all || busy !== null}>
            {busy === mv.id || busy === 'sign' ? words.checking : words.answer}
          </button>
        </div>
      </form>
    );
  };

  const inviteBlock = () => {
    if (!me) {
      return (
        <div className={m.buttons}>
          <button type="button" className={s.ghost} disabled={busy !== null} onClick={() => void makeLink()}>
            {words.inviteMake}
          </button>
        </div>
      );
    }
    return (
      <div className={m.invite}>
        {link ? (
          <>
            <p className={m.moreLine}>{say(words.inviteUntil, { until: f.date(link.until, { month: 'short', day: 'numeric' }) })}</p>
            <div className={m.buttons}>
              <input className={m.field} readOnly value={link.url} aria-label={words.list.invite} onFocus={(e) => e.currentTarget.select()} />
              <button type="button" className={s.ghost} onClick={() => void copy()}>
                {copied ? words.copied : words.copy}
              </button>
            </div>
          </>
        ) : (
          <div className={m.buttons}>
            <button type="button" className={s.ghost} disabled={busy !== null} onClick={() => void makeLink()}>
              {words.inviteMake}
            </button>
          </div>
        )}
        <p className={m.sub}>{words.friends}</p>
        {me.friends.length ? (
          <ul className={m.friends}>
            {me.friends.map((fr) => {
              const id = `invite:${fr.address}`;
              const o = outcomes[id];
              return (
                <li key={fr.address}>
                  <span className={m.mono}>{fr.wallet}</span>
                  {fr.credited ? (
                    <span className={m.done}>
                      <Check />
                      {words.counted}
                    </span>
                  ) : (
                    <button type="button" className={s.ghost} disabled={busy !== null} onClick={() => void run(id, { friend: fr.address })}>
                      {busy === id ? words.checking : words.verify}
                    </button>
                  )}
                  {o && <p className={o.kind === 'ok' ? m.ok : o.kind === 'no' ? m.no : s.wrong}>{o.text}</p>}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={m.moreLine}>{words.noFriends}</p>
        )}
        {me.invitedBy && <p className={m.fine}>{say(words.invitedBy, { wallet: me.invitedBy })}</p>}
      </div>
    );
  };

  const rowOf = (mv: MissionView) => {
    const o = outcomes[mv.id];
    const shown = open === mv.id || quiz === mv.id;
    const more = `more-${mv.id}`;
    const line = lineOf(mv);
    return (
      <li key={mv.id} className={m.row} data-done={doneOf(mv) ? '' : undefined} data-open={shown ? '' : undefined}>
        <Mark mv={mv} />
        <div className={m.text}>
          <button type="button" className={m.toggle} aria-expanded={shown} aria-controls={more} onClick={() => toggle(mv.id)}>
            <span className={m.name}>{titleOf(mv.id)}</span>{' '}
            <span className={m.xp}>{say(words.xp, { n: mv.xp })}</span>
            <Chevron />
          </button>
          <p className={m.desc}>
            {mv.lesson ? (
              <a className={m.link} href={mv.lesson} target="_blank" rel="noopener">
                {words.openLesson} ↗
              </a>
            ) : (
              <>
                <span className={m.clip}>{line}</span>
                {mv.link && (
                  <a className={m.link} href={mv.link}>
                    Daily Call →
                  </a>
                )}
              </>
            )}
          </p>
        </div>
        <div className={m.act}>{action(mv)}</div>
        <div className={m.more} id={more} hidden={!shown}>
          {shown && (
            <>
              {/* The row's own line opens in place; a lesson's, which its row gives to the link, is said here. */}
              <p className={m.moreLine}>
                <span className={m.tag}>{repeatOf(mv)}</span>
                {mv.lesson ? line : null}
              </p>
              {mv.questions ? quizOf(mv) : null}
              {mv.repeat === 'per-friend' ? inviteBlock() : null}
            </>
          )}
        </div>
        {o && (
          <p className={`${m.said} ${o.kind === 'ok' ? m.ok : o.kind === 'no' ? m.no : s.wrong}`} role="status">
            {o.text}
          </p>
        )}
      </li>
    );
  };

  // Missions the server cannot check yet (Demo's, kept on the device) are one quiet line under the rest, never a card.
  const live = view.groups.map((g) => ({ ...g, missions: g.missions.filter((mv) => mv.checkable) })).filter((g) => g.missions.length > 0);
  const soon = view.groups.some((g) => g.missions.some((mv) => !mv.checkable));
  const countOf = (g: (typeof live)[number]) => {
    if (g.id === 'invite') return { have: Math.min(FRIENDS_MOST, stateOf('invite')?.times ?? 0), need: FRIENDS_MOST };
    return { have: g.missions.filter(doneOf).length, need: g.missions.length };
  };

  const signRow = () => {
    // A build without the terminal's window: the wallets of this browser, each a quiet row, once the one button was pressed.
    if (!TERMINAL && wantSign && !who) {
      return account.wallets.length ? (
        <div className={m.wallets}>
          {account.wallets.map((w) => (
            <button key={w.info.id} type="button" className={s.ghost} disabled={account.busy} onClick={() => void account.connect(w)}>
              {w.info.icon ? <img src={w.info.icon} alt="" width={18} height={18} /> : null}
              {say(words.connectWith, { name: w.info.name })}
            </button>
          ))}
        </div>
      ) : (
        <p className={m.moreLine}>{words.noWallet}</p>
      );
    }
    // One press, one signature: a wallet connected (by the window, or after the page came back) is asked only now.
    const face = faceOf({ signing: busy === 'sign', connected: who !== null });
    return (
      <button type="button" className={s.go} disabled={!ready || busy !== null} onClick={() => startSign(pending.current)}>
        {face === 'checking' ? words.checkWallet : face === 'continue' ? words.continueSign : words.sign}
      </button>
    );
  };

  return (
    <div className={m.board}>
      <section className={`${s.card} ${m.level}`} aria-label={levelLine} data-wait={ready ? undefined : ''}>
        <div className={m.levelMain}>
          <div className={m.levelTop}>
            <p className={m.levelNow}>
              <span className={m.levelN}>{say(words.level, { n: bar.n })}</span>
              <span className={m.levelName}>{levelName(bar.n)}</span>
            </p>
            <p className={m.levelXp}>{bar.next ? say(words.bar, { have: f.number(bar.xp), need: f.number(bar.next.from) }) : say(words.xp, { n: f.number(bar.xp) })}</p>
          </div>
          <div className={m.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share} aria-label={levelLine}>
            <span style={{ width: `${share}%` }} />
          </div>
          <p className={m.facts}>
            <span>{bar.next ? say(words.toNext, { n: f.number(bar.next.from - bar.xp), level: bar.next.n }) : words.top}</span>
            {me?.daily && <span>{say(words.streak, { n: me.daily.current })}</span>}
            {me?.daily && me.daily.freezes > 0 && <span>{say(words.freezes, { n: me.daily.freezes })}</span>}
            {me && <span className={m.who}>{say(words.signedAs, { wallet: me.wallet })}</span>}
          </p>
        </div>
        {!me && (
          <div className={m.signIn}>
            {signRow()}
            <p className={m.fine}>{words.signFine}</p>
          </div>
        )}
        {error && (
          <p className={`${s.wrong} ${m.alert}`} role="alert">
            {errorOf(error)}
          </p>
        )}
      </section>

      {view.invite && me && !me.invitedBy && (
        <section className={`${s.card} ${m.accept}`} aria-label={words.accept}>
          <p className={m.moreLine}>{words.acceptLine}</p>
          <button type="button" className={s.ghost} disabled={busy !== null} onClick={() => void take()}>
            {words.accept}
          </button>
        </section>
      )}

      {live.map((g) => {
        const c = countOf(g);
        return (
          <section key={g.id} className={`${s.card} ${m.group}`} aria-labelledby={`group-${g.id}`}>
            <div className={m.groupHead}>
              <h2 className={m.h2} id={`group-${g.id}`}>
                {groupWords[g.id]}
              </h2>
              <span className={m.count} data-all={c.have >= c.need ? '' : undefined}>
                {say(words.count, { have: c.have, need: c.need })}
              </span>
            </div>
            <ul className={m.rows}>{g.missions.map(rowOf)}</ul>
          </section>
        );
      })}

      {soon && <p className={m.soon}>{words.demoSoon}</p>}

      <details className={`${s.details} ${m.extra}`}>
        <summary>
          <span className={s.i} aria-hidden="true">
            i
          </span>
          {words.moreTitle}
        </summary>
        <div className={m.extraGrid}>
          <section aria-labelledby="unlocks">
            <h3 className={m.h3} id="unlocks">
              {words.unlocksTitle}
            </h3>
            <ul className={m.pairs}>
              {view.unlocks.map((u) => (
                <li key={u.id}>
                  <span>{(words.unlocks as Record<string, string>)[u.id]}</span>
                  <span className={m.dim}>{say(words.unlocksAt, { n: u.level })}</span>
                  {!u.on && <span className={m.soonMark}>{words.unlockSoon}</span>}
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="rewards">
            <h3 className={m.h3} id="rewards">
              {words.soonTitle}
            </h3>
            <p className={m.moreLine}>{words.soonLine}</p>
          </section>
          <section aria-labelledby="journal">
            <h3 className={m.h3} id="journal">
              {words.journal}
            </h3>
            <p className={m.moreLine}>{words.journalLine}</p>
            {me?.recent.length ? (
              <ol className={m.pairs}>
                {me.recent.map((e) => (
                  <li key={`${e.mission}|${e.period}`}>
                    <span>{titleOf(e.mission)}</span>
                    <span className={m.plus}>+{e.xp}</span>
                    <span className={m.dim}>{f.date(e.at, { month: 'short', day: 'numeric' })}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className={m.moreLine}>{words.journalEmpty}</p>
            )}
          </section>
        </div>
      </details>
    </div>
  );
}
