'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/i18n/client';
import { parseSettings, SETTINGS_KEY } from '@/lib/bar/settings';
import { useMarket } from '@/lib/market/store';
import { PRACTICE_MARKET, PRACTICE_START, practiceOpens } from '@/lib/practice/rules';
import { usePractice } from '@/lib/practice/store';
import { practiceTab } from '@/lib/practice/tab';
import { usePathRoom } from '../path/room';
import { usd } from './hooks';
import s from './practice.module.css';

/**
 * Practice's engine comes when practice is on, or asked for: the first page carries only the way in. Its grids' runner
 * comes with it, so a grid kept from the last visit goes on whatever the screen shows.
 */
const engine = () =>
  Promise.all([import('@/lib/practice/engine'), import('@/lib/practice/grid')]).then(([m, g]) => {
    g.runGrids();
    return m;
  });

/**
 * Practice on: the engine, what the browser kept, then practice. A person on a market Demo does not trade yet (a HIP-3
 * market: `practiceOpens`) is taken to Demo's own market first and told so in one line — every way into Demo (the first
 * steps, the ticket's «Try in Demo», the switch, the path, the assistant) lands on a ticket that trades, never on «opens
 * soon».
 */
export function enterPractice(): void {
  const from = useMarket.getState().coin;
  const moved = !practiceOpens(from);
  if (moved) useMarket.getState().select(PRACTICE_MARKET);
  engine()
    .then((m) => {
      m.loadPractice();
      return m.startPractice().then(() => {
        if (moved && usePractice.getState().on) m.tell('movedTo', { from: from.slice(from.indexOf(':') + 1), coin: PRACTICE_MARKET });
      });
    })
    .catch(unreachable);
}

/** Practice off — the switch's Live: the paper account stays as it stands, and a position or order kept is said once. */
function leavePractice(): void {
  engine().then((m) => {
    const kept = Object.values(usePractice.getState().books).some((b) => b.position || b.lines.length > 0);
    m.stopPractice();
    if (kept) m.tell('stays', {}, 'info');
  }, unreachable);
}

/** The practice's code did not come (the network): the way in stays, and the person hears it. */
function unreachable(): void {
  usePractice.setState({ ready: true, said: { key: 'loadFailed', at: Date.now(), tone: 'bad' } });
}

/**
 * Whether this page opens on practice — only by the person's own act: the link asks for it, Demo was on in this very tab
 * before a reload, or the person asked every visit to (the gear's «Start in practice») and this tab has not
 * chosen Live. A new visit opens live.
 */
function wanted(): boolean {
  if (new URLSearchParams(location.search).has('practice')) return true;
  const kept = practiceTab();
  if (kept) return kept === 'on';
  try {
    return parseSettings(localStorage.getItem(SETTINGS_KEY)).practiceFirst;
  } catch {
    return false;
  }
}

/** How long a line said to the person stays. */
const SAID_MS = 5_000;

/**
 * Practice over the whole page: what the browser kept is read once. While practice is on, the header's switch alone says
 * so (one sign, not five) — the screen keeps its own edges. The one line said to the person (an order refused, a
 * liquidation, a replay's result) rises at the foot.
 */
export function PracticeFrame() {
  const said = usePractice((st) => st.said);
  const replaying = usePractice((st) => st.replay !== null);
  const [shown, setShown] = useState(said);
  /* The newcomer's path on a phone stands over the position's line: the line said rises at the top instead. */
  const path = usePathRoom((st) => st.room);
  const t = useT('practice');
  /* A replay's chart is yesterday: what stays live — the book, the tape, the header's price — goes quiet beside it. */
  useEffect(() => {
    const root = document.documentElement;
    if (replaying) root.dataset.replay = '';
    else delete root.dataset.replay;
    return () => void delete root.dataset.replay;
  }, [replaying]);

  useEffect(() => {
    if (wanted())
      engine()
        .then((m) => m.loadPractice())
        .catch(unreachable);
    else usePractice.setState({ ready: true });
  }, []);
  useEffect(() => {
    setShown(said);
    if (!said) return;
    const timer = setTimeout(() => setShown(null), SAID_MS);
    return () => clearTimeout(timer);
  }, [said]);

  return (
    shown && (
      <p className={s.toast} role="status" data-tone={shown.tone} data-up={path ? '' : undefined}>
        {shown.key ? t(`said.${shown.key}`, shown.values) : shown.text}
      </p>
    )
  );
}

/**
 * The header's Live / Demo switch, the same on a computer and a phone: the mode is seen at once, and one tap turns it.
 * Demo is practice — paper money on live prices; Live leaves it, the paper account kept for the next time. Practice open
 * in another tab of this browser: Demo stays lit with a mark, and a tap takes it here.
 */
export function PracticeSwitch() {
  const ready = usePractice((st) => st.ready);
  const on = usePractice((st) => st.on);
  const elsewhere = usePractice((st) => st.elsewhere);
  const t = useT('demo');
  return (
    <div className={s.mode} role="group" aria-label={t('label')} data-practice-switch="">
      <button type="button" className={s.modeItem} data-mode="live" aria-pressed={ready && !on} disabled={!ready} onClick={() => on && leavePractice()}>
        <span>{t('live')}</span>
      </button>
      <button
        type="button"
        className={s.modeItem}
        data-mode="demo"
        aria-pressed={ready && on}
        disabled={!ready}
        title={elsewhere ? t('elsewhere') : t('title', { amount: `$${PRACTICE_START.toLocaleString('en-US')}` })}
        onClick={() => (!on || elsewhere) && enterPractice()}
      >
        <span>
          {t('demo')}
          {elsewhere && <i className={s.modeAway} aria-hidden="true" />}
        </span>
      </button>
    </div>
  );
}

/**
 * The phone's line under the market while practice is on, in place of the day's figures: the account's equity and, with a
 * position open, its P/L — the row's and the chart's (`pnl.ts`) — a tap opens the account. The header's switch says Demo;
 * the line names only a replay.
 */
export function PracticeStrip({ onOpen }: { onOpen: () => void }) {
  const account = usePractice((st) => st.account);
  const replay = usePractice((st) => (st.replay && st.replayState ? st.replayState.account : null));
  const equity = replay ? Number(replay.equity) : account.equity;
  const open = replay ? Number(replay.unrealised) : account.unrealised;
  const t = useT('practice');
  return (
    <button type="button" className={s.strip} onClick={onOpen} aria-label={t('pill.stripLabel', { open: open ? 'yes' : 'no', equity: usd(equity), pnl: usd(open, true) })}>
      {replay && (
        <span className={`${s.pill} ${s.pillOn}`}>
          <span className={s.pillWord}>{t('pill.replay')}</span>
        </span>
      )}
      <b className={s.pillFigure}>{usd(equity)}</b>
      {open !== 0 && (
        <span className={open > 0 ? s.up : s.down} data-pnl="">
          {usd(open, true)}
        </span>
      )}
      <span className={s.stripNo}>{t('pill.noMoney')}</span>
    </button>
  );
}

/**
 * Where the ticket waits for trading (rxn.gg's preview): the way into practice — live prices, the real limits, no money.
 * A ticket that trades has none under it: the header's switch is the way in on every screen.
 */
export function PracticeEnter() {
  const ready = usePractice((st) => st.ready);
  const t = useT('practice');
  if (!ready) return null;
  return (
    <div className={s.enter}>
      <button type="button" className={s.act} onClick={enterPractice}>
        {t('pill.with', { amount: `$${PRACTICE_START.toLocaleString('en-US')}` })}
      </button>
    </div>
  );
}
