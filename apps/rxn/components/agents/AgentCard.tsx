import { ACTION_WORDS, actionHref, actionOf } from '@/lib/agents/action';
import { creatorOf, headlineOf, wordsOfListing } from '@/lib/agents/format';
import { modeOf } from '@/lib/agents/listing';
import type { Card } from '@/lib/agents/view';
import type { DemoReplay } from '@/engine/demo-league';
import { localePath, type Locale } from '@/i18n/config';
import { getFormat, getT } from '@/i18n/server';
import { DemoCardFoot } from './Demo';
import s from './agents.module.css';


/**
 * One agent on the shelf: its name and maker, one line, one number — its return from real fills; with none yet, one quiet
 * line «New · its markets», or its markets alone while no agent on the shelf has a number (`quiet`). A withdrawn one
 * keeps its card and its number; one RXN took down shows its address only, never its words. One of RXN's in
 * the Demo league (`replay`) shows its replay instead of «New»: its sparkline, its result as a replay since the
 * league's start, its trades and when it last traded — and its runs, once it has any, beside its markets. One with no
 * replay because a candle its record needs is no longer to be had (`gone`) says so in its place.
 *
 * Every card ends in its one action, a button a thumb finds — the same action as the top of its page
 * (`lib/agents/action.ts`): «Run this agent» while a run can start (`canRun`), else «Watch in Demo», else what the page
 * offers. The card's name still opens the page from anywhere on the card.
 */
export function AgentCard({ locale, card, place, quiet = false, replay = null, gone = false, canRun = false, now = Date.now() }: { locale: Locale; card: Card; place: number | null; quiet?: boolean; replay?: DemoReplay | null; gone?: boolean; canRun?: boolean; now?: number }) {
  const t = getT(locale, 'agents');
  const f = getFormat(locale);
  const { listing, record, runs, standing } = card;
  const removed = standing === 'removed';
  const mode = modeOf(listing);
  const head = headlineOf(record, t, f, mode);
  // A trading agent with no record to show yet (`headlineOf`: «New»).
  const fresh = mode === 'trade' && head.tone === 'new';
  const action = actionOf({ runnable: standing === 'open', trades: mode === 'trade', canRun, replay: replay !== null });
  const markets = listing.markets === '*' ? t('card.anyMarket') : listing.markets.length === 1 ? listing.markets[0].replace(/^xyz:/, '') : t('card.markets', { n: listing.markets.length });
  return (
    <li className={`${s.agentCard} ${standing !== 'open' ? s.agentCardOff : ''}`}>
      <div className={s.cardTop}>
        <div>
          <h3 className={s.name}>
            <a href={localePath(locale, `/agents/${listing.id}`)}>{removed ? t('card.removedName') : listing.name}</a>
          </h3>
          <p className={s.by}>{removed ? `rxn.gg/agents/${listing.id}` : t('card.by', { who: creatorOf(listing.creator) })}</p>
        </div>
        {standing !== 'open' ? <span className={s.who}>{t('card.withdrawn')}</span> : place !== null ? <span className={s.rank}>{t('card.place', { n: place })}</span> : null}
      </div>
      <p className={s.pitch}>{removed ? t('passport.removedLine') : wordsOfListing(listing, t, getT(locale, 'arena')).pitch}</p>
      {replay && head.tone === 'new' ? (
        <>
          <DemoCardFoot locale={locale} replay={replay} now={now} />
          <p className={s.ageLine}>
            {/* Its runs once it has any — no «0 runs · 0 days old» beside a replay that started weeks back. */}
            {[runs > 0 ? t('card.runs', { n: runs }) : null, mode === 'trade' ? t('card.upTo', { markets, lev: listing.maxLeverage }) : markets].filter(Boolean).join(' · ')}
          </p>
        </>
      ) : gone && head.tone === 'new' ? (
        <p className={s.freshFoot}>{getT(locale, 'arena')('demo.gone')}</p>
      ) : fresh ? (
        // No record yet: one quiet line, not a big «New» over the same words on every card.
        <p className={s.freshFoot}>
          {/* «New» only beside agents that have a number; while none has, the shelf says so once (`quiet`). */}
          {quiet ? null : <span className={s.fresh}>{head.value}</span>}
          {[runs > 0 ? t('card.runs', { n: runs }) : null, t('card.upTo', { markets, lev: listing.maxLeverage })]
            .filter(Boolean)
            .map((part, i) => (quiet && i === 0 ? part : ` · ${part}`))}
        </p>
      ) : (
        <div className={s.cardFoot}>
          <div>
            <span className={`${s.big} ${head.tone === 'up' ? s.up : head.tone === 'down' ? s.down : s.fresh}`}>{head.value}</span>
            <span className={s.bigLabel}>{head.label}</span>
          </div>
          <div className={s.meta}>
            {runs > 0 ? t('card.runs', { n: runs }) : null}
            {runs > 0 ? <br /> : null}
            {mode === 'trade' ? t('card.upTo', { markets, lev: listing.maxLeverage }) : markets}
          </div>
        </div>
      )}
      <a className={`${s.ghost} ${s.cardGo}`} href={localePath(locale, actionHref(action, `/agents/${listing.id}`))} data-agent-action={action.kind}>
        {t(ACTION_WORDS[action.kind])}
      </a>
    </li>
  );
}
