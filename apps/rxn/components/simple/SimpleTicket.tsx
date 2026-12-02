'use client';

import { createContext, useContext, useEffect, useId, useState, type ReactNode } from 'react';
import { dexOfCoin } from '../../engine/dexes.ts';
import { holdingPerDay, SIMPLE, type SimpleStand, type SimpleWay } from '../../engine/simple.ts';
import { useFormat, useT } from '@/i18n/client';
import { classOf, symbolOf, type MarketClass } from '@/lib/market/classes';
import { useMarket } from '@/lib/market/store';
import { SIMPLE as SIMPLE_BUILD } from '@/lib/network';
import { hoursOf, type Hours } from '@/lib/simple/hours';
import { Info } from '../Info';
import { preIpoWords, usePreIpo } from '../markets/PreIpo';
import { typingAmount, useTicketView, type TicketView } from './view';
import c from './simple.module.css';

/**
 * The simple ticket as it is drawn — live and in practice alike: the market and its passport
 * behind the «i», one amount, two buttons, and under them three lines — the most the order can lose, what it pays, and
 * whether its exchange is shut. It counts nothing and decides nothing: the ticket that draws it hands it the engine's
 * figures, what stands on each side (`engine/simple.ts`) and the buttons' presses.
 */

/** A stock, an index, a commodity, Pre-IPO, FX, a rate: buy and sell, as a share is bought. Crypto: long and short. */
export const buysOf = (cls: MarketClass | null): boolean => cls !== null && cls !== 'crypto';

/** The market's class, as the venue files it — the same rule as the screener's. */
export function useMarketClass(coin: string): MarketClass | null {
  const notes = useMarket((st) => st.notes);
  return classOf(coin, notes);
}

/** The clock, read in the browser only: a page built once never says an hour of the day it was built. */
function useNow(every: number): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), every);
    return () => window.clearInterval(timer);
  }, [every]);
  return now;
}

/** The switch between the simple ticket and the professional one: one tap either way, remembered on this device. */
export function ViewSwitch({ view }: { view: TicketView }) {
  const t = useT('simple');
  return (
    <div className={c.switch} role="group" aria-label={t('view.label')}>
      {(['simple', 'pro'] as const).map((id) => (
        <button key={id} type="button" aria-pressed={view === id} className={c.switchItem} onClick={() => useTicketView.getState().set(id)} data-testid={`ticket-view-${id}`}>
          {t(`view.${id}`)}
        </button>
      ))}
    </div>
  );
}

/** Whether the block has drawn the head over the side already (`ProHead`): the ticket's own `ProSwitch` under it stands down. */
const HeadAbove = createContext(false);

/**
 * Over the professional ticket, in a build that offers the simple one: the simple ticket's own head — the market and its
 * passport on the left, the switch on the right — so the switch stands in one place in both views, and nothing beside it
 * stands empty. Under `ProHead` it is drawn already, above the side, and here draws nothing.
 */
export function ProSwitch() {
  const above = useContext(HeadAbove);
  const coin = useMarket((st) => st.coin);
  const dex = dexOfCoin(coin);
  const deployer = useMarket((st) => (dex ? (st.dexList.find((d) => d.name === dex)?.fullName ?? dex) : null));
  const growth = useMarket((st) => st.known[coin]?.growth === true);
  if (!SIMPLE_BUILD || above) return null;
  return <TicketHead coin={coin} view="pro" deployer={deployer} growth={growth} usd={100} />;
}

/**
 * The professional ticket's block: the head first, then Long and Short, then the ticket — the simple ticket opens
 * on its head too, so the switch does not move when the view does. The ticket's own `ProSwitch` inside stands down.
 */
export function ProHead({ children }: { children: ReactNode }) {
  return (
    <>
      <ProSwitch />
      <HeadAbove.Provider value={true}>{children}</HeadAbove.Provider>
    </>
  );
}

/** The ticket's head, the same in both views: the market with its passport behind the «i», and the switch. */
function TicketHead({ coin, view, deployer, growth, usd }: { coin: string; view: TicketView; deployer: string | null; growth: boolean; usd: number }) {
  const t = useT('simple');
  const cls = useMarketClass(coin);
  const symbol = symbolOf(coin);
  return (
    <div className={c.head} data-testid="ticket-head">
      <span className={c.name}>
        <b>{symbol}</b>
        <Info label={t('passport.about', { coin: symbol })} align="start" wide>
          <Passport coin={coin} cls={cls} deployer={deployer} growth={growth} usd={usd} />
        </Info>
      </span>
      <ViewSwitch view={view} />
    </div>
  );
}

/**
 * One of the two buttons: its side; its words whole (what a screen reader and the confirmation say — «Buy NVDA for $50»),
 * drawn in two lines, the act over the amount; what a press does.
 */
export type SimpleAct = Readonly<{ side: 'long' | 'short'; words: string; head: string; usd: string | null; press: () => void; disabled: boolean }>;

/**
 * The market's passport behind its «i»: what it is, who listed it, where its price comes from, what holding it costs —
 * and first, for a pre-IPO contract, the paragraph the market's page and the Pro ticket show (`PreIpoLine`).
 */
function Passport({ coin, cls, deployer, growth, usd }: { coin: string; cls: MarketClass | null; deployer: string | null; growth: boolean; usd: number }) {
  const t = useT('simple');
  const desk = useT('desk');
  const pre = usePreIpo(coin);
  const f = useFormat();
  const funding = useMarket((st) => st.ctx[coin]?.funding ?? null);
  const stock = buysOf(cls) ? 'yes' : 'no';
  const day = funding !== null ? holdingPerDay('long', usd, funding) : null;
  const fee = day !== null ? f.usd(Math.abs(day), { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : null;
  const rows: [string, string][] = [
    [t('passport.what'), t('passport.future', { stock })],
    [t('passport.listed'), deployer ?? 'Hyperliquid'],
    [t('passport.price'), deployer ? t('passport.oracleDeployer') : t('passport.oracleHyperliquid')],
  ];
  if (growth) rows.push([t('passport.growth'), t('passport.growthYes')]);
  if (day !== null && fee !== null) rows.push([t('passport.holding', { usd: f.usd(usd, { maximumFractionDigits: 0 }) }), day >= 0 ? t('passport.holdingPays', { stock, fee }) : t('passport.holdingGets', { stock, fee })]);
  return (
    <>
      {pre && (
        <>
          <span className={c.warn}>{desk('preipo.line')}</span>
          <span className={c.preipo}>{preIpoWords(desk, pre, funding)}</span>
        </>
      )}
      <span className={c.rows}>
        {rows.map(([k, v]) => (
          <span key={k}>
            <span>{k}</span>
            <b>{v}</b>
          </span>
        ))}
      </span>
    </>
  );
}

/** The third line: whether the exchange is shut, until when on the reader's clock, and what that means. */
function HoursLine({ coin, hours }: { coin: string; hours: Hours }) {
  const t = useT('simple');
  const f = useFormat();
  const time = f.date(hours.until, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const words = hours.open ? t('lines.open', { time }) : t('lines.closed', { time });
  return (
    <p className={c.line} data-testid="simple-hours" data-open={hours.open ? 'yes' : 'no'}>
      <span>
        <span className={hours.open ? c.dotOpen : c.dotShut} aria-hidden="true" />
        {words}
      </span>
      <Info label={words} side="above" align="end" wide>
        {t('lines.hoursAbout', { coin })}
      </Info>
    </p>
  );
}

export function SimpleTicket({
  coin,
  deployer,
  growth = false,
  free,
  acts,
  why,
  held,
  exits,
  note,
  lose,
  pay,
  stands,
  guard,
  start,
}: {
  /** The market: `xyz:NVDA`, `BTC`. */
  coin: string;
  /** A HIP-3 market's dex, by its full name; null on Hyperliquid's own perps. */
  deployer: string | null;
  growth?: boolean;
  /** The free dollars the amount can come from; null before an account. */
  free: number | null;
  /** The two buttons: a side each — or, a position held on the other side, its close. */
  acts: readonly [SimpleAct, SimpleAct];
  /** Why the buttons wait, in the ticket's own words. */
  why: string | null;
  /** A position held here at other terms: the simple ticket does not trade it, and says so. */
  held: string | null;
  /** The position held here: its own TP and SL, set from the ticket with no new order — whatever its terms. */
  exits?: ReactNode;
  note?: ReactNode;
  lose: number | null;
  pay: number | null;
  /** What stands on each side a button can open: the Guard, or no liquidation price and so nothing to stand ahead of. */
  stands: readonly SimpleStand[];
  /** The Guard's state on this market, said only for a side it stands on. */
  guard: Readonly<{ on: boolean; turnOn: (() => void) | null }>;
  /** What stands in the two buttons' place: a phone with no wallet starts in Demo. */
  start?: ReactNode;
}) {
  const t = useT('simple');
  const f = useFormat();
  const id = useId();
  const amount = useTicketView((st) => st.amount);
  const cls = useMarketClass(coin);
  const now = useNow(30_000);
  const hours = now !== null ? hoursOf(coin, cls, now) : null;
  const typed = Number(amount);
  const usd = (v: number) => f.usd(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const symbol = symbolOf(coin);
  const counted = typed > 0;
  const buys = buysOf(cls);
  const wayOf = (side: SimpleWay) => (buys ? (side === 'long' ? 'buy' : 'sell') : side);
  /*
   * The terms' line, one line, the same for either side: the Guard's state where it stands on a side a button opens, else
   * «no liquidation». Which side has which is behind the first line's «i» (`about`), a tap away.
   */
  const says = stands.some((x) => x.guard) ? t('guard', { on: guard.on ? 'yes' : 'no' }) : t('noLiquidation');
  /* Behind the first line's «i»: the bound, then each side's own truth — the Guard's words only where it stands and is on. */
  const about = (bound: string) => [bound, ...stands.flatMap(({ side, guard: stood }) => (!stood ? [t('lines.noLiquidation', { way: wayOf(side) })] : guard.on ? [t('lines.guardAbout', { way: wayOf(side) })] : []))];
  return (
    <div className={c.simple} data-testid="simple-ticket">
      <TicketHead coin={coin} view="simple" deployer={deployer} growth={growth} usd={counted ? typed : 100} />
      <p className={c.terms} data-testid="simple-terms">
        <span>
          {t('terms')} <i aria-hidden="true">·</i> {says}
        </span>
        {!guard.on && guard.turnOn && stands.some((s) => s.guard) && (
          <button type="button" className={c.chip} onClick={guard.turnOn}>
            {t('guardTurnOn')}
          </button>
        )}
      </p>
      {held && (
        <p className={c.held} role="note" data-testid="simple-held">
          {held}
        </p>
      )}
      {exits}
      <label className={c.field} htmlFor={id}>
        <span className={c.fieldLabel}>{t('amount')}</span>
        <span className={c.dollar} aria-hidden="true">
          $
        </span>
        <input id={id} inputMode="decimal" autoComplete="off" spellCheck={false} placeholder="0" value={amount} onChange={(e) => useTicketView.getState().setAmount(typingAmount(e.target.value))} data-testid="simple-amount" />
        <span className={c.unit}>USDC</span>
      </label>
      <div className={c.chips}>
        {SIMPLE.amounts.map((n) => (
          <button key={n} type="button" className={c.chip} aria-pressed={typed === n} onClick={() => useTicketView.getState().setAmount(String(n))}>
            ${n}
          </button>
        ))}
        {free !== null && <span className={c.free}>{t('free', { usd: usd(free) })}</span>}
      </div>
      {why && (
        <p className={c.why} data-testid="simple-why">
          {why}
        </p>
      )}
      {note}
      {start ?? (
        <div className={c.acts}>
          {acts.map((act) => (
            <button key={act.side} type="button" className={`${c.act} ${act.side === 'long' ? c.buy : c.sell}`} disabled={act.disabled} onClick={act.press} aria-label={act.words} data-testid={`simple-${act.side}`}>
              <span>{act.head}</span>
              {act.usd && <span className={c.actUsd}>{act.usd}</span>}
            </button>
          ))}
        </div>
      )}
      <div className={c.lines} data-testid="simple-lines">
        {counted && lose === null && pay === null ? (
          <p className={c.line}>
            <span>{t('lines.counting')}</span>
          </p>
        ) : counted ? (
          <>
            <p className={c.line} data-testid="simple-lose">
              <span>{lose !== null ? t('lines.lose', { usd: usd(lose) }) : t('lines.counting')}</span>
              {lose !== null && (
                <Info label={t('lines.lose', { usd: usd(lose) })} side="above" align="end" wide>
                  {about(t('lines.loseAbout', { usd: usd(lose) })).map((words) => (
                    <span key={words} className={c.about}>
                      {words}
                    </span>
                  ))}
                </Info>
              )}
            </p>
            <p className={c.line} data-testid="simple-pay">
              <span>{pay !== null ? t('lines.pay', { usd: usd(pay) }) : t('lines.counting')}</span>
              {pay !== null && (
                <Info label={t('lines.pay', { usd: usd(pay) })} side="above" align="end" wide>
                  {t('lines.payAbout')}
                </Info>
              )}
            </p>
          </>
        ) : null}
        {hours && <HoursLine coin={symbol} hours={hours} />}
      </div>
    </div>
  );
}
