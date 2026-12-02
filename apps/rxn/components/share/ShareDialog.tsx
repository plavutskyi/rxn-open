'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useFormat, useLocale, useT } from '@/i18n/client';
import { useMarket } from '@/lib/market/store';
import { HL } from '@/lib/network';
import { mineFor } from '@/lib/partners/mine';
import { PARTNER } from '@/lib/partners/rules';
import { useMe } from '@/lib/points/me';
import { cardWords, fileName, IMAGE_MOST_BYTES, intentUrl, postText, shareLink, type CardLang, type ShareView } from '@/lib/share/card';
import { drawCard, FORMAT_IDS, FORMATS, type Ctx, type Faces, type Format } from '@/lib/share/draw';
import { factsOf, LINK_FORMAT, LINK_MOST_BYTES } from '@/lib/share/link';
import { forgetMine, keepMine, type MyLink } from '@/lib/share/mine';
import { coarseMarks, readPath, type PathRead } from '@/lib/share/path';
import { Info } from '../Info';
import { canCopy, codeOfLink, encode, facesReady, hasSheet, madeOf, type Win } from './canvas';
import s from './share.module.css';

const DAY = 86_400_000;

/**
 * Share a trade: the card drawn in this browser from the person's own fills, in 4:5, 1:1 or X's wide 1.91:1, with dollars
 * and exact prices only when asked. «Post on X» puts the wide card on its own link, rxn.gg/s/<id>, and opens X's
 * post window with the words and that link: X shows the card large with the post, as the person saw it here. Only that
 * picture and the facts it shows go to RXN; the link can be deleted here or on its page. «Copy image» and «Download» hand
 * over the picture of the shape chosen, and a phone's own share sheet takes it in one tap. One action stands out; the
 * rest is quiet.
 */
export default function ShareDialog({ view, onClose }: { view: ShareView; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const titleId = useId();
  const szDecimals = useMarket((st) => st.known[view.coin]?.szDecimals ?? null);
  const [format, setFormat] = useState<Format>(LINK_FORMAT);
  const [usd, setUsd] = useState(false);
  const [prices, setPrices] = useState(false);
  const [faces, setFaces] = useState<Faces | null>(null);
  /** undefined while it is read; null when the venue did not answer — the card goes without it. */
  const [path, setPath] = useState<PathRead | null | undefined>(undefined);
  const reads = useRef(new Map<boolean, PathRead | null>());
  const [blob, setBlob] = useState<Blob | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // The page's window until the dialog knows its own (a block's Picture-in-Picture window): the actions stand at once.
  const [win, setWin] = useState<Win | null>(() => (typeof window === 'undefined' ? null : window));
  /** The links made in this window, one a card: the same card twice is one link. */
  const [links, setLinks] = useState<ReadonlyMap<string, MyLink>>(new Map());
  const [making, setMaking] = useState(false);
  const address = useMe((st) => st.address);
  const t = useT('share');
  const f = useFormat();
  const locale = useLocale();
  /** The card and its post in the page's language. */
  const lang: CardLang = useMemo(() => ({ t, locale }), [t, locale]);

  useEffect(() => {
    const dialog = box.current;
    if (dialog && !dialog.open) dialog.showModal();
    const doc = dialog?.ownerDocument ?? document;
    setWin((doc.defaultView as Win | null) ?? window);
    let live = true;
    void facesReady(doc).then((f) => live && setFaces(f));
    return () => {
      live = false;
    };
  }, [view]);

  // The market by the day until the person shows the prices (`lib/share/path.ts`); each read once.
  useEffect(() => {
    const kept = reads.current.get(prices);
    if (kept !== undefined) {
      setPath(kept);
      return;
    }
    setPath(undefined);
    let live = true;
    void readPath(HL.info, view.coin, view.openedAt ?? view.at, view.at, view.state === 'open', prices).then((p) => {
      reads.current.set(prices, p);
      if (live) setPath(p);
    });
    return () => {
      live = false;
    };
  }, [view, prices]);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !faces || path === undefined) return;
    if (!paint(el, format)) {
      setNote(t('dialog.noPicture'));
      return;
    }
    // A new picture: what was copied or saved was the one before.
    setBlob(null);
    setNote(null);
    let live = true;
    void encode(el, IMAGE_MOST_BYTES).then((b) => live && (b ? setBlob(b) : setNote(t('dialog.noPicture'))));
    return () => {
      live = false;
    };
    // `paint` reads only what is listed here.
  }, [view, format, usd, prices, faces, path, szDecimals, lang]);

  /** The card in `shape` on `el`, as the switches stand; false when the browser gives no canvas. */
  function paint(el: HTMLCanvasElement, shape: Format): boolean {
    if (!faces || path === undefined) return false;
    const F = FORMATS[shape];
    el.width = F.width * F.scale;
    el.height = F.height * F.scale;
    const ctx = el.getContext('2d');
    if (!ctx) return false;
    drawCard(ctx as unknown as Ctx, { format: shape, words: cardWords(view, { usd, prices, szDecimals }, lang), faces, path: path?.points ?? null, marks: coarseMarks(view, path?.grain ?? DAY, prices) });
    return true;
  }

  const ready = blob !== null;
  const copy = (then?: string) => {
    if (!blob || !win || !canCopy(win)) return Promise.resolve(false);
    // The clipboard takes a PNG everywhere; a JPEG (a card past X's size) is handed over by «Download».
    if (blob.type !== 'image/png') return Promise.resolve(false);
    return win.navigator.clipboard.write([new win.ClipboardItem({ 'image/png': blob })]).then(
      () => {
        setNote(then ?? t('dialog.copied'));
        return true;
      },
      () => false,
    );
  };
  // One link a card: the switches as they stand name it.
  const cardKey = `${usd ? 1 : 0}${prices ? 1 : 0}`;
  const made = links.get(cardKey) ?? null;
  const text = postText(view, { usd }, lang);
  /** The wide card's picture as the link sends it: the one on screen when it is the wide one and light enough. */
  const linkImage = async (): Promise<Blob | null> => {
    if (format === LINK_FORMAT && blob && blob.size <= LINK_MOST_BYTES) return blob;
    const el = (box.current?.ownerDocument ?? document).createElement('canvas');
    return paint(el, LINK_FORMAT) ? encode(el, LINK_MOST_BYTES) : null;
  };
  const makeLink = async (): Promise<MyLink> => {
    const image = await linkImage();
    if (!image) throw new Error('no picture');
    const form = new FormData();
    form.set('card', image, image.type === 'image/png' ? 'card.png' : 'card.jpg');
    form.set('facts', JSON.stringify(factsOf(view, { usd, via: codeOfLink(mineFor(address)) })));
    const response = await fetch('/api/share', { method: 'POST', body: form });
    const link = response.status === 201 ? madeOf(await response.json().catch(() => null)) : null;
    if (!link) throw new Error(`share ${response.status}`);
    keepMine(link);
    setLinks((all) => new Map(all).set(cardKey, link));
    return link;
  };
  // «Post on X» is a link to X's own post window with the card's own link in it. The first tap makes that link: X's window
  // opens at once, blank (a window opened after the upload is a pop-up a browser blocks), and goes to X once the link is
  // made. When RXN could not make it, the post goes with the site's link and the picture copied to paste, as before.
  const intent = intentUrl(text, made ? made.link : shareLink(view.practice));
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
      // The second it waits: RXN's dark, not a white page.
      try {
        tab.document.title = t('dialog.opening');
        tab.document.documentElement.style.background = '#06050c';
      } catch {
        /* a browser that keeps the blank window apart: it waits white */
      }
    }
    setMaking(true);
    setNote(t('dialog.makingNote'));
    makeLink()
      .then(
        (link) => {
          if (tab && !tab.closed) tab.location.href = intentUrl(text, link.link);
          setNote(tab ? t('dialog.withPost') : t('dialog.linkReady'));
        },
        () => {
          if (tab && !tab.closed) tab.location.href = intentUrl(text, shareLink(view.practice));
          // The picture stays here: after the wait a browser takes no copy without a fresh tap.
          setNote(sheet ? t('dialog.noLinkSheet') : t('dialog.noLink'));
        },
      )
      .finally(() => setMaking(false));
  };
  const copyLink = () => {
    if (!made || !win) return;
    void Promise.resolve(win.navigator.clipboard?.writeText(made.link)).then(
      () => setNote(t('dialog.linkCopied')),
      () => setNote(made.link),
    );
  };
  const dropLink = () => {
    if (!made || !win?.confirm(t('dialog.deleteAsk'))) return;
    const gone = made;
    void fetch(`/api/share/${gone.id}`, { method: 'DELETE', headers: { 'x-share-key': gone.key } })
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        forgetMine(gone.id);
        setLinks((all) => new Map([...all].filter(([, v]) => v.id !== gone.id)));
        setNote(t('dialog.linkDeleted'));
      })
      .catch(() => setNote(t('dialog.notDeleted')));
  };
  // The shapes as one radio group: arrows move the choice, Tab leaves the group.
  const shapeKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = FORMAT_IDS[(FORMAT_IDS.indexOf(format) + step + FORMAT_IDS.length) % FORMAT_IDS.length]!;
    setFormat(next);
    (event.currentTarget.querySelector(`[data-shape="${next}"]`) as HTMLButtonElement | null)?.focus();
  };
  const words = cardWords(view, { usd, prices, szDecimals }, lang);
  /* A trader with a partner link of their own: the card's link carries its code. */
  const partner = !view.practice && Boolean(address && mineFor(address));
  const name = fileName(view, format, blob?.type === 'image/jpeg' ? 'jpg' : 'png');
  // The phone's sheet once the device says it takes this picture; the page's own actions where it does not.
  const file = blob ? new File([blob], name, { type: blob.type }) : null;
  const sheet = win !== null && hasSheet(win) && (file === null || win.navigator.canShare({ files: [file] }));
  const shareSheet = () => {
    if (!file || !win) return;
    win.navigator.share({ files: [file], text: `${text}\n${made?.link ?? shareLink(view.practice)}` }).catch((error: unknown) => {
      if ((error as { name?: string } | null)?.name !== 'AbortError') setNote(t('dialog.noSheet'));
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
    setNote(t('dialog.saved'));
  };

  return (
    <dialog ref={box} className={`${s.dialog} ${format === 'wide' ? s.wide : ''}`} aria-labelledby={titleId} onClose={onClose}>
      <div className={s.body}>
        <div className={s.head}>
          <h2 id={titleId} className={s.title}>
            {t('dialog.share')}
          </h2>
          <Info label={t('dialog.about')} align="end" wide>
            {[
              t('dialog.aboutDrawn', { practice: view.practice ? 'yes' : 'no' }),
              ...(partner ? [t('dialog.aboutPartner')] : []),
              view.afterFees ? t('dialog.aboutAfterFees') : t('dialog.aboutBeforeFees'),
              view.basis === 'margin' ? t('dialog.aboutMargin') : t('dialog.aboutSize'),
              t('dialog.aboutName', { partner: partner ? 'yes' : 'no' }),
              view.practice ? t('dialog.aboutPractice') : t('dialog.aboutPublic'),
            ].join(' ')}
          </Info>
          <button type="button" className={s.x} aria-label={t('dialog.close')} onClick={() => box.current?.close()}>
            ×
          </button>
        </div>

        <div className={s.stage}>
          <canvas ref={canvas} className={s.canvas} role="img" aria-label={t('dialog.picture', { practice: words.practice ? `${words.practice}. ` : '', symbol: words.symbol, side: view.side, state: words.state.toLocaleLowerCase(locale), figure: words.figure, caption: words.caption, money: words.money ? `, ${words.money}` : '' })} hidden={!faces || path === undefined} />
          {(!faces || path === undefined) && <div className={s.loading} style={{ aspectRatio: `${FORMATS[format].width} / ${FORMATS[format].height}` }} aria-hidden="true" />}
        </div>

        <div className={s.controls}>
          <div className={s.seg} role="radiogroup" aria-label={t('dialog.shape')} onKeyDown={shapeKeys}>
            {FORMAT_IDS.map((id) => (
              <button key={id} type="button" role="radio" data-shape={id} aria-checked={format === id} tabIndex={format === id ? 0 : -1} className={s.segItem} onClick={() => setFormat(id)}>
                {FORMATS[id].label}
              </button>
            ))}
          </div>
          <div className={s.switches}>
            <button type="button" role="switch" aria-checked={prices} className={s.toggle} onClick={() => setPrices((v) => !v)}>
              <span className={s.knob} aria-hidden="true" />
              {t('dialog.prices')}
            </button>
            <button type="button" role="switch" aria-checked={usd} className={s.toggle} onClick={() => setUsd((v) => !v)}>
              <span className={s.knob} aria-hidden="true" />
              {t('dialog.showUsd')}
            </button>
          </div>
        </div>

        {/* The card's link is a referral link when the trader has one: said where it is seen, not only under ⓘ. */}
        {partner && address && (
          <p className={s.withCode}>{t('dialog.withCode', { code: codeOfLink(mineFor(address)) ?? '' })}</p>
        )}
        {/* A trader with no partner link of their own: one tap to get it, so the next card brings them their share. */}
        {!view.practice && address && !mineFor(address) && (
          <a className={s.earn} href="/referrals" target="_blank" rel="noopener">
            {t('dialog.earn', { share: f.percent(PARTNER.shareBps / 10_000) })}
          </a>
        )}
        <div className={s.actions}>
          {sheet && (
            <button type="button" className={s.post} aria-disabled={!ready} onClick={shareSheet}>
              {t('dialog.share')}
            </button>
          )}
          <a className={sheet ? s.quietLink : s.post} href={intent} target="_blank" rel="noopener noreferrer" aria-disabled={!ready || making} onClick={post}>
            {making ? t('dialog.making') : t('dialog.postX')}
          </a>
          {!sheet && win && canCopy(win) && (
            <button type="button" className={s.quiet} disabled={!ready} onClick={() => void copy().then((ok) => ok || setNote(t('dialog.noCopy')))}>
              {t('dialog.copyImage')}
            </button>
          )}
          <button type="button" className={s.quiet} disabled={!ready} onClick={download}>
            {t('dialog.download')}
          </button>
        </div>
        {made && (
          <div className={s.link}>
            <span className={s.linkWord}>{made.link.replace(/^https?:\/\//, '')}</span>
            <button type="button" className={s.linkAct} onClick={copyLink}>
              {t('dialog.copyLink')}
            </button>
            <button type="button" className={s.linkAct} onClick={dropLink}>
              {t('dialog.deleteLink')}
            </button>
          </div>
        )}
        <p className={s.note} role="status">
          {note ?? (ready && !made ? (format === LINK_FORMAT ? t('dialog.thisCard') : t('dialog.wideCard')) : '')}
        </p>
        {!view.practice && <p className={s.note}>{t('dialog.public', { exact: prices || usd ? 'yes' : 'no' })}</p>}
      </div>
    </dialog>
  );
}
