import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { localePath, type Locale } from '@/i18n/config';
import type { Format } from '@/i18n/format';
import { getFormat, getT } from '@/i18n/server';
import type { T } from '@/i18n/t';
import { NETWORK, networkConfig } from '@/lib/network';
import { loadPools } from '@/lib/earn/cached';
import { HLP_VAULTS } from '@/lib/earn/pools';
import { EARN_PATH } from '@/lib/earn/switch';
import { earnView, type Card, type CardYield, type PoolId, type TraderRow } from '@/lib/earn/view';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import a from '../account/page.module.css';
import { Mine } from './Mine';
import s from './earn.module.css';

/**
 * rxn.gg/earn: the pools a person puts money into — HLP, staking HYPE, traders' vaults; RXN's own vaults and
 * Elysium's pools «Soon» — each card with its yield, its size, how long money waits, its risk in a word and one button.
 * The pools are the first screen: a guest sees one quiet line to connect over them, and only a connected
 * wallet its three tiles there (the browser reads them, `Mine`). Under them, every trader's vault that clears the bar,
 * the biggest first, a loss as plainly as a gain, and how every figure is counted behind a disclosure. The server draws
 * it whole from the reads it keeps a few minutes (`lib/earn/cached.ts`); every figure is the engine's.
 *
 * A pool that does not exist yet has no card at all (`lib/earn/view.ts`: none is listed «soon»), and every button says
 * what it does. Deposits, stakes and withdrawals wait for their proof on testnet: until then a pool's button
 * opens it on Hyperliquid's own page (`View on Hyperliquid`), never a button that does nothing, and the card carries no
 * «Open» (`Card.state`).
 * Staking is the wallet's own signature on its own chain; a vault's transfer is an L1 action no browser wallet signs
 * (`engine/vault.ts` `VAULT_TRANSFER_SIGNING`) — which key may sign it is the testnet's question.
 */

const HLP_NAME = 'HLP';
/** Hyperliquid's own docs, where its pools' rules are written. */
const RULES_URL = 'https://hyperliquid.gitbook.io/hyperliquid-docs/hypercore/vaults';
const STAKING_URL = 'https://hyperliquid.gitbook.io/hyperliquid-docs/hypercore/staking';

type Say = Readonly<{ t: T<'earn'>; f: Format }>;

const pct = (f: Format, share: number) => f.percent(share, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const signed = (f: Format, share: number) => `${share > 0 ? '+' : share < 0 ? '−' : ''}${pct(f, Math.abs(share))}`;
const usdShort = (f: Format, usd: number) => f.usd(usd, { notation: 'compact', maximumFractionDigits: 1 });

function Icon({ id }: { id: PoolId }) {
  const paths: Record<PoolId, ReactNode> = {
    hlp: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2.5" />
        <circle cx="12" cy="12" r="3.2" />
        <path d="M12 8.8V7.5M12 16.5v-1.3M15.2 12h1.3M7.5 12h1.3" />
      </>
    ),
    stake: (
      <>
        <path d="M12 3.5l8.5 4.5L12 12.5 3.5 8z" />
        <path d="M3.5 12.5L12 17l8.5-4.5M3.5 16.5L12 21l8.5-4.5" />
      </>
    ),
    vaults: (
      <>
        <circle cx="9" cy="8.5" r="3.2" />
        <path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
        <circle cx="17" cy="9.5" r="2.4" />
        <path d="M15.6 14.3c2.3.2 4.2 1.8 4.9 4.7" />
      </>
    ),
  };
  return (
    <span className={s.icon} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {paths[id]}
      </svg>
    </span>
  );
}

const NAMES = { hlp: null, stake: 'stakeName', vaults: 'vaultsName' } as const;
const LINES = { hlp: 'hlpLine', stake: 'stakeLine', vaults: 'vaultsLine' } as const;
const YIELD_LABEL = { month: 'yieldMonth', rate: 'yieldNow', median: 'yieldMedian' } as const;
/** The cards a link can open on: the menu's «HLP» and «Stake HYPE» lead to `/earn#hlp` and `/earn#stake`. */
const ANCHORED: ReadonlySet<PoolId> = new Set(['hlp', 'stake']);
const SIZE_LABEL = { tvl: 'tvl', validators: 'validators', vaults: 'ranked' } as const;
/** Where a pool's own page on Hyperliquid is, for the button of a card whose action is not open on RXN yet. */
const venuePageOf = (id: 'hlp' | 'stake', app: string) => (id === 'hlp' ? `${app}/vaults/${HLP_VAULTS[NETWORK]}` : `${app}/staking`);

/** The card's yield: the figure, its colour, and a small line under it — HLP's yearly pace, the vaults that gained. */
function yieldOf(y: CardYield, { t, f }: Say): Readonly<{ value: string; sign: number; note: string | null }> {
  if (y.kind === 'rate') return { value: t('perYear', { value: signed(f, y.year) }), sign: y.year, note: null };
  if (y.kind === 'median') return { value: signed(f, y.month), sign: y.month, note: t('gained', { gained: f.number(y.gained), count: f.number(y.count) }) };
  return { value: signed(f, y.month), sign: y.month, note: y.year === null ? null : t('pace', { value: signed(f, y.year) }) };
}

function PoolCard({ card, say }: { card: Card; say: Say }) {
  const { t, f } = say;
  const name = card.id === 'hlp' ? HLP_NAME : t(NAMES[card.id]);
  const dash = '—';
  const shown = card.yield ? yieldOf(card.yield, say) : null;
  const label = card.yield ? t(YIELD_LABEL[card.yield.kind]) : t(card.id === 'stake' ? 'yieldNow' : card.id === 'vaults' ? 'yieldMedian' : 'yieldMonth');
  const size = !card.size ? dash : card.size.kind === 'tvl' ? usdShort(f, card.size.value) : f.number(card.size.value);
  return (
    <article id={ANCHORED.has(card.id) ? card.id : undefined} className={`${a.card} ${s.pool}`} data-pool={card.id}>
      <header className={s.poolHead}>
        <Icon id={card.id} />
        <div>
          <h3 className={s.poolName}>{name}</h3>
          <small className={s.venue}>{t(card.venue)}</small>
        </div>
        {/* «Open» only while its action works on RXN; a pool that only reads carries no label at all. */}
        {card.state === 'open' ? <span className={`${s.pill} ${s.pillOpen}`}>{t('open')}</span> : null}
      </header>
      <p className={s.poolLine}>{t(LINES[card.id])}</p>
      <dl className={s.stats}>
        <div>
          <dt>{label}</dt>
          <dd className={!shown ? '' : shown.sign >= 0 ? a.up : a.down}>
            {shown ? shown.value : dash}
            {shown?.note && <small className={s.yieldNote}>{shown.note}</small>}
          </dd>
        </div>
        <div>
          <dt>{card.size ? t(SIZE_LABEL[card.size.kind]) : t(card.id === 'stake' ? 'validators' : card.id === 'vaults' ? 'ranked' : 'tvl')}</dt>
          <dd>{size}</dd>
        </div>
        <div>
          <dt>{card.wait?.kind === 'unstake' ? t('unstake') : t('lock')}</dt>
          <dd>{card.wait ? t('days', { n: card.wait.days }) : dash}</dd>
        </div>
      </dl>
      {/* One button that says what it does: the traders' vaults below, or the pool on Hyperliquid's own page while a
          deposit or a stake waits for its testnet check — never a button that does nothing, with a label beside it. */}
      <footer className={s.poolFoot}>
        {!card.read && <p className={s.note}>{t('notRead')}</p>}
        <div className={s.footRow}>
          <span className={s.riskWord}>{card.risk ? t('risk', { word: t(card.risk) }) : dash}</span>
          {card.action === 'browse' ? (
            <a className={a.ghost} href="#vaults">
              {t('browse')}
            </a>
          ) : (
            <a className={a.ghost} href={venuePageOf(card.id === 'hlp' ? 'hlp' : 'stake', networkConfig(NETWORK).app)} target="_blank" rel="noopener noreferrer">
              {t('view')} ↗
            </a>
          )}
        </div>
      </footer>
    </article>
  );
}

function Traders({ rows, say, app }: { rows: readonly TraderRow[] | null; say: Say; app: string }) {
  const { t, f } = say;
  if (rows === null) return <p className={s.empty}>{t('tradersUnread')}</p>;
  if (rows.length === 0) return <p className={s.empty}>{t('noTraders')}</p>;
  return (
    <div className={s.tableWrap}>
      <table className={s.table}>
        <thead>
          <tr>
            <th scope="col">{t('vault')}</th>
            <th scope="col">{t('month')}</th>
            <th scope="col">{t('fall')}</th>
            <th scope="col">{t('inVault')}</th>
            <th scope="col">{t('leaderShare')}</th>
            <th scope="col">{t('age')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.address}>
              <th scope="row">
                <a className={s.vaultName} href={`${app}/vaults/${r.address}`} target="_blank" rel="noopener noreferrer" title={t('view')}>
                  {r.name}
                  <small>{`${r.address.slice(0, 6)}…${r.address.slice(-4)}`} ↗</small>
                </a>
              </th>
              <td data-label={t('month')} className={r.month >= 0 ? a.up : a.down}>
                {signed(f, r.month)}
              </td>
              <td data-label={t('fall')}>{pct(f, r.deepestFall)}</td>
              <td data-label={t('inVault')}>{usdShort(f, r.tvl)}</td>
              <td data-label={t('leaderShare')}>{pct(f, r.leaderFraction)}</td>
              <td data-label={t('age')}>{t('days', { n: r.ageDays })}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export async function EarnPage({ locale }: { locale: Locale }) {
  const say: Say = { t: getT(locale, 'earn'), f: getFormat(locale) };
  const { t, f } = say;
  const view = earnView(await loadPools());
  const app = networkConfig(NETWORK).app;
  const stake = view.stake;
  return (
    <div className={a.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={null} />
      <main className={a.main}>
        <div className={a.top}>
          <div>
            <h1 className={a.h1}>{t('heading')}</h1>
            <p className={a.sub}>{t('lead')}</p>
          </div>
        </div>

        <Mine
          words={{
            deposits: t('deposits'),
            earned: t('earned'),
            withdrawNow: t('withdrawNow'),
            withdrawNote: t('withdrawNote'),
            connectLine: t('connectLine'),
            readOnly: t('readOnly'),
            nothing: t('nothing'),
            partial: t('partial'),
            failed: t('mineFailed'),
          }}
        />

        <h2 className={s.h2}>{t('pools')}</h2>
        <div className={s.pools}>
          {view.cards.map((card) => (
            <PoolCard key={card.id} card={card} say={say} />
          ))}
        </div>

        <section id="vaults" className={s.section} aria-labelledby="earn-vaults">
          <h2 id="earn-vaults" className={s.h2}>
            {t('traders')}
          </h2>
          <p className={s.sectionLine}>{t('tradersLine')}</p>
          <Traders rows={view.traders} say={say} app={app} />
        </section>

        <details className={`${a.card} ${s.how}`}>
          <summary>{t('how')}</summary>
          <p>{t('howVaults')}</p>
          {stake && <p>{t('howStake', { staked: f.compact(stake.staked), rate: pct(f, stake.rate), commission: pct(f, stake.commission) })}</p>}
          <p>{t('howStakeRisk')}</p>
          <p>{t('howLocks')}</p>
          <p className={s.past}>{t('howPast')}</p>
          <p className={s.sources}>
            <a href={RULES_URL} target="_blank" rel="noopener noreferrer">
              {t('rules')} ↗
            </a>
            <a href={STAKING_URL} target="_blank" rel="noopener noreferrer">
              {t('stakeName')} ↗
            </a>
            <span>{t('readAt', { time: f.date(view.at, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }) })}</span>
          </p>
        </details>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}

/** Its title and preview, in the page's language. */
export function earnMetadata(locale: Locale): Metadata {
  const t = getT(locale, 'earn');
  const url = localePath(locale, EARN_PATH);
  return { title: `${t('title')} | RXN`, description: t('description'), alternates: { canonical: url }, openGraph: { title: t('title'), description: t('description'), url, siteName: 'RXN' } };
}
