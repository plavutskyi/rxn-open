'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useHref, useT } from '@/i18n/client';
import { useMarket } from '@/lib/market/store';
import { botsTabHref, ROUTES } from '@/lib/bar/nav';
import { BOTS_START_EVENT, takeStart } from '@/lib/bar/start';
import { GRID, NAV_GROUPS, PILOT, SENTENCE, TRADING } from '@/lib/network';
import { doneShare, needsComputer, startsOf, whereRuns, WHERES, type Start, type StartId } from '@/lib/phone-bots';
import { BOTS_PAGE_PATH, BOTS_PATH } from '@/lib/places';
import { usePaperAlgos } from '@/lib/practice/algo-store';
import { usePracticeBots } from '@/lib/practice/bot-store';
import { usePracticeGrid } from '@/lib/practice/grid-store';
import { usePractice } from '@/lib/practice/store';
import { gridNet, gridUnrealised } from '@/lib/trading/algo/grid';
import { usePhone } from '@/lib/window/store';
import { useBotForm, type Algo } from '../../bots/form';
import { Info } from '../../Info';
import { enterPractice } from '../../practice/PracticeFrame';
import { BotsLiveDoor, OwnCardsDoor } from '../../trading/door';
import { AgentsList } from './Agents';
import { coinName, Mine, useKindName, WhereChip, type Running } from './parts';
import s from './bots.module.css';

/** Demo's own start: the grid, DCA and the TWAP on the market's live paper book — its code comes when a start opens. */
const PracticeAlgo = dynamic(() => import('../../practice/PracticeBots').then((m) => m.PracticeAlgo), { ssr: false, loading: () => <i className={s.wait} aria-hidden="true" /> });
const MarketSearch = dynamic(() => import('../../desk/MarketSearch').then((m) => m.MarketSearch), { ssr: false });

const GLYPH: Readonly<Record<StartId, ReactNode>> = {
  agent: <path d="M6 9h12a2.5 2.5 0 0 1 2.5 2.5v5A2.5 2.5 0 0 1 18 19H6a2.5 2.5 0 0 1-2.5-2.5v-5A2.5 2.5 0 0 1 6 9zM12 9V5M9.5 13.5h.01M14.5 13.5h.01" />,
  sentence: <path d="M4.5 12a7.5 7.5 0 1 1 3.4 6.3L4 19.5l1.2-3.6A7.5 7.5 0 0 1 4.5 12zM9 10.5h6M9 13.5h4" />,
  grid: <path d="M4 6h16M4 10h16M4 14h16M4 18h16M8 4v16" />,
  dca: <path d="M5 19V13M10 19V9M15 19v-7M20 19V5" />,
  twap: <path d="M12 4.5a7.5 7.5 0 1 0 7.5 7.5M12 8v4l3 2M16 4.5h4v4" />,
};

/** Demo's algorithms, as the practice ticket's «Algo» names them: what an address may ask for. */
const ALGOS: readonly Algo[] = ['grid', 'dca', 'trend', 'earnings', 'legs', 'chase', 'twap'];

/** Each Demo algorithm's mark on its tile: the same line drawing as the starts'. */
const ALGO_GLYPH: Readonly<Record<Algo, ReactNode>> = {
  grid: GLYPH.grid,
  dca: GLYPH.dca,
  twap: GLYPH.twap,
  trend: <path d="M4 17l5-5 4 4 7-8M15 8h5v5" />,
  earnings: <path d="M12 3.5l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9v-5zM9 12l2 2 4-4" />,
  legs: <path d="M8 20V4M8 4L5 7M8 4l3 3M16 4v16M16 20l-3-3M16 20l3-3" />,
  chase: <path d="M4 12h11M11 8l4 4-4 4M19.5 5v14" />,
};

/** What a Demo start opens on: the kind the practice chooser shows first. */
const PANEL_ALGO: Readonly<Partial<Record<StartId, Algo>>> = { grid: 'grid', dca: 'dca', twap: 'twap' };

/**
 * What runs in Demo now, as cards: the grids, the bots, the paper chase and TWAP — each with the stop its own panel has.
 * All of them are loops of the open page. (The ladder on a price question keeps its board in Predictions, with its Stop.)
 */
function useDemoRunning(): readonly Running[] {
  const grids = usePracticeGrid((st) => st.grids);
  const bots = usePracticeBots((st) => st.bots);
  const algos = usePaperAlgos((st) => st.algos);
  const ctx = useMarket((st) => st.ctx);
  return useMemo(() => {
    const list: Running[] = [];
    for (const g of Object.values(grids)) {
      if (g.state === 'stopped') continue;
      const unrealised = gridUnrealised(g.plan, g.slots, ctx[g.coin]?.markPx ?? null);
      list.push({
        id: `grid:${g.coin}`,
        kind: 'grid',
        market: coinName(g.coin),
        state: g.state,
        where: whereRuns('grid', true),
        demo: true,
        result: { words: 'net', money: gridNet({ realised: g.realised + g.outside, unrealised, funding: g.funding, fees: g.fees }) },
        stop: () => void import('@/lib/practice/grid').then((m) => m.stopPracticeGrid(g.coin, 'HAND')),
      });
    }
    for (const b of Object.values(bots)) {
      if (b.status === 'stopped') continue;
      list.push({
        id: `bot:${b.coin}`,
        kind: b.kind,
        market: coinName(b.coin),
        state: b.status,
        where: whereRuns(b.kind, true),
        demo: true,
        result: { words: 'realised', money: b.realised },
        stop: () => void (b.kind === 'legs' ? import('@/lib/practice/bots-next').then((m) => m.stopPracticeLegs(b.coin)) : import('@/lib/practice/bots').then((m) => m.stopPracticeBot(b.coin))),
      });
    }
    for (const a of Object.values(algos)) {
      if (a.state !== 'running') continue;
      list.push({
        id: `algo:${a.coin}`,
        kind: a.kind,
        market: coinName(a.coin),
        state: 'running',
        where: whereRuns(a.kind, true),
        demo: true,
        ...(a.kind === 'twap' && a.slices > 0 ? { result: { words: 'done' as const, share: doneShare(a.made, a.slices) } } : {}),
        stop: () => void import('@/lib/practice/algos').then((m) => m.stopPaperAlgo(a.coin)),
      });
    }
    return list;
  }, [grids, bots, algos, ctx]);
}

/** Demo's list: what runs on paper in this tab — RXN's own TWAPs among it, where the build has them. */
function DemoMine() {
  const running = useDemoRunning();
  const [own, setOwn] = useState<readonly Running[]>([]);
  const bots = useMemo(() => [...running, ...own], [running, own]);
  return (
    <>
      {OwnCardsDoor && <OwnCardsDoor place="practice" onCards={setOwn} />}
      <Mine bots={bots} />
    </>
  );
}

/**
 * One start: what it is in a line, where it runs, and how it is reached here — a form, a page, or the plain reason it is
 * not. A start that real money cannot reach here (Demo only, or started on a computer) is never a dead end: its «Try in
 * Demo» turns Demo on and opens its form (`onTry`).
 */
function StartRow({ start, open, onOpen, onTry, children }: { start: Start; open: boolean; onOpen: () => void; onTry: () => void; children?: ReactNode }) {
  const t = useT('phone');
  const kind = useKindName();
  const href = useHref();
  const off = start.way === 'soon' || start.way === 'demo' || start.way === 'desk';
  const words = (
    <>
      <svg className={s.startGlyph} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {GLYPH[start.id]}
      </svg>
      <span className={s.startWords}>
        <b>{start.id === 'agent' || start.id === 'sentence' ? t(`bots.names.${start.id}`) : kind(start.id)}</b>
        <span>{t(`bots.lines.${start.id}`)}</span>
        <WhereChip where={start.where} soon={start.way === 'soon'} />
      </span>
    </>
  );
  return (
    <li className={`${s.start} ${start.way === 'soon' ? s.startOff : ''} ${open ? s.startOpen : ''}`} data-bot={start.id} data-state={start.way}>
      {start.way === 'link' && start.href ? (
        <a className={s.startHead} href={href(start.href)}>
          {words}
          <svg className={s.go} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 3.5L10.5 8 6 12.5" />
          </svg>
        </a>
      ) : start.way === 'panel' ? (
        <button type="button" className={s.startHead} aria-expanded={open} onClick={onOpen}>
          {words}
          <svg className={`${s.go} ${open ? s.goOpen : ''}`} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3.5 6L8 10.5 12.5 6" />
          </svg>
        </button>
      ) : (
        <div className={s.startHead}>{words}</div>
      )}
      {off && (
        <p className={s.startNote}>
          <span>{t(`bots.note.${start.way}`)}</span>
          {(start.way === 'demo' || start.way === 'desk') && (
            <button type="button" className={s.tryDemo} onClick={onTry}>
              {t('bots.tryDemo')}
            </button>
          )}
        </p>
      )}
      {open && children}
    </li>
  );
}

/**
 * «Continue on a computer», once under the starts on a phone: what real money needs, said plainly, and the page's own
 * link handed over — the phone's share sheet where it has one, else the link copied. Nothing is sent by RXN.
 */
function OnComputer() {
  const t = useT('phone');
  const href = useHref();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const send = async () => {
    const url = new URL(href(BOTS_PATH), location.origin).href;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: `RXN · ${t('bots.title')}`, url });
        return;
      } catch (error) {
        // The person closed the sheet: nothing to do. Anything else falls back to the copy.
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2_400);
    } catch {
      /* no clipboard here: the address bar still has the link */
    }
  };
  return (
    <aside className={s.computer} data-bots-computer="" aria-labelledby="bots-computer">
      <svg className={s.startGlyph} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 5.5h16v10.5H4zM9 19.5h6M12 16v3.5" />
      </svg>
      <span className={s.startWords}>
        <b id="bots-computer">{t('bots.computer.title')}</b>
        <span>{t('bots.computer.line')}</span>
      </span>
      <button type="button" className={s.send} onClick={() => void send()}>
        <span aria-live="polite">{copied ? t('bots.computer.copied') : t('bots.computer.send')}</span>
      </button>
    </aside>
  );
}

/**
 * Bots: everything automatic on one screen. «My bots» — each bot that runs, with its state, one figure and its
 * Stop, «Stop all» over them; «Start» — an agent, one sentence, the grid, DCA and TWAP, each saying where it runs: by
 * itself, on the exchange, while RXN is open, or on the person's computer. A section of the terminal, so the bots' own
 * stores, the market's feed and Demo are the same ones the ticket uses: a Stop here is the ticket's Stop. A start the
 * build lacks says so in a line — never a button that leads nowhere. On a phone with real money nothing starts from this
 * page, and it is no dead end either: each such start tries in Demo right here, and one card under the list
 * hands the page over to a computer.
 *
 * With the bar by sections (`RXN_NAV_GROUPS`) the agents have a section of their own: on a desk the bar's
 * Agents, on a phone this tab's second segment — Bots | Agents — and the bots' starts no longer hold one. A start named
 * in the bar's Bots menu (Grid, DCA) opens here: by the address (`?start=grid`) or, the terminal open, in place.
 *
 * Where a phone's Bots tab opens the bots' own page, that page is a phone's Bots — with its Bots | Agents — and
 * this section on a phone is Demo's algorithms alone (`DemoAlgos`): one page of bots, never two.
 */
export default function Bots({ desk }: { desk: boolean }) {
  const phone = usePhone();
  return phone && ON_PAGE ? <DemoAlgos /> : <BotsSection desk={desk} />;
}

/** Whether a phone's Bots tab opens the bots' own page (`botsTabHref`). */
const ON_PAGE = botsTabHref(ROUTES) === BOTS_PAGE_PATH;

/**
 * A phone's Demo algorithms where its Bots tab opens the bots' own page: that page holds what runs and what
 * starts, and its «Start in Demo» leads here — to the practice ticket's «Algo» (the grid, DCA, Trend, Earnings Guard,
 * two legs, Chase, TWAP), which a phone's ticket leaves out, on the market in sight, the way back to the page at the
 * top. Demo comes on by the person's act: the link that brought them (`?practice`), or «Try in Demo» here.
 */
function DemoAlgos() {
  const t = useT('phone');
  const tb = useT('bots');
  const ta = useT('algos');
  const tn = useT('botsNext');
  const algoName: Readonly<Record<Algo, string>> = { grid: tb('grid'), dca: tb('dca'), trend: tb('trend'), earnings: tn('earnings'), legs: tn('legs'), chase: ta('kind.chase'), twap: ta('kind.twap') };
  const href = useHref();
  const demo = usePractice((st) => st.on && !st.elsewhere);
  const ready = usePractice((st) => st.ready);
  const coin = useMarket((st) => st.coin);
  const [searching, setSearching] = useState(false);
  // The algorithm asked for — by the address (`?start=dca`, the bots page's «Start in Demo») or kept by the terminal
  // (`lib/bar/start.ts`) — is the one in sight.
  useEffect(() => {
    const pick = (name: string | null) => {
      if (name && (ALGOS as readonly string[]).includes(name)) useBotForm.getState().pick(name as Algo);
    };
    const url = new URL(location.href);
    const named = url.searchParams.get('start');
    if (named) {
      url.searchParams.delete('start');
      history.replaceState(history.state, '', url);
    }
    pick(takeStart() ?? named);
    const hear = () => pick(takeStart());
    window.addEventListener(BOTS_START_EVENT, hear);
    return () => window.removeEventListener(BOTS_START_EVENT, hear);
  }, []);
  return (
    <section className={s.page} data-bots="" data-bots-demo="" aria-labelledby="bots-title">
      <div className={s.inner}>
        <a className={s.back} href={href(BOTS_PAGE_PATH)} data-bots-back="">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M10 3.5L5.5 8l4.5 4.5" />
          </svg>
          {t('tabs.bots')}
        </a>
        <header className={s.head}>
          <h1 id="bots-title" className={s.h1}>
            {tb('page.demoAlgos')}
          </h1>
          <p className={s.sub}>{tb('page.demoAlgosLine')}</p>
        </header>
        {demo ? (
          <div className={`${s.panel} ${s.panelAlone}`}>
            <div className={s.panelMarket}>
              <span>{t('bots.market', { market: coinName(coin) })}</span>
              <button type="button" className={s.change} onClick={() => setSearching(true)}>
                {t('bots.change')}
              </button>
            </div>
            <PracticeAlgo />
          </div>
        ) : (
          <>
            <button type="button" className={s.tryDemo} disabled={!ready} onClick={() => enterPractice()} data-bots-try="">
              {tb('page.tryDemo')}
            </button>
            {/* Every bot Demo holds, one tap each: the tap turns Demo on with that bot's form in sight. */}
            <ul className={s.algoTiles} data-bots-algos="">
              {ALGOS.map((algo) => (
                <li key={algo}>
                  <button
                    type="button"
                    className={s.algoTile}
                    disabled={!ready}
                    onClick={() => {
                      useBotForm.getState().pick(algo);
                      enterPractice();
                    }}
                    data-bots-algo={algo}
                  >
                    <svg className={s.algoGlyph} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      {ALGO_GLYPH[algo]}
                    </svg>
                    <span>{algoName[algo]}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {searching && <MarketSearch onClose={() => setSearching(false)} />}
    </section>
  );
}

/** The terminal's Bots as it was: on a desk, and on a phone where the bots' own page is not served. */
function BotsSection({ desk }: { desk: boolean }) {
  const t = useT('phone');
  const c = useT('chrome');
  const [segment, setSegment] = useState<'bots' | 'agents'>('bots');
  const demo = usePractice((st) => st.on && !st.elsewhere);
  const phone = usePhone();
  const coin = useMarket((st) => st.coin);
  const [open, setOpen] = useState<StartId | null>(null);
  const [searching, setSearching] = useState(false);
  const starts = useMemo(() => startsOf({ trading: TRADING, grid: GRID, pilot: PILOT, sentence: SENTENCE }, demo, phone).filter((start) => !(NAV_GROUPS && start.id === 'agent')), [demo, phone]);
  const segments = NAV_GROUPS && phone;
  const agents = segments && segment === 'agents';
  /* A start that is no longer a form here (Demo left with its form open) closes. */
  const shown = open !== null && starts.find((start) => start.id === open)?.way === 'panel' ? open : null;
  const toggle = (id: StartId) => {
    const algo = PANEL_ALGO[id];
    if (demo && algo) useBotForm.getState().pick(algo);
    setOpen((was) => (was === id ? null : id));
  };
  /* «Try in Demo» on a start: Demo on, and — once it is — that start's own form open (`shown` waits for the form). */
  const tryInDemo = (id: StartId) => {
    const algo = PANEL_ALGO[id];
    if (algo) useBotForm.getState().pick(algo);
    setOpen(id);
    enterPractice();
  };
  // A start named in the bar's Bots menu (only with the bar by sections): its form opens where it is one, else
  // its row comes into sight — asked by the address (`?start=grid`) from another page, or kept by the terminal until this
  // section is drawn (`lib/bar/start.ts`) and told again while it is.
  const startsNow = useRef(starts);
  startsNow.current = starts;
  const demoNow = useRef(demo);
  demoNow.current = demo;
  useEffect(() => {
    if (!NAV_GROUPS) return;
    const show = (name: string | null) => {
      const start = startsNow.current.find((x) => x.id === name);
      if (!start) return;
      setSegment('bots');
      if (start.way === 'panel') {
        const algo = PANEL_ALGO[start.id];
        if (demoNow.current && algo) useBotForm.getState().pick(algo);
        setOpen(start.id);
      }
      requestAnimationFrame(() => document.querySelector(`[data-bot="${start.id}"]`)?.scrollIntoView({ block: 'center' }));
    };
    const url = new URL(location.href);
    const named = url.searchParams.get('start');
    if (named) {
      url.searchParams.delete('start');
      history.replaceState(history.state, '', url);
    }
    show(takeStart() ?? named);
    const hear = () => show(takeStart());
    window.addEventListener(BOTS_START_EVENT, hear);
    return () => window.removeEventListener(BOTS_START_EVENT, hear);
  }, []);

  return (
    <section className={`${s.page} ${desk ? s.desk : ''}`} data-bots="" aria-labelledby="bots-title">
      <div className={s.inner}>
        <header className={s.head}>
          <h1 id="bots-title" className={s.h1}>
            {agents ? c('nav.agents') : t('bots.title')}
          </h1>
          <p className={s.sub}>{agents ? c('menu.tags.agents') : t('bots.sub')}</p>
        </header>

        {/* Bots | Agents: two sections behind one tab on a phone. */}
        {segments && (
          <div className={s.segs} role="tablist" aria-label={c('menu.segments')}>
            {(['bots', 'agents'] as const).map((id) => (
              <button key={id} type="button" role="tab" className={s.seg} aria-selected={segment === id} data-segment={id} onClick={() => setSegment(id)}>
                {id === 'bots' ? t('tabs.bots') : c('nav.agents')}
              </button>
            ))}
          </div>
        )}

        {agents && <AgentsList />}
        <div style={{ display: agents ? 'none' : 'contents' }}>{demo ? <DemoMine /> : BotsLiveDoor ? <BotsLiveDoor part="mine" /> : <Mine bots={[]} />}</div>

        <section className={s.block} data-bots-start="" aria-labelledby="bots-start" hidden={agents}>
          <div className={s.blockHead}>
            <h2 id="bots-start" className={s.h2}>
              {t('bots.start')}
            </h2>
            <Info label={t('bots.where.about')} align="end" wide>
              {WHERES.map((where) => (
                <span key={where} className={s.whereLine}>
                  <b>{t(`bots.where.${where}`)}</b> {t(`bots.whereLine.${where}`)}
                </span>
              ))}
            </Info>
          </div>
          <ul className={s.starts}>
            {starts.map((start) => (
              <StartRow key={start.id} start={start} open={shown === start.id} onOpen={() => toggle(start.id)} onTry={() => tryInDemo(start.id)}>
                <div className={s.panel}>
                  <div className={s.panelMarket}>
                    <span>{t('bots.market', { market: coinName(coin) })}</span>
                    <button type="button" className={s.change} onClick={() => setSearching(true)}>
                      {t('bots.change')}
                    </button>
                  </div>
                  {/* Real money is never started from a phone's page: the live grid's own start is the desk's alone. */}
                  {demo ? <PracticeAlgo /> : BotsLiveDoor && start.id === 'grid' && !phone ? <BotsLiveDoor part="grid" /> : null}
                </div>
              </StartRow>
            ))}
          </ul>
          {phone && needsComputer(starts) && <OnComputer />}
        </section>
      </div>
      {searching && <MarketSearch onClose={() => setSearching(false)} />}
    </section>
  );
}
