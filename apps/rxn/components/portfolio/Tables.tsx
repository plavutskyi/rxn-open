'use client';

import { useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { coinWord, priceWord, pctWord, sizeWord, timeWord, usdWord, type BetRow, type DexRow, type FundingRow, type MoveRow, type OrderRow, type PositionRow, type ShareRow, type SpotRow, type TradeRow } from '@/lib/portfolio/view';
import { useHref, useT } from '@/i18n/client';
import { TERMINAL } from '@/lib/places';
import s from '../account/page.module.css';
import p from './portfolio.module.css';
import { REPLAY } from '@/lib/replay/flag';
import type { ReplayOwner } from '../replay/ReplayButton';
import { eventHref } from '@/lib/predictions/held';
import { useHeld } from '@/lib/predictions/held-feed';
import { Info } from '../Info';

/** «Replay» on a fill that closed a trade: its own chunk, fetched only where the build names `NEXT_PUBLIC_RXN_REPLAY`. */
const ReplayButton = dynamic(() => import('../replay/ReplayButton').then((m) => m.ReplayButton), { ssr: false });

const tone = (n: number | null) => (n === null || Math.abs(n) < 0.005 ? undefined : n > 0 ? s.up : s.down);
const STEP = 20;

/** A table's rows a page at a time: the newest twenty, then twenty more. */
function useMore<T>(rows: readonly T[], step: number = STEP): Readonly<{ shown: readonly T[]; more: ReactNode }> {
  const t = useT('portfolio');
  const [n, setN] = useState(step);
  const shown = rows.slice(0, n);
  const more =
    rows.length > n ? (
      <div className={s.foot}>
        <span>
          {shown.length} / {rows.length}
        </span>
        <button type="button" className={s.ghost} onClick={() => setN((v) => v + step)}>
          {t('showMore')}
        </button>
      </div>
    ) : null;
  return { shown, more };
}

function Market({ coin, side, open = false }: { coin: string; side?: 'long' | 'short' | 'buy' | 'sell'; open?: boolean }) {
  const t = useT('portfolio');
  const href = useHref();
  const mark = side && <span className={`${s.side} ${side === 'short' || side === 'sell' ? s.short : ''}`} aria-hidden="true" />;
  // A position or an open order is one tap from its market in the terminal (`?market=`, as every link to a market).
  if (open) {
    return (
      <a className={`${s.mkt} ${s.mktLink}`} href={`${href(TERMINAL)}?market=${encodeURIComponent(coin).replace(/%3A/gi, ':')}`} title={t('openMarket', { coin: coinWord(coin) })} data-ref>
        {mark}
        {coinWord(coin)}
      </a>
    );
  }
  return (
    <span className={s.mkt}>
      {mark}
      {coinWord(coin)}
    </span>
  );
}

export function Positions({ rows }: { rows: readonly PositionRow[] }) {
  const t = useT('portfolio');
  // The largest first, twenty at a time: a fund's hundred and more positions stay one tap each.
  const { shown, more } = useMore(rows, 20);
  return (
    <div className={s.scroll}>
      <table className={`${s.table} ${p.cards}`}>
        <thead>
          <tr>
            <th>{t('cols.market')}</th>
            <th>{t('cols.size')}</th>
            <th>{t('cols.value')}</th>
            <th>{t('cols.entry')}</th>
            <th>{t('cols.mark')}</th>
            <th>{t('cols.pnl')}</th>
            <th>{t('cols.liq')}</th>
            <th>{t('cols.margin')}</th>
            <th>{t('cols.funding')}</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.coin}>
              <td>
                <Market coin={r.coin} side={r.side} open />
                <span className={s.tag}>{r.leverage ? t(r.leverage.isolated ? 'isolated' : 'cross', { n: r.leverage.n }) : r.side === 'long' ? t('long') : t('short')}</span>
              </td>
              <td data-label={t('cols.size')} className={r.side === 'long' ? s.up : s.down}>
                {r.side === 'long' ? '' : '−'}
                {sizeWord(r.size)}
              </td>
              <td data-label={t('cols.value')}>{usdWord(r.value)}</td>
              <td data-label={t('cols.entry')}>{priceWord(r.entry)}</td>
              <td data-label={t('cols.mark')}>{priceWord(r.mark)}</td>
              <td data-label={t('cols.pnl')} className={tone(r.pnl)}>
                {usdWord(r.pnl, { sign: true })} <span className={s.small}>({pctWord(r.roe)})</span>
              </td>
              <td data-label={t('cols.liq')}>{r.liquidation === null ? '—' : priceWord(r.liquidation)}</td>
              <td data-label={t('cols.margin')}>{usdWord(r.margin)}</td>
              <td data-label={t('cols.funding')} className={tone(r.funding)}>
                {usdWord(r.funding, { sign: true })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {more}
    </div>
  );
}

export function Orders({ rows }: { rows: readonly OrderRow[] }) {
  const t = useT('portfolio');
  const { shown, more } = useMore(rows);
  // A column only where an order has it: no list of dashes.
  const triggers = rows.some((r) => r.trigger !== null);
  return (
    <div className={s.scroll}>
      <table className={`${s.table} ${p.cards}`}>
        <thead>
          <tr>
            <th>{t('cols.market')}</th>
            <th>{t('cols.type')}</th>
            <th>{t('cols.side')}</th>
            <th>{t('cols.price')}</th>
            {triggers && <th>{t('cols.trigger')}</th>}
            <th>{t('cols.size')}</th>
            <th>{t('cols.filled')}</th>
            <th>{t('cols.time')}</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.oid}>
              <td>
                <Market coin={r.coin} side={r.side} open />
                {r.reduceOnly && <span className={s.tag}>{t('reduceOnly')}</span>}
              </td>
              <td data-label={t('cols.type')}>{t(`orders.${r.type}`)}</td>
              <td data-label={t('cols.side')} className={r.side === 'buy' ? s.up : s.down}>
                {r.side === 'buy' ? t('buy') : t('sell')}
              </td>
              <td data-label={t('cols.price')}>{r.price === null ? t('orders.market') : priceWord(r.price)}</td>
              {triggers && <td data-label={t('cols.trigger')}>{r.trigger === null ? '' : priceWord(r.trigger)}</td>}
              <td data-label={t('cols.size')}>{sizeWord(r.size)}</td>
              <td data-label={t('cols.filled')}>{sizeWord(r.filled)}</td>
              <td data-label={t('cols.time')} className={s.dim}>
                {timeWord(r.time)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {more}
    </div>
  );
}

/** AGG's made-up money beside its figure, one word: what it means behind «i». */
export function PaperTag() {
  const t = useT('portfolio');
  return (
    <span className={s.tag} data-testid="portfolio-paper">
      {t('paper')}
      <Info label={t('paper')} align="end">
        {t('paperAbout')}
      </Info>
    </span>
  );
}

/** `paper` — the predictions cash is AGG's made-up money: marked, never passed off as dollars. */
export function Balances({ dexes, spot, cash, paper = false }: { dexes: readonly DexRow[]; spot: readonly SpotRow[]; cash: number | null; paper?: boolean }) {
  const t = useT('portfolio');
  return (
    <div className={s.scroll}>
      <table className={`${s.table} ${p.cards}`}>
        <thead>
          <tr>
            <th>{t('cols.token')}</th>
            <th>{t('cols.total')}</th>
            <th>{t('cols.available')}</th>
            <th>{t('cols.usd')}</th>
          </tr>
        </thead>
        <tbody>
          {dexes.map((d) => (
            <tr key={`perp:${d.dex}`}>
              <td>
                <span className={s.mkt}>USDC</span>
                <span className={s.tag}>{d.dex ? t('perpsDex', { dex: (d.dex).toUpperCase() }) : t('perpsMain')}</span>
              </td>
              <td data-label={t('cols.total')}>{usdWord(d.value)}</td>
              <td data-label={t('cols.available')}>{usdWord(d.free)}</td>
              <td data-label={t('cols.usd')}>{usdWord(d.value)}</td>
            </tr>
          ))}
          {spot.map((row) => (
            <tr key={`spot:${row.coin}`}>
              <td>
                <span className={s.mkt}>{row.coin}</span>
                <span className={s.tag}>{t('spot')}</span>
              </td>
              <td data-label={t('cols.total')}>{sizeWord(row.total)}</td>
              <td data-label={t('cols.available')}>{sizeWord(row.free)}</td>
              <td data-label={t('cols.usd')}>{usdWord(row.usd)}</td>
            </tr>
          ))}
          {cash !== null && cash > 0 && (
            <tr>
              <td>
                <span className={s.mkt}>USDC</span>
                <span className={s.tag}>{t('predictions')}</span>
                {paper && <PaperTag />}
              </td>
              <td data-label={t('cols.total')}>{usdWord(cash)}</td>
              <td data-label={t('cols.available')}>{usdWord(cash)}</td>
              <td data-label={t('cols.usd')}>{usdWord(cash)}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The account's fills, newest first. `own` — the account is the person's own (never one looked up, never the example),
 * with the wallets that can sign for it: a fill that closed a trade offers «Replay», where the build has it.
 */
export function Trades({ rows, own = null }: { rows: readonly TradeRow[]; own?: ReplayOwner | null }) {
  const t = useT('portfolio');
  const { shown, more } = useMore(rows);
  return (
    <div className={s.scroll}>
      <table className={`${s.table} ${p.cards}`}>
        <thead>
          <tr>
            <th>{t('cols.market')}</th>
            <th>{t('cols.direction')}</th>
            <th>{t('cols.price')}</th>
            <th>{t('cols.size')}</th>
            <th>{t('cols.value')}</th>
            <th>{t('cols.fee')}</th>
            <th>{t('cols.closedPnl')}</th>
            <th>{t('cols.time')}</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.id}>
              <td>
                <Market coin={r.coin} side={r.side} />
              </td>
              <td data-label={t('cols.direction')}>{r.direction}</td>
              <td data-label={t('cols.price')}>{priceWord(r.price)}</td>
              <td data-label={t('cols.size')}>{sizeWord(r.size)}</td>
              <td data-label={t('cols.value')}>{usdWord(r.value)}</td>
              <td data-label={t('cols.fee')} className={s.dim}>
                {usdWord(r.fee)}
              </td>
              <td data-label={t('cols.closedPnl')} className={tone(r.pnl)}>
                {r.pnl === 0 ? '—' : usdWord(r.pnl, { sign: true })}
                {REPLAY && own && r.replay ? <ReplayButton owner={own} target={r.replay} /> : null}
              </td>
              <td data-label={t('cols.time')} className={s.dim}>
                {timeWord(r.time)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {more}
    </div>
  );
}

export function Funding({ rows, total, days }: { rows: readonly FundingRow[]; total: number; days: number }) {
  const t = useT('portfolio');
  const { shown, more } = useMore(rows);
  return (
    <div className={s.scroll}>
      <div className={s.foot} style={{ borderTop: 0 }}>
        <span>{t('fundingTotal', { days: days })}</span>
        <b className={tone(total)}>{usdWord(total, { sign: true })}</b>
      </div>
      <table className={`${s.table} ${p.cards}`}>
        <thead>
          <tr>
            <th>{t('cols.market')}</th>
            <th>{t('cols.size')}</th>
            <th>{t('cols.payment')}</th>
            <th>{t('cols.rate')}</th>
            <th>{t('cols.time')}</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.id}>
              <td>
                <Market coin={r.coin} side={r.size >= 0 ? 'long' : 'short'} />
              </td>
              <td data-label={t('cols.size')}>{sizeWord(Math.abs(r.size))}</td>
              <td data-label={t('cols.payment')} className={tone(r.usd)}>
                {usdWord(r.usd, { sign: true })}
              </td>
              <td data-label={t('cols.rate')} className={s.dim}>
                {(r.rate * 100).toFixed(4)}%
              </td>
              <td data-label={t('cols.time')} className={s.dim}>
                {timeWord(r.time)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {more}
    </div>
  );
}

export function Moves({ rows }: { rows: readonly MoveRow[] }) {
  const t = useT('portfolio');
  const { shown, more } = useMore(rows);
  return (
    <div className={s.scroll}>
      <table className={`${s.table} ${p.cards}`}>
        <thead>
          <tr>
            <th>{t('cols.what')}</th>
            <th>{t('cols.amount')}</th>
            <th>{t('cols.time')}</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.id}>
              <td>
                <span className={s.mkt}>{t(`moves.${r.word}`)}</span>
                {r.amount && <span className={s.tag}>{r.amount}</span>}
              </td>
              <td data-label={t('cols.amount')} className={r.kind === 'inside' ? undefined : tone(r.usd)}>
                {r.kind === 'inside' ? usdWord(r.usd === null ? null : Math.abs(r.usd)) : usdWord(r.usd, { sign: true })}
              </td>
              <td data-label={t('cols.time')} className={s.dim}>
                {timeWord(r.time)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {more}
    </div>
  );
}

/** A share's raw name, where the reading has not named it yet: a template's id is never shown. */
const rawName = (name: string | null, fallback: string) => (name && !name.startsWith('template:') ? name : fallback);

/** `paper` — AGG's rows (`bets`) are made-up money: each marked. */
export function Bets({ bets, shares, address = null, paper = false }: { bets: readonly BetRow[]; shares: readonly ShareRow[]; address?: string | null; paper?: boolean }) {
  const t = useT('portfolio');
  /* The shares named and valued as the Predictions tab does, each row the way to its event, where it is sold. */
  const { rows: held, failed } = useHeld(address);
  const href = useHref();
  return (
    <>
    <div className={s.scroll}>
      <table className={`${s.table} ${p.cards}`}>
        <thead>
          <tr>
            <th>{t('cols.question')}</th>
            <th>{t('cols.outcome')}</th>
            <th>{t('cols.shares')}</th>
            <th>{t('cols.value')}</th>
            <th>{t('cols.pnl')}</th>
          </tr>
        </thead>
        <tbody>
          {bets.map((b) => (
            <tr key={b.id}>
              <td className={s.left} style={{ whiteSpace: 'normal', maxWidth: 420 }}>
                <span className={s.mkt}>{b.question}</span>
              </td>
              <td data-label={t('cols.outcome')}>
                {b.outcome}
                {paper && <PaperTag />}
              </td>
              <td data-label={t('cols.shares')}>{sizeWord(b.shares)}</td>
              <td data-label={t('cols.value')}>{usdWord(b.value)}</td>
              <td data-label={t('cols.pnl')} className={tone(b.pnl)}>
                {usdWord(b.pnl, { sign: true })} <span className={s.small}>({pctWord(b.pnlPct)})</span>
              </td>
            </tr>
          ))}
          {held
            ? held.map((v) => {
                /* In the page's language; a page load, as every way between this site's pages is (its policy's nonce). */
                const to = eventHref(v);
                const link = to ? href(to) : null;
                return (
                  <tr key={v.coin} className={link ? p.rowLink : undefined} onClick={link ? () => window.location.assign(link) : undefined}>
                    <td className={s.left} style={{ whiteSpace: 'normal', maxWidth: 420 }}>
                      {link ? (
                        <a className={s.mkt} href={link} onClick={(e) => e.stopPropagation()}>
                          {v.title}
                        </a>
                      ) : (
                        <span className={s.mkt}>{v.title}</span>
                      )}
                    </td>
                    <td data-label={t('cols.outcome')}>{v.sideLabel}</td>
                    <td data-label={t('cols.shares')}>{sizeWord(v.shares)}</td>
                    {/* No bid, no worth: «—», never the cost passed off as it. */}
                    <td data-label={t('cols.value')}>{v.value !== null ? usdWord(v.value) : '—'}</td>
                    <td data-label={t('cols.pnl')} className={v.pnl !== null ? tone(v.pnl) : undefined}>
                      {v.pnl !== null ? (
                        <>
                          {usdWord(v.pnl, { sign: true })} <span className={s.small}>({pctWord(v.pnlPct)})</span>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                );
              })
            : shares.map((h) => (
                <tr key={h.coin}>
                  <td className={s.left} style={{ whiteSpace: 'normal', maxWidth: 420 }} aria-busy={address && !failed ? true : undefined}>
                    {/* While the event's own name is read (the venue's lists wait their turn on a busy page): a bar, not a coin; past the retries, the name as the account gives it. */}
                    {address && !failed ? <span className={p.nameWait} /> : <span className={s.mkt}>{rawName(h.name, h.coin)}</span>}
                  </td>
                  <td data-label={t('cols.outcome')}>{address && !failed ? <span className={`${p.nameWait} ${p.nameWaitShort}`} /> : rawName(h.side, '—')}</td>
                  <td data-label={t('cols.shares')}>{sizeWord(h.shares)}</td>
                  <td data-label={t('cols.value')}>{h.cost === null ? '—' : usdWord(h.cost)}</td>
                  <td data-label={t('cols.pnl')}>—</td>
                </tr>
              ))}
        </tbody>
      </table>
    </div>
    {/* What «Value» is, where the buy's fees went: they are not in it. */}
    {bets.length > 0 && (
      <p className={s.note} data-testid="bets-note">
        {t('betsNote')}
      </p>
    )}
    </>
  );
}
