/**
 * The pictures of an article beyond its card (a whole article with pictures that show what is where and how to do it
 * right): real frames of the terminal with numbered marks, each in every language of the site
 * (`public/news/shots/<id>/<language>.webp`), and a cover of its own (`public/news/art/<id>.webp` and `.jpg`).
 *
 * The frames are taken of rxn.gg in practice on recorded Hyperliquid data — no
 * wallet, no signature, nothing sent — so a frame's numbers are the same in every language and match the lesson's words.
 * The script writes `shots-sizes.ts`, the size of every frame in every language, so the page holds its place: a frame has
 * one size (`SHOT_SIZES`), and one cut on each language's own words — fewer lines, a shorter frame, never a band of nothing
 * under it — has the size of each language where it differs (`SHOT_LANG_SIZES`).
 *
 * Pure, relative imports only: `node --test` imports this module directly.
 */

import type { Locale } from '../../i18n/config.ts';
import { ART_SIZES, SHOT_LANG_SIZES, SHOT_SIZES } from './shots-sizes.ts';

export type ShotId = keyof typeof SHOT_SIZES;
export type ArtId = keyof typeof ART_SIZES;

export const isShot = (id: string): id is ShotId => Object.hasOwn(SHOT_SIZES, id);
export const isArt = (id: string): id is ArtId => Object.hasOwn(ART_SIZES, id);

const BY_LANGUAGE: Readonly<Record<string, Readonly<Partial<Record<string, readonly [number, number]>>>>> = SHOT_LANG_SIZES;

/** A frame's size, as `[width, height]`: in the page's language, where the frame has a size of its own there. */
export const shotSize = (id: ShotId, locale?: Locale): readonly [number, number] => (locale === undefined ? undefined : BY_LANGUAGE[id]?.[locale]) ?? SHOT_SIZES[id];
/** A frame's address in the page's language. */
export const shotSrc = (id: ShotId, locale: Locale): string => `/news/shots/${id}/${locale}.webp`;

/** A cover's size, as `[width, height]`. */
export const artSize = (id: ArtId): readonly [number, number] => ART_SIZES[id];
/** A cover on the page, and the same picture for a link preview and search, which do not all read WebP. */
export const artSrc = (id: ArtId): string => `/news/art/${id}.webp`;
export const artShare = (id: ArtId): string => `/news/art/${id}.jpg`;
