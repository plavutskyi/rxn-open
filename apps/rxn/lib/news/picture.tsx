import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { type Article, RUBRICS } from './article.ts';
import { ARTICLE_IMAGE, COVER, dayOf, figureSizeOf, WIDE_IMAGE } from './pages.ts';

/**
 * An article's pictures, drawn on request on RXN's night: the card of its link preview on X
 * (`summary_large_image`, 1200 × 630) — rubric, title, figure — and the cover above its text (`?cover`, 1200 × 440) — the
 * figure alone, the title being just above it — and the card at 16 : 9 for Google Discover (`?wide`, 1200 × 675).
 * `app/news/[slug]/image.png` for a live article; the desk draws a draft's the same way for its preview. Server only.
 */

const { width: W, height: H } = ARTICLE_IMAGE;

/** Hubot Sans 900 at width 125 and Mona Sans 600 and 900: static cuts of the site's own faces (assets/og, OFL-1.1). */
async function fonts() {
  const file = (name: string) => readFile(join(process.cwd(), 'assets/og', name));
  const [hubot, mona, monaWide] = await Promise.all([file('hubot-sans-900-125.ttf'), file('mona-sans-600.ttf'), file('mona-sans-900-125.ttf')]);
  return [
    { name: 'Hubot', data: hubot, weight: 900 as const },
    { name: 'Mona', data: mona, weight: 600 as const },
    { name: 'MonaWide', data: monaWide, weight: 900 as const },
  ];
}

/** The title's size by its length: two or three lines at most, never cut. */
const titleSize = (title: string) => (title.length <= 44 ? 66 : title.length <= 70 ? 56 : 46);

const DIM = 'rgba(238,241,255,.68)';

/** RXN's night behind both shapes: the glow, the mark's long stroke faint across the right, the thin frame. */
function Night({ w, h }: { w: number; h: number }) {
  return (
    <>
      <div style={{ position: 'absolute', top: 0, left: 0, width: w, height: h, display: 'flex', backgroundImage: 'radial-gradient(circle at 92% 0%, rgba(153,69,255,.42), rgba(153,69,255,0) 52%), radial-gradient(circle at 0% 100%, rgba(255,104,28,.24), rgba(255,104,28,0) 48%), linear-gradient(160deg, #19132f 0%, #09080f 70%)' }} />
      <svg width={h * 0.95} height={h * 0.95} viewBox="0 0 64 64" style={{ position: 'absolute', left: w - h * 0.83, top: h * 0.31, opacity: 0.16 }}>
        <path d="M12 52L62 2" stroke="#FF681C" strokeWidth="5" />
        <path d="M17 17L27 27M37 37L47 47" stroke="#9945FF" strokeWidth="4" />
      </svg>
      <div style={{ position: 'absolute', top: 24, left: 24, width: w - 48, height: h - 48, display: 'flex', borderRadius: 6, border: '1px solid rgba(201,162,255,.28)' }} />
    </>
  );
}

function Brand() {
  return (
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <svg width="44" height="44" viewBox="-4 -4 72 72">
        <path d="M14 4H60V50L50 60H4V14Z" fill="#0B0A14" stroke="#C9A2FF" strokeWidth="2.5" />
        <path d="M17 17L27 27M37 37L47 47" stroke="#9945FF" strokeWidth="7" />
        <path d="M12 52L62 2" stroke="#FF681C" strokeWidth="8" />
      </svg>
      <span style={{ marginLeft: 14, fontFamily: 'Hubot', fontSize: 30, letterSpacing: 3 }}>RXN</span>
      <span style={{ marginLeft: 18, fontSize: 24, color: DIM }}>Blog</span>
    </div>
  );
}

/** The figure that stands for the article: big — no bigger than fits one line across `room` — and what it is under it. */
function Figure({ a, size: max, room }: { a: Article; size: number; room: number }) {
  if (!a.lead) return <span style={{ maxWidth: 900, fontSize: 28, lineHeight: 1.3, color: DIM }}>{a.description}</span>;
  const size = figureSizeOf(a.lead.value, max, room);
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <span style={{ fontFamily: 'MonaWide', fontSize: size, lineHeight: 1, color: '#FF681C' }}>{a.lead.value}</span>
      <span style={{ marginTop: 14, fontSize: Math.round(max / 3.2), lineHeight: 1.25, color: DIM }}>{a.lead.label}</span>
    </div>
  );
}

const kickerOf = (a: Article) => `${RUBRICS[a.rubric]} · ${a.published ? dayOf(a.published) : 'Draft'}`;

/** For X and every link preview: the title, the figure under it — as tall as its shape (`h`). */
function Card({ a, h = H }: { a: Article; h?: number }) {
  return (
    <div style={{ width: W, height: h, display: 'flex', position: 'relative', background: '#06050C', color: '#EEF1FF', fontFamily: 'Mona' }}>
      <Night w={W} h={h} />
      <div style={{ position: 'absolute', left: 72, top: 60, right: 72, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Brand />
        <span style={{ fontSize: 22, color: DIM }}>rxn.gg/news</span>
      </div>
      <div style={{ position: 'absolute', left: 72, top: 148, right: 150, bottom: 66, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 20, letterSpacing: 4, textTransform: 'uppercase', color: '#C9A2FF' }}>{kickerOf(a)}</span>
        <span style={{ marginTop: 18, fontFamily: 'MonaWide', fontSize: titleSize(a.title), lineHeight: 1.08 }}>{a.title}</span>
        <div style={{ display: 'flex', marginTop: 'auto' }}>
          <Figure a={a} size={84} room={W - 72 - 150} />
        </div>
      </div>
    </div>
  );
}

/** Above the text on the article's page: the heading is just above it, so the cover is the figure alone. */
function Cover({ a }: { a: Article }) {
  return (
    <div style={{ width: W, height: COVER.height, display: 'flex', position: 'relative', background: '#06050C', color: '#EEF1FF', fontFamily: 'Mona' }}>
      <Night w={W} h={COVER.height} />
      <div style={{ position: 'absolute', left: 80, top: 64, right: 200, bottom: 64, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <span style={{ marginBottom: 26, fontSize: 22, letterSpacing: 4, textTransform: 'uppercase', color: '#C9A2FF' }}>{kickerOf(a)}</span>
        <Figure a={a} size={150} room={W - 80 - 200} />
      </div>
    </div>
  );
}

/** The picture of an article as a PNG answer — the preview's card, the page's cover, or the wide card — with the cache its caller chose. */
export async function pictureOf(a: Article, cache: string, cover = false, wide = false): Promise<Response> {
  const size = cover ? COVER : wide ? WIDE_IMAGE : ARTICLE_IMAGE;
  return new ImageResponse(cover ? <Cover a={a} /> : <Card a={a} h={size.height} />, { width: size.width, height: size.height, fonts: await fonts(), headers: { 'Cache-Control': cache } });
}
