'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { MONEY_SHARES } from '../../../engine/ticket-money.ts';
import { typing } from '@/lib/trading/form';
import { AMOUNT_UNITS, MORE_KINDS, type AmountUnit, type MoreKind, type Ticket2Kind } from '@/lib/trading/form-switches';
import { guardWanted } from '@/lib/trading/guards';
import { agentReady } from '@/lib/trading/key';
import { useTrading } from '@/lib/trading/store';
import { Info } from '../../Info';
import { LeverPick } from '../../LeverPick';
import { useTradeT } from '../hooks';
import { fitOf, roomOf, type Fit } from '@/lib/trading/menu-room';
import s from './ticket2.module.css';

/**
 * The new ticket's parts, each drawing what it is handed: the head's chips, Long | Short, the order type with
 * «More», the amount with its unit and quick shares, a switch with its fields. The ticket counts; these draw.
 */

const Chev = () => (
  <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <path d="M2.5 4.5 6 8l3.5-3.5" />
  </svg>
);

const Shield = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3 5 6v6c0 4.2 3 7.4 7 9 4-1.6 7-4.8 7-9V6l-7-3Z" />
  </svg>
);

/**
 * The head: the market's name, its margin mode (a press switches it, where the market and the position allow), the
 * leverage (the picker every ticket uses) and the Guard as a chip — green while it stands for this market.
 */
export function Head({
  name,
  coin,
  margin,
  marginFixed,
  onMargin,
  leverage,
  steps,
  leverageFixed,
  onLeverage,
}: {
  name: string;
  coin: string;
  margin: 'isolated' | 'cross';
  marginFixed: boolean;
  onMargin: () => void;
  leverage: number;
  steps: readonly number[];
  leverageFixed: boolean;
  onLeverage: (leverage: number) => void;
}) {
  const t = useTradeT();
  const guards = useTrading((st) => st.guards);
  const agent = useTrading((st) => st.agent);
  const agents = useTrading((st) => st.profile?.agents);
  const working = useTrading((st) => st.working[`guard:${coin}`] === true);
  const on = guardWanted(guards, coin);
  const kept = agentReady(agent, agents ?? []);
  return (
    <div className={s.head}>
      <span className={s.headName}>{name}</span>
      {/* The three chips stay together: where the row is too narrow for them beside the name, all three go under it. */}
      <span className={s.headTools}>
        <button type="button" className={s.chip} disabled={marginFixed} aria-label={t('ticket2.marginMode', { mode: margin })} onClick={onMargin} data-testid="t2-margin">
          {margin === 'cross' ? t('ticket2.cross') : t('ticket2.isolated')}
        </button>
        {leverageFixed ? (
          <span className={s.chip} data-testid="t2-leverage">
            {leverage}×
          </span>
        ) : (
          <span className={s.lever} data-testid="t2-leverage">
            <LeverPick steps={steps} value={leverage} onChange={onLeverage} />
          </span>
        )}
        <button
          type="button"
          role="switch"
          aria-checked={on}
          className={`${s.chip} ${on ? s.guardOn : ''}`}
          disabled={working || !kept}
          aria-label={t('ticket2.guardSwitch', { coin, on: on ? 'yes' : 'no' })}
          onClick={() => void useTrading.getState().setGuard(coin, !on)}
          data-testid="t2-guard"
        >
          <Shield />
          {t('ticket2.guard')}
        </button>
      </span>
    </div>
  );
}

/** Long | Short: each lit in its own colour. */
export function Sides({ side, onSide }: { side: 'long' | 'short'; onSide: (side: 'long' | 'short') => void }) {
  const t = useTradeT();
  return (
    <div className={s.sides} role="radiogroup" aria-label={t('ticket2.side')}>
      {(['long', 'short'] as const).map((id) => (
        <button key={id} type="button" role="radio" aria-checked={side === id} className={`${s.sideItem} ${id === 'long' ? s.sideLong : s.sideShort}`} onClick={() => onSide(id)} data-testid={`t2-side-${id}`}>
          {id === 'long' ? t('ticket2.long') : t('ticket2.short')}
        </button>
      ))}
    </div>
  );
}

/**
 * Order type: Market | Limit | More ▾ — More opens its kinds with a line on each (`more` — the kinds this screen offers),
 * and names the one picked. Escape or a press elsewhere closes the list.
 */
export function Kinds({ kind, onKind, more }: { kind: Ticket2Kind; onKind: (kind: Ticket2Kind) => void; more: readonly MoreKind[] }) {
  const t = useTradeT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const shelf = useRef<HTMLDivElement>(null);
  const list = useId();
  // Where the list opens (`lib/trading/menu-room.ts`): below the row when it fits, above when only that fits — a short
  // screen, the ticket low in its window — else to the larger side and scrolled. Measured before the list is painted.
  const [fit, setFit] = useState<Fit>({ up: false, cap: null });
  useLayoutEffect(() => {
    const row = box.current;
    const own = shelf.current;
    if (!open || !row || !own) return setFit({ up: false, cap: null });
    setFit(fitOf(own.scrollHeight, row.getBoundingClientRect(), roomOf(row)));
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const page = box.current?.ownerDocument ?? document;
    const away = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
    /* Escape closes the list and is taken: the sheet or the window around the ticket stays open (`LeverPick`). */
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
      opener.current?.focus();
    };
    page.addEventListener('pointerdown', away, true);
    page.addEventListener('keydown', key);
    return () => {
      page.removeEventListener('pointerdown', away, true);
      page.removeEventListener('keydown', key);
    };
  }, [open]);
  const moreOn = (MORE_KINDS as readonly string[]).includes(kind);
  return (
    <div ref={box} className={s.kinds} role="group" aria-label={t('ticket2.orderType')}>
      {(['market', 'limit'] as const).map((id) => (
        <button key={id} type="button" aria-pressed={kind === id} className={s.kindItem} onClick={() => (setOpen(false), onKind(id))} data-testid={`t2-kind-${id}`}>
          {t(`ticket2.kind.${id}`)}
        </button>
      ))}
      {more.length > 0 && (
        <button ref={opener} type="button" aria-pressed={moreOn} aria-expanded={open} aria-controls={list} className={s.kindItem} onClick={() => setOpen((v) => !v)} data-testid="t2-kind-more">
          {moreOn ? t(`ticket2.kind.${kind as MoreKind}`) : t('ticket2.kind.more')}
          <Chev />
        </button>
      )}
      {open && (
        <div
          ref={shelf}
          id={list}
          className={`${s.more} ${fit.up ? s.moreUp : ''}`}
          style={fit.cap === null ? undefined : { maxHeight: fit.cap, overflowY: 'auto' }}
          role="radiogroup"
          aria-label={t('ticket2.kind.more')}
        >
          {more.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={kind === id}
              className={s.moreItem}
              onClick={() => {
                onKind(id);
                setOpen(false);
                opener.current?.focus();
              }}
              data-testid={`t2-more-${id}`}
            >
              {t(`ticket2.kind.${id}`)}
              <small>{t(`ticket2.moreAbout.${id}`)}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** What the line under the amount says: the other figure of the same order — the position for money typed, the money for a size. */
export type AmountSays = Readonly<{
  label: string;
  /** The figure, or null while nothing is typed. */
  main: string | null;
  /** A second figure beside it, quieter. */
  rest: string | null;
  /** Under Hyperliquid's least order: the figure in the warning colour. */
  low: boolean;
}>;

/** A phrase written to follow a bold word, said on its own: its first letter upper-case. */
const sentenceOf = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/**
 * The amount: the person's own money by default — the figure, its unit as a menu at the field's end (my money, the
 * position's size, the coin; the size and the coin for an order that only reduces — `units`) — and under it, in the same
 * frame, the other figure of the same order: the position it opens at the leverage, or the money a size takes.
 * «Available» above it; under it 25 · 50 · 75 · 100 % of it, each that share as the person's own money.
 */
export function AmountBlock({
  about = null,
  coin,
  unit,
  units = AMOUNT_UNITS,
  amount,
  share,
  available,
  sharesOff,
  says,
  onAmount,
  onUnit,
  onShare,
}: {
  /** What the amount is, behind an «i» beside its label; none — no «i». */
  about?: string | null;
  coin: string;
  unit: AmountUnit;
  units?: readonly AmountUnit[];
  amount: string;
  share: number | null;
  available: string | null;
  sharesOff: boolean;
  says: AmountSays;
  onAmount: (text: string) => void;
  onUnit: (unit: AmountUnit) => void;
  onShare: (pct: number) => void;
}) {
  const t = useTradeT();
  const id = useId();
  const saysId = useId();
  return (
    <>
      <p className={s.label}>
        <span className={s.labelWith}>
          <label htmlFor={id} data-testid="t2-amount-label">
            {t(`ticket2.amountLabel.${unit}`)}
          </label>
          {about && (
            <Info label={t('ticket2.moneyTip.label')}>
              <span data-testid="t2-money-about">{sentenceOf(about)}</span>
            </Info>
          )}
        </span>
        {available !== null && <span data-testid="t2-available">{t('ticket2.available', { usd: available })}</span>}
      </p>
      <div className={s.money}>
        <div className={s.amount}>
          <input id={id} inputMode="decimal" autoComplete="off" spellCheck={false} placeholder="0" value={amount} aria-describedby={saysId} onChange={(e) => onAmount(typing(e.target.value))} data-ticket-amount="" data-testid="t2-amount" />
          <UnitMenu coin={coin} unit={unit} units={units} onUnit={onUnit} />
        </div>
        <p id={saysId} className={`${s.says} ${says.low ? s.saysLow : ''}`} data-testid="t2-position">
          <span className={s.saysLabel}>{says.label}</span>
          <span className={s.saysFigure}>
            <b>{says.main ?? '—'}</b>
            {says.main !== null && says.rest !== null && <span> · {says.rest}</span>}
          </span>
        </p>
      </div>
      <div className={s.shares} role="group" aria-label={t('ticket2.shares')}>
        {MONEY_SHARES.map((pct) => (
          <button key={pct} type="button" className={s.share} aria-pressed={share === pct} disabled={sharesOff} onClick={() => onShare(pct)} data-testid={`t2-share-${pct}`}>
            {pct}%
          </button>
        ))}
      </div>
    </>
  );
}

/**
 * The amount's unit: a press opens the three — my money, the position's size, the coin (`units`) — each with a line on
 * what it is; the one picked is kept on this device. Escape or a press elsewhere closes the list.
 */
function UnitMenu({ coin, unit, units, onUnit }: { coin: string; unit: AmountUnit; units: readonly AmountUnit[]; onUnit: (unit: AmountUnit) => void }) {
  const t = useTradeT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const list = useId();
  useEffect(() => {
    if (!open) return;
    const page = box.current?.ownerDocument ?? document;
    const away = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
    /* Escape closes the list and is taken: the sheet or the window around the ticket stays open (`LeverPick`). */
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
      opener.current?.focus();
    };
    page.addEventListener('pointerdown', away, true);
    page.addEventListener('keydown', key);
    return () => {
      page.removeEventListener('pointerdown', away, true);
      page.removeEventListener('keydown', key);
    };
  }, [open]);
  const sign = (id: AmountUnit) => (id === 'coin' ? coin : '$');
  return (
    <div ref={box} className={s.unitBox}>
      <button
        ref={opener}
        type="button"
        className={s.unit}
        aria-expanded={open}
        aria-controls={list}
        aria-label={t('ticket2.unit', { unit: t(`ticket2.unitWord.${unit}`, { coin }) })}
        onClick={() => setOpen((v) => !v)}
        data-testid="t2-unit"
      >
        {sign(unit)}
        <Chev />
      </button>
      {open && (
        <div id={list} className={s.units} role="radiogroup" aria-label={t('ticket2.unitList')}>
          {units.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={unit === id}
              className={s.unitItem}
              onClick={() => {
                onUnit(id);
                setOpen(false);
                opener.current?.focus();
              }}
              data-testid={`t2-unit-${id}`}
            >
              <span className={s.unitSign} aria-hidden="true">
                {sign(id)}
              </span>
              <span className={s.unitWords}>
                {t(`ticket2.unitPick.${id}`, { coin })}
                <small>{t(`ticket2.unitAbout.${id}`, { coin })}</small>
              </span>
              <Tick on={unit === id} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const Tick = ({ on }: { on: boolean }) => (
  <svg className={s.unitTick} width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ opacity: on ? 1 : 0 }}>
    <path d="m3.5 8.5 3 3 6-7" />
  </svg>
);

/**
 * «More options»: one quiet row that opens what the first sight leaves out — the order type, the switches, the rules —
 * and takes no room while closed. Closed, it says what of it is on (`summary`), or what is there (`hint`) while nothing
 * is; it opens by itself when `attention` turns on (an order type or an exit set from elsewhere, a rule that holds the
 * order), and the person closes it again as they like.
 */
export function Options({ summary, hint, attention, children }: { summary: string; hint: string; attention: boolean; children: ReactNode }) {
  const t = useTradeT();
  const [open, setOpen] = useState(attention);
  const body = useId();
  useEffect(() => {
    if (attention) setOpen(true);
  }, [attention]);
  return (
    <div className={s.options}>
      <button type="button" className={s.optionsRow} aria-expanded={open} aria-controls={body} onClick={() => setOpen((v) => !v)} data-testid="t2-options">
        <span className={s.optionsLabel}>{t('ticket2.options')}</span>
        <span className={summary ? s.optionsOn : s.optionsHint} data-testid="t2-options-say">
          {summary || hint}
        </span>
        <Chev />
      </button>
      {/* Closed, its parts stay mounted and out of sight: «Plan first» and «My rules» keep answering for the button. */}
      <div id={body} className={s.optionsBody} hidden={!open} data-testid="t2-options-body">
        {children}
      </div>
    </div>
  );
}

/**
 * One switch: its words, its «?» and, when on, its fields under it — gone again when it is turned off. `fixed` — it
 * cannot be turned on here (reduce-only), said by its own line.
 */
export function SwitchRow({ id, label, about, on, onChange, disabled = false, children }: { id: string; label: string; about: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean; children?: ReactNode }) {
  return (
    <>
      <div className={s.row}>
        <button type="button" role="switch" aria-checked={on} className={s.toggle} disabled={disabled} onClick={() => onChange(!on)} data-testid={`t2-switch-${id}`}>
          <span className={s.knob} aria-hidden="true" />
          {label}
        </button>
        <Info label={label} align="end">
          {about}
        </Info>
      </div>
      {on && children && (
        <div className={s.body} data-testid={`t2-body-${id}`}>
          {children}
        </div>
      )}
    </>
  );
}

/** A small figure typed inside a switch's fields, its unit at its end. */
export function Mini({ label, value, onChange, unit, className = '', testId }: { label: string; value: string; onChange: (text: string) => void; unit?: string; className?: string; testId?: string }) {
  return (
    <label className={`${s.input} ${className}`}>
      <input aria-label={label} inputMode="decimal" autoComplete="off" spellCheck={false} value={value} onChange={(e) => onChange(typing(e.target.value))} data-testid={testId} />
      {unit && <span>{unit}</span>}
    </label>
  );
}

/**
 * The percent beside an exit's price. While the field is in use what is typed stays as typed — «0.5» goes through «0» and
 * «0.» — and the price follows each figure that says one; a figure that says none (empty, 0) leaves the price as it was.
 * Away from the field it shows the price's own percent from the entry.
 */
export function PercentMini({ label, derived, onPercent, className = '', testId }: { label: string; derived: string; onPercent: (text: string) => void; className?: string; testId?: string }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <label className={`${s.input} ${className}`}>
      <input
        aria-label={label}
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        value={text ?? derived}
        onFocus={() => setText(derived)}
        onBlur={() => setText(null)}
        onChange={(e) => {
          const next = typing(e.target.value);
          setText(next);
          onPercent(next);
        }}
        data-testid={testId}
      />
      <span>%</span>
    </label>
  );
}
