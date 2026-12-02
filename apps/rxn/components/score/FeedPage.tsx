import { localePath, type Locale } from '@/i18n/config';
import { getFormat, getT } from '@/i18n/server';
import type { FeedTrade } from '@/lib/score/feed';
import { receiptPath, SCORE_PATH, shortAddress } from '@/lib/score/paths';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import a from '../account/page.module.css';
import { FEED_EXAMPLE } from './examples';
import { FeedJoin } from './FeedJoin';
import { dayOf, pctOf, priceOf, signedPct, signedUsd } from './format';
import s from './score.module.css';

type Props = Readonly<{
  locale: Locale;
  /** The feed's view; `ok` false — its store did not answer. */
  view: Readonly<{ ok: true; trades: readonly FeedTrade[]; people: number } | { ok: false }>;
}>;

/**
 * rxn.gg/score/feed — the account pages' look: «Honest feed» and one line under it, then the one
 * action (show your own, or hide them), then the closed trades of people who signed to show them, newest first: each card
 * the same size for a loss as for a gain, with its stop and its deepest point against the entry, each leading to its
 * receipt. While nobody's trade is in it, one made-up card marked «Example» shows what a trade looks like here — never a
 * «nobody» or a «no trades». No partner code, nothing paid or counted for being here. Every number is the engine's
 * receipt (`engine/discipline.ts`); every word — `i18n/messages/en/score.ts`.
 */
export function FeedPage({ locale, view }: Props) {
  const t = getT(locale, 'score');
  const at = (path: string) => localePath(locale, path);
  const trades = view.ok ? view.trades : [];
  return (
    <div className={a.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={null} back={at(SCORE_PATH)} />
      <main className={a.main}>
        <div className={a.top}>
          <div>
            <h1 className={a.h1}>{t('feed.eyebrow')}</h1>
            <p className={a.sub}>{t('feed.title')}</p>
          </div>
        </div>

        <FeedJoin />

        <section aria-labelledby="feed-list">
          <div className={s.head}>
            <h2 id="feed-list" className={s.h2}>
              {t('feed.list')}
            </h2>
            <span className={s.headNote}>{view.ok && trades.length ? `${t('feed.people', { n: view.people })} · ${t('feed.afterFees')}` : t('feed.afterFees')}</span>
          </div>
          {!view.ok ? <p className={`${a.card} ${s.message}`}>{t('feed.down')}</p> : null}
          {view.ok ? (
            <ul className={s.feed}>
              {trades.length ? (
                trades.map((trade) => (
                  <li key={`${trade.address}:${trade.key}`}>
                    <FeedCard trade={trade} href={at(receiptPath(trade.address, trade.key))} locale={locale} />
                  </li>
                ))
              ) : (
                <li>
                  <FeedCard trade={FEED_EXAMPLE} href={null} locale={locale} />
                </li>
              )}
            </ul>
          ) : null}
        </section>

        <details className={`${a.details} ${s.how}`}>
          <summary>
            <span className={a.i} aria-hidden="true">
              i
            </span>
            {t('feed.how.title')}
          </summary>
          <ul>
            <li>{t('feed.how.who')}</li>
            <li>{t('feed.how.what')}</li>
            <li>{t('feed.how.back')}</li>
            <li>{t('feed.how.name')}</li>
            <li>{t('method.stop')}</li>
            <li>{t('feed.how.past')}</li>
          </ul>
        </details>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}

/**
 * One closed trade: who, what, the result in one size whatever its sign, the stop, the depth, the day — the receipt.
 * `href` null — the made-up example: marked so, and leading nowhere.
 */
function FeedCard({ trade, href, locale }: { trade: FeedTrade; href: string | null; locale: Locale }) {
  const t = getT(locale, 'score');
  const f = getFormat(locale);
  const tone = trade.net > 0 ? s.up : trade.net < 0 ? s.down : '';
  const body = (
    <>
      <span className={s.feedHead}>
        {href ? null : <span className={s.pill}>{t('examples.tag')}</span>}
        <span className={s.feedWho}>{shortAddress(trade.address)}</span>
        <span className={s.feedWhat}>
          <span className={s.coin}>{trade.coin}</span> <span className={s.side}>{t(trade.side === 'long' ? 'trades.long' : 'trades.short')}</span>
        </span>
      </span>
      <span className={s.feedResult}>
        <span className={`${s.feedPct} ${tone}`}>{signedPct(f, trade.netPct)}</span>
        <span className={`${s.feedUsd} ${tone}`}>{signedUsd(f, trade.net)}</span>
      </span>
      <dl className={s.feedFacts}>
        <div>
          <dt>{t('feed.stop')}</dt>
          <dd>{trade.stop === 'from-open' && trade.stopPx !== null ? t('feed.stopAt', { px: priceOf(f, trade.stopPx) }) : t(`trades.stop.${trade.stop}`)}</dd>
        </div>
        <div>
          <dt>{t('feed.drawdown')}</dt>
          <dd>{trade.drawdown ? `${trade.drawdown.pct >= 0.0005 ? '−' : ''}${pctOf(f, trade.drawdown.pct)}` : t('feed.drawdownNone')}</dd>
        </div>
      </dl>
      <span className={s.feedFoot}>
        <span>
          {t(`trades.end.${trade.end}`)} · {dayOf(f, trade.closedAt)}
        </span>
        {href ? (
          <span className={s.arrow} aria-hidden="true">
            {t('feed.receipt')} →
          </span>
        ) : null}
      </span>
    </>
  );
  return href ? (
    <a className={`${a.card} ${s.feedCard}`} href={href}>
      {body}
    </a>
  ) : (
    <article className={`${a.card} ${s.feedCard}`}>{body}</article>
  );
}
