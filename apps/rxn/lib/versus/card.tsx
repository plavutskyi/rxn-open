import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { en } from '@/i18n/messages';
import { translator } from '@/i18n/t';
import { pctWord, usdWord } from '@/lib/share/card';
import type { VersusBoard, VersusRow, VersusShown } from './board';

/**
 * The week's card of Versus for X and Telegram: 1200 × 630, drawn on request from the week's board — the top of
 * the table with who is a person and who an agent, the best person against the best agent, just holding, and the week's
 * best and worst trade. English, as the picture is one for every reader; the words are the Versus dictionary's. Never a
 * wallet unless its owner showed it on the table. Server only.
 */

const W = 1200;
const H = 630;
const UP = '#14F195';
const DOWN = '#FF4B3A';
const DIM = 'rgba(238,241,255,.62)';
const AGENT = '#C9A2FF';

async function fonts() {
  const file = (name: string) => readFile(join(process.cwd(), 'assets/og', name));
  const [hubot, mona, monaWide] = await Promise.all([file('hubot-sans-900-125.ttf'), file('mona-sans-600.ttf'), file('mona-sans-900-125.ttf')]);
  return [
    { name: 'Hubot', data: hubot, weight: 900 as const },
    { name: 'Mona', data: mona, weight: 600 as const },
    { name: 'MonaWide', data: monaWide, weight: 900 as const },
  ];
}

const t = translator('en', en, 'versus');
const toneOf = (bps: number) => (bps > 0 ? UP : bps < 0 ? DOWN : '#EEF1FF');
const pctOf = (bps: number) => pctWord(bps / 100);
const dayWord = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

function Line({ row, place }: { row: VersusRow; place: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', height: 54, borderBottom: '1px solid rgba(238,241,255,.08)' }}>
      <span style={{ width: 40, fontFamily: 'MonaWide', fontSize: 24, color: DIM }}>{place}</span>
      <span style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 12, fontSize: 26 }}>
        <span style={{ maxWidth: 300, overflow: 'hidden', whiteSpace: 'nowrap' }}>{row.name}</span>
        <span style={{ fontSize: 16, color: row.kind === 'agent' ? AGENT : UP, textTransform: 'uppercase', letterSpacing: 1 }}>{row.kind === 'agent' ? t('table.agent') : t('table.person')}</span>
      </span>
      <span style={{ fontFamily: 'MonaWide', fontSize: 28, color: toneOf(row.run.returnBps) }}>{pctOf(row.run.returnBps)}</span>
    </div>
  );
}

function Pair({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={{ fontSize: 17, color: DIM, textTransform: 'uppercase', letterSpacing: 1 }}>{label}</span>
      <span style={{ fontFamily: 'MonaWide', fontSize: 40, lineHeight: 1, color: tone }}>{value}</span>
    </div>
  );
}

function TradeLine({ label, shown }: { label: string; shown: VersusShown | null }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{ fontSize: 17, color: DIM, textTransform: 'uppercase', letterSpacing: 1 }}>{label}</span>
      {shown ? (
        <span style={{ display: 'flex', gap: 10, fontSize: 24 }}>
          <span style={{ color: toneOf(shown.netUsd) }}>{usdWord(shown.netUsd)}</span>
          <span style={{ color: DIM }}>{`${shown.coin} ${shown.side} · ${shown.name}`}</span>
        </span>
      ) : (
        <span style={{ fontSize: 24, color: DIM }}>{t('card.none')}</span>
      )}
    </div>
  );
}

function Card({ board }: { board: VersusBoard }) {
  const top = board.rows.slice(0, 5);
  const person = board.rows.find((r) => r.kind === 'person' && r.run.orders > 0) ?? null;
  const agent = board.rows.find((r) => r.kind === 'agent') ?? null;
  return (
    <div style={{ width: W, height: H, display: 'flex', position: 'relative', background: '#06050C', color: '#EEF1FF', fontFamily: 'Mona' }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', backgroundImage: 'radial-gradient(circle at 92% -10%, rgba(153,69,255,.34), transparent 55%), radial-gradient(circle at -5% 110%, rgba(255,104,28,.18), transparent 50%), linear-gradient(165deg, #161228 0%, #09080F 70%)' }} />
      <div style={{ position: 'absolute', top: 28, left: 28, right: 28, bottom: 28, display: 'flex', borderRadius: 6, border: '1px solid rgba(153,69,255,.24)' }} />
      <div style={{ position: 'absolute', left: 64, top: 56, right: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <svg width="44" height="44" viewBox="-4 -4 72 72">
            <path d="M14 4H60V50L50 60H4V14Z" fill="#0B0A14" stroke="#C9A2FF" strokeWidth="2.5" />
            <path d="M17 17L27 27M37 37L47 47" stroke="#9945FF" strokeWidth="7" />
            <path d="M12 52L62 2" stroke="#FF681C" strokeWidth="8" />
          </svg>
          <span style={{ fontFamily: 'Hubot', fontSize: 32, letterSpacing: 3 }}>RXN</span>
          <span style={{ marginLeft: 10, display: 'flex', alignItems: 'center', height: 34, padding: '0 14px', borderRadius: 4, background: '#FF681C', color: '#160A03', fontFamily: 'Hubot', fontSize: 16, letterSpacing: 2 }}>{t('card.kicker').toUpperCase()}</span>
        </div>
        <span style={{ fontSize: 22, color: DIM }}>{t('card.week', { from: dayWord(board.week.from) })}</span>
      </div>
      <div style={{ position: 'absolute', left: 64, top: 132, width: 560, bottom: 92, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontFamily: 'MonaWide', fontSize: 52, lineHeight: 1 }}>{t('card.title').toUpperCase()}</span>
        <span style={{ marginTop: 22, fontSize: 18, color: DIM, textTransform: 'uppercase', letterSpacing: 1 }}>{t('card.top')}</span>
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 6 }}>
          {top.length ? top.map((row, i) => <Line key={row.id} row={row} place={i + 1} />) : <span style={{ fontSize: 24, color: DIM }}>{t('card.none')}</span>}
        </div>
      </div>
      <div style={{ position: 'absolute', left: 680, top: 140, right: 64, bottom: 92, display: 'flex', flexDirection: 'column', gap: 26 }}>
        <div style={{ display: 'flex', gap: 40 }}>
          <Pair label={t('card.bestPerson')} value={person ? pctOf(person.run.returnBps) : '—'} tone={person ? toneOf(person.run.returnBps) : DIM} />
          <Pair label={t('card.bestAgent')} value={agent ? pctOf(agent.run.returnBps) : '—'} tone={agent ? toneOf(agent.run.returnBps) : DIM} />
        </div>
        <Pair label={t('card.hold')} value={board.hold ? pctOf(board.hold.returnBps) : '—'} tone={board.hold ? toneOf(board.hold.returnBps) : DIM} />
        <TradeLine label={t('card.best')} shown={board.best} />
        <TradeLine label={t('card.worst')} shown={board.worst} />
      </div>
      <div style={{ position: 'absolute', left: 64, right: 64, bottom: 50, display: 'flex', justifyContent: 'space-between', fontSize: 20, color: DIM }}>
        <span>{t('card.foot')}</span>
        <span>rxn.gg/agents/arena/versus</span>
      </div>
    </div>
  );
}

/** The card as a PNG of X's large size. */
export async function versusCard(board: VersusBoard, cache: string): Promise<Response> {
  return new ImageResponse(<Card board={board} />, { width: W, height: H, fonts: await fonts(), headers: { 'Cache-Control': cache, 'X-Robots-Tag': 'noindex' } });
}
