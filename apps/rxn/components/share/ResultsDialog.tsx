'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useLocale, useT } from '@/i18n/client';
import { mineFor } from '@/lib/partners/mine';
import { useMe } from '@/lib/points/me';
import { info, readAccountNow } from '@/lib/portfolio/read';
import { usePractice } from '@/lib/practice/store';
import { intentUrl, IMAGE_MOST_BYTES } from '@/lib/share/card';
import { FORMATS, type Ctx, type Faces } from '@/lib/share/draw';
import { drawResults, RESULT_FORMAT_IDS, type ResultFormat } from '@/lib/share/draw-results';
import { LINK_FORMAT, LINK_MOST_BYTES } from '@/lib/share/link';
import { forgetMine, keepMine, type MyLink } from '@/lib/share/mine';
import { tradesOf } from '@/lib/share/trades';
import { algosIn, averageValue, factsOf, PERIODS, resultsFile, resultsLink, resultsOf, resultsPost, resultsWords, spanOf, withVenueVolume, type Period, type ResultFacts, type ResultsLang, type ResultsView, type Scope } from '@/lib/share/results';
import { algoFrom, fundingFrom, practiceRecordOf, readPeriodFunding, readLive, windowOf, type LiveRecord } from '@/lib/share/results-read';
import { Info } from '../Info';
import { canCopy, codeOfLink, encode, facesReady, hasSheet, madeOf, type Win } from './canvas';
import s from './share.module.css';

/**
 * Where a results card's figures come from: an account on Hyperliquid (the terminal, Portfolio), the practice
 * account in this browser, or an agent's statements (its page: the spans its passport counted, ready made).
 */
export type ResultsSource =
  | Readonly<{ kind: 'live'; address: string; scope?: Scope; period?: Period }>
  | Readonly<{ kind: 'practice' }>
  | Readonly<{ kind: 'agent'; agent: string; weeks: number; spans: Readonly<{ weeks: ResultsView | null; all: ResultsView | null }> }>;

type Funding = Awaited<ReturnType<typeof readPeriodFunding>>;
type Choice = Period | 'weeks';

/**
 * Share results: the card of a period drawn in this browser from the record itself — the fills and funding as Hyperliquid
 * gives them, or the practice journal, or an agent's statements — in 4:5, 1:1 or X's wide 1.91:1, dollars only with
 * «Show $». «Post on X» puts the wide card on its own link, rxn.gg/s/<id>, exactly as the trade's card does:
 * only that picture and what it shows go to RXN; the link can be deleted here or on its page.
 */
export default function ResultsDialog({ source, onClose }: { source: ResultsSource; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const titleId = useId();
  const t = useT('results');
  const ts = useT('share');
  const locale = useLocale();
  const lang: ResultsLang = useMemo(() => ({ t, locale }), [t, locale]);
  const agent = source.kind === 'agent';
  const [period, setPeriod] = useState<Choice>(agent ? 'weeks' : source.kind === 'live' ? (source.period ?? '7d') : '7d');
  const [scope, setScope] = useState<Scope>(source.kind === 'live' ? (source.scope ?? 'account') : agent ? 'agent' : 'account');
  const [format, setFormat] = useState<ResultFormat>(LINK_FORMAT);
  const [usd, setUsd] = useState(false);
  const [faces, setFaces] = useState<Faces | null>(null);
  const [live, setLive] = useState<LiveRecord | null>(null);
  const [failed, setFailed] = useState(false);
  const [funding, setFunding] = useState<Funding | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [win, setWin] = useState<Win | null>(() => (typeof window === 'undefined' ? null : window));
  const [links, setLinks] = useState<ReadonlyMap<string, MyLink>>(new Map());
  const [making, setMaking] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const address = useMe((st) => st.address);
  // The practice journal, as this browser keeps it: read only when the card is practice's.
  const pStart = usePractice((st) => st.account.start);
  const pSince = usePractice((st) => st.since);
  const pLedger = usePractice((st) => st.ledger);
  const pCarried = usePractice((st) => st.carried);
  // What is still open: not in the result, said beside it on the card.
  const pOpen = usePractice((st) => Object.values(st.books).filter((b) => b.position).length);
  const pUnrealised = usePractice((st) => st.account.unrealised);
  /** The positions open now and their marks; undefined while read, null when they could not be read. */
  const [liveOpen, setLiveOpen] = useState<Readonly<{ count: number; unrealised: number; marks: Readonly<Record<string, number>> }> | null | undefined>(undefined);

  useEffect(() => {
    const dialog = box.current;
    if (dialog && !dialog.open) dialog.showModal();
    const doc = dialog?.ownerDocument ?? document;
    setWin((doc.defaultView as Win | null) ?? window);
    let on = true;
    void facesReady(doc).then((f) => on && setFaces(f));
    return () => {
      on = false;
    };
  }, []);

  // The live record, once: every fill Hyperliquid serves, the TWAPs' slices, the account's value over time.
  useEffect(() => {
    if (source.kind !== 'live') return;
    let on = true;
    setFailed(false);
    void readLive(source.address, (body) => info(body)).then(
      (r) => on && setLive(r),
      () => on && setFailed(true),
    );
    // The positions open now, with their PnL at the mark: when they cannot be read, the card says nothing of them.
    void readAccountNow(source.address).then(
      (acc) => on && setLiveOpen(acc ? { count: acc.positions.length, unrealised: acc.positions.reduce((a, p) => a + (p.pnl ?? 0), 0), marks: Object.fromEntries(acc.positions.filter((p) => p.mark !== null).map((p) => [p.coin, p.mark!])) } : null),
      () => on && setLiveOpen(null),
    );
    return () => {
      on = false;
    };
  }, [source, attempt]);

  // The earliest opening of a trade the period closes: its funding from its first hour.
  const opened = useMemo(() => {
    if (!live || period === 'weeks') return null;
    const start = PERIODS.includes(period) && period !== 'all' ? live.at - { '24h': 1, '7d': 7, '30d': 30 }[period] * 86_400_000 : 0;
    const starts = tradesOf(live.fills).filter((t) => !t.open && t.lastAt >= start).map((t) => t.openedAt);
    return starts.length ? Math.min(...starts) : null;
  }, [live, period]);
  // An algorithm's card holds no funding: none is read for it.
  const algoScope = scope !== 'account' && scope !== 'agent';
  const needFrom = live && period !== 'weeks' && !algoScope ? fundingFrom(period, live.at, live.fills[0]?.time ?? null) : null;
  /** Whether a funding read serves this period: its very own, or a whole one that covers its span and its trades' openings. */
  const serves = (f: Funding | null): boolean =>
    f !== null && needFrom !== null && ((f.start === needFrom && f.opened === opened) || (!f.partial && !f.winsPartial && f.start <= needFrom && (opened === null || opened >= needFrom || (f.opened !== null && f.opened <= opened))));
  useEffect(() => {
    if (source.kind !== 'live' || !live || needFrom === null) return;
    if (serves(funding)) return;
    let on = true;
    void readPeriodFunding(source.address, (body) => info(body), needFrom, opened, live.at).then(
      (f) => on && setFunding(f),
      () => on && setFailed(true),
    );
    return () => {
      on = false;
    };
  }, [source, live, needFrom, opened, funding]);

  /** The figures of the period and scope chosen; undefined while read, null when there is nothing in it. */
  const view: ResultsView | null | undefined = useMemo(() => {
    if (source.kind === 'agent') return period === 'weeks' ? source.spans.weeks : source.spans.all;
    if (period === 'weeks') return null;
    if (source.kind === 'practice') {
      const rec = practiceRecordOf({ start: pStart, since: pSince, ledger: pLedger, carried: pCarried });
      const now = Date.now();
      const span = spanOf(period, now, rec.fills[0]?.time ?? null);
      return resultsOf({ scope: 'account', period, practice: true, fills: rec.fills, funding: rec.funding, now, readFrom: rec.readFrom, base: rec.balanceAt(Math.max(span.from, rec.readFrom)), baseKind: 'balance', open: { count: pOpen, unrealised: pUnrealised } });
    }
    const fundingReady = algoScope || serves(funding);
    if (!live || liveOpen === undefined || !fundingReady) return undefined;
    const sc = scope === 'agent' ? 'account' : scope;
    const first = resultsOf({ scope: sc, period, practice: false, fills: live.fills, funding: algoScope || !funding ? [] : funding.rows, fundingPartial: !algoScope && !!funding?.partial, winsPartial: !algoScope && !!funding?.winsPartial, now: live.at, readFrom: algoFrom(sc, live), base: null, baseKind: null, open: liveOpen, marks: liveOpen?.marks });
    if (!first) return null;
    const points = windowOf(live.portfolio, period);
    const base = points ? averageValue(points, first.from, first.to) : null;
    /* The volume the portfolio says, not a second sum of the fills. */
    return withVenueVolume({ ...first, base, baseKind: base !== null ? 'account' : null }, live.portfolio);
  }, [source, period, scope, algoScope, opened, pStart, pSince, pLedger, pCarried, pOpen, pUnrealised, live, liveOpen, funding, needFrom]);

  const algos = useMemo(() => (source.kind === 'live' && live && period !== 'weeks' ? algosIn(live.fills, period, live.at, live.readFrom) : []), [source, live, period]);
  const scopes: readonly Scope[] = useMemo(() => (source.kind === 'live' ? ['account', ...algos] : []), [source, algos]);
  // A scope with no fills in the period goes back to the whole account.
  useEffect(() => {
    if (source.kind === 'live' && live && scope !== 'account' && !scopes.includes(scope)) setScope('account');
  }, [source, live, scope, scopes]);

  /* A trader with a partner link of their own: the card's link carries its code. Never on practice. */
  const via = source.kind === 'practice' ? null : codeOfLink(mineFor(address));
  const facts: ResultFacts | null = view ? factsOf(view, { usd, via, agent: source.kind === 'agent' ? source.agent : null }) : null;
  const words = facts ? resultsWords(facts, lang) : null;

  /** The card in `shape` on `el`; false when the browser gives no canvas or there is nothing to draw. */
  function paint(el: HTMLCanvasElement, shape: ResultFormat): boolean {
    if (!faces || !words || !view) return false;
    const F = FORMATS[shape];
    el.width = F.width * F.scale;
    el.height = F.height * F.scale;
    const ctx = el.getContext('2d');
    if (!ctx) return false;
    drawResults(ctx as unknown as Ctx, { format: shape, words, faces, curve: view.curve, from: view.from, to: view.to });
    return true;
  }

  const factsKey = facts ? JSON.stringify(facts) : '';
  useEffect(() => {
    const el = canvas.current;
    setBlob(null);
    if (!el || !faces || !words) return;
    if (!paint(el, format)) {
      setNote(ts('dialog.noPicture'));
      return;
    }
    setNote(null);
    let on = true;
    void encode(el, IMAGE_MOST_BYTES).then((b) => on && (b ? setBlob(b) : setNote(ts('dialog.noPicture'))));
    return () => {
      on = false;
    };
    // `paint` reads only what is listed here.
  }, [factsKey, format, faces, lang]);

  const ready = blob !== null && facts !== null;
  const made = links.get(factsKey) ?? null;
  const text = facts ? resultsPost(facts) : '';
  const practiceCard = source.kind === 'practice';
  const linkImage = async (): Promise<Blob | null> => {
    if (format === LINK_FORMAT && blob && blob.size <= LINK_MOST_BYTES) return blob;
    const el = (box.current?.ownerDocument ?? document).createElement('canvas');
    return paint(el, LINK_FORMAT) ? encode(el, LINK_MOST_BYTES) : null;
  };
  const makeLink = async (): Promise<MyLink> => {
    if (!facts) throw new Error('no card');
    const image = await linkImage();
    if (!image) throw new Error('no picture');
    const form = new FormData();
    form.set('card', image, image.type === 'image/png' ? 'card.png' : 'card.jpg');
    form.set('facts', JSON.stringify(facts));
    const response = await fetch('/api/share', { method: 'POST', body: form });
    const link = response.status === 201 ? madeOf(await response.json().catch(() => null)) : null;
    if (!link) throw new Error(`share ${response.status}`);
    keepMine(link);
    setLinks((all) => new Map(all).set(factsKey, link));
    return link;
  };
  const intent = intentUrl(text, made ? made.link : resultsLink(practiceCard));
  const post = (event: { preventDefault(): void }) => {
    if (!ready || !win) {
      event.preventDefault();
      return;
    }
    if (made) return;
    event.preventDefault();
    if (making) return;
    const tab = win.open('about:blank', '_blank');
    if (tab) {
      tab.opener = null;
      try {
        tab.document.title = ts('dialog.opening');
        tab.document.documentElement.style.background = '#06050c';
      } catch {
        /* a browser that keeps the blank window apart: it waits white */
      }
    }
    setMaking(true);
    setNote(ts('dialog.makingNote'));
    makeLink()
      .then(
        (link) => {
          if (tab && !tab.closed) tab.location.href = intentUrl(text, link.link);
          setNote(tab ? ts('dialog.withPost') : ts('dialog.linkReady'));
        },
        () => {
          if (tab && !tab.closed) tab.location.href = intentUrl(text, resultsLink(practiceCard));
          setNote(sheet ? ts('dialog.noLinkSheet') : ts('dialog.noLink'));
        },
      )
      .finally(() => setMaking(false));
  };
  const copyLink = () => {
    if (!made || !win) return;
    void Promise.resolve(win.navigator.clipboard?.writeText(made.link)).then(
      () => setNote(ts('dialog.linkCopied')),
      () => setNote(made.link),
    );
  };
  const dropLink = () => {
    if (!made || !win?.confirm(ts('dialog.deleteAsk'))) return;
    const gone = made;
    void fetch(`/api/share/${gone.id}`, { method: 'DELETE', headers: { 'x-share-key': gone.key } })
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        forgetMine(gone.id);
        setLinks((all) => new Map([...all].filter(([, v]) => v.id !== gone.id)));
        setNote(ts('dialog.linkDeleted'));
      })
      .catch(() => setNote(ts('dialog.notDeleted')));
  };
  const copy = () => {
    if (!blob || !win || !canCopy(win) || blob.type !== 'image/png') {
      setNote(ts('dialog.noCopy'));
      return;
    }
    void win.navigator.clipboard.write([new win.ClipboardItem({ 'image/png': blob })]).then(
      () => setNote(ts('dialog.copied')),
      () => setNote(ts('dialog.noCopy')),
    );
  };
  const name = facts ? resultsFile(facts, format, blob?.type === 'image/jpeg' ? 'jpg' : 'png') : 'rxn-results.png';
  const file = blob ? new File([blob], name, { type: blob.type }) : null;
  const sheet = win !== null && hasSheet(win) && (file === null || win.navigator.canShare({ files: [file] }));
  const shareSheet = () => {
    if (!file || !win) return;
    win.navigator.share({ files: [file], text: `${text}\n${made?.link ?? resultsLink(practiceCard)}` }).catch((error: unknown) => {
      if ((error as { name?: string } | null)?.name !== 'AbortError') setNote(ts('dialog.noSheet'));
    });
  };
  const download = () => {
    if (!blob) return;
    const doc = box.current?.ownerDocument ?? document;
    const url = URL.createObjectURL(blob);
    const a = doc.createElement('a');
    a.href = url;
    a.download = name;
    doc.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setNote(ts('dialog.saved'));
  };

  /** A row of choices as one radio group: arrows move the choice, Tab leaves the group. */
  const group = <V extends string>(label: string, items: readonly V[], value: V, set: (v: V) => void, word: (v: V) => string) => {
    const keys = (event: KeyboardEvent<HTMLDivElement>) => {
      const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
      if (!step) return;
      event.preventDefault();
      const next = items[(items.indexOf(value) + step + items.length) % items.length]!;
      set(next);
      (event.currentTarget.querySelector(`[data-v="${next}"]`) as HTMLButtonElement | null)?.focus();
    };
    return (
      <div className={s.seg} role="radiogroup" aria-label={label} onKeyDown={keys}>
        {items.map((v) => (
          <button key={v} type="button" role="radio" data-v={v} aria-checked={value === v} tabIndex={value === v ? 0 : -1} className={s.segItem} onClick={() => set(v)}>
            {word(v)}
          </button>
        ))}
      </div>
    );
  };
  const periods: readonly Choice[] = agent ? ['weeks', 'all'] : PERIODS;
  const weeks = source.kind === 'agent' ? source.weeks : 0;
  const reading = view === undefined && !failed;
  const sourceKind = source.kind === 'practice' ? 'practice' : agent ? 'agent' : 'live';
  const algo = scope !== 'account' && scope !== 'agent';
  const about = [
    t('dialog.aboutDrawn', { kind: sourceKind }),
    t('dialog.aboutFees'),
    t('dialog.aboutNet', { funding: algo ? 'no' : 'yes' }),
    ...(algo ? [t('dialog.aboutAlgo')] : []),
    t('dialog.aboutBase', { kind: view?.baseKind ?? 'none' }),
    t('dialog.aboutRound'),
    t('dialog.aboutTrades'),
    ...(source.kind === 'live' ? [t('dialog.tagsSince')] : []),
    ...(via ? [t('dialog.aboutPartner')] : []),
    ...(source.kind === 'live' ? [t('dialog.aboutPublic')] : []),
  ].join(' ');
  const readNote = source.kind === 'live' && view?.since ? t('dialog.readFrom', { day: new Date(view.from).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) }) : null;

  return (
    <dialog ref={box} className={`${s.dialog} ${format === 'wide' ? s.wide : ''}`} aria-labelledby={titleId} onClose={onClose}>
      <div className={s.body}>
        <div className={s.head}>
          <h2 id={titleId} className={s.title}>
            {t('dialog.title')}
          </h2>
          <Info label={ts('dialog.about')} align="end" wide>
            {about}
          </Info>
          <button type="button" className={s.x} aria-label={ts('dialog.close')} onClick={() => box.current?.close()}>
            ×
          </button>
        </div>

        <div className={s.controls}>
          {group(t('dialog.period'), periods, period, setPeriod, (p) => t('dialog.periodTab', { period: p, weeks }))}
          {scopes.length > 1 && group(t('dialog.scope'), scopes, scope, setScope, (v) => t('dialog.scopeTab', { scope: v }))}
        </div>

        <div className={s.stage}>
          <canvas ref={canvas} className={s.canvas} role="img" aria-label={words ? `${words.practice ? `${words.practice}. ` : ''}${words.scope}, ${words.period}: ${words.figure}, ${words.caption}` : t('dialog.title')} hidden={!faces || !words} />
          {(!faces || !words) && (
            <div className={s.loading} style={{ aspectRatio: `${FORMATS[format].width} / ${FORMATS[format].height}` }} role="status">
              <span className={s.loadingWord}>{failed ? t('dialog.failed') : reading ? t('dialog.reading') : view === null ? t('dialog.empty') : ''}</span>
              {failed && (
                <button type="button" className={s.quiet} onClick={() => setAttempt((n) => n + 1)}>
                  {t('dialog.retry')}
                </button>
              )}
            </div>
          )}
        </div>

        <div className={s.controls}>
          {group(ts('dialog.shape'), RESULT_FORMAT_IDS, format, setFormat, (f) => FORMATS[f].label)}
          <div className={s.switches}>
            <button type="button" role="switch" aria-checked={usd} className={s.toggle} onClick={() => setUsd((v) => !v)}>
              <span className={s.knob} aria-hidden="true" />
              {ts('dialog.showUsd')}
            </button>
          </div>
        </div>

        {/* The card's link is a referral link when the trader has one: said where it is seen, not only under ⓘ. */}
        {via && <p className={s.withCode}>{ts('dialog.withCode', { code: via })}</p>}
        <div className={s.actions}>
          {sheet && (
            <button type="button" className={s.post} aria-disabled={!ready} onClick={shareSheet}>
              {ts('dialog.share')}
            </button>
          )}
          <a className={sheet ? s.quietLink : s.post} href={intent} target="_blank" rel="noopener noreferrer" aria-disabled={!ready || making} onClick={post}>
            {making ? ts('dialog.making') : ts('dialog.postX')}
          </a>
          {!sheet && win && canCopy(win) && (
            <button type="button" className={s.quiet} disabled={!ready} onClick={copy}>
              {ts('dialog.copyImage')}
            </button>
          )}
          <button type="button" className={s.quiet} disabled={!ready} onClick={download}>
            {ts('dialog.download')}
          </button>
        </div>
        {made && (
          <div className={s.link}>
            <span className={s.linkWord}>{made.link.replace(/^https?:\/\//, '')}</span>
            <button type="button" className={s.linkAct} onClick={copyLink}>
              {ts('dialog.copyLink')}
            </button>
            <button type="button" className={s.linkAct} onClick={dropLink}>
              {ts('dialog.deleteLink')}
            </button>
          </div>
        )}
        <p className={s.note} role="status">
          {note ?? (ready && !made ? (format === LINK_FORMAT ? ts('dialog.thisCard') : ts('dialog.wideCard')) : '')}
        </p>
        {(readNote || (view?.fundingPartial ?? false)) && <p className={s.note}>{[readNote, view?.fundingPartial ? t('dialog.fundingPart') : null].filter(Boolean).join(' ')}</p>}
        {source.kind === 'live' && <p className={s.note}>{ts('dialog.public', { exact: usd ? 'yes' : 'no' })}</p>}
      </div>
    </dialog>
  );
}
