'use client';

import { useEffect, useRef } from 'react';
import { useT } from '@/i18n/client';
import type { T } from '@/i18n/t';
import { usePractice } from '@/lib/practice/store';
import { applyAddressSetup } from '@/lib/desklink/apply-setup';
import { LAYOUT_RESET_EVENT } from '@/lib/bar/settings';
import { BLOCKS, EXTRA_CHART_IDS, extraChartSlot, isLadderId, isView, ladderChange, presetOf, VIEWS, type BlockId, type ViewId } from '@/lib/blocks';
import { useMultiChart, type ExtraChartSlot } from '@/lib/chart/multi';
import { FAVBAR_HEIGHT, useFavBar } from '@/lib/market/favbar';
import { marketName } from '@/lib/market/hyperliquid';
import { DOM, MULTI, PREDICTIONS } from '@/lib/network';
import { useMarket } from '@/lib/market/store';
import { useSection } from '@/lib/section';
import { useTicket } from '@/lib/ticket';
import { carryCustomLayout, type CustomLayout } from '@/lib/window/custom-layouts';
import { areaOf } from '@/lib/window/geometry';
import { placed } from '@/lib/window/layout';
import { closeWindow, openWindow, presetsFrom, rememberedDesk, updateWindow, useWindows, type WindowSpec } from '@/lib/window/store';
import { Bar } from '../bar/Bar';
import { useBarInTerminal } from '../bar/terminal';
import { blockSpec, extraChartSpec, ladderSpec } from '../blocks/specs';
import { PracticeSwitch } from '../practice/PracticeFrame';
import { CHART_LADDER } from '../scalp/desk';
import { DomBar, DomHost } from '../scalp/DomDesk';
import { usePinned } from '../scalp/pinned';
import { WalletDoor } from '../trading/door';
import { OutTray } from '../window/OutWindow';
import { FavoriteBar } from './FavoriteBar';
import { Header } from './Header';
import { LayoutMenu } from './LayoutMenu';
import { quietNow, useQuietBand } from './quiet';
import s from './desk.module.css';

/** The markets pinned beside the chart's: with the desk's trading ladders each is a ladder in a window of its own. */
const pinnedNow = (): readonly string[] => (DOM && MULTI ? usePinned.getState().list : []);

/** Every block for the market on screen, its head in the page's words — plus extra chart panes and pinned ladders. */
function specsFor(coin: string, t: T<'desk'>, view: string = useWindows.getState().view): WindowSpec[] {
  const blocks = BLOCKS.map((id) => blockSpec(id, marketName(coin), coin, t));
  const multiCoins = useMultiChart.getState().coins;
  const extras = ([2, 3, 4] as const satisfies readonly ExtraChartSlot[]).map((slot) => extraChartSpec(slot, multiCoins[slot], t));
  if (!DOM || view !== 'scalp') return [...blocks, ...extras];
  /* On Scalp the book block is the ladder of the chart's market: its head says so, as each pinned ladder's says its own. */
  return [...blocks.map((spec) => (spec.id === 'book' ? { ...spec, title: t('titles.ladder', { market: marketName(coin) }) } : spec)), ...extras, ...pinnedNow().map((pinned) => ladderSpec(pinned, t))];
}

/* The view's own places for the account as it is now: the positions band at its least while it has nothing to show. */
const presetNow = (view: string) => {
  const st = useWindows.getState();
  return presetOf(isView(view) ? view : 'trade', areaOf(st.viewport, st.extraTop), MULTI, CHART_LADDER, quietNow(), DOM, pinnedNow());
};
presetsFrom((view, area) => presetOf(isView(view) ? view : 'trade', area, MULTI, CHART_LADDER, quietNow(), DOM, pinnedNow()));

/**
 * The ladder windows follow the pinned markets (`RXN_DOM`): one pinned opens its window, one unpinned closes its; while
 * the ladders stood in a row they stand in the row again, a layout the person arranged is left as it is
 * (`ladderChange`). Only on Scalp, where the ladders stand.
 */
function syncLadders(before: readonly string[], after: readonly string[], t: T<'desk'>): void {
  const store = useWindows.getState();
  if (!store.desk || store.view !== 'scalp') return;
  const placedNow = new Map(store.layout.windows.filter((w) => w.id === 'book' || isLadderId(w.id)).map((w) => [w.id, w.rect] as const));
  const change = ladderChange({ area: store.layout.area, placed: placedNow, before, after, chart: placed(store.layout, 'chart') !== null, locked: store.locked || store.layout.full !== null });
  for (const id of change.close) closeWindow(id);
  for (const id of change.open) openWindow(ladderSpec(id.slice('book:'.length), t));
  if (change.row) useWindows.getState().arrange(change.row);
}
const coinNow = () => useMarket.getState().coin;

/**
 * The desk on a computer: the header and, under it, the blocks (Trade) or every market by class (Markets). A view
 * opens where this device left it, or where it first stands; the layout menu opens any of the seven blocks — and goes
 * back to the blocks from Markets; the lock holds them all. While the positions have nothing to show, their band stands
 * at its least and the chart and the book take the height.
 */
export function Desk() {
  const coin = useMarket((st) => st.coin);
  const section = useSection((st) => st.section);
  const favBarOn = useFavBar((st) => st.on);
  const multiCoins = useMultiChart((st) => st.coins);
  const predictions = section === 'predictions' && PREDICTIONS !== 'off';
  const t = useT('desk');
  const c = useT('chrome');

  // The view and the lock this device last had: the blocks open where they were left — the pinned markets' ladders too.
  useEffect(() => {
    useFavBar.getState().load();
    useMultiChart.getState().load();
    if (DOM && MULTI) usePinned.getState().load();
    const remembered = rememberedDesk(VIEWS);
    const store = useWindows.getState();
    const topPx = useFavBar.getState().on && !predictions ? FAVBAR_HEIGHT : 0;
    store.setExtraTop(topPx);
    const view = remembered.view ?? 'trade';
    store.setLocked(remembered.locked);
    store.showView(view, specsFor(coinNow(), t, view), presetNow(view));
    // Once: the words are the page's language, which a page never changes.
  }, []);

  // Keep workspace top inset cleanly synced with the Favorite Pairs thin strip.
  useEffect(() => {
    useWindows.getState().setExtraTop(favBarOn && !predictions ? FAVBAR_HEIGHT : 0);
  }, [favBarOn, predictions]);

  useEffect(() => applyAddressSetup(), []);

  // The positions band follows what the account holds: at its least with nothing to show, back to its own
  // height with the first wallet or Demo position — only while the view stands as the desk stood it, never over a
  // layout the person arranged.
  const quiet = useQuietBand();
  useEffect(() => {
    if (quiet === null) return;
    const store = useWindows.getState();
    if (!isView(store.view)) return;
    const area = areaOf(store.viewport, store.extraTop);
    store.stand(presetOf(store.view, area, MULTI, CHART_LADDER, !quiet, DOM), presetOf(store.view, area, MULTI, CHART_LADDER, quiet, DOM));
  }, [quiet]);

  // A ticket asked for (a price from the chart's menu, a link): into sight on any view; one out on another monitor stays there.
  useEffect(
    () =>
      useTicket.subscribe((now, before) => {
        if (now.asked === before.asked || useWindows.getState().out.trade) return;
        useSection.getState().go('trade');
        if (placed(useWindows.getState().layout, 'trade')) useWindows.getState().raise('trade');
        else openWindow(blockSpec('trade', marketName(coinNow()), coinNow(), t), presetNow(useWindows.getState().view));
      }),
    [t],
  );

  // The pinned markets and their ladder windows, on Scalp: one window each.
  const pinned = usePinned((st) => st.list);
  const view = useWindows((st) => st.view);
  const pinnedBefore = useRef<readonly string[] | null>(null);
  useEffect(() => {
    if (!DOM || !MULTI) return;
    const before = pinnedBefore.current ?? pinned;
    pinnedBefore.current = pinned;
    syncLadders(before, pinned, t);
  }, [pinned, view, t]);

  // Another market or extra chart coin: every open block's title follows, where it stands.
  useEffect(() => {
    for (const spec of specsFor(coin, t, view)) updateWindow(spec);
  }, [coin, t, view, multiCoins]);

  const bring = (id: BlockId) => {
    useSection.getState().go('trade');
    if (placed(useWindows.getState().layout, id)) useWindows.getState().raise(id);
    else openWindow(blockSpec(id, marketName(coinNow()), coinNow(), t), presetNow(useWindows.getState().view));
  };

  const toggle = (id: BlockId) => {
    if (useSection.getState().section !== 'trade' && placed(useWindows.getState().layout, id)) return bring(id);
    if (placed(useWindows.getState().layout, id)) closeWindow(id);
    else bring(id);
  };

  const addChart = () => {
    useSection.getState().go('trade');
    const st = useWindows.getState();
    if (!placed(st.layout, 'chart')) {
      openWindow(blockSpec('chart', marketName(coinNow()), coinNow(), t), presetNow(st.view));
      return;
    }
    const nextId = EXTRA_CHART_IDS.find((id) => !placed(st.layout, id));
    if (!nextId) return;
    const slot = extraChartSlot(nextId);
    if (!slot) return;
    openWindow(extraChartSpec(slot, useMultiChart.getState().coins[slot], t), presetNow('multichart'));
  };

  const loadCustom = (saved: CustomLayout) => {
    useSection.getState().go('trade');
    const st = useWindows.getState();
    const targetArea = areaOf(st.viewport, st.extraTop);
    const carried = carryCustomLayout(saved, targetArea);
    const targetView = isView(saved.view) ? saved.view : 'trade';
    st.applyPreset(targetView, specsFor(coinNow(), t, targetView), carried);
  };

  const choose = (view: ViewId) => {
    useSection.getState().go('trade');
    if (view !== useWindows.getState().view) useWindows.getState().showView(view, specsFor(coinNow(), t, view), presetNow(view));
  };

  const reset = () => {
    useSection.getState().go('trade');
    useWindows.getState().resetView(specsFor(coinNow(), t), presetNow(useWindows.getState().view));
  };

  // The gear's «Reset layout»: the view's blocks back where they first stand, the lock let go.
  useEffect(() => {
    const all = () => {
      useWindows.getState().setLocked(false);
      reset();
    };
    window.addEventListener(LAYOUT_RESET_EVENT, all);
    return () => window.removeEventListener(LAYOUT_RESET_EVENT, all);
  });

  // The bar's Trade, Predictions and Portfolio stay on this page: a section, or the account's block.
  useBarInTerminal({ account: () => bring('positions'), accountHere: () => usePractice.getState().on });

  return (
    <div className={s.desk}>
      <Bar
        here={section === 'predictions' ? 'predictions' : section === 'bots' ? 'bots' : section === 'markets' ? 'markets' : 'trade'}
        practice={<PracticeSwitch />}
        wallet={
          WalletDoor ? (
            <WalletDoor />
          ) : (
            <span className={s.soon}>
              <span className={s.soonDot} aria-hidden="true" />
              {c('tradingSoon')}
            </span>
          )
        }
      />
      {DOM && view === 'scalp' && section === 'trade' ? <DomHost /> : null}
      <Header
        layout={
          <>
            {DOM && view === 'scalp' && section === 'trade' ? <DomBar /> : null}
            <OutTray />
            <LayoutMenu onView={choose} onBlock={toggle} onReset={reset} onAddChart={addChart} onLoadCustom={loadCustom} preset={() => presetNow(useWindows.getState().view)} />
          </>
        }
      />
      {!predictions && <FavoriteBar />}
    </div>
  );
}
