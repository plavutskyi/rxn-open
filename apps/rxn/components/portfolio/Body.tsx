'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { ACCOUNT_MODE, FEE_METER, PREDICTIONS, RISK } from '@/lib/network';
import { PREDICTIONS_PATH, TERMINAL } from '@/lib/places';
import { readAccountNow, readAgg, readPortfolio, type Account, type Part, type Portfolio } from '@/lib/portfolio/read';
import { everUsed, PERIODS, summaryOf, usdWord, pctWord, type AggMoney, type Period } from '@/lib/portfolio/view';
import { EXAMPLE_ADDRESS, examplePortfolio } from '@/lib/portfolio/example';
import { useHref, useT } from '@/i18n/client';
import { askConnect } from '@/lib/connect';
import { Connect, WhoseChip } from '../account/Connect';
import { Info } from '../Info';
import { useAccount } from '../account/useAccount';
import s from '../account/page.module.css';
import { ResultsButton } from '../share/ResultsButton';
import { Chart } from './Chart';
import { PortfolioJournal } from './Journal';
import { openIds } from '@/lib/portfolio/receipts';
import { Meter } from './Meter';
import { RulesDoor } from '../trading/door';
import { Mode } from './Mode';
import { Balances, Bets, Funding, Moves, Orders, Positions, PaperTag, Trades } from './Tables';
import type { ReplayOwner } from '../replay/ReplayButton';
import p from './portfolio.module.css';

/**
 * The Monitor's «Alerts in Telegram»: its own chunk, fetched only where the deployment has the Monitor live —
 * the card, its words and its styles never reach /portfolio otherwise.
 */
const TelegramCard = dynamic(() => import('../monitor/TelegramCard').then((m) => m.TelegramCard), { ssr: false });
/** The account's risk: its own chunk, fetched only where the build names `RXN_RISK` — the engine's stress test with it. */
const Risk = dynamic(() => import('./Risk').then((m) => m.Risk), { ssr: false });
/** The week's mirror: its own chunk with the trader journal, fetched only where the build names `RXN_JOURNAL`. */
const WeekMirror = process.env.NEXT_PUBLIC_RXN_JOURNAL === 'on' ? dynamic(() => import('./TraderJournal').then((m) => m.WeekMirror), { ssr: false }) : null;

const TABS = ['positions', 'orders', 'balances', 'trades', 'journal', 'funding', 'moves', 'predictions'] as const;
type Tab = (typeof TABS)[number];
/** The AGG account, when signed in on Predictions; `paper` — its money is made up, marked wherever it shows. */
type Agg = AggMoney | null;

const REFRESH_MS = 60_000;
/** The page's period as the results card names it. */
const RESULTS_PERIOD = { day: '24h', week: '7d', month: '30d', allTime: 'all' } as const satisfies Record<Period, string>;
/** A build that trades has the bar's wallet on this page (`Wallet.tsx`): its window opens right here. */
const TRADES = process.env.NEXT_PUBLIC_RXN_TRADING === 'on';


function Glyph() {
  return (
    <svg className={s.glyph} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="6" y="12" width="36" height="26" rx="4" />
      <path d="M6 19h36M32 28h4" />
    </svg>
  );
}

function Empty({ line, action }: { line: string; action?: ReactNode }) {
  const t = useT('portfolio');
  const href = useHref();
  return (
    <div className={s.empty}>
      <Glyph />
      <p>{line}</p>
      {action}
    </div>
  );
}

/**
 * The account's value and a period's figures, each the engine's reading of Hyperliquid's `portfolio`
 * (`engine/account-history.ts`): PnL — the account's change, open positions included (the «i» says how it differs from the
 * fee meter's Net result); volume — Hyperliquid's own, the very figure the meter says of 30 days; the deepest fall within
 * the period. Then where the money stands. A loss is written as a gain is: the same row, its own sign and colour.
 */
function Summary({ data, period, agg }: { data: Portfolio; period: Period; agg: Agg }) {
  const t = useT('portfolio');
  const href = useHref();
  const history = data.history.ok ? data.history.value : null;
  const sum = history ? summaryOf(history, period) : null;
  const account = data.account.ok ? data.account.value : null;
  const perps = account ? account.dexes.reduce((t, d) => t + d.value, 0) : null;
  const spot = account ? account.spot.reduce((t, r) => t + (r.usd ?? 0), 0) : null;
  const bets = agg ? agg.cash + agg.positions.reduce((t, b) => t + b.value, 0) : null;
  const label = PERIODS.find(([k]) => k === period)![1];
  return (
    <div className={`${s.card} ${p.sum}`}>
      <p className={s.label}>{t('value')}</p>
      <p className={s.figure}>{usdWord(sum?.value ?? null)}</p>
      <dl className={p.stats}>
        <div>
          <dt className={p.withInfo}>
            {t('pnl')} · {label}
            <Info label={t('pnlAbout')} wide>
              {t('pnlInfo')}
            </Info>
          </dt>
          <dd className={sum ? (sum.pnl > 0.005 ? s.up : sum.pnl < -0.005 ? s.down : undefined) : undefined} data-testid="portfolio-pnl">
            {usdWord(sum?.pnl ?? null, { sign: true })} {sum?.pnlPct != null && <span className={s.small}>{pctWord(sum.pnlPct)}</span>}
          </dd>
        </div>
        <div>
          <dt>
            {t('volume')} · {label}
          </dt>
          <dd data-testid="portfolio-volume">{usdWord(sum?.volume ?? null)}</dd>
        </div>
        <div>
          <dt>
            {t('drawdown')} · {label}
          </dt>
          <dd className={sum && sum.drawdown >= 0.005 ? s.down : undefined}>{sum ? usdWord(-sum.drawdown) : '—'}</dd>
        </div>
      </dl>
      <dl className={p.split}>
        {/* A unified account's perps margin stands inside its spot balance: said once, there. */}
        {!account?.unified && (
          <div>
            <dt>{t('perps')}</dt>
            <dd>{usdWord(perps)}</dd>
          </div>
        )}
        <div>
          <dt>{t('spot')}</dt>
          <dd>{usdWord(spot)}</dd>
        </div>
        {bets !== null && bets > 0 && (
          <div>
            <dt>{t('predictions')}</dt>
            <dd>
              {usdWord(bets)}
              {agg?.paper && <PaperTag />}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}

function ChartCard({ data, period, onPeriod, own }: { data: Portfolio; period: Period; onPeriod: (p: Period) => void; own: string | null }) {
  const t = useT('portfolio');
  const href = useHref();
  const [kind, setKind] = useState<'value' | 'pnl'>('value');
  const history = data.history.ok ? data.history.value : null;
  const w = history?.[period];
  return (
    <div className={`${s.card} ${p.chartCard}`}>
      <div className={p.chartHead}>
        <div className={s.seg} role="tablist" aria-label={t('chartPick')}>
          {(
            [
              ['value', t('chartValue')],
              ['pnl', t('chartPnl')],
            ] as const
          ).map(([k, name]) => (
            <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)}>
              {name}
            </button>
          ))}
        </div>
        <div className={s.seg} aria-label={t('periodPick')}>
          {PERIODS.map(([k, name]) => (
            <button key={k} type="button" aria-pressed={period === k} onClick={() => onPeriod(k)}>
              {name}
            </button>
          ))}
        </div>
        {/* The account's results over a period, as a card: only of one's own account, never of one looked up. */}
        {own && <ResultsButton source={{ kind: 'live', address: own, period: RESULTS_PERIOD[period] }} />}
      </div>
      {w ? <Chart series={kind === 'value' ? w.value : w.pnl} kind={kind} label={t('chartLabel', { what: kind === 'value' ? t('chartValue') : t('chartPnl'), period: PERIODS.find(([k]) => k === period)![1] })} /> : <p className={s.note}>{t('unread')}</p>}
    </div>
  );
}

function Panel({ data, account, agg, address, readAt, example = false, own = null }: { data: Portfolio; account: Part<Account>; agg: Agg; address: string; readAt: number; example?: boolean; own?: ReplayOwner | null }) {
  const t = useT('portfolio');
  const href = useHref();
  const acc = account.ok ? account.value : null;
  const counts: Partial<Record<Tab, number>> = {
    positions: acc?.positions.length,
    orders: data.orders.ok ? data.orders.value.length : undefined,
    predictions: (agg?.positions.length ?? 0) + (acc?.shares.length ?? 0) || undefined,
  };
  /* The example has no receipts on this device and no predictions: their tabs would only be empty. */
  const tabs = TABS.filter((k) => (example ? k !== 'journal' && k !== 'predictions' : k !== 'predictions' || PREDICTIONS !== 'off' || (counts.predictions ?? 0) > 0));
  const [tab, setTab] = useState<Tab>('positions');
  const trade = (
    <a className={s.ghost} href={href(TERMINAL)} data-ref>
      {t('openTerminal')}
    </a>
  );

  const body = (): ReactNode => {
    const unread = <p className={s.note}>{t('unread')}</p>;
    switch (tab) {
      case 'positions':
        /* No perp open but predictions held: said, with the way to them — never a bare «No open positions». */
        return !acc ? (
          unread
        ) : acc.positions.length ? (
          <Positions rows={acc.positions} />
        ) : (counts.predictions ?? 0) > 0 ? (
          <Empty
            line={t('empty.positionsPredictions', { n: String(counts.predictions) })}
            action={
              <button type="button" className={s.ghost} onClick={() => setTab('predictions')}>
                {t('openPredictions')}
              </button>
            }
          />
        ) : (
          <Empty line={t('empty.positions')} action={trade} />
        );
      case 'orders':
        return !data.orders.ok ? unread : data.orders.value.length ? <Orders rows={data.orders.value} /> : <Empty line={t('empty.orders')} />;
      case 'balances':
        return !acc ? unread : acc.dexes.some((d) => d.value !== 0) || acc.spot.length || (agg?.cash ?? 0) > 0 ? <Balances dexes={acc.dexes.filter((d) => d.value !== 0)} spot={acc.spot} cash={agg?.cash ?? null} paper={agg?.paper ?? false} /> : <Empty line={t('empty.balances')} />;
      case 'trades':
        return !data.trades.ok ? unread : data.trades.value.length ? <Trades rows={data.trades.value} own={example ? null : own} /> : <Empty line={t('empty.trades')} action={trade} />;
      /* Each order's receipt: what its ticket promised on this device beside what filled. */
      case 'journal':
        return <PortfolioJournal address={address} open={data.orders.ok ? openIds(data.orders.value) : null} openAt={readAt} own={example ? null : own} />;
      case 'funding':
        return !data.funding.ok ? unread : data.funding.value.rows.length ? <Funding {...data.funding.value} /> : <Empty line={t('empty.funding')} />;
      case 'moves':
        return !data.moves.ok ? unread : data.moves.value.length ? <Moves rows={data.moves.value} /> : <Empty line={t('empty.moves')} />;
      case 'predictions': {
        const bets = agg?.positions ?? [];
        const shares = acc?.shares ?? [];
        return bets.length || shares.length ? (
          <Bets bets={bets} shares={shares} address={example ? null : address} paper={agg?.paper ?? false} />
        ) : (
          <Empty
            line={t('empty.predictions')}
            action={
              PREDICTIONS !== 'off' ? (
                <a className={s.ghost} href={href(PREDICTIONS_PATH)} data-ref>
                  {t('browsePredictions')}
                </a>
              ) : undefined
            }
          />
        );
      }
    }
  };

  return (
    <section className={`${s.card} ${s.panel}`}>
      {/* The example's positions and trades are made up too: marked here as well, where the title is out of view. */}
      {example ? (
        <span className={`${p.exampleTag} ${p.exampleMark}`} data-testid="example-mark">
          {t('exampleTag')}
        </span>
      ) : null}
      <div className={s.tabs} role="tablist" aria-label={t('title')}>
        {tabs.map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={s.tab} onClick={() => setTab(k)}>
            {t(`tabs.${k}`)}
            {counts[k] ? <span className={s.count}>{counts[k]}</span> : null}
          </button>
        ))}
      </div>
      <div role="tabpanel">{body()}</div>
    </section>
  );
}

/**
 * The part of rxn.gg/portfolio the browser fills in: whose account, then everything Hyperliquid shows of it —
 * read once, the account again each minute while the tab is in view. No account yet: one calm connect card over the
 * page's own shape.
 */
export function Body({ monitor = false }: { monitor?: boolean }) {
  const t = useT('portfolio');
  const href = useHref();
  const account = useAccount();
  const address = account.whose?.address ?? null;
  const [data, setData] = useState<Portfolio | null>(null);
  /* When the page's read began: its open orders say nothing of an order placed after it. */
  const [readAt, setReadAt] = useState(0);
  const [agg, setAgg] = useState<Agg>(null);
  const [period, setPeriod] = useState<Period>('month');
  /* «View example»: a made-up account on a made-up address, until a wallet connects or it is closed. */
  const [example, setExample] = useState(false);
  const sample = useMemo(() => (example ? examplePortfolio() : null), [example]);
  useEffect(() => {
    if (address) setExample(false);
  }, [address]);

  useEffect(() => {
    setData(null);
    setAgg(null);
    if (!address) return;
    let live = true;
    const at = Date.now();
    void readPortfolio(address).then((d) => {
      if (!live) return;
      setReadAt(at);
      setData(d);
    });
    if (PREDICTIONS !== 'off') void readAgg(address).then((a) => live && setAgg(a));
    const tick = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void readAccountNow(address)
        .then((acc) => live && acc && setData((d) => (d ? { ...d, account: { ok: true, value: acc } } : d)))
        .catch(() => {});
    }, REFRESH_MS);
    return () => {
      live = false;
      clearInterval(tick);
    };
  }, [address]);

  const fresh = useMemo(() => (data?.history.ok ? !everUsed(data.history.value) && data.account.ok && !data.account.value.spot.length && !data.account.value.positions.length : false), [data]);

  const head = (
    <div className={s.top}>
      <h1 className={s.h1}>{t('title')}</h1>
      {account.whose && <WhoseChip address={account.whose.address} looked={account.whose.how === 'lookup'} copy={t('copy')} copied={t('copied')} another={t('another')} onAnother={account.clear} />}
      {/* One orange action a screen: with no account yet, the connect card's alone. */}
      {address && (
        <div className={`${s.actions} ${p.trade}`}>
          <a className={s.go} href={href(TERMINAL)} data-ref>
            {t('trade')}
          </a>
        </div>
      )}
    </div>
  );

  if (!account.ready) return head;

  /* The example: the page as it would be, every figure marked made up; one orange action — connect one's own. */
  if (!address && sample)
    return (
      <div data-testid="portfolio-example">
        <div className={s.top}>
          <h1 className={s.h1}>{t('title')}</h1>
          <span className={p.exampleTag} title={EXAMPLE_ADDRESS}>
            {t('exampleTag')}
          </span>
          <div className={`${s.actions} ${p.trade}`}>
            <button type="button" className={s.ghost} onClick={() => setExample(false)} data-testid="example-close">
              {t('exampleClose')}
            </button>
          </div>
        </div>
        <div className={`${s.card} ${p.exampleBar}`}>
          <p>{t('exampleLine')}</p>
          <button type="button" className={s.go} onClick={() => (TRADES ? askConnect() : setExample(false))}>
            {t('exampleConnect')}
          </button>
        </div>
        <div className={p.grid}>
          <Summary data={sample} period={period} agg={null} />
          <ChartCard data={sample} period={period} onPeriod={setPeriod} own={null} />
        </div>
        <Panel data={sample} account={sample.account} agg={null} address={EXAMPLE_ADDRESS} readAt={Date.now()} example />
      </div>
    );

  if (!address)
    return (
      <>
        {head}
        <div className={p.connectWrap}>
          <div className={`${s.card} ${p.connect}`}>
            <Connect
              account={account}
              onConnect={TRADES ? askConnect : undefined}
              aside={
                <button type="button" className={s.ghost} onClick={() => setExample(true)} data-testid="view-example">
                  {t('viewExample')}
                </button>
              }
              words={{ title: t('connectTitle'), line: t('connectLine'), with: (name) => t('connectWith', { name }), terminal: t('connectTerminal'), or: t('connectOr'), lookUp: t('lookUp'), notAddress: t('notAddress'), fine: t('readOnly') }}
            >
              <Glyph />
            </Connect>
          </div>
        </div>
      </>
    );

  if (!data)
    return (
      <>
        {head}
        <div className={p.grid}>
          <div className={`${s.card} ${p.sum}`}>
            <div className={s.wait} style={{ height: 150, margin: 0 }} />
          </div>
          <div className={`${s.card} ${p.chartCard}`}>
            <div className={s.wait} style={{ height: 230, margin: 0 }} />
          </div>
        </div>
        <div className={`${s.card} ${s.panel}`}>
          <div className={s.wait} />
        </div>
      </>
    );

  if (fresh)
    return (
      <>
        {head}
        <section className={s.card}>
          <div className={s.empty} style={{ padding: '80px 20px' }}>
            <Glyph />
            <h2 className={s.emptyTitle}>{t('newTitle')}</h2>
            <p>{t('newLine')}</p>
            <a className={s.ghost} href={href(TERMINAL)} data-ref>
              {t('newGo')}
            </a>
          </div>
        </section>
      </>
    );

  return (
    <>
      {head}
      <div className={p.grid}>
        <Summary data={data} period={period} agg={agg} />
        <ChartCard data={data} period={period} onPeriod={setPeriod} own={account.whose && account.whose.how !== 'lookup' ? account.whose.address : null} />
      </div>
      {/* «My rules», behind its flag: one's own account only, never one looked up. */}
      {RulesDoor && account.whose && account.whose.how !== 'lookup' && <RulesDoor at="portfolio" owner={account.whose.address} />}
      {/* The account's risk, behind its flag: the account's own read, and the markets it holds positions on. */}
      {RISK && data.account.ok && <Risk account={data.account.value} />}
      {/* The account's mode, behind its flag: from the account's own read, nothing more asked of Hyperliquid. */}
      {ACCOUNT_MODE && data.account.ok && <Mode mode={data.account.value.mode} />}
      {/* The fee meter, behind its flag: read once the rest is, so the two reads never land at once. */}
      {FEE_METER && <Meter address={address} />}
      {/* The week's mirror, behind its flag: the account's own trades of the week in facts, from its fills. */}
      {WeekMirror && <WeekMirror address={address} />}
      {/* The Monitor in Telegram, where the deployment has it live: the wallet signs once, the bot links the chat. */}
      {monitor && <TelegramCard account={account} />}
      {/* «Replay» on one's own closed trades only: never on an account looked up; its wallet signs each one. */}
      <Panel data={data} account={data.account} agg={agg} address={address} readAt={readAt} own={account.whose && account.whose.how !== 'lookup' ? { address: account.whose.address, wallet: account.whose.how === 'wallet' ? account.whose.wallet : null, wallets: account.wallets } : null} />
      <details className={s.details}>
        <summary>
          <span className={s.i} aria-hidden="true">
            i
          </span>
          {t('details')}
        </summary>
        <ul>
          {(['detail1', 'detail2', 'detail3', 'detail4'] as const).map((k) => (
            <li key={k}>{t(k)}</li>
          ))}
        </ul>
      </details>
    </>
  );
}
