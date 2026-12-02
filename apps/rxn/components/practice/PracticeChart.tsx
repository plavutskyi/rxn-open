'use client';

import { ReplayControls } from '@ryntra/core/chart/replay';
import { useCallback, useMemo } from 'react';
import { useT } from '@/i18n/client';
import type { ChartPlace } from '@/lib/chart/prefs';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { bookOf, practiceGuardOf, replayDate, replayFrom, replaySession, startReplay, stopReplay, triggerKindOf } from '@/lib/practice/engine';
import { leverageOf, quotePractice, typed, usePracticeForm } from '@/lib/practice/form';
import { practiceLayer } from '@/lib/practice/layer';
import { plain, practiceOpens } from '@/lib/practice/rules';
import { usePractice } from '@/lib/practice/store';
import { useTicket } from '@/lib/ticket';
import { useChartDraft } from '../chart/draft';
import { draftLayers } from '../chart/draft-lines';
import { useChartLang } from '../chart/lang';
import { SuperChart } from '../chart/SuperChart';
import { LEAGUES_ON } from '@/lib/network';
import { LeagueSync } from '../league/LeagueSync';
import { Info } from '../Info';
import { goLiveHere } from './live';
import { useMomentIntl, usePracticeInstrument, usePracticeMarket, usePriceNow } from './hooks';
import c from '../chart/chart.module.css';
import s from './practice.module.css';

/** «Replay»: yesterday's market again, from its first minute, on a practice account of its own. */
export function ReplayButton({ coin, compact = false }: { coin: string; compact?: boolean }) {
  const replaying = usePractice((st) => st.replay !== null);
  const t = useT('practice');
  if (replaying || !practiceOpens(coin)) return null;
  return (
    <button
      type="button"
      className={`ryntra-chart__ind-toggle ${s.replayStart}`}
      onClick={() => void startReplay(coin)}
      title={t('replay.buttonTitle')}
      aria-label={t('replay.buttonLabel')}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M3 8a5 5 0 1 0 1.5-3.5M3 2.5V5h2.5" />
        <path d="M7 6v4l3-2z" fill="currentColor" stroke="none" />
      </svg>
      {!compact && <span>{t('replay.button')}</span>}
    </button>
  );
}

/** A replay's moment as the terminal writes a day and a time everywhere: «Sun 2 Nov, 14:05» (`useMomentIntl`). */
const MOMENT: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' };
const momentWords = (at: number, intl: string) => new Intl.DateTimeFormat(intl, MOMENT).format(at);

/**
 * The replay's line and its controls over the chart: one human line — the day being replayed and that its
 * trades are a replay account's own — with the rules behind its «i»; then the speed ×1 … ×60, a step, another date, live.
 */
function ReplayBar({ narrow }: { narrow: boolean }) {
  const view = usePractice((st) => st.replay);
  const t = useT('practice');
  const intl = useMomentIntl();
  /* The core's controls in the page's language, once it is in (`../chart/lang.ts`). */
  const lang = useChartLang();
  const session = view ? replaySession() : null;
  if (!view || !session || session.generation !== view.generation || !lang) return null;
  const state = { at: view.at, playing: view.playing, ended: view.ended, speed: view.speed as 1 };
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <div className={`${c.tokens} ${s.replay}`} data-practice="">
      <p className={s.replayLine} role="status">
        <span>
          <b>{t('replay.line', { moment: momentWords(view.at, intl) })}</b> <span className={s.replayNote}>{view.ended ? t('replay.over') : t('replay.own')}</span>
        </span>
        <Info label={t('replay.about')} align="end">
          {t('replay.rules')}
        </Info>
      </p>
      <ReplayControls
        clock={session.clock}
        state={state}
        lang={lang}
        zone={zone}
        range={{ from: replayFrom(), to: session.clock.end }}
        locked={null}
        onDate={(at) => replayDate(at)}
        onLive={stopReplay}
        compact={narrow}
      />
    </div>
  );
}

/**
 * The super-chart in practice: the paper account behind the core chart's trading layer — its orders and its position
 * as lines, «+» on the price for a new order of the practice ticket's size, a drag to move, × to cancel — every draft to
 * the paper account and nowhere else. On a replay, the replay's source and clock, and the replay's own account.
 */
export function PracticeChart({ place }: { place: ChartPlace }) {
  const coin = useMarket((st) => st.coin);
  const ctx = useMarket((st) => st.ctx[coin]);
  const instrument = usePracticeInstrument(coin);
  const market = usePracticeMarket(coin);
  const now = usePriceNow(coin);
  const replay = usePractice((st) => (st.replay?.coin === coin ? st.replay : null));
  const hasBook = usePractice((st) => (st.replay?.coin === coin ? st.replayState !== null : st.books[coin] !== undefined));
  const catching = usePractice((st) => st.catching[coin] === true);
  const position = usePractice((st) => (st.replay?.coin === coin ? st.replayState?.position : st.books[coin]?.position) ?? null);
  const account = usePractice((st) => st.account);
  /* The Guard's line on the candles, as live draws it: where the position closes before its liquidation. */
  const guard = usePractice((st) => (st.replay?.coin === coin ? null : practiceGuardOf(coin, st.books[coin] ?? null, bookOf(coin)?.instrument.lot)));
  const side = useTicket((st) => st.side);
  const form = usePracticeForm((st) => st.form);
  const session = replay ? replaySession() : null;
  const book = hasBook ? bookOf(coin) : null;
  const t = useT('practice');

  const size = useMemo(() => {
    if (!market || !instrument) return '0';
    const leverage = leverageOf(form, market, position?.leverage ?? null);
    const q = quotePractice({ form, side, market, instrument, now, leverage, margin: form.margin, available: account.available, cash: account.cash });
    if (Number(q.size) > 0) return q.size;
    return position ? position.size.replace(/^-/, '') : '0';
  }, [market, instrument, form, side, now, position, account.available, account.cash]);

  const opens = practiceOpens(coin);
  const tradable = opens && book !== null && !catching;
  const reason = !opens ? t('chart.closed') : catching ? t('chart.catching') : t('chart.starting');
  /* The chart's own orders trigger as the book will take them: on a device in the Practice league, at the last price. */
  const triggerKind = triggerKindOf(replay !== null);
  const trading = useMemo(
    () => (instrument ? practiceLayer({ instrument, prices: replay ? null : { mark: ctx?.markPx ?? null, mid: ctx?.midPx ?? null }, size, tradable, reason, triggerKind }) : null),
    [instrument, replay, ctx?.markPx, ctx?.midPx, size, tradable, reason, triggerKind],
  );
  const practice = useMemo(() => (book ? { executor: book, onGoLive: () => goLiveHere(coin) } : null), [book, coin]);
  /* The grid the practice panel would lay out, as levels: the core draws the paper account's own lines alone. */
  const pictures = useChartDraft((st) => st.pictures);
  const tc = useT('chart');
  const tg = useT('grid');
  const drafts = useMemo(
    () =>
      instrument && !replay
        ? draftLayers(Object.values(pictures), { coin, practice: true, basis: instrument.trading_basis, words: { buy: tc('draft.buy'), sell: tc('draft.sell') }, ends: (_, field) => `${tg('tab')} · ${tg(field === 'lower' ? 'lower' : 'upper')}`, fmt: (price) => (market ? formatPrice(price, market.szDecimals) : String(price)) })
        : null,
    [instrument, replay, pictures, coin, tc, tg, market],
  );
  const levels = useMemo(() => {
    if (!instrument) return undefined;
    const own = guard !== null ? [{ id: 'guard', kind: 'level' as const, price: plain(guard, 10), basis: instrument.trading_basis, label: t('guard.level') }] : [];
    const draft = drafts?.levels ?? [];
    return own.length || draft.length ? [...own, ...draft] : undefined;
  }, [guard, instrument, t, drafts]);
  const narrow = place === 'phone';
  /* A price from the chart's menu with nothing typed: the ticket's limit there, on the side where it rests, its amount field waiting; with a margin typed the chart's own order menu takes it. */
  const orderAt = useCallback(
    (price: string) => {
      const { form: typedNow, set } = usePracticeForm.getState();
      if ((typed(typedNow.amount) ?? 0) > 0) return false;
      set({ kind: 'limit', price });
      useTicket.getState().ask(now !== null && Number(price) >= now ? 'short' : 'long');
      let frames = 12;
      const focus = () => {
        const field = document.querySelector<HTMLInputElement>('[data-ticket-amount]');
        if (field) field.focus();
        else if ((frames -= 1) > 0) requestAnimationFrame(focus);
      };
      requestAnimationFrame(focus);
      return true;
    },
    [now],
  );

  return (
    <div className={s.account}>
      {/* The Practice league: Demo's new lines to RXN's server as they happen — only on a device that joined it, in a build that links it. */}
      {LEAGUES_ON && <LeagueSync />}
      {replay && <ReplayBar narrow={narrow} />}
      <div style={{ flex: 1, minHeight: 0 }}>
        <SuperChart
          place={place}
          trading={trading && practice ? { trading } : undefined}
          practice={practice ? { practice, replay: session && session.coin === coin ? { clock: session.clock, source: session.source, generation: session.generation } : null } : undefined}
          tools={<ReplayButton coin={coin} compact={narrow} />}
          levels={levels}
          tags={drafts?.tags}
          orderAt={orderAt}
        />
      </div>
    </div>
  );
}
