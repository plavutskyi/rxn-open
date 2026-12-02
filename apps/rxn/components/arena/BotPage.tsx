import type { ServerMode } from '@/lib/bots/server';
import type { Metadata } from 'next';
import type { BotRecord, RecordGap } from '@/engine/bot-record';
import { languagesOf } from '@/i18n/meta';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import type { Format } from '@/i18n/format';
import { messagesOf } from '@/i18n/messages';
import { getFormat, getT } from '@/i18n/server';
import { BOTS_PAGE_PATH } from '@/lib/bots/paths';
import type { ShelfCard } from '@/lib/follow/bot-read';
import { botPath, shortAddress } from '@/lib/follow/bot-path';
import type { BotListing } from '@/lib/follow/bots';
import type { PageStatus } from '@/lib/follow/consent';
import { HL } from '@/lib/network';
import s from '../account/page.module.css';
import { Info } from '../Info';
import { Coin } from '../bots/Coin';
import { signedShare, signedUsd } from '../bots/fmt';
import { PortfolioRoot, PortfolioWallet } from '../portfolio/Wallet';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { AuthorDoor } from './Author';
import { CopyPanel } from './CopyPanel';
import { Curve } from './Curve';
import { Shelf } from './Shelf';
import { ArenaWordsProvider } from './words';
import a from './arena.module.css';

type Words = ReturnType<typeof getT<'arenaBots'>>;

const toneOf = (v: number) => (Math.abs(v) < 0.005 ? a.flat : v > 0 ? a.up : a.down);
const cents = (f: Format, v: number) => f.usd(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dayOf = (f: Format, at: number) => f.date(at, { day: 'numeric', month: 'short', timeZone: 'UTC' });
const shareWords = (f: Format, v: number) => f.percent(v, { maximumFractionDigits: 1 });

/** What the rule does, in the page's words: the side's sentence, its range and leverage, what happens past its ends. */
function ruleWords(listing: BotListing, t: Words, f: Format): readonly string[] {
  const r = listing.rule;
  return [
    r.side === 'long' ? t('ruleLong', { coin: listing.coin, lines: r.lines }) : t('ruleShort', { coin: listing.coin, lines: r.lines }),
    t('ruleRange', { low: shareWords(f, r.below), high: shareWords(f, r.above), leverage: r.leverage }),
    r.follows ? t('ruleMoves') : t('ruleStops'),
  ];
}

/** What each gap of a record says beside it, in the page's words. */
/** A record read longer ago than this says when it was read. */
const READ_AGO_MS = 2 * 60_000;

function gapWords(gap: RecordGap, record: BotRecord, listing: BotListing, t: Words, f: Format): string {
  switch (gap) {
    case 'OUTSIDE':
      return t('gapOutside', { fills: record.outsideFills, liquidations: record.liquidations, coin: listing.coin });
    case 'MARKETS':
      return t('gapMarkets', { markets: record.elsewhere.markets.join(', '), fills: record.elsewhere.fills, result: record.elsewhere.net === null ? '—' : signedUsd(f, record.elsewhere.net) });
    case 'LEVERAGE':
      return record.leverageAccount === null ? t('gapLeverageUnread', { coin: listing.coin }) : t('gapLeverage', { listed: record.leverageListed, account: record.leverageAccount, used: record.leverageUsed, coin: listing.coin });
    case 'ACCOUNT':
      return record.accountHeld === null ? t('gapAccountUnread') : t('gapAccount', { held: f.number(record.accountHeld, { maximumFractionDigits: 8 }), fills: f.number(record.held, { maximumFractionDigits: 8 }), coin: listing.coin });
    default:
      return t('gap', { gap });
  }
}

/** The three numbers over the curve: the result after fees, the deepest drop the same size, the trades and days. */
function Figures({ record, t, f }: { record: BotRecord; t: Words; f: Format }) {
  return (
    <dl className={a.figures}>
      <div className={a.figure}>
        <dt>{t('result')}</dt>
        <dd>
          <b className={`${a.big} ${toneOf(record.netShare * 100)}`} data-figure="result">
            {signedShare(f, record.netShare)}
          </b>
          <span className={a.small}>{signedUsd(f, record.net)}</span>
        </dd>
      </div>
      <div className={a.figure}>
        <dt>{t('drop')}</dt>
        <dd>
          <b className={`${a.big} ${record.drop >= 0.005 ? a.down : a.flat}`} data-figure="drop">
            {signedShare(f, -record.dropShare)}
          </b>
          <span className={a.small}>{signedUsd(f, -record.drop)}</span>
        </dd>
      </div>
      <div className={a.figure}>
        <dt>{t('trades')}</dt>
        <dd>
          <b className={`${a.big} ${a.flat}`} data-figure="trades">
            {f.number(record.trades)}
          </b>
          <span className={a.small}>{t('cardDays', { days: Math.max(1, record.days) })}</span>
        </dd>
      </div>
    </dl>
  );
}

/**
 * rxn.gg/bots/<id>: one bot read the way a bot page is read.
 *
 * - **The head:** its market's mark, its name, its author, how long it has traded, whether its grid rests orders on the
 *   venue now and its last fill, and its marks — from fills (or made-up, on this machine), its side, its leverage.
 * - **The first screen:** three numbers — its result after every fee, its deepest drop the same size, its trades and
 *   days — over one curve of its result, and one button beside them: «Start a copy» (`CopyPanel`). A record that is
 *   not whole says why beside them; one whose figures cannot be trusted (`shown`) shows none at all.
 * - **Folded:** what it does in words, its numbers whole (closed, held at the mark, fees and RXN's part, funding, the
 *   money its shares are of, fills outside its grid, fees on $1 000 a month, since when, its last fill, its account), how
 *   copies work — the author's share, and that the past promises nothing — and its author's say over the page.
 * - **More bots:** the shelf without this one.
 * - **Not public**: never signed by its author, or taken down — the route answers 404 and draws nothing of it; its
 *   author's door is a page of its own (`AuthorPage`).
 *
 * Every number is the engine's (`engine/bot-record.ts`), read from its account's fills from the first and checked
 * against its account (`lib/follow/record.ts`); a record not read is said so, never a zero.
 */
export function BotPage({ locale, listing, record, sample, shareBps, others, server = 'off', now = Date.now() }: { locale: Locale; listing: BotListing; record: (BotRecord & { readAt?: number }) | null; sample: boolean; shareBps: number; others: readonly ShelfCard[]; server?: ServerMode; now?: number }) {
  const t = getT(locale, 'arenaBots');
  const f = getFormat(locale);
  const name = t('name', { coin: listing.coin });
  const author = listing.author === null ? t('byRxn') : t('by', { who: shortAddress(listing.author) });
  /* From the account's first fill; stopped — up to its last. */
  const from = record?.from ?? listing.since;
  const stoppedAt = record?.running === false && record.lastAt !== null ? record.lastAt : null;
  const days = Math.max(1, Math.floor(((stoppedAt ?? now) - from) / 86_400_000));
  const share = listing.author === null ? 0 : shareBps;
  /* Every gap says why, a mark not read too: a record whose figures are hidden never stands without its reason. While
     its history is still read, that is all there is to say. */
  const notes: readonly RecordGap[] = record ? (record.gaps.includes('READING') ? ['READING'] : record.gaps) : [];
  /* The last record standing in for one not read now: said with how long ago it was read. */
  const readAgo = record?.readAt !== undefined && now - record.readAt >= READ_AGO_MS ? Math.max(1, Math.floor((now - record.readAt) / 60_000)) : null;
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="bots" back={BOTS_PAGE_PATH} wallet={<PortfolioWallet />} />
      <PortfolioRoot />
      <ArenaWordsProvider words={messagesOf(locale).arenaBots}>
      <main className={a.main} data-bot-page={listing.id}>
        <p className={a.crumbs}>
          <a href={localePath(locale, BOTS_PAGE_PATH)}>{t('eyebrow')}</a> / {name}
        </p>
        <header className={a.head}>
          <Coin coin={listing.coin} size={48} />
          <div className={a.title}>
            <h1 className={a.h1}>{name}</h1>
            <p className={a.byline}>
              {author} · {stoppedAt === null ? t('running', { days }) : t('ran', { days })}
              {record ? (
                <>
                  {' · '}
                  <span className={record.running === false ? a.down : undefined} data-bot-running={String(record.running)}>
                    {t('stateNow', { state: record.running === null ? 'unknown' : record.running ? 'yes' : 'no' })}
                  </span>
                  {record.lastAt !== null ? ` · ${t('lastFillOn', { day: dayOf(f, record.lastAt) })}` : null}
                </>
              ) : null}
            </p>
          </div>
          <ul className={a.tags}>
            {sample ? (
              <li className={a.tag} data-tone="sample">
                {t('sample')}
                <Info label={t('sample')} wide align="end">
                  {t('sampleAbout')}
                </Info>
              </li>
            ) : (
              <li className={a.tag} data-tone="live">
                {t('fromFills')}
                <Info label={t('fromFills')} wide align="end">
                  {t('fromFillsAbout', { base: record ? f.usd(record.base, { maximumFractionDigits: 0 }) : '—' })}
                </Info>
              </li>
            )}
            <li className={a.tag} data-side={listing.rule.side}>
              {t('side', { side: listing.rule.side })}
            </li>
            <li className={a.tag}>{listing.rule.leverage}×</li>
          </ul>
        </header>

        <div className={a.layout}>
          <section className={a.perf} aria-label={t('result')}>
            {record === null ? (
              <p className={a.note} data-tone="warn">
                {t('unread')}
              </p>
            ) : record.shown ? (
              <>
                <Figures record={record} t={t} f={f} />
                {record.fills === 0 ? <p className={a.note}>{t('noTrades')}</p> : null}
                <Curve points={record.curve} id={`curve-${listing.id}`} from={dayOf(f, from)} to={dayOf(f, now)} label={t('chart', { day: dayOf(f, from) })} />
              </>
            ) : (
              <p className={a.note} data-tone="warn" data-record-hidden="">
                {t('notShown')}
              </p>
            )}
            {readAgo !== null ? (
              <p className={a.note} data-record-read-ago={readAgo}>
                {t('readAgo', { minutes: readAgo })}
              </p>
            ) : null}
            {notes.map((gap) => (
              <p key={gap} className={a.note} data-tone="warn" data-record-gap={gap}>
                {gapWords(gap, record!, listing, t, f)}
              </p>
            ))}
            {record?.running === false ? (
              <p className={a.note} data-tone="warn">
                {t('notRunning')}
              </p>
            ) : null}
          </section>

          <aside className={a.side}>
            <CopyPanel server={server} bot={{ id: listing.id, author: listing.author, coin: listing.coin, rule: listing.rule, monthFees: record?.shown ? (record.monthFees?.total ?? null) : null, shareBps: share }} />
          </aside>

          <div className={a.rest}>
            <details className={a.fold}>
              <summary>{t('what')}</summary>
              <div className={a.foldBody}>
                {ruleWords(listing, t, f).map((line) => (
                  <p key={line}>{line}</p>
                ))}
                <p>{t('copyRuns')}</p>
              </div>
            </details>
            {record?.shown ? (
              <details className={a.fold}>
                <summary>{t('numbers')}</summary>
                <div className={a.foldBody}>
                  <dl className={a.rows}>
                    <div>
                      <dt>{t('closed')}</dt>
                      <dd className={toneOf(record.realised)}>{signedUsd(f, record.realised)}</dd>
                    </div>
                    <div>
                      <dt>{t('held')}</dt>
                      <dd className={record.open === null ? undefined : toneOf(record.open)}>{record.open === null ? '—' : signedUsd(f, record.open)}</dd>
                    </div>
                    <div>
                      <dt>{t('feesPaid')}</dt>
                      <dd>
                        {signedUsd(f, -record.fees)}
                        <small>
                          {t('feesRxn')} {cents(f, record.rxnFees)}
                        </small>
                      </dd>
                    </div>
                    <div>
                      <dt>{t('funding')}</dt>
                      <dd className={toneOf(record.funding)}>{signedUsd(f, record.funding)}</dd>
                    </div>
                    {record.elsewhere.markets.length > 0 ? (
                      <div>
                        <dt>{t('elsewhereRow', { markets: record.elsewhere.markets.join(', ') })}</dt>
                        <dd className={record.elsewhere.net === null ? undefined : toneOf(record.elsewhere.net)} data-record-elsewhere="">
                          {record.elsewhere.net === null ? '—' : signedUsd(f, record.elsewhere.net)}
                        </dd>
                      </div>
                    ) : null}
                    <div>
                      <dt>
                        {t('money')}
                        <Info label={t('money')} wide>
                          {t('moneyAbout', { from: record.baseFrom, leverage: record.leverageUsed })}
                        </Info>
                      </dt>
                      <dd data-record-base={record.baseFrom}>{f.usd(record.base, { maximumFractionDigits: 0 })}</dd>
                    </div>
                    {record.outsideFills > 0 ? (
                      <div>
                        <dt>{t('outsideRow')}</dt>
                        <dd className={a.down}>{f.number(record.outsideFills)}</dd>
                      </div>
                    ) : null}
                    {record.monthFees ? (
                      <div>
                        <dt>
                          {t('feesMonth')}
                          <Info label={t('feesMonth')} wide>
                            {t('feesMonthAbout')}
                          </Info>
                        </dt>
                        <dd>{cents(f, record.monthFees.total)}</dd>
                      </div>
                    ) : null}
                    <div>
                      <dt>{t('since')}</dt>
                      <dd data-record-from={record.from}>{dayOf(f, record.from)}</dd>
                    </div>
                    {record.lastAt !== null ? (
                      <div>
                        <dt>{t('lastFill')}</dt>
                        <dd>{dayOf(f, record.lastAt)}</dd>
                      </div>
                    ) : null}
                    <div>
                      <dt>{t('account')}</dt>
                      <dd>
                        {sample ? (
                          shortAddress(listing.account)
                        ) : (
                          <a className={a.link} href={`${HL.app}/explorer/address/${listing.account}`} target="_blank" rel="noopener noreferrer">
                            {shortAddress(listing.account)}
                          </a>
                        )}
                      </dd>
                    </div>
                  </dl>
                </div>
              </details>
            ) : null}
            <details className={a.fold}>
              <summary>{t('copies')}</summary>
              <div className={a.foldBody}>
                <p>{listing.author === null ? t('shareRxn') : share > 0 ? t('shareSome', { share: f.percent(share / 10_000, { maximumFractionDigits: 2 }) }) : t('shareNone')}</p>
                <p>{t('past')}</p>
              </div>
            </details>
            {listing.author !== null && !sample ? <AuthorDoor id={listing.id} /> : null}
          </div>
        </div>

        <Shelf cards={others} title={t('more')} id="more-bots" sample={sample} />
      </main>
      </ArenaWordsProvider>
      <SiteFooter locale={locale} />
    </div>
  );
}

/** The page's words to a search and a preview, in its language, with its address in every other. */
export function botMetadata(locale: Locale, listing: BotListing | null, status: PageStatus = 'public'): Metadata {
  const t = getT(locale, 'arenaBots');
  if (!listing || status !== 'public') return { title: t('meta.missing'), robots: { index: false } };
  const path = botPath(listing.id);
  const url = localePath(locale, path);
  const others = LIVE_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  const title = t('meta.title', { coin: listing.coin });
  const description = t('meta.description', { coin: listing.coin, side: listing.rule.side });
  return {
    title,
    description,
    alternates: { canonical: url, ...(LIVE_LOCALES.length > 1 ? { languages: languagesOf(path) } : {}) },
    openGraph: { type: 'website', url, siteName: 'RXN', title, description, locale: LOCALE_INFO[locale].og, ...(others.length ? { alternateLocale: others } : {}) },
  };
}
