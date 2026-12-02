'use client';

import { useEffect, useId, useMemo, useRef, type ReactNode } from 'react';
import { LOCALE_INFO } from '@/i18n/config';
import { useLocale, useT } from '@/i18n/client';
import { figure } from '@/lib/bar/display';
import { gridMoveWords, speakGrid, type GridT } from '@/lib/practice/grid-words';
import { useTicket } from '@/lib/ticket';
import { defaultFloor, GRID_LINES_MAX, GRID_LINES_MIN, GRID_LOSS_MIN_USD, gridInventory, gridLossLimit, gridPaysFees, type GridPlan, type GridPreview, type GridSide, type GridSlot, type GridSpacing } from '@/lib/trading/algo/grid';
import { GRID_RANGE, type FollowState } from '@/engine/grid-range';
import { leverageCeiling, leverageSteps, MIN_ORDER_USD, wirePrice } from '@/engine/market';
import { SIMPLE } from '@/engine/simple';
import { useDraftPicture } from '../chart/draft';
import type { DraftPicture } from '../chart/draft-lines';
import { Info } from '../Info';
import { LeverPick } from '../LeverPick';
import { typedNumber, useGridForm } from './form';
import { gridOf, gridPicture } from './picture';
import s from './grid.module.css';

/**
 * The grid's panel, Practice's and the live ticket's alike. In sight only what is set and what it comes to: the
 * range (with ±1/2/5 % around the price), the lines, the dollars an order (with the simple ticket's quick amounts — no
 * cap of RXN's; the venue's $10 is said only as the field's error under it), the leverage (the ticket's own picker: any
 * whole number up to the market's maximum) — three tiles of one figure each: what goes into the orders, what
 * one closed pair makes after its fees, the most it can lose if the price leaves the range — and the start. One short
 * line more only where the position is liquidated before the grid's stop: at what price. Everything else — the margin,
 * the fees, the liquidation's orders, that the stops run while RXN is open, how a range follows the price — behind
 * «Details»; how it works, behind the «i». While the panel stands the chart draws the grid it would lay out: every line,
 * buys under the price and sells over it, the two ends to drag, where it stops and where its position is liquidated as
 * the price runs through the range, after how many orders. Once it runs, its result said whole — closed pairs, the open
 * position at the mark, funding, every fee — and «Stop grid». What it starts on and how is the caller's (`onStart`): the
 * panel itself trades nothing. A grid that leads its range says its last move — or what it waits for — in one
 * sentence under its head, keeps its moves behind «Details», and the chart marks its far end «Range moves», its stop
 * «Grid stops».
 */

/** How a grid leads its range: the pause and the day's cap it moves by — what the panel says of it. */
export type GridFollowRules = Readonly<{ pauseMs: number; perDay: number }>;

/** A running grid's range as it leads it: the engine's state (its moves among them) and what it waits for now. */
export type GridFollowView = Readonly<{ state: FollowState; wait: Readonly<{ why: 'PAUSE' | 'DAY'; until: number }> | null; rules: GridFollowRules }>;

export type GridTotalsView = Readonly<{ realised: number; unrealised: number; funding: number; fees: number; net: number }>;

export type GridRunView = Readonly<{
  state: 'running' | 'stopping' | 'stopped' | 'paused';
  end: string | null;
  plan: GridPlan;
  slots: readonly GridSlot[];
  leverage: number;
  maxLoss: number;
  floor: number;
  pairs: number;
  outside: number;
  totals: GridTotalsView;
  mark: number | null;
  resting: number;
  waiting: number;
  /** The live grid's own line: a pause, a wait, the budget. */
  words?: string | null;
  /** It leads its range; none — it stops a step past either end. */
  follow?: GridFollowView | null;
}>;

/**
 * What «Start grid» hands the caller: the plan and its stops — and the spacing and dollars an order a new range keeps,
 * and the market's maximum leverage a new range's worst is counted with.
 */
export type GridStart = Readonly<{ plan: GridPlan; leverage: number; maxLoss: number; floor: number; spacing: GridSpacing; perOrderUsd: number; maxLeverage: number; follow: boolean }>;

/** What clears the way to a grid, in the start's place: «Close BTC position», «Cancel BTC orders». */
export type GridFix = Readonly<{ label: string; onFix: () => void }>;

type Props = Readonly<{
  practice: boolean;
  coin: string;
  name: string;
  szDecimals: number;
  maxLeverage: number;
  /** The price the grid is laid out from: the middle of the book, else the mark. */
  price: number | null;
  side: GridSide;
  /** One fill's fees, as fractions: all of it, Hyperliquid's maker rate, RXN's algorithm rate. */
  rates: Readonly<{ maker: number; venue: number; rxn: number }>;
  /** What is free to back new orders now. */
  free: number | null;
  run: GridRunView | null;
  /** Why no grid can start here now, by the caller: the problem's key. */
  blocked: string | null;
  /** Values of that problem's words. */
  blockedValues?: Readonly<Record<string, string>>;
  /** The one step that clears `blocked`, as a button in the start's place. */
  fix?: GridFix | null;
  /**
   * What the last press heard, in its own one sentence — the person's own rules: said where a problem is, but
   * holding nothing, so a press after a plan is made asks them again.
   */
  said?: string | null;
  px: (value: number | null) => string;
  onStart: (start: GridStart) => void;
  onStop: () => void;
  onDismiss: () => void;
  /** Under the button: the caller's own line. */
  extra?: ReactNode;
  /** Behind «Details», last: the caller's own line (the live grid's request budget). */
  details?: ReactNode;
  /** In the start's place before an account is here (the live ticket's own button): the panel counts, nothing is asked. */
  action?: ReactNode;
  /** The grid it would start leads its range: practice's always; the live one's only where its switch is on. */
  follow?: GridFollowRules | null;
  /** A grid paused on the bots page: «Resume» lays its orders again. Practice only: a live grid pauses only when its key is gone. */
  onResume?: () => void;
}>;

/** Whether the grid this panel starts leads its range: practice's always (the engine's rules), the live one's as the caller says. */
const followOf = (props: Props): GridFollowRules | null => (props.follow !== undefined ? props.follow : props.practice ? { pauseMs: GRID_RANGE.pauseMs, perDay: GRID_RANGE.perDay } : null);

/** The rules' figures as the words take them: whole minutes (one at least), moves a day. */
const followValues = (rules: GridFollowRules) => ({ pause: String(Math.max(1, Math.round(rules.pauseMs / 60_000))), perDay: String(rules.perDay) });

/** Dollars as the ticket writes them; a loss with its minus, a gain with its plus when `signed`. */
export function money(value: number, signed = false): string {
  const cents = Math.round(value * 100);
  const sign = cents < 0 ? '−' : signed && cents > 0 ? '+' : '';
  /* The sign held to its figure (a word joiner): a line never breaks between «−» and «$38.00». */
  return figure(`${sign}${sign ? '⁠' : ''}$${Math.abs(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
}

/** A share as a percent: «0.26%», three places under a tenth of a percent. */
const percent = (share: number) => `${(share * 100).toFixed(share < 0.001 ? 3 : 2)}%`;
/** Coins without a float tail. */
const coins = (value: number, szDecimals: number) => figure(String(Number(Math.abs(value).toFixed(szDecimals))));
/** «$0.04» or «$0.04 … $0.06»: one figure when the two ends say the same. */
const span = (least: string, most: string) => (least === most ? least : `${least} … ${most}`);

/** The quick ranges: so many percent either way of the price now. */
const WIDTHS = [1, 2, 5] as const;

/** The quick amounts an order: the simple ticket's own ($25, $50, $100, $500) — a start, never a cap. */
const PER_ORDER_QUICK = SIMPLE.amounts;

function Field({ label, value, onChange, unit, placeholder, testId }: { label: string; value: string; onChange: (v: string) => void; unit?: ReactNode; placeholder?: string; testId?: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={s.field} onClick={(e) => e.target === e.currentTarget && input.current?.focus()}>
      <label htmlFor={id}>{label}</label>
      <input ref={input} id={id} inputMode="decimal" autoComplete="off" spellCheck={false} placeholder={placeholder} value={value} data-testid={testId} onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, '').replace(',', '.'))} />
      {unit && <span className={s.unit}>{unit}</span>}
    </div>
  );
}

function Seg<T extends string | number>({ label, items, value, onChange }: { label: string; items: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className={s.seg} role="group" aria-label={label}>
      {items.map(([id, name]) => (
        <button key={String(id)} type="button" aria-pressed={value === id} className={s.segItem} onClick={() => onChange(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}

function Rows({ rows, testId }: { rows: readonly (readonly [string, ReactNode, string?])[]; testId?: string }) {
  return (
    <dl className={s.rows} data-testid={testId}>
      {rows.map(([k, v, tone]) => (
        <div key={k} className={tone === 'bad' ? s.bad : tone === 'good' ? s.good : tone === 'total' ? s.total : undefined}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Three figures in a row, each its name over it — and, where one is given, one quiet word under it (a running grid's). */
function Figures({ items, testId }: { items: readonly Readonly<{ label: string; value: ReactNode; sub?: ReactNode; tone?: 'good' | 'bad' | 'total' }>[]; testId?: string }) {
  return (
    <dl className={s.figures} data-testid={testId}>
      {items.map((it) => (
        <div key={it.label} className={it.tone === 'bad' ? s.bad : it.tone === 'good' ? s.good : it.tone === 'total' ? s.total : undefined}>
          <dt>{it.label}</dt>
          <dd>
            <b>{it.value}</b>
            {it.sub !== undefined && <span>{it.sub}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The grid on the chart while the panel stands: before the start every line it would rest on (the ends to drag), where
 * it stops and where its position is liquidated on the way through the range (`picture.ts`, the chart lays it out again from the form
 * when the panel is away); while it runs, where it stops — its orders are the account's own lines then.
 */
function usePicture(props: Props, plan: GridPlan | null, preview: GridPreview | null, words: Readonly<{ stop: string; liquidation: string; liquidationAfter: readonly string[]; move: string | null }>) {
  const { coin, practice, price, run, side, szDecimals, maxLeverage, rates } = props;
  const picture = useMemo((): DraftPicture | null => {
    if (run) {
      if (run.state === 'stopped') return null;
      /* A grid that leads its range: its far end moves the range, only its stop's side stops. */
      const far = run.follow ? (run.plan.side === 'long' ? 'above' : 'below') : null;
      const marks = [
        { id: 'stop-below', price: run.plan.stopBelow, kind: 'stop' as const, label: far === 'below' && words.move ? words.move : words.stop },
        { id: 'stop-above', price: run.plan.stopAbove, kind: 'stop' as const, label: far === 'above' && words.move ? words.move : words.stop },
      ];
      return { coin, practice, kind: 'grid', ends: [], orders: [], marks };
    }
    if (!plan) return null;
    return gridPicture(plan, preview, { coin, practice, recipe: { kind: 'grid', side, price, szDecimals, maxLeverage, makerRate: rates.maker, stop: words.stop, liquidation: words.liquidation, liquidationAfter: words.liquidationAfter, move: words.move } });
  }, [coin, practice, price, run, plan, preview, side, szDecimals, maxLeverage, rates.maker, words.stop, words.liquidation, words.liquidationAfter, words.move]);
  useDraftPicture(`grid:${practice ? 'practice' : 'live'}`, picture);
}

export function GridPanel(props0: Props) {
  /* A grid the bots page handed over: its side and its moving range are the ones the person saw there, not the
     ticket's switch or the build's default — the ticket's switch is turned to that side, and from then on it is the switch's. */
  const handed = useGridForm((st) => (st.handed && st.handed.coin === props0.coin ? st.handed : null));
  const handedSide = handed?.side ?? null;
  useEffect(() => {
    if (handedSide === null) return;
    if (useTicket.getState().side !== handedSide) useTicket.getState().setSide(handedSide);
    else useGridForm.getState().sided();
  }, [handedSide, props0.side]);
  const props: Props = { ...props0, side: handedSide ?? props0.side, follow: handed && !handed.follow ? null : props0.follow };
  const { practice, coin, name, szDecimals, price, side, rates, free, run, px } = props;
  const t = useT('grid');
  const locale = useLocale();
  const form = useGridForm((st) => st.form);
  const set = useGridForm.getState().set;
  useEffect(() => useGridForm.getState().on(coin), [coin]);
  /* The grid's own lines — a move said in practice — in the page's language and clock (`lib/practice/grid-words.ts`). */
  useEffect(() => speakGrid(t, LOCALE_INFO[locale].intl), [t, locale]);
  const follow = followOf(props);

  /* The range around the price when none is typed: 2 % either way, shown in the fields as their placeholders. */
  const { around, leverage, plan, problem: planProblem, preview } = gridOf(form, { side, price, szDecimals, maxLeverage: props.maxLeverage, makerRate: rates.maker });
  /* The liquidation's line names the orders filled there: its words for every count a grid can have, once a language. */
  const liquidationAfter = useMemo(() => Array.from({ length: GRID_LINES_MAX - 1 }, (_, i) => t('chartLiquidation', { n: i + 1 })), [t]);
  usePicture(props, run ? null : plan, run ? null : preview, { stop: t('chartStop'), liquidation: liquidationAfter[0]!, liquidationAfter, move: (run ? run.follow : follow) ? t('chartMove') : null });

  if (run) return <Running {...props} run={run} />;

  /* The loss it stops at (`gridLossLimit`): as typed to the cent — else the grid's own — a dollar at least; one
     typed under a dollar is refused before the button, never raised behind the person's back. */
  const typedLoss = typedNumber(form.maxLoss);
  const lossLimit = gridLossLimit(typedLoss ?? preview?.maxLoss ?? null);
  const maxLoss = lossLimit ?? typedLoss ?? 0;
  const floor = typedNumber(form.floor) ?? defaultFloor(free ?? 0);
  /* Free margin under the floor already: the grid would stop the moment it began — refused before the button. */
  const underFloor = free !== null && Number.isFinite(free) && free < floor;
  const problem = props.blocked ?? planProblem ?? (preview && !gridPaysFees(preview) ? 'FEES' : null) ?? (plan && preview && lossLimit === null ? 'LOSS_MIN' : null) ?? (plan && underFloor ? 'FLOOR' : null);
  const say = (key: string) => t(`problems.${key}` as 'problems.RANGE', { min: `$${MIN_ORDER_USD}`, free: money(free ?? 0), floor: money(floor), least: money(GRID_LOSS_MIN_USD), ...props.blockedValues });
  /* A range so many percent either way of the price now, on the tick. */
  const widen = (width: number) => price && set({ lower: wirePrice(price * (1 - width / 100), szDecimals), upper: wirePrice(price * (1 + width / 100), szDecimals) });
  const stopAt = plan ? (side === 'long' ? plan.stopBelow : plan.stopAbove) : null;

  const rows: (readonly [string, ReactNode, string?])[] = [];
  if (plan && preview) {
    rows.push(
      [t('orders'), t('ordersValue', { n: String(preview.orders), size: coins(plan.size, szDecimals), coin: name, amount: money(plan.size * plan.lines[0]!) })],
      [t('step'), span(percent(preview.stepShare.min), percent(preview.stepShare.max))],
      [t('pair'), t('pairValue', { net: span(money(preview.perPair.min, true), money(preview.perPair.max, true)), fees: money(preview.pairFees) }), preview.perPair.min > 0 ? undefined : 'bad'],
      [t('largest'), t('largestValue', { size: coins(preview.maxCoins, szDecimals), coin: name, value: money(preview.maxValue), margin: money(preview.margin) })],
      /* The worst way through the range: liquidated before its stop — the stop never fires, the margin of the
         orders filled by then is what goes; else the loss at the stop. */
      preview.worstFirst ? [t('atStop'), t('atLiquidationValue', { loss: money(-preview.worst), price: px(preview.liquidation), n: preview.liquidationOrders }), 'bad'] : [t('atStop'), t('atStopValue', { loss: money(-preview.worst), price: px(stopAt) }), 'bad'],
      /* Where the position is liquidated as the price runs through the range, and after how many orders — counted after each fill. */
      [t('liquidation'), preview.liquidation !== null ? t('liquidationValue', { price: px(preview.liquidation), n: preview.liquidationOrders }) : t('never'), preview.liquidatedFirst ? 'bad' : undefined],
    );
    /* A grid that leads its range: the far end moves it, the stop closes and moves it from what is left; it stops at its limits. */
    if (follow)
      rows.push(
        [t('follow'), t('followValue', followValues(follow))],
        [t('stopLine'), t('stopLineValue', { price: px(stopAt) })],
        [t('stopsAt'), t('limitsValue', { loss: money(-maxLoss), floor: money(floor) })],
      );
    else rows.push([t('stopsAt'), t('stopsValue', { below: px(plan.stopBelow), above: px(plan.stopAbove), loss: money(-maxLoss), floor: money(floor) })]);
    /* A loss limit the liquidation comes before: said, not left to look reachable. */
    if (preview.lossAtLiquidation !== null && maxLoss >= preview.lossAtLiquidation) rows.push([t('lossFirst'), t('lossFirstValue', { loss: money(-preview.lossAtLiquidation), limit: money(-maxLoss) }), 'bad']);
    rows.push([t('fees'), t('feesValue', { rate: percent(rates.maker), venue: percent(rates.venue), rxn: percent(rates.rxn) })]);
  }

  const start = () => {
    if (!plan || problem || lossLimit === null) return;
    props.onStart({ plan, leverage, maxLoss: lossLimit, floor: Math.max(0, floor), spacing: form.spacing, perOrderUsd: typedNumber(form.perOrder) ?? 0, maxLeverage: props.maxLeverage, follow: follow !== null });
  };
  /* The caller's one step clears what stops the start: it stands in the button's place, the reason said by its words. */
  const fix = problem !== null && problem === props.blocked ? (props.fix ?? null) : null;

  return (
    <div className={`${s.panel} ${practice ? s.practice : s.live}`} data-testid="grid-panel">
      <div className={s.lead}>
        <span className={`${s.sideChip} ${side === 'long' ? s.sideLong : s.sideShort}`}>{t('sideShort', { side })}</span>
        <Info label={t('about')} side="above" align="end" wide>
          {/* Which way this grid trades, first — then how a grid works. */}
          <b>{t('sideShort', { side })}</b> · {t('sideHint', { side })}
          <br />
          <br />
          {t('aboutText')}
          <br />
          <br />
          {practice ? t('practiceNote') : t('liveNote')}
          <br />
          <br />
          {t('honest')}
          {follow && (
            <>
              <br />
              <br />
              {t('followAbout', followValues(follow))}
            </>
          )}
        </Info>
      </div>
      <div className={s.pair}>
        <Field label={t('lower')} value={form.lower} onChange={(v) => set({ lower: v })} placeholder={around ? px(around.lower) : ''} testId="grid-lower" />
        <Field label={t('upper')} value={form.upper} onChange={(v) => set({ upper: v })} placeholder={around ? px(around.upper) : ''} testId="grid-upper" />
      </div>
      {/* The quick ranges and the lines on one row: the three figures stand in the first screen of a phone too. */}
      <div className={s.line}>
        {price && (
          <div className={s.quick} role="group" aria-label={t('aroundLabel')}>
            {WIDTHS.map((w) => (
              <button key={w} type="button" className={s.mini} onClick={() => widen(w)} data-testid={`grid-around-${w}`}>
                {t('aroundBy', { n: String(w) })}
              </button>
            ))}
          </div>
        )}
        <div className={`${s.stepper} ${s.end}`} role="group" aria-label={t('lines')}>
          <span>{t('lines')}</span>
          <button type="button" className={s.mini} aria-label={t('fewer')} disabled={form.lines <= GRID_LINES_MIN} onClick={() => set({ lines: Math.max(GRID_LINES_MIN, form.lines - 1) })}>
            −
          </button>
          <b data-testid="grid-lines">{form.lines}</b>
          <button type="button" className={s.mini} aria-label={t('more')} disabled={form.lines >= GRID_LINES_MAX} onClick={() => set({ lines: Math.min(GRID_LINES_MAX, form.lines + 1) })}>
            +
          </button>
        </div>
      </div>
      <Field label={t('perOrder')} value={form.perOrder} onChange={(v) => set({ perOrder: v })} unit="USDC" placeholder={String(MIN_ORDER_USD)} testId="grid-per-order" />
      {/* The amount is the person's: quick amounts as the simple ticket has them. The one floor there is — the venue's
          $10 — is said only when the amount is under it, as this field's error. */}
      <div className={s.line}>
        <div className={s.quick} role="group" aria-label={t('perOrderQuick')}>
          {PER_ORDER_QUICK.map((usd) => (
            <button key={usd} type="button" className={s.mini} aria-pressed={typedNumber(form.perOrder) === usd} onClick={() => set({ perOrder: String(usd) })} data-testid={`grid-per-order-${usd}`}>
              ${usd}
            </button>
          ))}
        </div>
      </div>
      {problem === 'BELOW_MINIMUM' && (
        <p className={s.fieldError} role="alert" data-testid="grid-per-order-error">
          {say('BELOW_MINIMUM')}
        </p>
      )}
      {/* The leverage as the ticket picks it: the steps, a slider and any whole number up to this market's maximum. */}
      <div className={s.line} data-testid="grid-leverage">
        <span className={s.label}>{t('leverage')}</span>
        <span className={s.label}>{t('isolated')}</span>
        <div className={s.end}>
          <LeverPick steps={leverageSteps(leverageCeiling(coin, props.maxLeverage))} value={leverage} onChange={(l) => set({ leverage: l })} />
        </div>
      </div>

      {plan && preview && (
        <Figures
          testId="grid-figures"
          items={[
            /* What its orders put to work at most: each line's order up to the max position (`gridSync` holds no more) —
               `gridPreview`'s figure, the one its margin is counted on (said behind «Details»). With no cap, every
               opening order together. */
            { label: t('inOrders'), value: money(preview.maxValue) },
            /* One figure: the least a closed pair makes after both fees — the span of the slots is behind «Details». */
            { label: t('perPair'), value: money(preview.perPair.min, true), tone: preview.perPair.min > 0 ? 'good' : 'bad' },
            /* The most it can lose: of every way the price can run through the range from here, the one that
               loses the most — at its stop, or, liquidated before it, the margin of the orders filled by then. */
            { label: t('worst'), value: money(-preview.worst), tone: 'bad' },
          ]}
        />
      )}
      {/* No ceiling on the leverage, said plainly instead — one short line, only where the position is liquidated
          before the grid's stop: at what price. Its orders and their margin are behind «Details». */}
      {plan && preview?.liquidatedFirst && (
        <p className={s.warn} role="note" data-testid="grid-liquidated-first">
          {t('liquidatedFirst', { liquidation: px(preview.liquidation) })}
        </p>
      )}
      <details className={s.details} open={form.stops} onToggle={(e) => set({ stops: (e.target as HTMLDetailsElement).open })} data-testid="grid-details">
        <summary>{t('details')}</summary>
        {rows.length > 0 && <Rows rows={rows} testId="grid-preview" />}
        {/* The worst holds while its stops can run: they are this page's. */}
        {plan && preview && (
          <p className={s.note} data-testid="grid-stops-open">
            {t('stopsOpen')}
          </p>
        )}
        {/* How the lines stand between the ends: equal in dollars or in percent — set once, kept here. */}
        <div className={s.line}>
          <span className={s.label}>{t('spacing')}</span>
          <Seg<GridSpacing>
            label={t('spacing')}
            items={[
              ['arithmetic', t('arithmetic')],
              ['geometric', t('geometric')],
            ]}
            value={form.spacing}
            onChange={(spacing) => set({ spacing })}
          />
        </div>
        <p className={s.sub}>{t('stops')}</p>
        <Field label={t('maxLoss')} value={form.maxLoss} onChange={(v) => set({ maxLoss: v })} unit="USDC" placeholder={preview ? String(preview.maxLoss) : ''} />
        <Field label={t('floor')} value={form.floor} onChange={(v) => set({ floor: v })} unit="USDC" placeholder={String(defaultFloor(free ?? 0))} />
        <Field label={t('cap')} value={form.cap} onChange={(v) => set({ cap: v })} unit={name} placeholder={t('capAll')} />
        {props.details && <p className={s.note}>{props.details}</p>}
      </details>

      {problem && problem !== 'NO_AMOUNT' && problem !== 'BELOW_MINIMUM' && !fix && (
        <p className={s.why} data-testid="grid-why">
          {say(problem)}
        </p>
      )}
      {!problem && props.said && (
        <p className={s.why} data-testid="grid-why">
          {props.said}
        </p>
      )}
      {props.action ??
        (fix ? (
          <button type="button" className={s.fix} onClick={fix.onFix} data-testid="grid-fix">
            {fix.label}
          </button>
        ) : (
          <button type="button" className={`${s.act} ${side === 'long' ? s.actLong : s.actShort}`} disabled={problem !== null} onClick={start} data-testid="grid-start">
            {problem === 'NO_AMOUNT' ? say('NO_AMOUNT') : t('start', { practice: practice ? 'yes' : 'no' })}
          </button>
        ))}
      {props.extra}
    </div>
  );
}

/** A grid that runs, or ran: what it is, its result in sight and the rest of it behind «Details», and «Stop grid» — or, over, what stays. */
/**
 * What a grid that leads its range says now, in one sentence: what it waits for — the price past its far end,
 * the pause after its stop, the day's cap — or what it is doing, clearing its orders, closing at its stop or at its loss
 * limit; and when it does none of that, its last move. Null — nothing to say yet.
 */
function followSentence(follow: GridFollowView, side: GridSide, px: (value: number | null) => string, t: GridT, time: (at: number) => string): string | null {
  const { state, wait } = follow;
  const far = side === 'long' ? 'up' : 'down';
  if (wait?.why === 'DAY') return t('waits', { why: 'DAY', way: far, time: time(wait.until) });
  if (wait?.why === 'PAUSE') return t('waits', { why: state.stopped !== null ? 'AFTER' : 'OUT', way: far, time: time(wait.until) });
  if ((state.lost ?? null) !== null) return t('waits', { why: 'LOSS', way: far, time: '' });
  if (state.stopped !== null) return t('waits', { why: 'STOP', way: far, time: '' });
  if (state.closing !== null) return t('waits', { why: 'CLEAR', way: far, time: '' });
  const last = state.moves[state.moves.length - 1];
  return last ? gridMoveWords(last, (v) => px(v), t, time) : null;
}

/** The journal of moves behind «Details»: the newest first, ten at most. */
const MOVES_SHOWN = 10;

function Running(props: Props & { run: GridRunView }) {
  const { run, name, szDecimals, px, practice } = props;
  const t = useT('grid');
  const locale = useLocale();
  const { plan, totals } = run;
  const held = gridInventory(plan, run.slots);
  const over = run.state === 'stopped';
  const follow = run.follow ?? null;
  const time = (at: number) => new Date(at).toLocaleTimeString(LOCALE_INFO[locale].intl, { hour: '2-digit', minute: '2-digit' });
  const rows: (readonly [string, ReactNode, string?])[] = [];
  if (run.outside !== 0) rows.push([t('outside', { by: run.end ?? 'other' }), money(run.outside, true)]);
  rows.push([t('funding'), money(totals.funding, true)], [t('feesPaid'), money(-totals.fees, true)]);
  if (follow)
    rows.push(
      [t('follow'), t('followValue', followValues(follow.rules))],
      [t('stopLine'), t('stopLineValue', { price: px(plan.side === 'long' ? plan.stopBelow : plan.stopAbove) })],
      [t('stopsAt'), t('limitsValue', { loss: money(-run.maxLoss), floor: money(run.floor) })],
    );
  else rows.push([t('stopsAt'), t('stopsValue', { below: px(plan.stopBelow), above: px(plan.stopAbove), loss: money(-run.maxLoss), floor: money(run.floor) })]);
  if (!over) rows.push([t('orders'), t('ordersNow', { resting: String(run.resting), waiting: String(run.waiting) })]);
  const sentence = follow && !over ? followSentence(follow, plan.side, px, t, time) : null;
  const moves = follow ? [...follow.state.moves].reverse().slice(0, MOVES_SHOWN) : [];
  return (
    <div className={`${s.panel} ${practice ? s.practice : s.live}`} data-testid="grid-run">
      <div className={s.lead}>
        <span className={s.head}>{t('head', { side: plan.side, lines: plan.lines.length, lower: px(plan.lines[0]!), upper: px(plan.lines.at(-1)!), leverage: String(run.leverage) })}</span>
        <span className={`${s.chip} ${over ? s.chipOver : s.chipOn}`} data-testid="grid-state">
          {run.state === 'running' ? t('running') : run.state === 'stopping' ? t('stopping') : run.state === 'paused' ? (practice ? t('pausedChip') : t('ended', { why: 'KEY' })) : t('stopped')}
        </span>
      </div>
      {/* Paused on the bots page: its orders are off, what it holds keeps its stops — not a key gone. */}
      {practice && run.state === 'paused' && (
        <p className={s.note} data-testid="grid-paused">
          {t('pausedHere')}
        </p>
      )}
      {over && run.end && <p className={run.end === 'HAND' ? s.note : s.why}>{t('ended', { why: run.end })}</p>}
      {run.words && <p className={s.note}>{run.words}</p>}
      {sentence && (
        <p className={`${s.note} ${s.followSaid}`} data-testid="grid-follow">
          {sentence}
        </p>
      )}
      <Figures
        testId="grid-result"
        items={[
          { label: t('net'), value: money(totals.net, true), sub: over ? t('atMark', { mark: px(run.mark) }) : t('netSub'), tone: 'total' },
          { label: t('pairs', { n: run.pairs }), value: money(totals.realised - run.outside, true), sub: t('beforeFees') },
          { label: t('inventory'), value: held !== 0 ? money(totals.unrealised, true) : money(0), sub: held !== 0 ? t('inventoryAt', { size: coins(held, szDecimals), coin: name, mark: px(run.mark) }) : t('never') },
        ]}
      />
      <details className={s.details}>
        <summary>{t('details')}</summary>
        <Rows rows={rows} testId="grid-run-details" />
        {follow && (
          <div className={s.moves} data-testid="grid-moves">
            <p className={s.sub}>{t('moves', { n: follow.state.count })}</p>
            {moves.length > 0 && (
              <ol>
                {moves.map((m) => (
                  <li key={m.at}>{t('moveRow', { time: time(m.at), way: m.way, stopped: m.stopped ? 'yes' : 'no', lower: px(m.to.lower), upper: px(m.to.upper) })}</li>
                ))}
              </ol>
            )}
          </div>
        )}
        <p className={s.note}>
          {t('netAbout')} {t('waitingAbout')}
        </p>
        {props.details && <p className={s.note}>{props.details}</p>}
      </details>
      {over && held !== 0 && <p className={s.note}>{t('positionStays', { size: coins(held, szDecimals), coin: name })}</p>}
      {over ? (
        <button type="button" className={s.ghost} onClick={props.onDismiss} data-testid="grid-dismiss">
          {t('dismiss')}
        </button>
      ) : (
        <>
          {practice && run.state === 'paused' && props.onResume && (
            <button type="button" className={s.ghost} onClick={props.onResume} data-testid="grid-resume">
              {t('resume')}
            </button>
          )}
          <button type="button" className={s.stop} disabled={run.state === 'stopping'} onClick={props.onStop} data-testid="grid-stop">
            {t('stop')}
          </button>
        </>
      )}
      {props.extra}
    </div>
  );
}
