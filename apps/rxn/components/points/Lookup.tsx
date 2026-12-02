'use client';

import { useFormat, useT } from '@/i18n/client';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { addressOf, parseView, POINTS_URL, pointsIn, shortAddress, standingOf, weekWord, type View } from '@/lib/points/view';
import { PointsShare } from './PointsShare';
import { SeasonEmpty } from './Season';
import s from './points.module.css';

/** The wallet a person looked up last, kept in this browser only. */
const KEY = 'rxn.points.address.v1';
const TOP = 10;

type Read = { state: 'reading' } | { state: 'none' } | { state: 'ok'; view: View };

/** A wallet the browser's own wallet already shares with this site — asked without a prompt (`eth_accounts`). */
async function sharedAccount(): Promise<string | null> {
  try {
    const eth = (window as unknown as { ethereum?: { request(a: { method: string }): Promise<unknown> } }).ethereum;
    const accounts = (await eth?.request({ method: 'eth_accounts' })) as unknown;
    return Array.isArray(accounts) && typeof accounts[0] === 'string' ? addressOf(accounts[0]) : null;
  } catch {
    return null;
  }
}

/**
 * The part of rxn.gg/points the browser fills in: the snapshot read once, a wallet's standing, the top ten. No snapshot —
 * RXN has no store for it yet, or the first week has not closed — shows the season as it stands (`SeasonEmpty`).
 */
export function Lookup() {
  const t = useT('points');
  const f = useFormat();
  const say = { t, f };
  const [read, setRead] = useState<Read>({ state: 'reading' });
  const [typed, setTyped] = useState('');
  const [address, setAddress] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(POINTS_URL, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((raw) => {
        const view = parseView(raw);
        if (live) setRead(view ? { state: 'ok', view } : { state: 'none' });
      });
    let kept: string | null = null;
    try {
      kept = addressOf(localStorage.getItem(KEY) ?? '');
    } catch {
      /* private mode: nothing kept */
    }
    if (kept) {
      setTyped(kept);
      setAddress(kept);
    } else
      void sharedAccount().then((a) => {
        if (live && a) {
          setTyped(a);
          setAddress(a);
        }
      });
    return () => {
      live = false;
    };
  }, []);

  const view = read.state === 'ok' ? read.view : null;
  const me = useMemo(() => (view && address ? standingOf(view, address) : null), [view, address]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const a = addressOf(typed);
    setWrong(!a);
    if (!a) return;
    setAddress(a);
    try {
      localStorage.setItem(KEY, a);
    } catch {
      /* not kept: it is only a convenience */
    }
  };

  // While the snapshot is read, the week's line keeps its place above the card: nothing moves when it comes (CLS).
  if (read.state === 'reading')
    return (
      <>
        <p className={s.week} aria-hidden="true">
          {'\u00a0'}
        </p>
        <div className={s.card} aria-busy="true" />
      </>
    );

  if (!view) return <SeasonEmpty />;

  return (
    <>
      <p className={s.week}>{weekWord(view, say)}</p>
      <section className={s.card} aria-label={t('yourPoints')}>
        <form className={s.form} onSubmit={submit}>
          <label className={s.label} htmlFor="points-address">
            {t('wallet')}
          </label>
          <div className={s.field}>
            <input
              id="points-address"
              className={s.input}
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
                setWrong(false);
              }}
              placeholder="0x…"
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              inputMode="text"
              aria-invalid={wrong}
            />
            <button className={s.check} type="submit">
              {t('check')}
            </button>
          </div>
          {wrong && <p className={s.wrong}>{t('notAddress')}</p>}
        </form>

        {address && me && (
          <div className={s.result}>
            <div className={s.figure}>
              <b>{pointsIn(say, me.points)}</b>
              <span>{t('unitOf', { count: Math.round(me.points) })}</span>
            </div>
            <dl className={s.stats}>
              <div>
                <dt>{t('rank')}</dt>
                <dd>
                  #{pointsIn(say, me.rank)} <small>{t('of', { n: pointsIn(say, me.of) })}</small>
                </dd>
              </div>
              <div>
                <dt>{t('thisWeek')}</dt>
                <dd className={me.week > 0 ? s.up : undefined}>{me.week > 0 ? `+${pointsIn(say, me.week)}` : pointsIn(say, me.week)}</dd>
              </div>
            </dl>
            <button type="button" className={s.share} onClick={() => setSharing(true)} aria-haspopup="dialog">
              {t('share')}
            </button>
          </div>
        )}
        {address && !me && <p className={s.emptyLine}>{t('none', { who: shortAddress(address) })}</p>}
      </section>

      {view.rows.length > 0 && (
        <section className={s.table} aria-label={t('top')}>
          <h2 className={s.h2}>{t('top')}</h2>
          <ol className={s.rows}>
            {view.rows.slice(0, TOP).map(([a, points, rank]) => (
              <li key={a} className={a === address ? s.mine : undefined}>
                <span className={s.rank}>{rank}</span>
                <span className={s.who}>{shortAddress(a)}</span>
                <span className={s.pts}>{pointsIn(say, points)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {sharing && me && <PointsShare view={view} me={me} onClose={() => setSharing(false)} />}
    </>
  );
}
