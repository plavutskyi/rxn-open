'use client';

import { useFormat, useT } from '@/i18n/client';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { drawPointsCard, pointsCardWords, pointsFileName, POINTS_FORMATS, type PointsFormat, type PointsWords } from '@/lib/points/card';
import { postText, SHARE_LINK, type Standing, type View } from '@/lib/points/view';
import { intentUrl, IMAGE_MOST_BYTES } from '@/lib/share/card';
import { FORMATS, type Ctx, type Faces } from '@/lib/share/draw';
import { Info } from '../Info';
import share from '../share/share.module.css';

/** The site's own faces, loaded for the words the card draws (as the PnL card does, `ShareDialog`). */
async function facesReady(doc: Document): Promise<Faces> {
  const root = getComputedStyle(doc.documentElement);
  const display = root.getPropertyValue('--font-display').trim() || 'system-ui, sans-serif';
  const ui = root.getPropertyValue('--font-ui').trim() || 'system-ui, sans-serif';
  const first = (stack: string) => stack.split(',')[0]!.trim();
  const sample = 'RXN SEASON POINTS Rank 0123456789';
  await Promise.all([`800 64px ${first(display)}`, `900 64px ${first(display)}`, `800 64px ${first(ui)}`, `500 24px ${first(ui)}`].map((f) => doc.fonts.load(f, sample).catch(() => null)));
  return { display, ui };
}

const canCopy = () => typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function';

/** Share a standing on rxn.gg/points: the points card, and rxn.gg/points tagged `ref=points`. */
export function PointsShare({ view, me, onClose }: { view: View; me: Standing; onClose: () => void }) {
  const say = { t: useT('points'), f: useFormat() };
  return <CardShare words={pointsCardWords(view, me, say)} post={postText(view, me, say)} link={SHARE_LINK} fileName={(format) => pointsFileName(view.season, view.week, format)} onClose={onClose} />;
}

/**
 * Share a card in the points card's look (the leaderboard's too): drawn in this browser, 1:1 or 16:9;
 * «Post on X» opens X's own post window with the words and the link with its card's tag, «Copy image» and «Download» hand
 * over the picture. Nothing goes to RXN.
 */
export function CardShare({ words, post, link, fileName, onClose }: { words: PointsWords; post: string; link: string; fileName: (format: PointsFormat) => string; onClose: () => void }) {
  const t = useT('points');
  const box = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const titleId = useId();
  const [format, setFormat] = useState<PointsFormat>('1x1');
  const [faces, setFaces] = useState<Faces | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const dialog = box.current;
    if (dialog && !dialog.open) dialog.showModal();
    let live = true;
    void facesReady(document).then((f) => live && setFaces(f));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !faces) return;
    const F = FORMATS[format];
    el.width = F.width * F.scale;
    el.height = F.height * F.scale;
    const ctx = el.getContext('2d');
    if (!ctx) {
      setNote(t('card.failed'));
      return;
    }
    drawPointsCard(ctx as unknown as Ctx, format, words, faces);
    setBlob(null);
    setNote(null);
    let live = true;
    el.toBlob((png) => {
      if (!live) return;
      if (!png) setNote(t('card.failed'));
      else if (png.size <= IMAGE_MOST_BYTES) setBlob(png);
      else el.toBlob((jpg) => live && setBlob(jpg), 'image/jpeg', 0.95);
    }, 'image/png');
    return () => {
      live = false;
    };
    // `words` do not change while the dialog is open.
  }, [format, faces]);

  const ready = blob !== null;
  const copy = (then?: string) => {
    if (!blob || !canCopy() || blob.type !== 'image/png') return Promise.resolve(false);
    return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(
      () => {
        setNote(then ?? t('card.copied'));
        return true;
      },
      () => false,
    );
  };
  const download = () => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName(format).replace(/png$/, blob.type === 'image/jpeg' ? 'jpg' : 'png');
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setNote(t('card.saved'));
  };
  const shapeKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = POINTS_FORMATS[(POINTS_FORMATS.indexOf(format) + step + POINTS_FORMATS.length) % POINTS_FORMATS.length]!;
    setFormat(next);
    (event.currentTarget.querySelector(`[data-shape="${next}"]`) as HTMLButtonElement | null)?.focus();
  };

  // On the page's body, not in the page: the page's own link colour (`docs.module.css`) would take the button's dark words.
  return createPortal(
    <dialog ref={box} className={`${share.dialog} ${format === '16x9' ? share.wide : ''}`} aria-labelledby={titleId} onClose={onClose}>
      <div className={share.body}>
        <div className={share.head}>
          <h2 id={titleId} className={share.title}>
            {t('share')}
          </h2>
          <Info label={t('card.about')} align="end" wide>
            {t('card.aboutLine')}
          </Info>
          <button type="button" className={share.x} aria-label={t('card.close')} onClick={() => box.current?.close()}>
            ×
          </button>
        </div>

        <div className={share.stage}>
          <canvas ref={canvas} className={share.canvas} role="img" aria-label={`${words.kicker}: ${words.figure}. ${words.rank}. ${words.week}.`} hidden={!faces} />
          {!faces && <div className={share.loading} style={{ aspectRatio: `${FORMATS[format].width} / ${FORMATS[format].height}` }} aria-hidden="true" />}
        </div>

        <div className={share.controls}>
          <div className={share.seg} role="radiogroup" aria-label={t('card.shape')} onKeyDown={shapeKeys}>
            {POINTS_FORMATS.map((id) => (
              <button key={id} type="button" role="radio" data-shape={id} aria-checked={format === id} tabIndex={format === id ? 0 : -1} className={share.segItem} onClick={() => setFormat(id)}>
                {FORMATS[id].label}
              </button>
            ))}
          </div>
        </div>

        <div className={share.actions}>
          <a
            className={share.post}
            href={intentUrl(post, link)}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={!ready}
            onClick={(event) => {
              if (!ready) return event.preventDefault();
              void copy(t('card.pasteIt')).then((ok) => ok || setNote(t('card.addIt')));
            }}
          >
            {t('card.postX')}
          </a>
          {canCopy() && (
            <button type="button" className={share.quiet} disabled={!ready} onClick={() => void copy().then((ok) => ok || setNote(t('card.noCopy')))}>
              {t('card.copy')}
            </button>
          )}
          <button type="button" className={share.quiet} disabled={!ready} onClick={download}>
            {t('card.download')}
          </button>
        </div>
        <p className={share.note} role="status">
          {note ?? ''}
        </p>
      </div>
    </dialog>,
    document.body,
  );
}
