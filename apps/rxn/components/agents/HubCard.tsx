import type { RiskWord } from '@/engine/agent-card';
import type { VersusWait } from '@/engine/versus';
import { dayOf, returnOf, wordsOfListing } from '@/lib/agents/format';
import { newWhyOf, type Figures, type HubAction, type Period } from '@/lib/agents/hub';
import { modeOf } from '@/lib/agents/listing';
import { AGENT } from '@/lib/agents/rules';
import type { Card } from '@/lib/agents/view';
import { localePath, type Locale } from '@/i18n/config';
import type { Format } from '@/i18n/format';
import { getFormat, getT } from '@/i18n/server';
import { Curve } from './Curve';
import { waitLineOf } from './Demo';
import s from './agents.module.css';
import h from './hub.module.css';

type Words = ReturnType<typeof getT<'arena'>>;

/** A fall as the card says it: «−4.1%», or «0%» when it never fell. */
const dropOf = (bps: number, f: Format) => (bps > 0 ? `−${f.percent(bps / 10_000, { maximumFractionDigits: 1 })}` : f.percent(0));

/** The span a card's first figure covers, in words: «30 days», «Since Nov 13», «4 weeks». */
export function periodOf(period: Period, t: Words, f: Format): string {
  if (period.kind === 'days') return t('hub.card.days', { n: period.n });
  if (period.kind === 'weeks') return t('hub.card.weeks', { n: period.n });
  return t('hub.card.since', { day: dayOf(period.at, f) });
}

/** Two letters for the card's mark: the first of its first two words, or its first two. */
export const initialsOf = (name: string) => {
  const words = name.split(/[\s-]+/).filter(Boolean);
  return (words.length > 1 ? `${words[0]![0]}${words[1]![0]}` : name.slice(0, 2)).toUpperCase();
};

/** A steady colour per agent: the same agent, the same mark, on every visit. */
export const hueOf = (id: string) => [...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 4;

/**
 * One agent on the new agents page, clean: its mark, name and risk in a word, «Live» or «Demo», one line of what
 * it does, its curve over the card's span, that span's result, the deepest drop inside it and its trades — and one action:
 * «Hire» where hiring can start (`lib/agents/hub.ts` `hireOf`), else «Open». Figures only from real fills or the Demo
 * league's replay, said which; real fills under the ranking's floor say «New» and how many, never a percent — enough of
 * them with no budget in their statements to count against say «New» and that (`newWhyOf`); with
 * neither, one quiet line and no number — and one that places no orders says so, not «No trades yet»; one of RXN's own
 * Demo agents with no order yet says what its rule waits for (`wait`). The name opens the
 * agent's page from anywhere on the card; its maker, its full words and every detail are there.
 */
export function HubCard({ locale, card, figures, risk, action, gone = false, startsAt = null, wait = null }: { locale: Locale; card: Card; figures: Figures | null; risk: RiskWord; action: HubAction; gone?: boolean; startsAt?: number | null; wait?: VersusWait | null }) {
  const t = getT(locale, 'arena');
  const a = getT(locale, 'agents');
  const f = getFormat(locale);
  const { listing, standing } = card;
  const removed = standing === 'removed';
  const name = removed ? a('card.removedName') : listing.name;
  const mode = modeOf(listing);
  // One of RXN's own with no order yet: what its rule waits for, in one line — no row of zeros.
  const shown = figures && figures.source !== 'new' && !wait ? figures : null;
  const period = shown ? periodOf(shown.period, t, f) : null;
  /* No number to show: what the card says instead — never «No trades yet» for one that places no orders, never «a result
     shows from 10» to one that has 12 but no budget in its statements. */
  const newWhy = newWhyOf(figures);
  const quiet = wait
    ? waitLineOf(wait, locale)
    : newWhy === 'budget'
      ? t('hub.card.noBudget', { n: figures?.trades ?? 0 })
      : newWhy === 'trades'
        ? t('hub.card.newLine', { n: figures?.trades ?? 0, min: AGENT.rankMinTrades })
        : mode === 'research'
          ? a('passport.modeResearchLine')
          : mode === 'practice'
            ? a('passport.modePracticeLine')
            : gone
              ? t('demo.gone')
              : startsAt !== null
                ? t('demo.starts', { day: dayOf(startsAt, f) })
                : t('hub.card.fresh');
  const tone = (bps: number | null) => (bps === null ? '' : bps >= 0 ? h.up : h.down);
  const page = localePath(locale, `/agents/${listing.id}`);
  const go = (
    <a className={`${s.ghost} ${h.go}`} href={localePath(locale, action.href)} data-agent-action={action.kind}>
      {action.kind === 'hire' ? t('hub.card.hire') : t('row.open')}
    </a>
  );
  return (
    <li className={`${h.card} ${standing === 'open' ? '' : h.cardOff}`} data-agent={listing.id} data-source={figures?.source ?? 'none'}>
      <div className={h.cardTop}>
        <span className={h.av} data-hue={hueOf(listing.id)} aria-hidden="true">
          {initialsOf(name)}
        </span>
        <div>
          <h3 className={h.name}>
            <a href={page}>{name}</a>
          </h3>
          <p className={h.risk}>{t('hub.card.risk', { level: risk })}</p>
        </div>
        {figures ? (
          <span className={`${h.tag} ${figures.source === 'demo' ? h.tagDemo : figures.source === 'new' ? h.tagNew : h.tagLive}`}>{figures.source === 'live' ? t('hub.card.live') : figures.source === 'new' ? a('card.fresh') : t('hub.card.demo')}</span>
        ) : standing !== 'open' ? (
          <span className={s.who}>{a('card.withdrawn')}</span>
        ) : null}
      </div>
      <p className={h.pitch}>{removed ? a('passport.removedLine') : wordsOfListing(listing, a, t).pitch}</p>
      {shown ? <Curve points={shown.curve} hold={shown.hold} small label={t('hub.card.curve', { period: period! })} /> : null}
      <div className={h.stats}>
        {shown ? (
          <dl className={h.figures}>
            <div>
              <dt>{period}</dt>
              <dd className={tone(shown.returnBps)}>{shown.returnBps === null ? '—' : returnOf(shown.returnBps, f)}</dd>
            </div>
            <div>
              <dt>{t('hub.card.drop')}</dt>
              <dd className={shown.drawdownBps ? h.down : ''}>{shown.drawdownBps === null ? '—' : dropOf(shown.drawdownBps, f)}</dd>
            </div>
            <div>
              <dt>{t('hub.card.trades')}</dt>
              <dd>{shown.trades === null ? '—' : f.number(shown.trades)}</dd>
            </div>
          </dl>
        ) : (
          <p className={h.status}>{quiet}</p>
        )}
        {go}
      </div>
    </li>
  );
}
