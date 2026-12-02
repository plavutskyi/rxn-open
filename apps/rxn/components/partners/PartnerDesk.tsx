'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import { useFormat, useLocale, useT } from '@/i18n/client';
import type { Format } from '@/i18n/format';
import type { T } from '@/i18n/t';
import { payoutLineOf } from '@/lib/partners/board';
import { signAndSend, type PartnerView, type Signer } from '@/lib/partners/client';
import { clubAskable, REVIEW_DAYS, type ClubView } from '@/lib/partners/club-view';
import { OPEN_COUNTRIES } from '@/lib/creator-program/rules';
import { creatorAskable, type CreatorView } from '@/lib/creator-program/view';
import { codeOf } from '@/lib/partners/code';
import type { Desk, DeskFigures, DeskPeriod, DeskStep } from '@/lib/partners/desk';
import { PARTNER, PARTNER2 } from '@/lib/partners/rules';
import { Board, usd } from './Board';
import { ShareCard } from './ShareCard';
import { ShareLinks } from './ShareLinks';
import { PayClaim } from './PayClaim';
import s from '../account/page.module.css';
import d from './desk.module.css';

/**
 * The partner's desk on rxn.gg/referrals once they signed in (`lib/partners/desk.ts`): the link and three figures with
 * one button over the page — the people bound to the link, their volume over 30 days and the partner's part of the fee —
 * and the rest a tap away, one row each: the steps of the people who came by the link, the volume and fee of a day, 7
 * and 30 days (the weekly statement's figures to the day it covers, an estimate after it, and the page says which), the
 * payouts dated by their statement, the links and card to share (each link tagged with its place), the community page
 * (and RXN's reason when it was sent back) and the weekly statements. A figure whose days are not read yet says
 * «Updating», never a zero. Only the partner's own sums and counts reach this page.
 */

type Who = Readonly<{ address: string; provider: Signer }>;

const PERIODS: readonly DeskPeriod[] = ['d1', 'd7', 'd30'];

const dayOf = (f: Format, day: string) => f.date(`${day}T00:00:00Z`, { month: 'short', day: 'numeric', timeZone: 'UTC' });

function Chevron() {
  return (
    <svg className={d.chev} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

/** One row that opens: its name, a quiet figure on the right, and what it holds; open from the start when the address names it. */
function Row({ title, peek, id, children }: { title: string; peek?: ReactNode; id?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (id && ref.current && window.location.hash === `#${id}`) {
      ref.current.open = true;
      ref.current.scrollIntoView({ block: 'start' });
    }
  }, [id]);
  return (
    <details ref={ref} id={id} className={`${s.card} ${d.row}`}>
      <summary>
        <span className={d.title}>{title}</span>
        {peek !== undefined && peek !== null && <span className={d.peek}>{peek}</span>}
        <Chevron />
      </summary>
      <div className={d.body}>{children}</div>
    </details>
  );
}

function Updating() {
  const t = useT('partners');
  return <span className={d.updating}>{t('desk.updating')}</span>;
}

function CopyLink({ link }: { link: string }) {
  const t = useT('partners');
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={`${s.go} ${d.copy}`}
      onClick={() => {
        void navigator.clipboard
          ?.writeText(link)
          .then(() => {
            setDone(true);
            setTimeout(() => setDone(false), 1_600);
          })
          .catch(() => {});
      }}
    >
      {done ? t('desk.copied') : t('desk.copy')}
    </button>
  );
}

/** The link and the three figures: what a partner looks for first, and the one thing to do. */
function Top({ view, desk, address, onView }: { view: PartnerView; desk: Desk | null; address: string; onView: (view: PartnerView) => void }) {
  const t = useT('partners');
  const f = useFormat();
  const partner = view.partner!;
  const d30 = desk?.figures.d30 ?? null;
  const people = desk?.referees ?? view.counts?.joins ?? 0;
  const share = f.percent((desk?.shareBps ?? partner.shareBps) / 10_000);
  return (
    <section className={`${s.card} ${d.top}`} aria-label={t('card.yourLink')}>
      <div className={d.linkBar}>
        <div className={d.linkName}>
          <span className={d.link}>{partner.link.replace(/^https:\/\//, '')}</span>
          <span className={s.tag}>{share}</span>
        </div>
        <CopyLink link={partner.link} />
      </div>
      {partner.revoked && <p className={s.wrong}>{t('linked.revoked')}</p>}
      <dl className={d.figures}>
        <div className={d.figure}>
          <dt>{t('desk.people')}</dt>
          <dd className={d.value}>{f.number(people)}</dd>
          <dd className={d.line}>{desk ? t('desk.peopleLine', { traded: desk.traded }) : t('desk.updatingLine')}</dd>
        </div>
        <div className={d.figure}>
          <dt>{t('desk.volume')}</dt>
          <dd className={d.value}>{d30 ? usd(f, d30.volumeMicro) : <Updating />}</dd>
          <dd className={d.line}>{d30 ? t('desk.through', { day: dayOf(f, d30.to) }) : t('desk.updatingLine')}</dd>
        </div>
        <div className={d.figure}>
          <dt>{t('desk.share')}</dt>
          <dd className={`${d.value} ${d30 ? d.hot : ''}`}>{d30 ? usd(f, d30.earnedMicro) : <Updating />}</dd>
          <dd className={d.line}>{d30 ? t('desk.shareLine', { share, fees: usd(f, d30.feesMicro) }) : t('desk.updatingLine')}</dd>
        </div>
      </dl>
      {desk?.step && <StepLine step={desk.step} />}
      {/* «Claim» in sight, not inside a row folded shut: once owed the least payout, or once asked. */}
      <PayClaim view={view} address={address} onAsked={(asked) => onView({ ...view, asked })} />
    </section>
  );
}

/** The second rules: the step the partner is on, the next rung and when it is counted again, and what makes a trader active. */
function StepLine({ step }: { step: DeskStep }) {
  const t = useT('partners');
  const f = useFormat();
  const day = dayOf(f, new Date(step.nextCountAt).toISOString().slice(0, 10));
  const share = f.percent(step.shareBps / 10_000);
  const head = step.active === null ? t('desk.step.first', { share, day }) : t('desk.step.line', { share, active: step.active });
  const next = step.active === null ? null : step.next ? t('desk.step.next', { share: f.percent(step.next.bps / 10_000), need: step.next.active, day }) : t('desk.step.top', { day });
  return (
    <p className={d.rung}>
      <b>{head}</b>
      {next ? ` · ${next}` : ''}
      <br />
      {t('desk.step.what', { usd: usd(f, PARTNER2.active.fundedMicro), days: PARTNER2.active.days, window: PARTNER2.active.windowDays })}
    </p>
  );
}

type Step = readonly [label: string, n: number];

/** The steps: from the count of places over 30 days where it runs; else what the programme counts itself, to date. */
function stepsOf(t: T<'partners'>, view: PartnerView, desk: Desk | null): Readonly<{ days: boolean; list: readonly Step[] }> {
  if (desk?.steps)
    return {
      days: true,
      list: [
        [t('desk.steps.opened'), desk.steps.opened],
        [t('desk.steps.wallet'), desk.steps.wallet],
        [t('desk.steps.funded'), desk.steps.funded],
        [t('desk.steps.traded'), desk.steps.traded],
      ],
    };
  return {
    days: false,
    list: [
      [t('desk.steps.opened'), desk?.clicks ?? view.counts?.clicks ?? 0],
      [t('desk.steps.joined'), desk?.joins ?? view.counts?.joins ?? 0],
      [t('desk.steps.traded'), desk?.traded ?? 0],
    ],
  };
}

function Steps({ days, list }: Readonly<{ days: boolean; list: readonly Step[] }>) {
  const t = useT('partners');
  const f = useFormat();
  const top = Math.max(1, list[0]?.[1] ?? 0);
  return (
    <>
      <p className={d.caption}>{days ? t('desk.steps.days') : t('desk.steps.all')}</p>
      <ol className={d.funnel} style={{ ['--n' as string]: list.length }}>
        {list.map(([label, n], i) => {
          const before = i > 0 ? list[i - 1]![1] : 0;
          return (
            <li key={label} className={d.step}>
              <b>{f.number(n)}</b>
              <span>{label}</span>
              {i > 0 && <small>{before > 0 ? t('desk.steps.rate', { rate: f.percent(Math.min(1, n / before), { maximumFractionDigits: 0 }) }) : ' '}</small>}
              <i className={d.bar} style={{ width: `${Math.max(2, Math.round((n / top) * 100))}%` }} aria-hidden="true" />
            </li>
          );
        })}
      </ol>
    </>
  );
}

function Money({ desk }: { desk: Desk | null }) {
  const t = useT('partners');
  const f = useFormat();
  const [period, setPeriod] = useState<DeskPeriod>('d7');
  const fig: DeskFigures | null = desk?.figures[period] ?? null;
  const cell = (label: string, value: string | null, hot = false) => (
    <div>
      <dt>{label}</dt>
      <dd className={hot && value ? d.hot : undefined}>{value ?? <Updating />}</dd>
    </div>
  );
  return (
    <>
      <div className={d.moneyHead}>
        <div className={s.seg} role="group" aria-label={t('desk.money.title')}>
          {PERIODS.map((p) => (
            <button key={p} type="button" aria-pressed={p === period} onClick={() => setPeriod(p)}>
              {t(`desk.money.${p}`)}
            </button>
          ))}
        </div>
        <span className={d.caption}>{fig ? (fig.from === fig.to ? dayOf(f, fig.to) : t('desk.money.range', { from: dayOf(f, fig.from), to: dayOf(f, fig.to) })) : t('desk.updatingLine')}</span>
      </div>
      <dl className={d.mini}>
        {cell(t('desk.money.volume'), fig ? usd(f, fig.volumeMicro) : null)}
        {cell(t('desk.money.fees'), fig ? usd(f, fig.feesMicro) : null)}
        {cell(t('desk.money.share'), fig ? usd(f, fig.earnedMicro) : null, true)}
        {cell(t('desk.money.traders'), fig ? f.number(fig.traders) : null)}
      </dl>
      {fig && fig.statedTo !== null && <p className={d.note}>{t('desk.money.stated', { day: dayOf(f, fig.statedTo) })}</p>}
      {fig && fig.gaps > 0 && <p className={d.note}>{t('desk.money.gaps', { n: fig.gaps })}</p>}
      {fig && fig.hidden > 0 && <p className={d.note}>{t('desk.money.hidden', { n: fig.hidden })}</p>}
      {desk && desk.waiting > 0 && <p className={d.note}>{t('desk.money.waiting', { n: desk.waiting })}</p>}
      {desk && desk.ended > 0 && desk.months !== null && <p className={d.note}>{t('desk.money.ended', { n: desk.ended, months: desk.months })}</p>}
      <p className={d.note}>{t('desk.money.note')}</p>
    </>
  );
}

function Payouts({ view }: { view: PartnerView }) {
  const t = useT('partners');
  const f = useFormat();
  const list = view.payouts ?? [];
  // The sum still to be paid, dated by the statement it comes from; a Monday only while that statement is the one due.
  const line = payoutLineOf(view.stats, view.partner?.revoked === true, Date.now());
  return (
    <>
      {line.kind === 'none' ? (
        // No statement of the partner's yet: said only while no payout was made either.
        !list.length && <p className={d.caption}>{t('desk.payouts.noStatement')}</p>
      ) : (
        <>
          <p className={d.caption}>
            {t('desk.payouts.owed', { owed: usd(f, line.owedMicro), day: dayOf(f, line.asOf) })}
            {line.nextOn !== null ? ` · ${t('desk.payouts.next', { day: dayOf(f, new Date(line.nextOn).toISOString().slice(0, 10)) })}` : ''}
          </p>
          {!line.fresh && <p className={d.note}>{t('desk.payouts.late')}</p>}
        </>
      )}
      {list.length ? (
        <ol className={d.list}>
          {list.map((p) => (
            <li key={p.tx}>
              <span>{f.date(p.at, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}</span>
              <b>{usd(f, p.micro)}</b>
              {/^0x[0-9a-f]{64}$/i.test(p.tx) ? (
                <a className={s.dim} href={`https://app.hyperliquid.xyz/explorer/tx/${p.tx}`} target="_blank" rel="noopener noreferrer">
                  {t('desk.payouts.tx')} ↗
                </a>
              ) : (
                <span className={s.dim}>{t('desk.payouts.tx')}</span>
              )}
            </li>
          ))}
        </ol>
      ) : (
        line.kind !== 'none' && <p className={d.note}>{t('desk.payouts.none', { min: usd(f, PARTNER.payoutMinMicro) })}</p>
      )}
    </>
  );
}

/** A page asked for, as it stands: its name and state, its address, and what comes next. */
function ClubState({ club }: { club: ClubView }) {
  const t = useT('partners');
  const f = useFormat();
  const where = `rxn.gg${club.path}`;
  const until = club.endsAt !== null ? dayOf(f, new Date(club.endsAt - 1).toISOString().slice(0, 10)) : '';
  const line =
    club.state === 'live'
      ? t('desk.club.liveLine', { day: until })
      : club.state === 'review'
        ? t('desk.club.reviewLine')
        : club.state === 'ended'
          ? t('desk.club.endedLine', { day: until })
          : club.state === 'returned'
            ? t('desk.club.returnedLine')
            : club.state === 'removed'
              ? t('desk.club.removedLine')
              : t('desk.club.expiredLine', { days: REVIEW_DAYS });
  return (
    <div className={d.club}>
      <div className={d.clubHead}>
        <b>{club.name}</b>
        <span className={`${s.chip} ${d.state}`}>
          <span className={`${s.dot} ${club.state === 'live' ? '' : s.look}`} aria-hidden="true" />
          {t(`desk.club.${club.state}`)}
        </span>
      </div>
      <p className={d.mono}>{where}</p>
      <p className={d.note}>{line}</p>
      {club.state === 'returned' && club.reason && <p className={d.reason}>{t('desk.club.reason', { reason: club.reason })}</p>}
      {(club.state === 'live' || club.state === 'ended') && (
        <a className={s.ghost} href={club.path} target="_blank" rel="noopener noreferrer">
          {t('desk.club.open')} ↗
        </a>
      )}
    </div>
  );
}

/**
 * The community page: asked for here with a signature, in review until RXN turns it on or sends it back, then its
 * address. A page returned, one whose time ran out in review, or one whose competition ended leaves room for a new ask.
 */
function Club({ view, who, onView }: { view: PartnerView; who: Who; onView: (view: PartnerView) => void }) {
  const t = useT('partners');
  const locale = useLocale();
  const club = view.club ?? null;
  const [name, setName] = useState('');
  // A first request offers the partner's own word; a next one starts empty, the last page's word being its competition's.
  const [word, setWord] = useState(club ? '' : (view.partner?.code ?? ''));
  const [lang, setLang] = useState<Locale>(locale);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const code = codeOf(word);
  const state = club ? <ClubState club={club} /> : null;
  if (club && !clubAskable(club)) return state;
  const send = async () => {
    if (!code || name.trim().length < 2) return;
    setBusy(true);
    setError(null);
    const sent = await signAndSend(who.provider, 'club', code, who.address, null, { name, lang });
    setBusy(false);
    if (sent.ok && sent.view) onView(sent.view);
    else if (!sent.ok) setError(sent.reason === 'noLink' || sent.reason === 'pageTaken' || sent.reason === 'pageLive' || sent.reason === 'pageName' || sent.reason === 'stale' ? t(`desk.club.errors.${sent.reason}`) : sent.code ? t(`errors.${sent.code}`) : sent.error);
  };
  return (
    <>
      {state ?? <p className={d.lead}>{t('desk.club.line')}</p>}
      <form
        className={d.form}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <label className={d.field}>
          <span>{t('desk.club.name')}</span>
          <input className={s.input} value={name} onChange={(e) => setName(e.target.value.slice(0, 60))} placeholder={t('desk.club.example')} autoComplete="off" required minLength={2} maxLength={60} />
        </label>
        <label className={d.field}>
          <span>{t('desk.club.code')}</span>
          <span className={d.prefixed}>
            <span aria-hidden="true">rxn.gg/c/</span>
            <input className={s.input} value={word} onChange={(e) => setWord(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 20))} autoComplete="off" spellCheck={false} required aria-invalid={word !== '' && !code} />
          </span>
        </label>
        <label className={d.field}>
          <span>{t('desk.club.lang')}</span>
          <select className={s.input} value={lang} onChange={(e) => setLang(e.target.value as Locale)}>
            {LIVE_LOCALES.map((l) => (
              <option key={l} value={l}>
                {LOCALE_INFO[l].name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={s.ghost} disabled={busy || !code || name.trim().length < 2}>
          {busy ? t('desk.club.sending') : t('desk.club.send')}
        </button>
      </form>
      {error && <p className={s.wrong}>{error}</p>}
      <p className={d.note}>{t('desk.club.fine')}</p>
    </>
  );
}

/** Where the creator programme stands for this partner: the state, RXN's reason when sent back, and once in, the traders who count. */
function CreatorState({ creator }: { creator: CreatorView }) {
  const t = useT('partners');
  const f = useFormat();
  const since = creator.since !== null ? dayOf(f, new Date(creator.since).toISOString().slice(0, 10)) : '';
  const line = creator.state === 'in' ? t('desk.creator.acceptedLine', { day: since }) : creator.state === 'review' ? t('desk.creator.reviewLine') : t('desk.creator.returnedLine');
  const label = creator.state === 'in' ? t('desk.creator.accepted') : creator.state === 'review' ? t('desk.creator.review') : t('desk.creator.returned');
  return (
    <div className={d.club}>
      <div className={d.clubHead}>
        <b>{creator.channel.replace(/^https:\/\//, '')}</b>
        <span className={s.chip}>
          <span className={`${s.dot} ${creator.state === 'in' ? '' : s.look}`} aria-hidden="true" />
          {label}
        </span>
      </div>
      <p className={d.lead}>{line}</p>
      {creator.state === 'in' && creator.qualified !== null && (
        <p className={d.lead}>
          <b>{t('desk.creator.qualified', { n: creator.qualified })}</b>
          {' · '}
          {creator.earnedMicro !== null ? t('desk.creator.earned', { amount: usd(f, creator.earnedMicro) }) : t('desk.creator.agreement')}
        </p>
      )}
      {creator.state === 'returned' && creator.reason && <p className={d.reason}>{t('desk.creator.reason', { reason: creator.reason })}</p>}
    </div>
  );
}

const CREATOR_ERRORS = new Set(['noLink', 'channel', 'country', 'contact', 'closed', 'xHere', 'accepted', 'stale']);

/**
 * The creator programme: applied for here with the link's wallet — the main channel, the country the creator
 * lives in, a contact — in review until RXN lets them in or sends it back with a reason; once in, the traders who count.
 */
function Creator({ view, who, onView }: { view: PartnerView; who: Who; onView: (view: PartnerView) => void }) {
  const t = useT('partners');
  const locale = useLocale();
  const creator = view.creator ?? null;
  const [channel, setChannel] = useState(creator?.channel ?? '');
  const [country, setCountry] = useState(creator?.country ?? '');
  const [contact, setContact] = useState(creator?.contact ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const countries = useMemo(() => {
    const intl = LOCALE_INFO[locale].intl;
    let names: Intl.DisplayNames | null = null;
    try {
      names = new Intl.DisplayNames([intl], { type: 'region' });
    } catch {
      names = null;
    }
    return OPEN_COUNTRIES.map((c) => [c, names?.of(c) ?? c] as const).sort((a, b) => a[1].localeCompare(b[1], intl));
  }, [locale]);
  const state = creator ? <CreatorState creator={creator} /> : null;
  const about = (
    <a className={d.note} href={localePath(locale, '/creators')} target="_blank" rel="noopener">
      {t('desk.creator.about')} ↗
    </a>
  );
  if (creator && !creatorAskable(creator))
    return (
      <>
        {state}
        {about}
      </>
    );
  const ready = channel.trim().length >= 6 && country !== '' && contact.trim().length >= 3;
  const send = async () => {
    if (!ready || !view.partner) return;
    setBusy(true);
    setError(null);
    const sent = await signAndSend(who.provider, 'creator', view.partner.code, who.address, null, null, { channel: channel.trim(), country, contact: contact.trim() });
    setBusy(false);
    if (sent.ok && sent.view) onView(sent.view);
    else if (!sent.ok) setError(sent.reason && CREATOR_ERRORS.has(sent.reason) ? t(`desk.creator.errors.${sent.reason}` as 'desk.creator.errors.channel') : sent.code ? t(`errors.${sent.code}`) : sent.error);
  };
  return (
    <>
      {state ?? <p className={d.lead}>{t('desk.creator.line')}</p>}
      <form
        className={d.form}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <label className={d.field}>
          <span>{t('desk.creator.channel')}</span>
          <input className={s.input} value={channel} onChange={(e) => setChannel(e.target.value.slice(0, 120))} placeholder={t('desk.creator.channelHint')} autoComplete="url" inputMode="url" spellCheck={false} required />
        </label>
        <label className={d.field}>
          <span>{t('desk.creator.country')}</span>
          <select className={s.input} value={country} onChange={(e) => setCountry(e.target.value)} required>
            <option value="">{t('desk.creator.pick')}</option>
            {countries.map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className={d.field}>
          <span>{t('desk.creator.contact')}</span>
          <input className={s.input} value={contact} onChange={(e) => setContact(e.target.value.slice(0, 80))} placeholder={t('desk.creator.contactHint')} autoComplete="off" spellCheck={false} required />
        </label>
        <button type="submit" className={s.ghost} disabled={busy || !ready}>
          {busy ? t('desk.creator.sending') : t('desk.creator.send')}
        </button>
      </form>
      {error && <p className={s.wrong}>{error}</p>}
      <p className={d.note}>{t('desk.creator.fine')}</p>
      {about}
    </>
  );
}

export function PartnerDesk({ view, who, onView, widgets }: { view: PartnerView; who: Who; onView: (view: PartnerView) => void; widgets: ReactNode }) {
  const t = useT('partners');
  const f = useFormat();
  const desk = view.desk ?? null;
  const steps = stepsOf(t, view, desk);
  const d30 = desk?.figures.d30 ?? null;
  const paid = (view.payouts ?? []).reduce((a, p) => a + p.micro, 0);
  const club = view.club ?? null;
  return (
    <>
      <Top view={view} desk={desk} address={who.address} onView={onView} />
      <div className={d.rows}>
        <Row title={t('desk.steps.title')} peek={steps.list.map(([, n]) => f.number(n)).join(' → ')}>
          <Steps days={steps.days} list={steps.list} />
        </Row>
        <Row title={t('desk.money.title')} peek={d30 ? `${usd(f, d30.volumeMicro)} · ${t('desk.money.d30')}` : t('desk.updating')}>
          <Money desk={desk} />
        </Row>
        <Row title={t('desk.payouts.title')} peek={paid > 0 ? t('desk.payouts.total', { total: usd(f, paid) }) : null}>
          <Payouts view={view} />
        </Row>
        <Row title={t('desk.card.title')} peek="X · Telegram · LinkedIn">
          <div className={d.share}>
            <ShareLinks link={view.partner!.link} />
            <ShareCard link={view.partner!.link} />
          </div>
        </Row>
        <Row title={t('desk.club.title')} peek={club ? t(`desk.club.${club.state}`) : null}>
          <Club view={view} who={who} onView={onView} />
        </Row>
        {view.creator !== undefined && (
          <Row id="creator" title={t('desk.creator.title')} peek={view.creator ? t(view.creator.state === 'in' ? 'desk.creator.accepted' : view.creator.state === 'review' ? 'desk.creator.review' : 'desk.creator.returned') : null}>
            <Creator view={view} who={who} onView={onView} />
          </Row>
        )}
        <Row title={t('desk.statements')}>
          <div className={d.plain}>
            <Board view={view} totals={false}>
              {null}
            </Board>
          </div>
        </Row>
        {widgets && (
          <Row title={t('desk.widgets')}>
            <div className={d.plain}>{widgets}</div>
          </Row>
        )}
      </div>
    </>
  );
}
