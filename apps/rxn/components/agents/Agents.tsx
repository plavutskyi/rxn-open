import { idleOf } from '@/lib/agents/action';
import { ARENA_PATH } from '@/lib/agents/arena-path';
import { CONNECT_PATH } from '@/lib/agents/connect';
import { createOpenOf, exampleOf } from '@/lib/agents/hub';
import { goneOf, replayOf, selfWithdrawnOf, type DemoLeague } from '@/lib/agents/demo';
import { SETUP_SENTENCE } from '@/lib/seo/agents-md';
import { headlineOf } from '@/lib/agents/format';
import { modeOf } from '@/lib/agents/listing';
import { shareOf, AGENT } from '@/lib/agents/rules';
import type { ArenaBand, Card } from '@/lib/agents/view';
import { localePath, type Locale } from '@/i18n/config';
import { AGENTS } from '@/lib/docs';
import { CREATORS, MCP_HOSTED } from '@/lib/network';
import { getFormat, getT } from '@/i18n/server';
import spaceDesk from '@/public/landing/space-desk.jpg';
import spacePhone from '@/public/landing/space-phone.jpg';
import { Art } from '../landing/Art';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { AgentCard } from './AgentCard';
import { Creator } from './Creator';
import { ExampleCard } from './ExampleCard';
import { codeWordsOf } from './OpenCode';
import { Copy } from './RunAgent';
import s from './agents.module.css';
import d from './demo.module.css';


/**
 * rxn.gg/agents — the agent market. Pick an agent, give it a budget, it trades for you on your own account. The
 * shelf is ranked by real fills only — losses with the rest; an agent without enough of them says «New». Withdrawn ones
 * keep their cards and records under their own heading. Below it, the creator's one card:
 * publish an agent, see what yours earned; and, while it is open, a way to connect one's own agent. How it all
 * works waits behind «Details». With the arena in the build (`RXN_ARENA`), a line to its season above the shelf;
 * without it, the page is as it was. With the Demo league (in the same build), each of RXN's agents shows its
 * replay — a sparkline, its result, its trades and when it last traded — said as «Demo · replay». Withdrawn agents wait
 * folded under one line, and «Connect your agent» is the one sentence `rxn.gg/agents.md` answers, with Copy. Every word
 * — `i18n/messages/en/agents.ts` (the arena's and the league's: `arena.ts`).
 *
 * RXN's agents in the league stand in its order — the result for the risk taken, not the bare result — after the
 * ones ranked by real fills; one that fell its drawdown ceiling withdrew itself and waits with the withdrawn, its record
 * and its replay kept.
 *
 * Every card has its one action (`AgentCard`); on a phone the three terms under the heading wait behind «How it
 * works», so the first screen reaches the first agent and its button. An agent with no trade to show yet is not on the
 * shelf; with none at all, one example card stands in its place (`ExampleCard`), never a row of empty cards.
 */
export function Agents({ locale, open, cards: all, withdrawn: away = [], up = 0, down = 0, connect = false, arena = null, demo = null, now = Date.now() }: { locale: Locale; open: boolean; cards: readonly Card[]; withdrawn?: readonly Card[]; up?: number; down?: number; connect?: boolean; arena?: ArenaBand | null; demo?: DemoLeague | null; now?: number }) {
  const { cards, withdrawn } = shelfOf(all, away, demo);
  const t = getT(locale, 'agents');
  const w = getT(locale, 'arena');
  const ranked = cards.filter((c) => c.record?.ranked).length;
  // The shelf shows only the agents with a trade to show, the withdrawn ones too; one with none waits at its own address.
  const traded = (c: Card) => !idleOf({ trades: modeOf(c.listing) === 'trade', number: headlineOf(c.record, t, getFormat(locale), modeOf(c.listing)).tone !== 'new', replay: replayOf(demo, c.listing.id) });
  const shown = cards.filter(traded);
  const gone = withdrawn.filter(traded);
  // No agent on the shelf has a number yet — none ranked, none in the Demo league: the shelf says it once, and no card repeats «New».
  const noneYet = shown.length > 0 && shown.every((c) => headlineOf(c.record, t, getFormat(locale), modeOf(c.listing)).tone === 'new' && !replayOf(demo, c.listing.id));
  const way = exampleOf(createOpenOf({ ask: MCP_HOSTED, own: connect }));
  // A run starts only with the market open and RXN's agent package published: a card's button says «Run» only then.
  const canRun = open && AGENTS.package !== null;
  const cardOf = (card: Card, place: number | null, quiet: boolean) => (
    <AgentCard key={card.listing.id} locale={locale} card={card} place={place} quiet={quiet} replay={replayOf(demo, card.listing.id)} gone={goneOf(demo, card.listing.id)} canRun={canRun} now={now} />
  );
  /* The three terms of the shelf: in a row on a computer, inside «How it works» on a phone — the same words in both. */
  const terms = (className: string) => (
    <dl className={className}>
      <div>
        <dt>{t('market.termLive')}</dt>
        <dd>{t('market.termLiveLine')}</dd>
      </div>
      <div>
        <dt>{t('market.termBudget')}</dt>
        <dd>{t('market.termBudgetLine')}</dd>
      </div>
      <div>
        <dt>{shareOf(AGENT.creatorShareBps, getFormat(locale))}</dt>
        <dd>{t('market.termShareLine')}</dd>
      </div>
    </dl>
  );
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>

      <SiteHeader here="agents" />

      <div className={`${s.hero} ${s.heroShelf}`}>
        <div className={s.sky} aria-hidden="true">
          <Art desk={spaceDesk} phone={spacePhone} alt="" sizes={['100vw', '100vw']} priority />
        </div>
        <div className={s.heroIn}>
          {/* The bar lights «Agents»: no eyebrow says it again. */}
          <h1 className={s.h1}>
            {t('market.title1')}
            <br />
            {t('market.title2')}
          </h1>
          <p className={s.sub}>{t('market.sub')}</p>
          {/* On a phone the three terms wait inside this line; on a computer it is not drawn and they stand open in a row. */}
          <details className={s.how}>
            <summary>{t('market.how')}</summary>
            {terms(s.terms)}
          </details>
          {terms(`${s.terms} ${s.termsWide}`)}
        </div>
      </div>

      <main className={s.main}>
        {/* The arena: only in a build that has it; its season's name and day only once RXN's season is open. Not
            on a phone before it opens: an empty arena is a dead screen there. */}
        {arena ? (
          <section className={`${s.card} ${s.own} ${arena.season ? '' : s.phoneHide}`} aria-label={arena.season ? w('band.title', { n: arena.season.n }) : w('title')}>
            <div>
              <h2 className={s.h2}>{arena.season ? w('band.title', { n: arena.season.n }) : w('title')}</h2>
              <p className={s.lead}>{arena.season ? w('band.line', { day: arena.season.day, days: arena.season.days }) : w('band.plain')}</p>
            </div>
            <a className={s.ghost} href={localePath(locale, ARENA_PATH)}>
              {w('band.go')}
            </a>
          </section>
        ) : null}

        <section aria-label={t('market.eyebrow')}>
          <div className={s.shelfHead}>
            <h2 className={s.h2}>{t('market.top')}</h2>
            {shown.length ? (
              <span className={s.count}>
                {t('market.count', { n: shown.length })}
                {ranked ? t('market.ranked', { n: ranked }) : ''}
                {ranked ? t('market.split', { up, down }) : ''}
                {noneYet ? t('market.noneRanked') : ''}
              </span>
            ) : null}
          </div>
          <ul className={s.grid}>
            {shown.length ? shown.map((card) => cardOf(card, card.record?.ranked ? cards.indexOf(card) + 1 : null, noneYet || Boolean(demo))) : <ExampleCard locale={locale} href={localePath(locale, way.path)} action={way.action} />}
          </ul>
          <details className={s.more}>
            <summary>{t('market.rankHow')}</summary>
            <ul className={s.moreList}>
              <li>{t('market.rankBy', { weeks: AGENT.rankWeeks })}</li>
              <li>{t('market.rankFloor', { trades: AGENT.rankMinTrades })}</li>
              <li>{t('market.rankAll')}</li>
              <li>{t('market.rankRisk')}</li>
            </ul>
          </details>
        </section>

        {/* Your agent, in one sentence: what rxn.gg/agents.md answers — read only; trading stays the person's to sign. */}
        <section className={`${s.card} ${d.connect}`} aria-labelledby="connect-agent">
          <div>
            <h2 className={s.h2} id="connect-agent">
              {t('market.connectTitle')}
            </h2>
            <p className={s.lead}>{t('market.connectLine')}</p>
          </div>
          <div className={d.sentence}>
            <Copy text={SETUP_SENTENCE} />
            {/* Its own key on this account: offered only while a person may connect one here. */}
            {connect ? (
              <p className={s.fine}>
                <a href={localePath(locale, CONNECT_PATH)}>{t('market.ownGo')} →</a>
              </p>
            ) : null}
          </div>
        </section>

        {/* Withdrawn agents keep their pages and records — folded under one line, never «New». */}
        {gone.length ? (
          <details className={d.folded}>
            <summary>{t('market.withdrawnMore', { n: gone.length })}</summary>
            <p className={s.count}>{t('market.withdrawnLine')}</p>
            <ul className={s.grid}>
              {gone.map((card) => cardOf(card, null, true))}
            </ul>
          </details>
        ) : null}

        {/* With the creators' pages: the card signs each agent's code and links to the creator's page. */}
        <Creator open={open} code={CREATORS ? codeWordsOf(locale) : null} />
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}

/**
 * The shelf with the Demo league: the agents ranked by real fills first, as they were; then RXN's agents in the
 * league's own order (`demoTable`: the result for the risk taken); then the rest. One of RXN's that withdrew itself in the
 * league — its drawdown ceiling — moves to the withdrawn, as one its creator withdrew would: as the market's store keeps
 * it, or as this board shows it, so the shelf says it even while the league cannot be read.
 */
export function shelfOf(cards: readonly Card[], withdrawn: readonly Card[], demo: DemoLeague | null): Readonly<{ cards: readonly Card[]; withdrawn: readonly Card[] }> {
  const self = (c: Card) => selfWithdrawnOf(c, replayOf(demo, c.listing.id)) !== null;
  const away = [...cards.filter(self).map((c) => ({ ...c, standing: 'withdrawn' as const })), ...withdrawn];
  if (!demo) return { cards: cards.filter((c) => !self(c)), withdrawn: away };
  const order = new Map(demo.replays.map((r, i) => [r.agent, i]));
  const rank = (c: Card) => (c.record?.ranked ? 0 : order.has(c.listing.id) ? 1 + order.get(c.listing.id)! / 1_000 : 2);
  const kept = cards.filter((c) => !self(c)).map((c, i) => ({ c, i }));
  kept.sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i);
  return { cards: kept.map((k) => k.c), withdrawn: away };
}
