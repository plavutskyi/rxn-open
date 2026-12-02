import type { TradeReceipt } from '@/engine/discipline';
import { localePath, type Locale } from '@/i18n/config';
import { getFormat, getT } from '@/i18n/server';
import { proofLinkOf } from '@/engine/replay';
import { NETWORK } from '@/lib/network';
import type { Answer } from '@/lib/score/serve';
import { receiptCardPath, receiptPath, scorePath, shortAddress } from '@/lib/score/paths';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import a from '../account/page.module.css';
import { dayOf, heldOf, momentOf, pctOf, priceOf, signedPct, signedUsd } from './format';
import { Method } from './parts';
import { Share } from './Share';
import s from './score.module.css';

/** What a receipt's stop says, in the score's words: from the opening at a price, or why not. */
export function stopWords(r: TradeReceipt, locale: Locale): string {
  const t = getT(locale, 'score');
  const f = getFormat(locale);
  if (r.stop.kind !== 'from-open' || r.stop.first === null) return t(`trades.stop.${r.stop.kind}`);
  if (r.stop.last !== null && r.stop.last !== r.stop.first) return t('receipt.stopMoved', { first: priceOf(f, r.stop.first), last: priceOf(f, r.stop.last) });
  return t('receipt.stopAt', { px: priceOf(f, r.stop.first) });
}

/**
 * rxn.gg/score/<address>/t/<trade> — the receipt of one closed trade, from its fills, in the account
 * pages' look: «Receipt» and what the trade was under it, one action (Share) beside them. In one card, the result after
 * fees and funding as large as it is, whether a gain or a loss; the stop and the deepest point against the entry beside
 * it; then each fill with its proof on Hyperliquid. Every number is the engine's (`receiptOf`).
 */
export function ReceiptPage({ locale, address, tradeKey, answer, site, codeOnX }: { locale: Locale; address: string; tradeKey: string; answer: Answer<TradeReceipt | null>; site: string; codeOnX: boolean }) {
  const t = getT(locale, 'score');
  const f = getFormat(locale);
  const at = (path: string) => localePath(locale, path);
  const r = answer.ok ? answer.value : null;
  const side = r ? t(r.side === 'long' ? 'trades.long' : 'trades.short') : '';
  const tone = r ? (r.net > 0 ? s.up : r.net < 0 ? s.down : '') : '';
  const who = (
    <a className={`${s.link} ${s.tap}`} href={at(scorePath(address))} title={t('receipt.back')}>
      {shortAddress(address)}
    </a>
  );
  return (
    <div className={a.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={null} back={at(scorePath(address))} />
      <main className={a.main}>
        <div className={a.top}>
          <div>
            <h1 className={a.h1}>{t('receipt.eyebrow')}</h1>
            <p className={a.sub}>
              {r ? (
                <>
                  {r.coin} {side} · {dayOf(f, r.closedAt)} · {who}
                </>
              ) : (
                who
              )}
            </p>
          </div>
          {r ? (
            <div className={a.actions}>
              <Share url={`${site}${at(receiptPath(address, tradeKey))}`} card={`${site}${receiptCardPath(address, tradeKey)}`} text={t('share.receiptText', { coin: r.coin, side, net: signedPct(f, r.netPct), stop: stopWords(r, locale), depth: r.drawdown ? pctOf(f, r.drawdown.pct) : '—' })} codeOnX={codeOnX} />
            </div>
          ) : null}
        </div>

        {!answer.ok ? <p className={`${a.card} ${s.message}`}>{t(answer.why === 'busy' ? 'history.busy' : 'history.down')}</p> : null}
        {answer.ok && !r ? <p className={`${a.card} ${s.message}`}>{t('receipt.missing')}</p> : null}

        {r ? (
          <>
            <article className={`${a.card} ${s.receipt}`} aria-label={`${r.coin} ${side}`}>
              <div className={s.receiptHead}>
                <span className={a.label}>{t('receipt.net')}</span>
                <span className={s.end}>{t(`trades.end.${r.end}`)}</span>
              </div>
              <div>
                <span className={`${s.net} ${tone}`}>{signedUsd(f, r.net)}</span>
                <span className={s.small}>{t('receipt.netOf', { pct: signedPct(f, r.netPct) })}</span>
              </div>
              <dl className={s.facts}>
                <div className={s.fact}>
                  <dt>{t('receipt.stop')}</dt>
                  <dd>{stopWords(r, locale)}</dd>
                </div>
                <div className={s.fact}>
                  <dt>{t('receipt.drawdown')}</dt>
                  <dd>{r.drawdown ? t('receipt.drawdownAt', { pct: pctOf(f, r.drawdown.pct), px: priceOf(f, r.drawdown.px), interval: r.drawdown.interval }) : t('receipt.drawdownNone')}</dd>
                </div>
              </dl>
              <dl className={s.details}>
                <div>
                  <dt>{t('receipt.opened')}</dt>
                  <dd>{momentOf(f, r.openedAt)}</dd>
                </div>
                <div>
                  <dt>{t('receipt.closed')}</dt>
                  <dd>{momentOf(f, r.closedAt)}</dd>
                </div>
                <div>
                  <dt>{t('receipt.held')}</dt>
                  <dd>{heldOf(f, r.closedAt - r.openedAt)}</dd>
                </div>
                <div>
                  <dt>{t('receipt.size')}</dt>
                  <dd>{f.usd(r.peakValue, { maximumFractionDigits: 0 })}</dd>
                </div>
                <div>
                  <dt>{t('receipt.entry')}</dt>
                  <dd>{priceOf(f, r.entry)}</dd>
                </div>
                <div>
                  <dt>{t('receipt.exit')}</dt>
                  <dd>{priceOf(f, r.exit)}</dd>
                </div>
                <div>
                  <dt>{t('receipt.pnl')}</dt>
                  <dd>{signedUsd(f, r.pnl)}</dd>
                </div>
                <div>
                  <dt>{t('receipt.fees')}</dt>
                  <dd>{signedUsd(f, -r.fees)}</dd>
                </div>
                <div>
                  <dt>{t('receipt.funding')}</dt>
                  <dd>{r.funding === null ? t('receipt.fundingNone') : signedUsd(f, r.funding)}</dd>
                </div>
              </dl>
            </article>

            <section aria-labelledby="receipt-fills">
              <h2 id="receipt-fills" className={s.h2}>
                {t('receipt.fills')}
              </h2>
              <div className={`${a.card} ${s.fills}`}>
                <div className={a.scroll}>
                  <table className={a.table}>
                    <thead>
                      <tr>
                        <th scope="col">{t('receipt.fill')}</th>
                        <th scope="col">{t('receipt.price')}</th>
                        <th scope="col">{t('receipt.value')}</th>
                        <th scope="col">{t('receipt.fees')}</th>
                        <th scope="col">{t('receipt.proof')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.fills.map((x) => (
                        <tr key={`${x.time}:${x.hash ?? ''}:${x.px}:${x.sz}`}>
                          <td>
                            {t(x.side === 'B' ? 'receipt.buy' : 'receipt.sell')}
                            {x.liquidation ? ` · ${t('receipt.liquidation')}` : ''}
                            <span className={s.when}>{momentOf(f, x.time)}</span>
                          </td>
                          <td data-label={t('receipt.price')}>{priceOf(f, x.px)}</td>
                          <td data-label={t('receipt.value')}>{f.usd(x.px * x.sz, { maximumFractionDigits: 0 })}</td>
                          <td data-label={t('receipt.fees')}>{signedUsd(f, -x.fee)}</td>
                          <td data-label={t('receipt.proof')}>
                            {x.hash ? (
                              <a href={proofLinkOf(NETWORK, x.hash)} target="_blank" rel="noopener noreferrer">
                                {x.hash.slice(0, 8)}… ↗
                              </a>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </>
        ) : null}

        <Method locale={locale} rules={['trade', 'stop', 'past']} />
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
