import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import type { ReplayView } from '@/engine/replay';
import { pctWord, priceWord, symbolOf, usdWord } from '@/lib/share/card';
import { chartOf, type ChartBox } from './chart';
import { CARD_SIZE, endWords, heldWords, kickerOf, langOf, saysStop, stopWords } from './page';

/**
 * A replay's card for X and Telegram: 1200 × 630, drawn on request from the replay's record — the market and
 * the side, the result after fees and funding, how it ended, the entry, the stop and the exit, and the trade on its
 * candles with the play mark that says it moves. English, as the picture is one for every reader; the words are the
 * replay dictionary's. Dollars only when the person showed them; never the wallet. Server only.
 */

const W = CARD_SIZE.width;
const H = CARD_SIZE.height;
const CHART: ChartBox = { width: 560, height: 360, left: 0, right: 560, top: 8, bottom: 352 };
const UP = '#14F195';
const DOWN = '#FF4B3A';
const DIM = 'rgba(238,241,255,.62)';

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

function Chart({ view }: { view: ReplayView }) {
  const m = chartOf(view, CHART);
  const colour = { entry: '#C9A2FF', exit: '#FF8A47', stop: DOWN, 'take-profit': UP } as const;
  return (
    <svg width={CHART.width} height={CHART.height} viewBox={`0 0 ${CHART.width} ${CHART.height}`}>
      <rect x={m.band.x} y={CHART.top} width={m.band.w} height={CHART.bottom - CHART.top} fill="rgba(153,69,255,.12)" />
      {m.candles.map((c) => (
        <g key={c.i} opacity={c.dim ? 0.4 : 1}>
          <line x1={c.x} x2={c.x} y1={c.wickTop} y2={c.wickBottom} stroke={c.up ? UP : DOWN} strokeWidth={1} />
          <rect x={c.x - c.w / 2} y={c.y} width={c.w} height={c.h} fill={c.up ? UP : DOWN} />
        </g>
      ))}
      {m.lines.map((l, i) => (
        <line key={i} x1={l.x1} x2={Math.max(l.x2, l.x1 + 2)} y1={l.y} y2={l.y} stroke={colour[l.kind]} strokeWidth={2} strokeDasharray="7 6" />
      ))}
      {m.marks.map((mk, i) => (
        <circle key={i} cx={mk.x} cy={mk.y} r={8} fill={mk.liquidation ? DOWN : mk.kind === 'open' || mk.kind === 'add' ? '#C9A2FF' : '#FF8A47'} stroke="#06050C" strokeWidth={3} />
      ))}
    </svg>
  );
}

function Card({ view }: { view: ReplayView }) {
  const { t } = langOf('en');
  const up = view.pct.net > 0;
  const flat = Number(pctWord(view.pct.net).replace(/[^\d.]/g, '')) === 0;
  const tone = flat ? '#EEF1FF' : up ? UP : DOWN;
  const name = t('page.name', { symbol: symbolOf(view.coin), side: view.side }).toUpperCase();
  const said = endWords(view, t);
  const end = said.charAt(0).toUpperCase() + said.slice(1);
  const held = heldWords(view.closedAt - view.openedAt, view.address !== null, { t });
  const price = (px: number) => priceWord(px, null);
  const stats: [string, string, string][] = [
    [t('page.entry'), price(view.entry), '#C9A2FF'],
    // A Demo agent's stop is its rules', not drawn: how long it was held stands in its place.
    saysStop(view) ? [t('page.stop'), stopWords(view, t), DOWN] : [t('page.held'), held, DIM],
    [t('page.exit'), price(view.exit), '#FF8A47'],
  ];
  return (
    <div style={{ width: W, height: H, display: 'flex', position: 'relative', background: '#06050C', color: '#EEF1FF', fontFamily: 'Mona' }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', backgroundImage: 'radial-gradient(circle at 92% -10%, rgba(153,69,255,.34), transparent 55%), radial-gradient(circle at -5% 110%, rgba(255,104,28,.18), transparent 50%), linear-gradient(165deg, #161228 0%, #09080F 70%)' }} />
      <div style={{ position: 'absolute', top: 28, left: 28, right: 28, bottom: 28, display: 'flex', borderRadius: 6, border: '1px solid rgba(153,69,255,.24)' }} />
      <div style={{ position: 'absolute', left: 64, top: 58, right: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <svg width="44" height="44" viewBox="-4 -4 72 72">
            <path d="M14 4H60V50L50 60H4V14Z" fill="#0B0A14" stroke="#C9A2FF" strokeWidth="2.5" />
            <path d="M17 17L27 27M37 37L47 47" stroke="#9945FF" strokeWidth="7" />
            <path d="M12 52L62 2" stroke="#FF681C" strokeWidth="8" />
          </svg>
          <span style={{ fontFamily: 'Hubot', fontSize: 32, letterSpacing: 3 }}>RXN</span>
          <span style={{ marginLeft: 10, display: 'flex', alignItems: 'center', height: 34, padding: '0 14px', borderRadius: 4, background: '#FF681C', color: '#160A03', fontFamily: 'Hubot', fontSize: 16, letterSpacing: 2 }}>{kickerOf(view, t).toUpperCase()}</span>
        </div>
        <span style={{ fontSize: 22, color: DIM }}>rxn.gg/replay</span>
      </div>
      <div style={{ position: 'absolute', left: 64, top: 150, width: 470, bottom: 64, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontFamily: 'MonaWide', fontSize: name.length > 12 ? 44 : 56, lineHeight: 1 }}>{name}</span>
        <span style={{ marginTop: 14, fontFamily: 'MonaWide', fontSize: 104, lineHeight: 1, color: tone }}>{pctWord(view.pct.net)}</span>
        {view.usd ? <span style={{ marginTop: 10, fontSize: 30, color: tone }}>{usdWord(view.usd.net)}</span> : null}
        <span style={{ marginTop: 12, fontSize: 24, color: DIM }}>{t('page.after')}</span>
        <span style={{ marginTop: 6, fontSize: 24, color: DIM }}>{`${end} · ${held}`}</span>
        <div style={{ display: 'flex', gap: 34, marginTop: 'auto' }}>
          {stats.map(([label, value, dot]) => (
            <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 10, height: 10, borderRadius: 5, background: dot }} />
                <span style={{ fontSize: 18, color: DIM, textTransform: 'uppercase', letterSpacing: 1 }}>{label}</span>
              </div>
              <span style={{ fontSize: 28 }}>{value}</span>
            </div>
          ))}
        </div>
      </div>
      <div style={{ position: 'absolute', right: 64, top: 136, display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
        <Chart view={view} />
        <div style={{ marginTop: 18, display: 'flex', alignItems: 'center', gap: 12, color: '#FF8A47', fontSize: 22 }}>
          <svg width="30" height="30" viewBox="0 0 30 30">
            <circle cx="15" cy="15" r="14" fill="#FF681C" />
            <path d="M12 9.5L21 15L12 20.5Z" fill="#160A03" />
          </svg>
          <span>{t('page.watch')}</span>
        </div>
      </div>
    </div>
  );
}

/** The card as a PNG of X's large size, kept on the CDN as long as its page. */
export async function replayCard(view: ReplayView, cache: string): Promise<Response> {
  return new ImageResponse(<Card view={view} />, { width: W, height: H, fonts: await fonts(), headers: { 'Cache-Control': cache, 'X-Robots-Tag': 'noindex' } });
}
