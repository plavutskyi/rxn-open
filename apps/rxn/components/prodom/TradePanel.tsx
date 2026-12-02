'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { PositionBox } from '@/engine/prodom-panel';
import { useFormat, useT } from '@/i18n/client';
import type { PanelButton } from '@/lib/prodom/panel';
import type { MouseScheme } from '@/engine/prodom-mouse';
import { marginLack, orderMargin } from '@/engine/prodom-panel';
import { KEY_ACTIONS, PANEL_WIDTH_MAX, PANEL_WIDTH_MIN, type Keys } from '@/lib/prodom/settings';
import type { DeskTerms } from '@/lib/prodom/terms';
import { keyName } from './Settings';
import d from './prodom.module.css';

/** The panel's width beside the ladder, px; under `PANEL_FROM` px of window the book keeps its whole width for the ladder. */
export const PANEL_FROM = 400;

export type TradePanelProps = Readonly<{
  demo: boolean;
  onMode: (demo: boolean) => void;
  /** The coin the sizes and the position are counted in. */
  base: string;
  box: PositionBox | null;
  /** A position stands (even before its result can be read). */
  held: boolean;
  spot: boolean;
  bid: string | null;
  ask: string | null;
  bids: number;
  asks: number;
  /** The quick sizes as the book draws them: a slot, edited in place. */
  sizes: ReactNode;
  /** The frame, the step and back to the price. */
  tools: ReactNode;
  keys: Keys;
  /** What the mouse buttons mean on a row: the keys card says it. */
  mouse: MouseScheme;
  onButton: (button: PanelButton) => void;
  fmtPrice: (price: number) => string;
  /** The day's result on the desk in this mode, every fee off; null — not read. */
  day: number | null;
  /** The day's closed trades, newest first: when, and what each came to. */
  trades: readonly Readonly<{ time: number; result: number }>[];
  /** The working size as an order now: its worth and its coins; null while it cannot be counted. */
  order: Readonly<{ usd: number; size: string }> | null;
  /** What a new position goes with and what backs it; null — spot, or a market the venue has not named yet. */
  terms: DeskTerms | null;
  /** The panel's width, and a new one as its left edge is dragged. */
  width: number;
  onWidth: (px: number) => void;
}>;

/**
 * The trade panel at the order book's right edge, as a scalper's terminal keeps it: the mode, the position's box
 * (side and size, entry, the result in dollars and percent, and what closing it leaves), the working size, BUY and SELL
 * at the market and at the best price, the cancels, Reverse and CLOSE. It sends nothing itself: every press is the
 * book's (`onButton`), the same rules, the same question first, the same risk limits.
 */
export function TradePanel(p: TradePanelProps) {
  const t = useT('prodom');
  const f = useFormat();
  const [help, setHelp] = useState(false);
  const grip = useRef<{ x: number; w: number } | null>(null);
  const [wide, setWide] = useState<number | null>(null);
  const usd = (n: number) => f.usd(n, { signDisplay: 'exceptZero', maximumFractionDigits: 2, minimumFractionDigits: 2 });
  const tone = (n: number) => (n > 0 ? d.long : n < 0 ? d.short : '');
  const box = p.box;
  return (
    <>
    <aside className={d.panel} style={{ width: wide ?? p.width }} aria-label={t('trade.label')} data-testid="prodom-panel">
      {/* The panel's left edge: dragged, it widens or narrows the panel; lit under the pointer so it is found. */}
      <div
        className={d.panelGrip}
        role="separator"
        aria-orientation="vertical"
        data-testid="prodom-panel-grip"
        onPointerDown={(e) => {
          grip.current = { x: e.clientX, w: p.width };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (grip.current) setWide(Math.min(PANEL_WIDTH_MAX, Math.max(PANEL_WIDTH_MIN, Math.round(grip.current.w + grip.current.x - e.clientX))));
        }}
        onPointerUp={(e) => {
          if (!grip.current) return;
          const next = Math.min(PANEL_WIDTH_MAX, Math.max(PANEL_WIDTH_MIN, Math.round(grip.current.w + grip.current.x - e.clientX)));
          grip.current = null;
          e.currentTarget.releasePointerCapture(e.pointerId);
          setWide(null);
          if (next !== p.width) p.onWidth(next);
        }}
      />
      <div className={d.modeSwitch} role="group" aria-label={t('mode.label')}>
        <button type="button" className={!p.demo ? d.modeLive : ''} aria-pressed={!p.demo} onClick={() => p.onMode(false)} title={t('mode.liveAbout')} data-testid="prodom-panel-live">
          {t('mode.live')}
        </button>
        <button type="button" className={p.demo ? d.modeDemoOn : ''} aria-pressed={p.demo} onClick={() => p.onMode(true)} title={t('mode.demoAbout')} data-testid="prodom-panel-demo">
          {t('mode.demo')}
        </button>
      </div>

      <dl className={d.box} data-testid="prodom-box" data-side={box?.side ?? (p.held ? 'held' : 'flat')}>
        <div className={d.boxHead}>
          <dt className="sr-only">{t('trade.position')}</dt>
          <dd className={box ? (box.side === 'long' ? d.long : d.short) : ''}>
            {box ? `${t(box.side === 'long' ? 'trade.long' : 'trade.short')} ${f.number(box.size, { maximumFractionDigits: 8 })} ${p.base}` : p.held ? t('trade.held') : t('trade.flat')}
          </dd>
        </div>
        <div className={d.boxProfit}>
          <dt>{t('trade.profit')}</dt>
          <dd className={box ? tone(box.pnl) : ''} data-testid="prodom-box-pnl">
            {box ? `${usd(box.pnl)} · ${f.number(box.pct, { maximumFractionDigits: 2, minimumFractionDigits: 2, signDisplay: 'exceptZero' })}%` : '—'}
          </dd>
        </div>
        <div>
          <dt>{t('trade.posPrice')}</dt>
          <dd>{box ? p.fmtPrice(box.entry) : '—'}</dd>
        </div>
        <div>
          <dt>{t('trade.posSize')}</dt>
          <dd>{box ? f.usd(box.size * box.entry, { maximumFractionDigits: 0 }) : '—'}</dd>
        </div>
        <div title={t('trade.netAbout')}>
          <dt>{t('trade.net')}</dt>
          <dd className={box ? tone(box.net) : ''} data-testid="prodom-box-net">
            {box ? usd(box.net) : '—'}
          </dd>
        </div>
        <div>
          <dt>{t('trade.day')}</dt>
          <dd className={p.day !== null ? tone(p.day) : ''} data-testid="prodom-box-day">
            {p.day !== null ? usd(p.day) : '—'}
          </dd>
        </div>
      </dl>

      <div className={d.panelSizes}>{p.sizes}</div>

      <OrderTerms order={p.order} terms={p.terms} base={p.base} />

      <div className={d.pair}>
        <button type="button" className={d.buy} onClick={() => p.onButton('buyMarket')} title={t('trade.marketAbout')} data-testid="prodom-buy-market">
          <b>{t('trade.buy')}</b>
          <small>{t('trade.mkt')}</small>
        </button>
        <button type="button" className={d.sell} onClick={() => p.onButton('sellMarket')} title={t('trade.marketAbout')} data-testid="prodom-sell-market">
          <b>{t('trade.sell')}</b>
          <small>{t('trade.mkt')}</small>
        </button>
      </div>
      <div className={d.pair}>
        <button type="button" className={d.buyLine} onClick={() => p.onButton('buyLimit')} title={t('trade.buyLimitAbout')} data-testid="prodom-buy-limit">
          <b>{t('trade.buy')}</b>
          <small>{p.bid ?? t('trade.lmt')}</small>
        </button>
        <button type="button" className={d.sellLine} onClick={() => p.onButton('sellLimit')} title={t('trade.sellLimitAbout')} data-testid="prodom-sell-limit">
          <b>{t('trade.sell')}</b>
          <small>{p.ask ?? t('trade.lmt')}</small>
        </button>
      </div>

      <div className={d.cancels} role="group" aria-label={t('trade.cancel')}>
        <span>{t('trade.cancel')}</span>
        <button type="button" disabled={p.bids === 0} onClick={() => p.onButton('cancelBuy')} title={t('trade.cancelBidsAbout')} data-testid="prodom-cancel-bids">
          {t('trade.bids')}
          {p.bids > 0 ? <em>{p.bids}</em> : null}
        </button>
        <button type="button" disabled={p.asks === 0} onClick={() => p.onButton('cancelSell')} title={t('trade.cancelAsksAbout')} data-testid="prodom-cancel-asks">
          {t('trade.asks')}
          {p.asks > 0 ? <em>{p.asks}</em> : null}
        </button>
        <button type="button" disabled={p.bids + p.asks === 0} onClick={() => p.onButton('cancelAll')} title={t('cancelAll')} data-testid="prodom-cancel-all-panel">
          {t('trade.all')}
        </button>
      </div>

      <div className={d.pair}>
        <button type="button" className={d.reverse} disabled={!p.held || p.spot} onClick={() => p.onButton('reverse')} title={p.spot ? t('refused.SPOT_REVERSE') : t('trade.reverseAbout')} data-testid="prodom-panel-reverse">
          {t('reverse')}
        </button>
        <button type="button" className={d.closeBtn} disabled={!p.held} onClick={() => p.onButton('close')} title={t('trade.closeAbout')} data-testid="prodom-panel-close">
          {t('trade.close')}
        </button>
      </div>

      <section className={d.trades} aria-label={t('trade.trades')} data-testid="prodom-trades">
        <h3>{t('trade.trades')}</h3>
        {p.trades.length === 0 ? (
          <p>{t('trade.noTrades')}</p>
        ) : (
          <ul>
            {p.trades.map((trade, i) => (
              <li key={`${trade.time}:${i}`}>
                <time>{f.date(trade.time, { timeStyle: 'short', timeZone: undefined })}</time>
                <b className={tone(trade.result)}>{usd(trade.result)}</b>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className={d.panelFoot}>
        {p.tools}
        <button type="button" className={`${d.infoBtn} ${help ? d.on : ''}`} onClick={() => setHelp((v) => !v)} aria-expanded={help} aria-label={t('trade.keys')} title={t('trade.keys')} data-testid="prodom-keys-info">
          i
        </button>
      </div>
    </aside>
    {help ? <KeysCard keys={p.keys} mouse={p.mouse} onClose={() => setHelp(false)} /> : null}
    </>
  );
}

/**
 * What the working size means as an order — a person must see the sum they open and where the leverage is chosen:
 * its worth and coins, the margin it ties up at the leverage — the leverage a button that opens its choice — and the
 * dollars free to back it; short of them, said in red before any press. Spot ties up the whole worth: no leverage.
 */
function OrderTerms({ order, terms, base }: { order: TradePanelProps['order']; terms: DeskTerms | null; base: string }) {
  const t = useT('prodom');
  const f = useFormat();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  const money = (n: number) => f.usd(n, { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  const leverage = terms ? (terms.heldAt ?? terms.leverage) : 1;
  const margin = order ? orderMargin(order.usd, leverage) : null;
  const lack = terms ? marginLack(margin, terms.free) : null;
  const steps = terms ? [1, 2, 3, 5, 10, 20, 25, 40, 50].filter((x) => x < terms.max).concat(terms.max) : [];
  return (
    <div className={d.terms} ref={ref} data-testid="prodom-terms">
      <dl>
        <div>
          <dt>
            {t('trade.order')}
            {order ? <small>{`${order.size} ${base}`}</small> : null}
          </dt>
          <dd data-testid="prodom-terms-order">{order ? money(order.usd) : '—'}</dd>
        </div>
        {terms ? (
          <div>
            <dt>{t('trade.margin')}</dt>
            <dd data-testid="prodom-terms-margin">
              {margin !== null ? money(margin) : '—'}
              <button type="button" className={`${d.lev} ${open ? d.on : ''}`} onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={t('trade.leverage')} title={t('trade.leverage')} data-testid="prodom-leverage">
                {leverage}×
              </button>
            </dd>
          </div>
        ) : null}
        {terms ? (
          <div>
            <dt>{t('trade.free')}</dt>
            <dd data-testid="prodom-terms-free">{terms.free !== null ? money(terms.free) : '—'}</dd>
          </div>
        ) : null}
      </dl>
      {lack ? (
        <p className={d.termsLack} role="status" data-testid="prodom-terms-lack">
          {t('trade.lack', { usd: money(lack) })}
        </p>
      ) : null}
      {open && terms ? (
        <div className={d.levCard} role="group" aria-label={t('trade.leverage')} data-testid="prodom-leverage-card">
          <div className={d.levHead}>
            <span>{t('trade.leverage')}</span>
            <b>{terms.leverage}×</b>
          </div>
          <input type="range" min={1} max={terms.max} step={1} value={terms.leverage} onChange={(e) => terms.set(Number(e.target.value))} aria-label={t('trade.leverage')} data-testid="prodom-leverage-range" />
          <div className={d.levSteps}>
            {steps.map((x) => (
              <button key={x} type="button" className={terms.leverage === x ? d.on : ''} aria-pressed={terms.leverage === x} onClick={() => terms.set(x)} data-testid={`prodom-leverage-${x}`}>
                {x}×
              </button>
            ))}
          </div>
          <p>{t('trade.leverageAbout')}</p>
          {terms.leverage > terms.consentAbove && !terms.consent ? (
            <p className={d.levWarn}>
              {t('trade.leverageHigh')}{' '}
              <button type="button" onClick={terms.agree} data-testid="prodom-leverage-agree">
                {t('trade.leverageAgree')}
              </button>
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** The keys and the mouse, short: what each does here. Keys are set in the gear. */
function KeysCard({ keys, mouse: scheme, onClose }: { keys: Keys; mouse: MouseScheme; onClose: () => void }) {
  const t = useT('prodom');
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const away = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as HTMLElement).closest?.('[data-testid="prodom-keys-info"]')) onClose();
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', esc);
    };
  }, [onClose]);
  /* «Left buys, right sells» says both buttons in one line; the other scheme names each. */
  const mouse = (scheme === 'sides' ? ['shift', 'middle', 'drag', 'wheel'] : ['click', 'shift', 'middle', 'right', 'drag', 'wheel']) satisfies readonly ('click' | 'shift' | 'middle' | 'right' | 'drag' | 'wheel')[];
  const sizes = KEY_ACTIONS.filter((a) => a.startsWith('size')).map((a) => keyName(keys[a])).filter((k) => k && k !== '—');
  return (
    <div ref={ref} className={d.keysCard} role="dialog" aria-label={t('trade.keys')} data-testid="prodom-keys-card">
      <table>
        <tbody>
          {scheme === 'sides' ? (
            <tr>
              <th colSpan={2}>{t('panel.mouseSides')}</th>
            </tr>
          ) : null}
          {mouse.map((m) => (
            <tr key={m}>
              <th>{t(`trade.mouse.${m}`)}</th>
              <td>{t(`trade.mouseDo.${m}`)}</td>
            </tr>
          ))}
          {/* The keys held with a press, as a scalper's terminal has them: V — a stop at the row, Alt — the whole position. */}
          <tr>
            <th>
              <kbd>V</kbd> + {t('trade.mouse.click')}
            </th>
            <td>{t('trade.mouseDo.middle')}</td>
          </tr>
          <tr>
            <th>
              <kbd>Alt</kbd> + {t('trade.mouse.click')}
            </th>
            <td>{t('trade.mouseDo.alt')}</td>
          </tr>
          {KEY_ACTIONS.filter((a) => !a.startsWith('size') && Boolean(keys[a])).map((a) => (
            <tr key={a}>
              <th>
                <kbd>{keyName(keys[a])}</kbd>
              </th>
              <td>{t(`keys.${a}`)}</td>
            </tr>
          ))}
          {sizes.length ? (
            <tr>
              <th>
                <kbd>{sizes.join(' ')}</kbd>
              </th>
              <td>{t('size.label')}</td>
            </tr>
          ) : null}
        </tbody>
      </table>
      <p>{t('trade.keysEdit')}</p>
    </div>
  );
}
