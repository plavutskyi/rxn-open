import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { CLASS_ONE } from '@/lib/market/classes';
import { formatFunding, formatPct, formatPrice, formatUsdCompact, openInterestUsd } from '@/lib/market/hyperliquid';
import { companyOf, dexOfSlug, humanNameOf, lineOf, pairOf, SLUG, unitOf, type Market } from '@/lib/markets/data';
import { venueOf } from '@/lib/markets/pages';
import { depsOf } from '@/lib/markets/serve';

// A market's link preview: its name, price and day as Hyperliquid has them now, drawn on request and kept on the
// CDN ten minutes — a post shows the market as it was when the post was read, never a picture of the site's.
export const dynamic = 'force-dynamic';

/** Ten minutes on the CDN, an hour served stale while the next is drawn; a market that isn't one: a minute. */
const CACHE = 'public, max-age=0, s-maxage=600, stale-while-revalidate=3600';
const W = 1200;
const H = 630;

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

function Line({ points, up }: { points: readonly number[]; up: boolean }) {
  if (points.length < 2) return null;
  const [w, h] = [340, 150];
  const lo = Math.min(...points);
  const span = Math.max(...points) - lo || 1;
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${((i / (points.length - 1)) * w).toFixed(1)} ${(8 + (1 - (p - lo) / span) * (h - 16)).toFixed(1)}`).join('');
  const colour = up ? '#14F195' : '#FF4B3A';
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: 'absolute', right: 72, bottom: 64, opacity: 0.7 }}>
      <path d={`${d}L${w} ${h}L0 ${h}Z`} fill={colour} fillOpacity={0.08} />
      <path d={d} fill="none" stroke={colour} strokeWidth={3} />
    </svg>
  );
}

function Card({ m, line }: { m: Market; line: readonly number[] }) {
  const company = companyOf(m);
  const up = m.change >= 0;
  const sub = company ? `${pairOf(m)} · pre-IPO perp` : humanNameOf(m);
  // A pre-IPO market's line under its name says what it is; the unit stays on its page.
  const unit = company ? null : unitOf(m);
  const stats: [string, string][] = [
    ['Funding 1h', formatFunding(m.ctx.funding)],
    ['Open interest', formatUsdCompact(openInterestUsd(m.ctx))],
    ['Volume 24h', formatUsdCompact(m.ctx.dayNtlVlm)],
    ['Max leverage', `${m.maxLeverage}×`],
  ];
  return (
    <div style={{ width: W, height: H, display: 'flex', position: 'relative', background: '#06050C', color: '#EEF1FF', fontFamily: 'Mona' }}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', backgroundImage: 'radial-gradient(circle at 92% -10%, rgba(153,69,255,.32), transparent 55%), radial-gradient(circle at -5% 110%, rgba(255,104,28,.16), transparent 50%), linear-gradient(165deg, #161228 0%, #09080F 70%)' }} />
      <Line points={line} up={up} />
      <div style={{ position: 'absolute', inset: 28, display: 'flex', borderRadius: 6, border: '1px solid rgba(153,69,255,.24)' }} />
      <div style={{ position: 'absolute', left: 72, top: 64, right: 72, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <svg width="48" height="48" viewBox="-4 -4 72 72">
            <path d="M14 4H60V50L50 60H4V14Z" fill="#0B0A14" stroke="#C9A2FF" strokeWidth="2.5" />
            <path d="M17 17L27 27M37 37L47 47" stroke="#9945FF" strokeWidth="7" />
            <path d="M12 52L62 2" stroke="#FF681C" strokeWidth="8" />
          </svg>
          <span style={{ fontFamily: 'Hubot', fontSize: 34, letterSpacing: 3 }}>RXN</span>
        </div>
        <span style={{ fontSize: 24, color: 'rgba(238,241,255,.66)' }}>rxn.gg/markets</span>
      </div>
      <div style={{ position: 'absolute', left: 72, top: 156, right: 72, bottom: 60, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 22, letterSpacing: 4, textTransform: 'uppercase', color: '#C9A2FF' }}>{`${m.cls ? CLASS_ONE[m.cls] : 'Perp'} · ${venueOf(m)}`}</span>
        <span style={{ marginTop: 14, fontFamily: 'MonaWide', fontSize: (company ?? pairOf(m)).length > 10 ? 80 : 96, lineHeight: 1 }}>{company ?? pairOf(m)}</span>
        {sub && <span style={{ marginTop: 10, fontSize: 26, color: 'rgba(238,241,255,.66)' }}>{sub}</span>}
        <div style={{ display: 'flex', alignItems: 'flex-end', marginTop: 22 }}>
          <span style={{ fontFamily: 'MonaWide', fontSize: 84, lineHeight: 1 }}>{formatPrice(m.price, m.szDecimals)}</span>
          <span style={{ marginLeft: 24, marginBottom: 6, fontSize: 38, lineHeight: 1, color: up ? '#14F195' : '#FF4B3A' }}>{formatPct(m.change)}</span>
          <span style={{ marginLeft: 14, marginBottom: 8, fontSize: 24, lineHeight: 1, color: 'rgba(238,241,255,.66)' }}>24h</span>
        </div>
        {unit && <span style={{ marginTop: 10, fontSize: 22, color: 'rgba(238,241,255,.66)' }}>{unit}</span>}
        <div style={{ display: 'flex', gap: 40, marginTop: 'auto' }}>
          {stats.map(([label, value]) => (
            <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 20, color: 'rgba(238,241,255,.66)' }}>{label}</span>
              <span style={{ fontSize: 30 }}>{value}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** rxn.gg/markets/<market>/og.png. */
export async function GET(_request: Request, { params }: { params: Promise<{ market: string }> }) {
  const slug = (await params).market;
  const lost = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'public, max-age=0, s-maxage=60' } });
  if (!SLUG.test(slug)) return lost();
  const deps = depsOf();
  let market: Market | undefined;
  try {
    const dexes = await deps.dexes();
    market = (await deps.dexMarkets(dexOfSlug(slug, dexes.map((d) => d.name)), dexes)).find((m) => m.slug === slug);
  } catch {
    return new Response(null, { status: 503, headers: { 'Cache-Control': 'private, no-store', 'Retry-After': '60' } });
  }
  if (!market) return lost();
  const now = deps.now().getTime();
  const candles = await deps.candles(market.coin, now).catch(() => []);
  return new ImageResponse(<Card m={market} line={lineOf(candles, market.price, now)} />, { width: W, height: H, fonts: await fonts(), headers: { 'Cache-Control': CACHE } });
}
