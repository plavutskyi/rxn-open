'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/i18n/client';
import { feedStanding, sayWord, type FeedError, type Standing } from '@/lib/score/feed-client';
import type { FeedWord } from '@/lib/score/feed-sign';
import { useAccount } from '../account/useAccount';
import { Info } from '../Info';
import a from '../account/page.module.css';
import s from './score.module.css';

/**
 * The honest feed's one action: «Show my trades» — the wallet signs once, the feed lists its closed trades —
 * and, once in, «Hide my trades», which takes them all out at once and redraws the feed without them. A wallet not yet
 * connected is asked for first, then signs in the same tap. Nothing is paid, counted or kept in this browser. One card
 * of the site's: what it is on the left, the page's one orange action on the right, the fine print under both.
 */
export function FeedJoin() {
  const t = useT('score');
  const account = useAccount();
  const [standing, setStanding] = useState<Standing | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FeedError | null>(null);
  const [said, setSaid] = useState<FeedWord | null>(null);
  const [want, setWant] = useState<FeedWord | null>(null);
  const who = account.whose?.how === 'wallet' && account.whose.wallet ? { address: account.whose.address, provider: account.whose.wallet.provider } : null;

  useEffect(() => {
    if (!who) return setStanding(null);
    let live = true;
    void feedStanding(who.address).then((st) => {
      if (live) setStanding(st);
    });
    return () => {
      live = false;
    };
  }, [who?.address]); // eslint-disable-line react-hooks/exhaustive-deps

  const say = async (word: FeedWord) => {
    if (!who) return setWant(word);
    setBusy(true);
    setError(null);
    const r = await sayWord(who.provider, who.address, word);
    setBusy(false);
    setWant(null);
    if (!r.ok) return setError(r.error);
    setStanding(r.standing);
    setSaid(word);
    // A page load redraws the feed from the server: hidden trades are gone from this page too.
    if (word === 'hide') location.reload();
  };

  // A wallet connected from the list signs at once: one tap meant both.
  useEffect(() => {
    if (want && who && !busy) void say(want);
  }, [want, who?.address]); // eslint-disable-line react-hooks/exhaustive-deps

  const isIn = standing?.in === true;
  return (
    <section className={`${a.card} ${s.join}`} aria-labelledby="feed-join">
      <div>
        {/* What signing does and does not do, one press away beside the title; the line under the card is only for news. */}
        <div className={s.joinHead}>
          <h2 id="feed-join" className={s.joinTitle}>
            {t('feed.join.title')}
          </h2>
          <Info label={t('feed.join.title')}>{t('feed.join.fine')}</Info>
        </div>
        <p className={s.joinLine}>{isIn ? t('feed.join.in') : t('feed.join.line')}</p>
      </div>
      {want && !who ? (
        account.wallets.length ? (
          <div className={s.joinAct} role="group" aria-label={t('feed.join.connect')}>
            {account.wallets.map((w) => (
              <button key={w.info.id} type="button" className={a.ghost} disabled={account.busy} onClick={() => void account.connect(w)}>
                {w.info.icon ? <img src={w.info.icon} alt="" width={18} height={18} /> : null}
                {t('feed.join.connectWith', { name: w.info.name })}
              </button>
            ))}
          </div>
        ) : (
          <p className={s.joinLine}>{t('feed.join.noWallet')}</p>
        )
      ) : (
        <div className={s.joinAct}>
          {isIn ? (
            <button type="button" className={a.ghost} disabled={busy} onClick={() => void say('hide')}>
              {busy ? t('feed.join.checkWallet') : t('feed.join.leave')}
            </button>
          ) : (
            <button type="button" className={a.go} disabled={busy} onClick={() => void say('show')}>
              {busy ? t('feed.join.checkWallet') : t('feed.join.go')}
            </button>
          )}
        </div>
      )}
      <p className={s.joinFine} role="status">
        {error ? <span className={s.bad}>{t(`feed.join.errors.${error}`)}</span> : said === 'show' && isIn ? t('feed.join.soon') : said === 'hide' && !isIn ? t('feed.join.out') : null}
      </p>
    </section>
  );
}
