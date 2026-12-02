'use client';

import { useMemo, useState } from 'react';
import { artOf, sceneOf, sceneSrc } from '@/lib/predictions/art';
import type { PredictionEvent } from '@/lib/predictions/hip4';
import type { Monogram } from '@/lib/predictions/teams';
import s from './predictions.module.css';

/** A team as its letters in its own colours, its second colour as the ring. */
export function TeamMark({ mono, size = 28 }: { mono: Monogram; size?: number }) {
  const font = Math.max(8, Math.round(size * (mono.text.length > 3 ? 0.27 : mono.text.length > 2 ? 0.33 : 0.4)));
  return (
    <span className={s.mono} style={{ width: size, height: size, background: mono.bg, color: mono.ink, boxShadow: `inset 0 0 0 ${Math.max(1.5, size / 16)}px ${mono.ring}`, fontSize: font }} aria-hidden="true">
      {mono.text}
    </span>
  );
}

/** A neutral mark — a chance as a split ring — under a cover that may draw nothing: no brand, no class, no person. */
function NeutralMark({ size }: { size: number }) {
  const px = Math.round(size * 0.46);
  return (
    <svg className={s.artMark} width={px} height={px} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" opacity="0.35" />
      <path d="M12 3A9 9 0 1 1 6.71 19.28" />
    </svg>
  );
}

/**
 * An event's picture (`lib/predictions/art.ts`), in a rounded square of `size`: its coin's icon on a quiet well, its
 * stock's ticker drawn by RXN, or its picture — a contest's with its two sides' monograms over it. A file that does not
 * load gives way to the class's picture — never an empty square.
 */
export function EventArt({ event, size = 44 }: { event: Pick<PredictionEvent, 'cls' | 'subject' | 'title' | 'agg'>; size?: number }) {
  const art = useMemo(() => artOf(event), [event]);
  const [failed, setFailed] = useState(false);
  const box = { width: size, height: size, borderRadius: Math.round(size * 0.24) };
  /*
   * An AGG event's own cover, from AGG's image host only, over a neutral mark: a cover still on its way, or one
   * that draws nothing — a venue gave none and AGG serves a clear picture — shows the mark, never an empty square. One
   * that does not load, or a pixel of a placeholder, gives way to the class's picture.
   */
  if (event.agg?.image && !failed)
    return (
      <span className={`${s.artScene} ${s.artCover}`} style={box} aria-hidden="true">
        <NeutralMark size={size} />
        {/* eslint-disable-next-line @next/next/no-img-element -- AGG's cover, drawn as it is */}
        <img
          src={event.agg.image}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth < 4 || e.currentTarget.naturalHeight < 4) setFailed(true);
          }}
        />
      </span>
    );
  if (art.kind === 'ticker')
    return (
      <span className={s.artTicker} style={{ ...box, fontSize: Math.round(size * (art.text.length > 4 ? 0.2 : art.text.length > 3 ? 0.24 : 0.28)) }} aria-hidden="true">
        {art.text}
      </span>
    );
  if (art.kind === 'coin' && !failed)
    return (
      <span className={s.artLogo} style={box} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small local file, drawn as it is */}
        <img src={art.src} alt="" width={Math.round(size * 0.64)} height={Math.round(size * 0.64)} onError={() => setFailed(true)} />
      </span>
    );
  const src = art.kind === 'scene' ? art.src : sceneSrc(sceneOf(event));
  const pair = art.kind === 'scene' ? art.pair : null;
  return (
    <span className={pair ? `${s.artScene} ${s.artPair}` : s.artScene} style={box} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- a small local file, drawn as it is */}
      <img src={src} alt="" width={size} height={size} loading="lazy" />
      {pair && (
        <>
          <TeamMark mono={pair[0]} size={Math.round(size * 0.52)} />
          <TeamMark mono={pair[1]} size={Math.round(size * 0.52)} />
        </>
      )}
    </span>
  );
}
