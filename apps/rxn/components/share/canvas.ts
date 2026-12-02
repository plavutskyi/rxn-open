import type { Faces } from '@/lib/share/draw';
import { isId, isKey } from '@/lib/share/link';
import type { MyLink } from '@/lib/share/mine';

/**
 * What both card windows share — the trade's (`ShareDialog.tsx`) and the results' (`ResultsDialog.tsx`):
 * the site's faces ready to draw with, a canvas's picture under a size, a link as `/api/share` hands it over, and what
 * the window it stands in can do.
 */

/**
 * The site's own faces as the page loaded them (`styles/fonts.ts`), ready in the document the card is drawn in — the
 * page's, or a block's own Picture-in-Picture window (`components/window/OutWindow.tsx`), which loads its fonts itself.
 */
export async function facesReady(doc: Document): Promise<Faces> {
  const root = (doc.defaultView ?? window).getComputedStyle(doc.documentElement);
  const display = root.getPropertyValue('--font-display').trim() || 'system-ui, sans-serif';
  const ui = root.getPropertyValue('--font-ui').trim() || 'system-ui, sans-serif';
  // The stack's own face first, for the words the card draws: a fallback face of the stack may point at a local font the
  // device lacks, and asking for the whole stack then fails as a whole.
  const first = (stack: string) => stack.split(',')[0]!.trim();
  const sample = 'RXN LONG SHORT +0.12% $ Every market';
  await Promise.all([`800 64px ${first(display)}`, `900 64px ${first(display)}`, `700 16px ${first(display)}`, `800 64px ${first(ui)}`, `500 24px ${first(ui)}`].map((f) => doc.fonts.load(f, sample).catch(() => null)));
  return { display, ui };
}

/** A canvas's picture: a PNG while it is under `most`, else a JPEG of the highest quality that is. */
export function encode(el: HTMLCanvasElement, most: number): Promise<Blob | null> {
  const as = (type: string, quality?: number) => new Promise<Blob | null>((done) => el.toBlob(done, type, quality));
  return as('image/png').then(async (png) => {
    if (!png || png.size <= most) return png;
    for (const q of [0.95, 0.9, 0.82]) {
      const jpg = await as('image/jpeg', q);
      if (!jpg || jpg.size <= most) return jpg;
    }
    return null;
  });
}

/** The code of a partner's own link (`https://rxn.gg/r/<code>`), or null. */
export const codeOfLink = (link: string | null) => (link ? (/\/r\/([a-z0-9-]{3,20})$/.exec(link)?.[1] ?? null) : null);

/** A card's link as `/api/share` hands it over, checked. */
export function madeOf(raw: unknown): MyLink | null {
  const r = raw as { id?: unknown; key?: unknown; link?: unknown } | null;
  if (!r || !isId(r.id) || !isKey(r.key) || typeof r.link !== 'string' || !r.link.endsWith(`/s/${r.id}`)) return null;
  return { id: r.id, key: r.key, link: r.link, at: Date.now() };
}

/** The window the dialog stands in: the page's, or a block's Picture-in-Picture window. */
export type Win = Window & typeof globalThis;
export const canCopy = (win: Win) => typeof win.ClipboardItem !== 'undefined' && typeof win.navigator.clipboard?.write === 'function';
/** A finger with the device's own share sheet: the picture and the words go to X, or anywhere, in one tap. */
export const hasSheet = (win: Win) => win.matchMedia('(pointer: coarse)').matches && typeof win.navigator.share === 'function' && typeof win.navigator.canShare === 'function';
