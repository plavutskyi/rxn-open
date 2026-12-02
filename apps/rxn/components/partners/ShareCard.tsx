'use client';

import { useEffect, useRef, useState } from 'react';
import { encode } from 'uqr';
import { drawPartnerCard, PARTNER_CARD } from '@/lib/partners/card';
import { codeOfLink, facesReady } from '../share/canvas';
import type { Ctx, Faces } from '@/lib/share/draw';
import { useT } from '@/i18n/client';
import s from '../account/page.module.css';
import d from './desk.module.css';

/**
 * The partner's card to share (`lib/partners/card.ts`), drawn here in the page's language: «Download» saves the picture;
 * on a phone with the device's own share sheet, «Share» hands the picture and the link to any app in one tap. The QR and
 * the link carry the partner's code, the QR with the card's own place (`?c=card`), so the desk's steps count what the card
 * brings.
 */
export function ShareCard({ link }: { link: string }) {
  const t = useT('partners');
  const canvas = useRef<HTMLCanvasElement>(null);
  const [faces, setFaces] = useState<Faces | null>(null);
  const [sheet, setSheet] = useState(false);
  const short = link.replace(/^https:\/\//, '');
  const words = {
    tagline: t('desk.card.tagline'),
    head: t('desk.card.head'),
    promises: [t('desk.card.promise1'), t('desk.card.promise2'), t('desk.card.promise3')] as const,
    scan: t('desk.card.scan'),
    link: short,
  };
  const key = JSON.stringify(words);

  useEffect(() => {
    let live = true;
    void facesReady(document).then((f) => live && setFaces(f));
    setSheet(window.matchMedia('(pointer: coarse)').matches && typeof navigator.share === 'function' && typeof navigator.canShare === 'function');
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !faces) return;
    el.width = PARTNER_CARD.width;
    el.height = PARTNER_CARD.height;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    drawPartnerCard(ctx as unknown as Ctx, JSON.parse(key) as typeof words, faces, encode(`${link}?c=card`, { ecc: 'M', border: 0 }));
    // `key` holds every word drawn: a change of language draws the card again.
  }, [faces, key, link]);

  const name = `rxn-${codeOfLink(link) ?? 'card'}.png`;
  const picture = () => new Promise<Blob | null>((done) => canvas.current?.toBlob(done, 'image/png') ?? done(null));
  const download = async () => {
    const blob = await picture();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  };
  const share = async () => {
    const blob = await picture();
    if (!blob) return;
    const file = new File([blob], name, { type: 'image/png' });
    const data = { files: [file], url: `${link}?c=card` };
    if (!navigator.canShare?.(data)) return void download();
    await navigator.share(data).catch(() => {});
  };

  return (
    <div className={d.cardWrap}>
      <canvas ref={canvas} className={d.canvas} role="img" aria-label={t('desk.card.alt', { link: short })} hidden={!faces} />
      {!faces && <div className={`${d.canvas} ${s.wait}`} aria-hidden="true" />}
      <div className={d.cardSide}>
        <p className={d.lead}>{t('desk.card.line')}</p>
        <div className={d.acts}>
          <button type="button" className={s.ghost} onClick={() => void download()} disabled={!faces}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" />
            </svg>
            {t('desk.card.download')}
          </button>
          {sheet && (
            <button type="button" className={s.ghost} onClick={() => void share()} disabled={!faces}>
              {t('desk.card.share')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
