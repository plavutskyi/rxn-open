import type { ReactNode } from 'react';
import { after } from 'next/server';
import { notStarted as demoNotStarted } from './Demo';
import { arenaPageOf } from '@/lib/agents/arena-page';
import { ARENA_PATH } from '@/lib/agents/arena-path';
import { connectOpen } from '@/lib/agents/connect';
import { demoLeague, goneOf, replayOf, waitOf } from '@/lib/agents/demo';
import { CREATE_ID, HUB_TABS, createOpenOf, exampleOf, figuresOf, hireOf, liveRecordOf, riskWordOf, tabPathOf, tradedOf, withCreate, type HubTab } from '@/lib/agents/hub';
import { modeOf } from '@/lib/agents/listing';
import { AGENT } from '@/lib/agents/rules';
import { arenaBand, arenaView, marketView, statementWeeks, type ArenaBand } from '@/lib/agents/view';
import { marketOpen } from '@/lib/agents/store';
import { CARD } from '@/engine/agent-card';
import { AGENTS } from '@/lib/docs';
import { AGENT_ARENA, BOTS_PAGE, CREATORS, HL, MCP_HOSTED, PUBLIC_API, VERSUS_ON } from '@/lib/network';
import { BOTS_PAGE_PATH } from '@/lib/bots/paths';
import { AGENTS_PATH, BOTS_PATH } from '@/lib/places';
import { SETUP_SENTENCE } from '@/lib/seo/agents-md';
import { localePath, type Locale } from '@/i18n/config';
import { messagesOf } from '@/i18n/messages';
import { getFormat, getT } from '@/i18n/server';
import spaceDesk from '@/public/landing/space-desk.jpg';
import spacePhone from '@/public/landing/space-phone.jpg';
import { Art } from '../landing/Art';
import { PortfolioRoot, PortfolioWallet } from '../portfolio/Wallet';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { shelfOf } from './Agents';
import { AiConnectHub } from './AiConnectHub';
import { ArenaBoards } from './Arena';
import { Creator } from './Creator';
import { ExampleCard } from './ExampleCard';
import { FollowRunsSlot } from './FollowSlots';
import { HubCard } from './HubCard';
import { HubConnect } from './HubConnect';
import { HubCreate } from './HubCreate';
import { HubInfo } from './HubInfo';
import { codeWordsOf } from './OpenCode';
import s from './agents.module.css';
import d from './demo.module.css';
import h from './hub.module.css';

type Words = ReturnType<typeof getT<'arena'>>;

/** The page's small marks: a spark for agents and «Create agent», a grid for bots, a plug for one's own AI. */
function Icon({ name }: { name: 'spark' | 'grid' | 'plug' }) {
  const paths = {
    spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
    grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    plug: 'M9 3v5M15 3v5M7 8h10v3a5 5 0 01-10 0zM12 16v5',
  };
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}

/**
 * rxn.gg/agents with `RXN_AGENTS2` — agents apart from bots: an AI given a goal and limits decides when and how
 * much, within the limits its person set. Over the page: what an agent does for a trader in plain words — three
 * short promises — and one button, «Create agent» (one's own AI where creating is not open here); bots apart from agents
 * in one quiet line under the tabs; the tabs — Top agents (the arena), Human vs Agent (Versus, in a build that has it), My agents. Everything
 * here was already on the site and is drawn as it was: the arena's boards, Versus, «Connect your agent», the creator's
 * card, a run of an agent (now «Hire»), the mandate signed on rxn.gg/agents/connect. New are the agent cards' figures
 * (`lib/agents/hub.ts`, from real fills or the Demo league, said which) and «Create agent» (`HubCreate`), offered only
 * where creating is open here. Nothing on the page says «soon»: a tab or a form that is not open is not drawn. Each tab
 * reads only what it shows. Every word — `i18n/messages/en/arena.ts` (`hub`), and the parts' own.
 */
export async function AgentsHub({ locale, tab: asked, week }: { locale: Locale; tab: HubTab; week?: string }) {
  // Human vs Agent only in a build with Versus: its address elsewhere is Top agents.
  const tab: HubTab = asked === 'versus' && !VERSUS_ON ? 'top' : asked;
  const tabs = HUB_TABS.filter((key) => key !== 'versus' || VERSUS_ON);
  const t = getT(locale, 'arena');
  const f = getFormat(locale);
  const pct = (bps: number) => f.percent(bps / 10_000, { maximumFractionDigits: 0 });
  const connect = connectOpen();
  const here = localePath(locale, AGENTS_PATH);
  const createHref = withCreate(tab) ? `#${CREATE_ID}` : `${here}#${CREATE_ID}`;
  const modes = { ask: MCP_HOSTED, own: connect };
  const createOpen = createOpenOf(modes);
  /*
   * One orange action on the page: the form's own «Continue» where the form stands open — the head's buttons and, under
   * My agents, the creator's card stand back; else the head's — «Create agent» while creating is open here, «Connect
   * your AI» while it is not (never a way into «opens soon»); none under Human vs Agent, where «Join this week» is the
   * tab's own.
   */
  const formLeads = withCreate(tab) && createOpen;
  const headLead = tab === 'versus' || formLeads ? null : createOpen ? 'create' : 'connect';
  // The shelf's example card leads where the head would: the form where creating is open here, else one's own AI.
  const way = exampleOf(createOpen);
  const example = { href: localePath(locale, way.path), action: way.action };
  // The form only where creating is open here: never a card that says it opens soon.
  const create = formLeads ? (
    <aside id={CREATE_ID} className={h.create} aria-label={t('hub.create.title')}>
      <HubCreate locale={locale} words={messagesOf(locale).arena.hub.create} modes={modes} sentence={SETUP_SENTENCE} network={HL.network} />
    </aside>
  ) : null;
  let panel: ReactNode;
  if (tab === 'top') panel = await TopPanel({ locale, t, create, example });
  else if (tab === 'versus') panel = await VersusPanel({ locale, week });
  else panel = <MinePanel locale={locale} connect={connect} create={create} quiet={formLeads} />;
  return (
    <div className={`${s.page} ${h.page}`}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>

      {/* My agents reads the person's own account: the terminal's wallet in the bar, as on rxn.gg/portfolio. */}
      <SiteHeader here="agents" wallet={tab === 'mine' && HL.trading ? <PortfolioWallet /> : undefined} />
      {tab === 'mine' && HL.trading ? <PortfolioRoot /> : null}

      <div className={`${s.hero} ${s.heroSmall}`}>
        <div className={s.sky} aria-hidden="true">
          <Art desk={spaceDesk} phone={spacePhone} alt="" sizes={['100vw', '100vw']} priority />
        </div>
        <div className={`${s.heroIn} ${h.head}`}>
          <div>
            <h1 className={s.h1}>{t('hub.title')}</h1>
            <p className={s.sub}>{t('hub.sub')}</p>
            {/* What an agent is to a trader, in three short promises — every one true in both ways of running it. */}
            <ul className={h.promises}>
              <li>{t('hub.promise.goal')}</li>
              <li>{t('hub.promise.own')}</li>
              <li>{t('hub.promise.safe')}</li>
            </ul>
          </div>
          <div className={h.acts}>
            {/* One action over the page: «Create agent» where creating is open here, else one's own AI — never «opens soon». */}
            {createOpen ? (
              <a className={headLead ? s.go : s.ghost} href={createHref} data-testid="hub-create">
                <Icon name="spark" />
                {t('hub.create.title')}
              </a>
            ) : (
              <a className={headLead ? s.go : s.ghost} href={`${localePath(locale, tabPathOf('mine'))}#connect`} data-testid="hub-connect">
                <Icon name="plug" />
                {t('hub.connect')}
              </a>
            )}
          </div>
        </div>
      </div>

      <main className={s.main}>
        <div className={h.tabRow}>
          <nav className={h.tabs} aria-label={t('hub.tabs.label')}>
            {tabs.map((key) => (
              <a key={key} className={h.tab} href={localePath(locale, tabPathOf(key))} aria-current={key === tab ? 'page' : undefined} data-hub-tab={key}>
                {t(`hub.tabs.${key}`)}
              </a>
            ))}
          </nav>
          {/* The tab's own explanation, closed under one icon. */}
          {tab === 'top' ? (
            <HubInfo label={t('hub.how.title')}>
              <p>{t('hub.topLine')}</p>
              <ul>
                <li>{t('hub.how.period', { weeks: AGENT.rankWeeks, min: AGENT.rankMinTrades, days: CARD.days })}</li>
                <li>{t('hub.how.drop')}</li>
                <li>{t('hub.how.fresh', { min: AGENT.rankMinTrades })}</li>
                <li>{t('hub.how.risk', { low: CARD.leverage[0], mid: CARD.leverage[1], lowFall: pct(CARD.drawdownBps[0]), midFall: pct(CARD.drawdownBps[1]) })}</li>
                <li>{t('hub.how.live')}</li>
                <li>{t('hub.how.hire')}</li>
                <li>{t('hub.how.past')}</li>
              </ul>
            </HubInfo>
          ) : tab === 'mine' ? (
            <HubInfo label={t('hub.tabs.mine')}>
              <p>{t('hub.mineLine')}</p>
            </HubInfo>
          ) : null}
        </div>

        {panel}

        {/* Bots apart from agents, in one quiet line: fixed rules instead of a goal. */}
        <p className={h.botsLine}>
          <Icon name="grid" />
          {t('hub.botsAsk')}{' '}
          <a href={localePath(locale, BOTS_PAGE ? BOTS_PAGE_PATH : BOTS_PATH)}>{t('hub.botsGo')} →</a>
        </p>
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}

/**
 * Top agents: every agent on the market with a trade to show, as a card — those with real fills first, then RXN's in the
 * Demo league's order — and the withdrawn ones that traded folded under one line; «Create agent» beside them. An agent
 * with no trade is not on the shelf (`tradedOf`); with none at all, one example card stands in its place (`ExampleCard`).
 * Under them, once it has a table of real fills, the arena's Live board, its orders and how it counts (in a build with
 * the arena). How the cards count waits under the tabs' ⓘ.
 */
async function TopPanel({ locale, t, create, example }: { locale: Locale; t: Words; create: ReactNode; example: Readonly<{ href: string; action: 'create' | 'connect' }> }) {
  const a = getT(locale, 'agents');
  const kept = await statementWeeks();
  const [market, demo, arena] = await Promise.all([marketView(kept), demoLeague(), AGENT_ARENA ? arenaView((task) => after(task)) : Promise.resolve(null)]);
  const { cards, withdrawn } = shelfOf(market.cards, market.withdrawn, demo);
  const band = arenaBand(Date.now());
  // «Hire» leads to a run only while one can really start: the market open and RXN's agent package published.
  const canRun = market.open && AGENTS.package !== null;
  const entryOf = (card: (typeof cards)[number]) => {
    const replay = replayOf(demo, card.listing.id);
    const live = liveRecordOf(kept, card.listing.id, card.listing.at);
    return { card, replay, live, figures: figuresOf({ live, replay }), wait: waitOf(demo, card.listing.id) };
  };
  const cardOf = ({ card, replay, live, figures, wait }: ReturnType<typeof entryOf>) => (
    <HubCard
      key={card.listing.id}
      locale={locale}
      card={card}
      figures={figures}
      risk={riskWordOf({ maxLeverage: card.listing.maxLeverage, live, replay })}
      action={hireOf({ id: card.listing.id, runnable: card.standing === 'open', trades: modeOf(card.listing) === 'trade', canRun, replay: replay !== null })}
      gone={goneOf(demo, card.listing.id)}
      startsAt={replay && demoNotStarted(replay) ? replay.from : null}
      wait={tradedOf(figures, replay) ? null : wait}
    />
  );
  // Agents with a trade to show stand on the shelf, the withdrawn ones too; after them RXN's own that wait for their
  // market, each saying what its rule waits for — a quiet league is the market, never an empty shelf.
  const traded = (e: ReturnType<typeof entryOf>) => tradedOf(e.figures, e.replay);
  const waiting = (e: ReturnType<typeof entryOf>) => !traded(e) && e.card.standing === 'open' && e.wait !== null;
  const all = cards.map(entryOf);
  const shown = [...all.filter(traded), ...all.filter(waiting)];
  const away = withdrawn.map(entryOf).filter(traded);
  return (
    <>
      {band ? <ArenaLine locale={locale} band={band} /> : null}
      <div className={h.split}>
        <section className={h.leftCol} aria-label={t('hub.tabs.top')}>
          <ul className={h.cards}>{shown.length ? shown.map(cardOf) : <ExampleCard locale={locale} href={example.href} action={example.action} />}</ul>
          {away.length ? (
            <details className={`${d.folded} ${h.folded}`}>
              <summary>{a('market.withdrawnMore', { n: away.length })}</summary>
              <p className={s.count}>{a('market.withdrawnLine')}</p>
              <ul className={h.cards}>{away.map(cardOf)}</ul>
            </details>
          ) : null}
          {/* One's own AI, for developers: closed under its title, under the agents — never a trader's first screen. */}
          {MCP_HOSTED ? (
            <AiConnectHub
              words={messagesOf(locale).arena.hub.liveHub}
              sentence={SETUP_SENTENCE}
              mcpUrl="https://rxn.gg/mcp"
              apiUrl="https://rxn.gg/v1/markets"
              docsApiHref={localePath(locale, '/docs/api')}
              docsDevHref={localePath(locale, '/docs/developers')}
              showApi={PUBLIC_API}
              folded
            />
          ) : null}
        </section>
        {create}
      </div>

      {/* The arena as it was, under the cards — once its Live board has a table of real fills: until then an
          empty board is no news, and the Demo league's agents are the cards above. */}
      {AGENT_ARENA && arenaPageOf(arena).live === 'table' ? <ArenaBoards locale={locale} view={arena} demo={demo} demoBoard={false} /> : null}
    </>
  );
}

/**
 * Human vs Agent: Versus as its own page draws it — the week's facts, the prize, one's entry, the table, the week's best
 * and worst trade, its card and how it counts — with the week before one tap away inside this tab. Only in a build with
 * Versus, imported only then (the build's own flag, written out): elsewhere the tab is not drawn and its address is Top
 * agents (`AgentsHub`).
 */
async function VersusPanel({ locale, week }: { locale: Locale; week?: string }) {
  if (VERSUS_ON && process.env.NEXT_PUBLIC_RXN_VERSUS === 'on') {
    const [{ VersusBody, VersusFacts }, { versusBoard, versusPrize }, { versusPageOf, weekAsked }] = await Promise.all([import('./Versus'), import('@/lib/versus/http'), import('@/lib/versus/page')]);
    const now = Date.now();
    const asked = weekAsked(week, now);
    const board = await versusBoard(asked, now);
    const prize = await versusPrize(asked, board, now);
    const page = versusPageOf(asked, board, now, prize);
    return (
      <>
        <section className={`${s.card} ${h.facts}`} aria-label={getT(locale, 'versus')('title')}>
          <VersusFacts locale={locale} page={page} />
        </section>
        <VersusBody locale={locale} page={page} now={now} weekHref={(w) => localePath(locale, `${tabPathOf('versus')}&week=${w.key}`)} foldShare />
      </>
    );
  }
  return null;
}

/**
 * My agents: what works for the person — their copies of agents they hired («Follow», through the trading door, only
 * where the build has it), their own AI connected in one sentence, and the agents they publish (the creator's card,
 * signed by their wallet) — with «Create agent» beside them. While that form stands open, its button is the page's one
 * orange action: the creator's card (a wallet to connect, «Publish») stands back (`quiet`).
 */
function MinePanel({ locale, connect, create, quiet }: { locale: Locale; connect: boolean; create: ReactNode; quiet: boolean }) {
  return (
    <div className={h.split}>
      <div className={h.mine}>
        <FollowRunsSlot />
        <HubConnect locale={locale} connect={connect} id="connect" />
        {MCP_HOSTED ? (
          <AiConnectHub
            words={messagesOf(locale).arena.hub.liveHub}
            sentence={SETUP_SENTENCE}
            mcpUrl="https://rxn.gg/mcp"
            apiUrl="https://rxn.gg/v1/markets"
            docsApiHref={localePath(locale, '/docs/api')}
            docsDevHref={localePath(locale, '/docs/developers')}
            showApi={PUBLIC_API}
            skipPrompt
          />
        ) : null}
        <Creator open={marketOpen()} code={CREATORS ? codeWordsOf(locale) : null} quiet={quiet} />
      </div>
      {create}
    </div>
  );
}

/**
 * The way into the arena over Top agents, in a build that has it: its season's name and day once RXN's season
 * is open — the line the market's page has always had — and one link to the arena's own page, where the Demo league's
 * table and Live's board stand whole. On a phone before the season opens it waits, as there.
 */
function ArenaLine({ locale, band }: { locale: Locale; band: ArenaBand }) {
  const w = getT(locale, 'arena');
  const title = band.season ? w('band.title', { n: band.season.n }) : w('title');
  return (
    <section className={`${s.card} ${s.own} ${band.season ? '' : s.phoneHide}`} aria-label={title} data-testid="hub-arena">
      <div>
        <h2 className={s.h2}>{title}</h2>
        <p className={s.lead}>{band.season ? w('band.line', { day: band.season.day, days: band.season.days }) : w('band.plain')}</p>
      </div>
      <a className={s.ghost} href={localePath(locale, ARENA_PATH)}>
        {w('band.go')}
      </a>
    </section>
  );
}
