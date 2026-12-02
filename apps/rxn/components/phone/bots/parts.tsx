'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { useT } from '@/i18n/client';
import { toneOf, signedUsd, type BotKind, type Where } from '@/lib/phone-bots';
import s from './bots.module.css';

/** A coin as a person reads it: a HIP-3 market's own symbol, without its dex. */
export const coinName = (coin: string) => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

const WHERE_GLYPH: Readonly<Record<Where, ReactNode>> = {
  // A loop that closes on itself.
  self: <path d="M4 8a4 4 0 0 1 7-2.6M12 8a4 4 0 0 1-7 2.6M11 2.5v3h-3M5 13.5v-3h3" />,
  // The exchange: a stack.
  exchange: <path d="M8 2 2.5 5 8 8l5.5-3zM2.5 8 8 11l5.5-3M2.5 11 8 14l5.5-3" />,
  // The open page: a phone with a dot.
  open: <path d="M5 1.75h6a1 1 0 0 1 1 1v10.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V2.75a1 1 0 0 1 1-1zM7.25 12h1.5" />,
  // A computer.
  computer: <path d="M2.25 3h11.5v7.5H2.25zM6 13.25h4M8 10.5v2.75" />,
};

/** Where a bot runs: one chip, the same words on what runs and on what can be started. */
export function WhereChip({ where, soon = false }: { where: Where; soon?: boolean }) {
  const t = useT('phone');
  return (
    <span className={`${s.where} ${soon ? s.whereSoon : ''}`} data-where={where}>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {WHERE_GLYPH[where]}
      </svg>
      {t(`bots.where.${where}`)}
    </span>
  );
}

/** A bot's kind by its own name: the dictionaries the ticket's «Algo» reads. */
export function useKindName(): (kind: BotKind) => string {
  const b = useT('bots');
  const n = useT('botsNext');
  const a = useT('algos');
  return (kind) => (kind === 'grid' ? b('grid') : kind === 'dca' ? b('dca') : kind === 'trend' ? b('trend') : kind === 'earnings' ? n('earnings') : kind === 'legs' ? n('legs') : a(`kind.${kind}`));
}

/** One running bot as the page lists it. `result` — its one figure; `money` — dollars, coloured by their sign. */
export type Running = Readonly<{
  id: string;
  kind: BotKind;
  /** The market it trades. */
  market: string;
  state: 'running' | 'paused' | 'stopping';
  where: Where;
  demo: boolean;
  result?: Readonly<{ words: 'net' | 'realised'; money: number } | { words: 'done'; share: string }>;
  /** None — it cannot be stopped from here yet (a TWAP whose id Hyperliquid has not said). */
  stop?: () => void;
}>;

/** A running bot: what it is and where, its state and one figure, and its Stop — a thumb's size, never hidden. */
export function BotCard({ bot }: { bot: Running }) {
  const t = useT('phone');
  const c = useT('chrome');
  const name = useKindName()(bot.kind);
  const title = `${name} · ${bot.market}`;
  return (
    <li className={s.card} data-running={bot.kind} data-state={bot.state}>
      <div className={s.cardMain}>
        <b className={s.cardTitle}>
          <span>{name}</span>
          <span className={s.cardMarket}>{bot.market}</span>
          {bot.demo && <i className={s.demo}>{c('nav.practice')}</i>}
        </b>
        <div className={s.cardFacts}>
          <span className={`${s.state} ${bot.state === 'running' ? s.stateOn : ''}`}>{t(`bots.state.${bot.state}`)}</span>
          {bot.result &&
            (bot.result.words === 'done' ? (
              <span className={s.num}>{t('bots.result.done', { percent: bot.result.share })}</span>
            ) : (
              <span className={`${s.num} ${s[toneOf(bot.result.money)]}`}>{t(`bots.result.${bot.result.words}`, { amount: signedUsd(bot.result.money) })}</span>
            ))}
        </div>
        <WhereChip where={bot.where} />
      </div>
      <button type="button" className={s.stop} disabled={bot.state === 'stopping' || !bot.stop} aria-label={t('bots.stopOne', { bot: title })} onClick={bot.stop}>
        {t('bots.stop')}
      </button>
    </li>
  );
}

/**
 * «My bots»: every bot that runs, each a card with its Stop, and one «Stop all» over them. With none — one quiet line
 * that says where a started bot will show, never an empty box.
 */
export function Mine({ bots }: { bots: readonly Running[] }) {
  const only = useContext(MineKinds);
  return only ? <Orders orders={bots.filter((bot) => only.includes(bot.kind))} /> : <AllMine bots={bots} />;
}

/**
 * Which kinds a page draws of what runs, where it draws the rest itself: the bots' own page lists every bot on
 * its board, and the ticket's orders that run — TWAP and Chase — here, each card with its own Stop. Null: all of them.
 */
export const MineKinds = createContext<readonly BotKind[] | null>(null);

/** The ticket's orders that run: TWAP, Chase and RXN's own trailing stop, not bots. */
export const ORDER_KINDS: readonly BotKind[] = ['twap', 'chase', 'trail'];

/**
 * The ticket's orders that run, over the bots' page: each a card with its own Stop — a «Stop all» of the bots leaves them.
 * With none, nothing at all.
 */
function Orders({ orders }: { orders: readonly Running[] }) {
  const t = useT('bots');
  if (orders.length === 0) return null;
  return (
    <section className={s.block} data-bots-orders="" aria-labelledby="bots-orders">
      <div className={s.blockHead}>
        <h2 id="bots-orders" className={s.h2}>
          {t('page.orders')}
          <span className={s.count}>{orders.length}</span>
        </h2>
      </div>
      <p className={s.ordersLine}>{t('page.ordersLine')}</p>
      <ul className={s.cards}>
        {orders.map((bot) => (
          <BotCard key={bot.id} bot={bot} />
        ))}
      </ul>
    </section>
  );
}

function AllMine({ bots }: { bots: readonly Running[] }) {
  const t = useT('phone');
  const live = bots.filter((bot) => bot.state !== 'stopping' && bot.stop);
  return (
    <section className={s.block} data-bots-mine="" aria-labelledby="bots-mine">
      <div className={s.blockHead}>
        <h2 id="bots-mine" className={s.h2}>
          {t('bots.mine')}
          {bots.length > 0 && <span className={s.count}>{bots.length}</span>}
        </h2>
        {live.length > 0 && (
          <button type="button" className={s.stopAll} onClick={() => live.forEach((bot) => bot.stop?.())}>
            {t('bots.stopAll')}
          </button>
        )}
      </div>
      {bots.length === 0 ? (
        <div className={s.none}>
          <b>{t('bots.none')}</b>
          <span>{t('bots.noneLine')}</span>
        </div>
      ) : (
        <ul className={s.cards}>
          {bots.map((bot) => (
            <BotCard key={bot.id} bot={bot} />
          ))}
        </ul>
      )}
    </section>
  );
}
