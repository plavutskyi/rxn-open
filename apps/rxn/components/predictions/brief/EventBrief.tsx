'use client';

import { useId, useState, type ReactNode } from 'react';
import { useFormat, useHref, useT } from '@/i18n/client';
import type { Format } from '@/i18n/format';
import type { T } from '@/i18n/t';
import type { Risk } from '@/engine/outcome-brief';
import { cents } from '@/lib/predictions/chance';
import type { PredictionEvent } from '@/lib/predictions/hip4';
import { underlyingName } from '@/lib/predictions/names';
import { useEventBrief, type EventBriefData } from '@/lib/predictions/brief/use-brief';
import type { Meaning, Terms } from '@/lib/predictions/brief/terms';
import { useSideName } from '../sideName';
import s from './brief.module.css';

type Say = T<'predictBrief'>;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Time left in a few figures: «45m», «3h 20m», «2d 4h», «120d». */
function leftWords(ms: number, t: Say): string {
  const m = Math.max(1, Math.floor(ms / MINUTE));
  if (m < 60) return t('left.minutes', { m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('left.hours', { h, m: m % 60 });
  const d = Math.floor(h / 24);
  return d < 100 ? t('left.days', { d, h: h % 24 }) : t('left.daysOnly', { d });
}

/** A span of the past in one unit: «30m», «5h», «90d». */
function spanWords(ms: number, t: Say): string {
  if (ms < HOUR) return t('span.minutes', { m: Math.max(1, Math.round(ms / MINUTE)) });
  if (ms < DAY) return t('span.hours', { h: Math.round(ms / HOUR) });
  return t('span.days', { d: Math.round(ms / DAY) });
}

const UTC_MOMENT: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };

/** Money to the cent; a chance as a percent — a tenth near the edges; a move in points of chance, signed. */
const money = (f: Format, usd: number) => f.usd(usd, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const chancePct = (f: Format, p: number) => f.percent(p, { maximumFractionDigits: p < 0.1 || p > 0.9 ? 1 : 0 });
const pct = (f: Format, share: number, digits = 2) => f.percent(share, { maximumFractionDigits: digits });
/** A price level as a market names it: «$109,800», «$0.85» — never «$109,800.00». */
const levelWords = (f: Format, level: number) => f.usd(level, { minimumFractionDigits: 0, maximumFractionDigits: 6 });
/** A price a sale must reach, up to the tenth of a cent shown: never a hair under what it needs. */
const centsUp = (price: number) => cents(Math.ceil(price * 1000 - 1e-6) / 1000);
const points = (f: Format, move: number) => f.number(move * 100, { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' });

/** What a side means, in a sentence: a team winning, a coin above a level, a leg winning, or as the question asks. */
function meaningWords(meaning: Meaning, side: 0 | 1, t: Say, named: (label: string) => string, f: Format): string {
  switch (meaning.kind) {
    case 'names':
      return t('bet.wins', { name: side === 0 ? meaning.first : meaning.second });
    case 'above':
      return t(side === 0 ? 'bet.above' : 'bet.notAbove', { coin: meaning.coin, level: levelWords(f, meaning.level) });
    case 'touch':
      return t(side === 0 ? 'bet.touch' : 'bet.noTouch', { coin: meaning.coin, level: levelWords(f, meaning.level) });
    case 'leg':
      return t(side === 0 ? 'bet.leg' : 'bet.notLeg', { leg: named(meaning.leg) });
    default:
      return t(side === 0 ? 'bet.asked' : 'bet.notAsked');
  }
}

/** What counts toward the result, as the market says it. */
function countsWords(terms: Terms, t: Say, short = false): string | null {
  const c = terms.counts;
  if (!c) return null;
  if (c.kind === 'play') return c.key ? t(`bet.play.${c.key}`) : c.text;
  if (c.kind === 'average') return short ? t('bet.averageShort', { seconds: c.seconds }) : t('bet.average', { seconds: c.seconds, of: c.of });
  if (c.kind === 'touch') return t('bet.anyTouch', { of: c.of });
  return t('bet.settle', { coin: c.coin });
}

/** One risk, in a sentence with its figure. */
function riskWords(risk: Risk, t: Say, f: Format): string {
  switch (risk.kind) {
    case 'empty':
      return t('risk.empty');
    case 'no-bids':
      return t('risk.noBids');
    case 'depth':
      return t('risk.depth', { n: risk.shares });
    case 'thin':
      return t('risk.thin', { pct: pct(f, risk.lossShare, 1), usd: money(f, risk.loss) });
    case 'short-time':
      return t('risk.short', { left: leftWords(risk.left, t) });
    case 'edge':
      return risk.end === 'high' ? t('risk.edgeHigh', { price: cents(risk.price), gain: cents(1 - risk.price) }) : t('risk.edgeLow', { price: cents(risk.price), chance: chancePct(f, risk.price) });
    case 'external':
      return risk.source ? t('risk.external', { source: risk.source }) : t('risk.externalUnnamed');
    case 'all-or-nothing':
      return t('risk.all', { usd: money(f, risk.stake) });
  }
}

/** A card: its label, its one big figure with a note, at most two lines — the rest behind «Details». */
function Card({ label, figure, note, tone, lines, wrap = false, details, kind }: { label: ReactNode; figure: ReactNode; note?: ReactNode; tone?: 'quiet'; lines: readonly ReactNode[]; wrap?: boolean; details: ReactNode; kind: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const t = useT('predictBrief');
  return (
    <article className={s.card} data-brief-card={kind}>
      <p className={s.label}>{label}</p>
      <p className={`${s.figure} ${tone === 'quiet' ? s.figureQuiet : ''}`}>{figure}</p>
      {note ? <p className={s.note}>{note}</p> : null}
      <div className={s.lines}>
        {lines.filter(Boolean).slice(0, 2).map((line, i) => (
          <p key={i} className={wrap ? s.lineWrap : s.line}>
            {line}
          </p>
        ))}
      </div>
      <button type="button" className={s.more} aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        <span>{open ? t('hide') : t('details')}</span>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className={open ? s.chevOpen : s.chev}>
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>
      <div id={id} className={s.details} hidden={!open}>
        {details}
      </div>
    </article>
  );
}

function Rows({ rows }: { rows: readonly (readonly [ReactNode, ReactNode] | null)[] }) {
  return (
    <dl className={s.rows}>
      {rows.filter((r): r is readonly [ReactNode, ReactNode] => r !== null).map(([k, v], i) => (
        <div key={i} className={s.row}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A move in points of chance, green up and red down: the colours of a move, nothing else. */
function Move({ span, move, f }: { span: string; move: number; f: Format }) {
  return (
    <span className={s.move}>
      <span className={s.dim}>{span}</span> <b className={move > 0.0005 ? s.up : move < -0.0005 ? s.down : undefined}>{points(f, move)}</b>
    </span>
  );
}

/**
 * The brief of an outcome event: four cards — what the bet is on, the price now, what it costs and what can go
 * wrong — each one big figure and a line or two, the rest behind «Details»; for a coin's price, a line to the same coin's
 * perp. Every figure is the engine's (`engine/outcome-brief.ts`) from the market's own data; a card with no data is not
 * drawn. Nothing here tells anyone what to do. Off where the deployment does not draw briefs, and for events read through
 * AGG. `amount` — the dollars typed in the ticket; none — a typical sum. `leg` and `side` — the outcome and side, else the
 * ones open on the page, else the likeliest outcome's first side.
 */
export function EventBrief({ event, amount = null, leg = null, side = null }: { event: PredictionEvent; amount?: number | null; leg?: number | null; side?: 0 | 1 | null }) {
  const data = useEventBrief(event, amount, leg, side);
  if (!data) return null;
  return <BriefCards event={event} data={data} />;
}

function BriefCards({ event, data }: { event: PredictionEvent; data: EventBriefData }) {
  const t = useT('predictBrief');
  const f = useFormat();
  const href = useHref();
  const named = useSideName(event.title);
  const { brief, terms, market, side, perp, now } = data;
  const { clock, price, reach, cost, risks, field } = brief;
  const multi = event.kind === 'multi';
  /* The side as a person reads it: a team, Yes or No — with its outcome in a question of several. */
  const sideName = multi ? (side === 0 ? named(market.label) : `${named(market.no.label)} · ${named(market.label)}`) : named(terms.pick);
  const moment = (at: number) => `${f.date(at, UTC_MOMENT)} UTC`;

  /* ---- What the bet is on ---- */
  const counts = countsWords(terms, t);
  const settledBy = terms.external === null ? null : terms.external || t('bet.byDeployer');
  const betLines = [meaningWords(terms.meaning, side, t, named, f), [countsWords(terms, t, true), settledBy].filter(Boolean).join(' · ') || null];
  const yesName = named(market.yes.label);
  const noName = named(market.no.label);
  const bet = (
    <Card
      kind="bet"
      label={t('bet.label')}
      figure={clock.over ? t('left.settling') : clock.left !== null ? leftWords(clock.left, t) : sideName}
      tone={clock.left === null && !clock.over ? 'quiet' : undefined}
      note={clock.over ? null : clock.left !== null ? t(clock.started ? 'bet.underWay' : 'bet.untilResult') : null}
      lines={betLines}
      details={
        <Rows
          rows={[
            [t('bet.means', { side: yesName }), meaningWords(terms.meaning, 0, t, named, f)],
            [t('bet.means', { side: noName }), meaningWords(terms.meaning, 1, t, named, f)],
            field ? [t('bet.field'), t('bet.fieldValue', { count: field.count })] : null,
            [t('bet.who'), terms.external === '' ? t('bet.deployer') : t('bet.deployerBy', { source: terms.external ?? terms.source ?? 'Hyperliquid' })],
            counts ? [t('bet.counts'), counts] : null,
            terms.startsAt !== null && terms.startsAt > now ? [t('bet.starts'), moment(terms.startsAt)] : null,
            terms.endsAt !== null ? [t('bet.due'), moment(terms.endsAt)] : null,
            [t('bet.payout'), t('bet.payoutValue', { quote: market.quote })],
          ]}
        />
      }
    />
  );

  /* ---- The price now ---- */
  const moves = price
    ? ([
        ['hour', price.hour],
        ['day', price.day],
        ['week', price.week],
      ] as const).filter((m): m is readonly ['hour' | 'day' | 'week', number] => m[1] !== null)
    : [];
  const level = terms.price?.level != null ? levelWords(f, terms.price.level) : null;
  const reachLine =
    reach && level
      ? reach.yesShare === null
        ? t('price.reachNear', { level, need: f.percent(reach.need, { maximumFractionDigits: 1, signDisplay: 'exceptZero' }) })
        : reach.kind === 'above' && reach.need <= 0
          ? t('price.reachKeep', { need: f.percent(-reach.need, { maximumFractionDigits: 1 }), share: f.percent(1 - reach.yesShare, { maximumFractionDigits: 0 }), span: spanWords(reach.span, t) })
          : t('price.reach', { need: f.percent(reach.need, { maximumFractionDigits: 1, signDisplay: 'exceptZero' }), share: f.percent(reach.yesShare, { maximumFractionDigits: 0 }), span: spanWords(reach.span, t) })
      : null;
  const weekLine = price && price.low !== null && price.high !== null ? t('price.range', { low: chancePct(f, price.low), high: chancePct(f, price.high) }) : null;
  const priceCard =
    price && price.now !== null ? (
      <Card
        kind="price"
        label={t('price.label')}
        figure={chancePct(f, price.now)}
        note={t('price.chanceOf', { side: sideName })}
        lines={[
          moves.length > 0 ? (
            <span className={s.moves}>
              {moves.map(([span, move]) => (
                <Move key={span} span={t(`price.${span}`)} move={move} f={f} />
              ))}
            </span>
          ) : null,
          reachLine ?? weekLine,
        ]}
        details={
          <>
            <Rows
              rows={[
                [t('price.perShare'), cents(price.now)],
                ...moves.map(([span, move]) => [t('price.moveOver', { span: t(`price.${span}`) }), t('price.pts', { value: points(f, move) })] as const),
                price.high !== null ? [t('price.high'), chancePct(f, price.high)] : null,
                price.low !== null ? [t('price.low'), chancePct(f, price.low)] : null,
                reach && level ? [t('price.level'), level] : null,
                reach ? [t('price.need'), f.percent(reach.need, { maximumFractionDigits: 2, signDisplay: 'exceptZero' })] : null,
                reach && reach.yesShare !== null
                  ? reach.kind === 'above' && reach.need <= 0
                    ? [t('price.shareKeep', { span: spanWords(reach.span, t) }), f.percent(1 - reach.yesShare, { maximumFractionDigits: 0 })]
                    : [t('price.share', { span: spanWords(reach.span, t) }), f.percent(reach.yesShare, { maximumFractionDigits: 0 })]
                  : null,
                reach && reach.yesShare !== null ? [t('price.counted'), t('price.countedValue', { windows: reach.windows, span: spanWords(reach.span, t), back: spanWords(reach.back, t) })] : null,
                field && field.rank !== null ? [t('price.rank'), t('price.rankValue', { rank: field.rank, count: field.count })] : null,
                field && field.sum !== null ? [t('price.sum'), f.percent(field.sum, { maximumFractionDigits: 1 })] : null,
              ]}
            />
            {reach && reach.yesShare !== null && terms.price ? <p className={s.fine}>{t('price.reachNote', { coin: underlyingName(terms.price.coin) })}</p> : null}
          </>
        }
      />
    ) : null;

  /* ---- What it costs ---- */
  const costCard = cost ? (
    <Card
      kind="cost"
      label={t(brief.typed ? 'cost.label' : 'cost.labelTypical', { usd: f.usd(cost.usd, { minimumFractionDigits: Number.isInteger(cost.usd) ? 0 : 2, maximumFractionDigits: 2 }) })}
      figure={money(f, cost.payout)}
      note={t('cost.ifWins', { side: sideName })}
      lines={[t('cost.shares', { n: cost.shares, price: cents(cost.average) }), cost.breakEven !== null ? t('cost.even', { price: centsUp(cost.breakEven) }) : t('cost.evenNever')]}
      details={
        <Rows
          rows={[
            [t('cost.paid'), money(f, cost.paid)],
            [t('cost.best'), cents(cost.best)],
            [t('cost.slip'), cost.slip > 1e-9 ? `+${cents(cost.slip)} · ${pct(f, cost.slipShare)}` : t('cost.noSlip')],
            [t('cost.hlBuy'), t('cost.none')],
            [t('cost.rxnBuy'), cost.rxnIn > 0 ? `${pct(f, cost.rxnIn / cost.notional, 3)} · ${money(f, cost.rxnIn)}` : t('cost.none')],
            [t('cost.hlSell'), pct(f, cost.exitRate.hyperliquid, 3)],
            [t('cost.rxnSell'), cost.exitRate.rxn > 0 ? pct(f, cost.exitRate.rxn, 3) : t('cost.none')],
            [t('cost.settle'), money(f, cost.settleFee)],
            [t('cost.exitNow'), cost.exitNow ? t('cost.exitNowValue', { usd: money(f, cost.exitNow.net), loss: f.percent(-cost.exitNow.lossShare, { maximumFractionDigits: 1 }) }) : t('cost.nobody')],
            cost.belowLeast ? [t('cost.least'), cost.belowLeast.usd !== null ? t('cost.leastFrom', { usd: money(f, cost.belowLeast.usd) }) : t('cost.leastBook')] : null,
          ]}
        />
      }
    />
  ) : null;

  /* ---- What can go wrong ---- */
  const lead = risks.find((r) => r.kind !== 'all-or-nothing') ?? risks[0];
  const riskCard =
    risks.length > 0 && lead ? (
      <Card
        kind="risk"
        label={t('risk.label')}
        figure={cost ? `−${money(f, cost.paid)}` : risks[0]!.kind === 'empty' ? '0' : String(risks.length)}
        note={cost ? t('risk.ifLoses', { side: sideName }) : risks[0]!.kind === 'empty' ? t('risk.emptyNote') : t('risk.count', { n: risks.length })}
        lines={[riskWords(lead, t, f)]}
        wrap
        details={
          <ul className={s.risks}>
            {risks.map((r) => (
              <li key={r.kind}>{riskWords(r, t, f)}</li>
            ))}
          </ul>
        }
      />
    ) : null;

  return (
    <section className={s.brief} aria-label={t('aria', { title: event.title })} data-brief={event.id}>
      <header className={s.head}>
        <h3 className={s.title}>{t('title')}</h3>
        <span className={s.source}>{t('source')}</span>
      </header>
      <div className={s.grid}>
        {bet}
        {priceCard}
        {costCard}
        {riskCard}
      </div>
      {perp ? (
        <p className={s.perp}>
          <a className={s.perpLink} href={href(`/trade?market=${encodeURIComponent(perp)}`)}>
            <span className={s.perpLabel}>{t('perp.label')}</span>
            <b>{t('perp.open', { coin: underlyingName(perp) })}</b>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M6 3l5 5-5 5" />
            </svg>
          </a>
          <span className={s.perpDiff}>{t('perp.diff')}</span>
        </p>
      ) : null}
    </section>
  );
}
