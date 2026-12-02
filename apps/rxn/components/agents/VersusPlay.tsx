'use client';

import { useCallback, useEffect, useState } from 'react';
import { LOCALE_INFO, type Locale } from '@/i18n/config';
import { useFormat } from '@/i18n/client';
import { format, type Values } from '@/i18n/icu';
import type messages from '@/i18n/messages/en/versus';
import { claimPrize, dropEntry, entryOf, joinWeek, ME_EVENT, readMe, sendOrder, type Claimed, type Entry, type Me, type PlayError } from '@/lib/versus/client';
import type { ClaimRefusal } from '@/lib/versus/serve';
import { PRIZE } from '@/engine/versus-prize';
import { Connect, useWallet } from './Wallet';
import s from './agents.module.css';
import v from './versus.module.css';

type Shape<T> = { [K in keyof T]: T[K] extends string ? string : Shape<T[K]> };
/** The words the server hands this card and one's own row (`VersusYou`): the join's, the entry's, the table's — in the page's language. */
export type PlayWords = Shape<Pick<typeof messages, 'join' | 'play' | 'table'>>;

export type PlayProps = Readonly<{
  locale: Locale;
  week: string;
  over: boolean;
  words: PlayWords;
  markets: readonly string[];
  budgetUsd: number;
  maxLeverage: number;
  minOrderUsd: number;
  perHour: number;
  /** The week has a prize: the join says only a wallet's entry can take it. */
  prized?: boolean;
}>;

const AMOUNTS = [100, 250, 500, 1_000] as const;
const REFRESH_MS = 60_000;

/**
 * rxn.gg/agents/arena/versus's entry card: one tap joins this week — without a wallet, as an anonymous name this
 * browser keeps; with one, by its signature of words only. Then the entry and its ticket: a market of the week, an amount,
 * Buy · long or Sell · short at the market, each filled by RXN's server at Hyperliquid's live mid; what it holds at live
 * prices, each with Close; its place on the table. Every figure is the server's (`/api/versus/me`); this card counts
 * nothing itself. Each week it reads goes on to one's own row under the table (`ME_EVENT`, `VersusYou`). In a week with a
 * prize, whether its wallet may take it, its place in line, and once the close has decided it, «Claim the
 * prize» — the same wallet signs words, nothing is paid here.
 */
export function VersusPlay({ locale, week, over, words, markets, budgetUsd, maxLeverage, minOrderUsd, perHour, prized = false }: PlayProps) {
  const f = useFormat();
  const intl = LOCALE_INFO[locale].intl;
  const say = (text: string, values?: Values) => format(text, values, intl);
  const usd = (n: number) => f.usd(n, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${usd(Math.abs(n))}`;
  const list = new Intl.ListFormat(intl, { style: 'long', type: 'conjunction' }).format(markets);
  const refusal = (error: PlayError): string => {
    const r = words.play.refused;
    if (error === 'market') return say(r.market, { markets: list });
    if (error === 'small') return say(r.small, { usd: f.usd(minOrderUsd, { maximumFractionDigits: 0 }) });
    if (error === 'lever') return say(r.lever, { x: maxLeverage });
    return say(r[error]);
  };
  const pw = words.play.prize;
  const prizeUsd = (n: number) => f.usd(n, { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
  // A day of the prize's rules, the month written out: a sentence may end on it.
  const dayOf = (t: number) => f.date(t, { month: 'long', day: 'numeric', timeZone: 'UTC' });
  const timeOf = (t: number) => f.date(t, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });
  const claimRefusal = (error: PlayError | ClaimRefusal, close: number): string => {
    if (error === 'early') return say(pw.refused.early, { time: timeOf(close) });
    if (error === 'noPrize' || error === 'late' || error === 'entry' || error === 'unplaced') return say(pw.refused[error]);
    return refusal(error);
  };
  /** What a claim taken says: its place's USDC on its way, or why this wallet cannot take it. */
  const claimedText = (c: Readonly<{ status: Claimed['status']; usdc: number | null; cutoff: number }>): string => {
    if (c.status === 'won' && c.usdc !== null) return say(pw.won, { usd: prizeUsd(c.usdc), days: PRIZE.payDays });
    if (c.status === 'pending') return say(pw.pending);
    if (c.status === 'young') return say(pw.young, { cutoff: dayOf(c.cutoff) });
    if (c.status === 'none') return say(pw.never);
    return say(pw.out);
  };

  const [entry, setEntry] = useState<Entry | null | undefined>(undefined);
  const [me, setMe] = useState<Me | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Readonly<{ text: string; good: boolean }> | null>(null);
  const [withWallet, setWithWallet] = useState(false);
  const [show, setShow] = useState(false);
  const [connected, setConnected] = useWallet();
  const [coin, setCoin] = useState(markets[0]!);
  const [amount, setAmount] = useState('250');

  useEffect(() => setEntry(entryOf(week)), [week]);

  const refresh = useCallback(async (of: Entry) => {
    const r = await readMe(of);
    const tell = (me: Me | null) => window.dispatchEvent(new CustomEvent<Me | null>(ME_EVENT, { detail: me }));
    if (r.ok) {
      setMe(r.me);
      tell(r.me);
    } else if (r.error === 'gone' || r.error === 'key') {
      dropEntry(of.week);
      setEntry(null);
      setMe(null);
      tell(null);
      setSaid({ text: words.play.lost, good: false });
    }
  }, [words.play.lost]);

  useEffect(() => {
    if (!entry) return;
    void refresh(entry);
    const id = setInterval(() => {
      if (!document.hidden) void refresh(entry);
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [entry, refresh]);

  const join = async (wallet: Parameters<typeof joinWeek>[1]) => {
    setBusy(true);
    setSaid(null);
    const r = await joinWeek(week, wallet);
    setBusy(false);
    if (r.ok) setEntry(r.entry);
    else setSaid({ text: refusal(r.error), good: false });
  };

  const claim = async (close: number) => {
    if (!entry || !connected) return;
    setBusy(true);
    setSaid(null);
    const r = await claimPrize(entry.week, { signer: connected.wallet.provider, address: connected.address });
    setBusy(false);
    if (r.ok) setSaid({ text: claimedText(r.claimed), good: r.claimed.status === 'won' || r.claimed.status === 'pending' || r.claimed.status === 'out' });
    else setSaid({ text: claimRefusal(r.error, close), good: false });
    await refresh(entry);
  };

  const order = async (ask: Parameters<typeof sendOrder>[1]) => {
    if (!entry) return;
    setBusy(true);
    setSaid(null);
    const r = await sendOrder(entry, ask);
    setBusy(false);
    if (r.ok) {
      const px = f.number(r.fill.price, { maximumSignificantDigits: 6 });
      setSaid({ text: say(words.play.filled, { side: r.fill.side, size: f.number(r.fill.size, { maximumFractionDigits: 5 }), coin: r.fill.coin, price: px }), good: true });
    } else setSaid({ text: refusal(r.error), good: false });
    await refresh(entry);
  };

  // Before the browser was read: the card's room, so nothing below it moves.
  if (entry === undefined) return <div className={v.entry} aria-busy="true" />;

  if (!entry) {
    if (over) return <p className={s.lead}>{words.join.over}</p>;
    return (
      <div className={v.entry}>
        <p className={v.entryLine}>{words.join.line}</p>
        <div className={v.joinActions}>
          <button type="button" className={s.go} disabled={busy} onClick={() => void join(null)} data-testid="versus-join">
            {busy && !withWallet ? words.join.joining : words.join.go}
          </button>
          <button type="button" className={s.ghost} aria-expanded={withWallet} onClick={() => setWithWallet((w) => !w)}>
            {words.join.wallet}
          </button>
        </div>
        <p className={s.hint}>{words.join.anon}</p>
        {prized ? <p className={s.hint}>{pw.anon}</p> : null}
        {withWallet ? (
          <div className={v.walletBox}>
            <p className={s.hint}>{words.join.walletLine}</p>
            {connected ? (
              <>
                <label className={v.check}>
                  <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
                  <span>
                    {words.join.show}
                    <span className={v.checkHint}>{show ? '' : words.join.showHint}</span>
                  </span>
                </label>
                <button type="button" className={s.ghost} disabled={busy} onClick={() => void join({ signer: connected.wallet.provider, address: connected.address, show })}>
                  {busy ? words.join.signing : words.join.sign}
                </button>
              </>
            ) : (
              <Connect onConnected={setConnected} />
            )}
          </div>
        ) : null}
        {said ? <p className={said.good ? s.ok : s.error} role="status">{said.text}</p> : null}
      </div>
    );
  }

  const live = me?.live ?? null;
  const ended = me?.row?.run.ended ?? null;
  const done = over || me?.over === true;
  const hour = me?.hour ?? 0;
  const time = timeOf;
  const prize = me?.prize ?? null;
  // In a week with a prize: whether this wallet may take it, from its age as its join read it.
  const ageLine = !prize ? null : !entry.signed ? pw.anon : me?.age?.v === 'old' ? say(pw.old, { cutoff: dayOf(prize.cutoff) }) : me?.age?.v === 'new' ? say(pw.new, { cutoff: dayOf(prize.cutoff) }) : me?.age?.v === 'none' ? pw.none : me?.age?.v === 'unknown' ? pw.unknown : pw.unread;
  const holds = prize !== null && prize.prize !== null && (prize.status === 'won' || prize.status === 'pending');
  const canClaim = prize !== null && prize.phase === 'claims' && entry.signed && !prize.claimed && (prize.status === 'won' || prize.status === 'pending' || prize.status === 'out');
  const claimedLine = prize?.claimed && !(prize.paidUsdc > 0) && prize.phase !== 'before' ? claimedText({ status: prize.status ?? 'out', usdc: prize.prize === null ? null : (prize.usdc[prize.prize] ?? null), cutoff: prize.cutoff }) : null;
  return (
    <div className={v.entry}>
      <div className={v.entryHead}>
        <p className={v.you}>{say(words.play.you, { name: entry.name })}</p>
        {entry.signed ? <span className={v.kind}>{words.play.signed}</span> : null}
      </div>
      <p className={s.hint}>{me?.row ? say(words.play.place, { place: me.row.place, of: me.row.of, time: time(me.row.at) }) : words.play.unplaced}</p>
      {ageLine ? <p className={s.hint}>{ageLine}</p> : null}
      {prize && prize.phase === 'before' && holds ? <p className={s.ok}>{say(pw.inLine, { usd: prizeUsd(prize.usdc[prize.prize!]!), time: time(prize.close) })}</p> : null}
      {prize && prize.paidUsdc > 0 ? <p className={s.ok}>{say(pw.paid, { usd: prizeUsd(prize.paidUsdc) })}</p> : claimedLine ? <p className={s.hint}>{claimedLine}</p> : null}
      {prize && prize.phase === 'over' && !prize.claimed && holds ? <p className={s.hint}>{pw.closed}</p> : null}
      {canClaim ? (
        <div className={v.walletBox}>
          <p className={s.hint}>{pw.claimLine}</p>
          {connected ? (
            <button type="button" className={s.go} disabled={busy} onClick={() => void claim(prize!.close)} data-testid="versus-claim">
              {busy ? pw.claiming : pw.claim}
            </button>
          ) : (
            <Connect onConnected={setConnected} />
          )}
        </div>
      ) : null}
      {live ? (
        <dl className={v.figs} aria-label={words.play.now}>
          <div>
            <dt>{words.play.net}</dt>
            <dd className={live.netUsd > 0 ? s.up : live.netUsd < 0 ? s.down : ''}>{signed(live.netUsd)}</dd>
          </div>
          <div>
            <dt>{words.play.open}</dt>
            <dd className={live.openUsd > 0 ? s.up : live.openUsd < 0 ? s.down : ''}>{signed(live.openUsd)}</dd>
          </div>
          <div>
            <dt>{words.play.fees}</dt>
            <dd>{usd(live.feesUsd)}</dd>
          </div>
          <div>
            <dt>{words.play.held}</dt>
            <dd>
              {f.usd(live.heldUsd, { maximumFractionDigits: 0 })} <span className={v.of}>{say(words.play.of, { max: f.usd(budgetUsd * maxLeverage, { maximumFractionDigits: 0 }) })}</span>
            </dd>
          </div>
        </dl>
      ) : null}
      {done ? <p className={s.lead}>{words.play.weekOver}</p> : ended ? <p className={s.lead}>{say(words.play.ended, { end: ended })}</p> : null}
      {!ended && live ? (
        live.positions.length ? (
          <ul className={v.positions}>
            {live.positions.map((p) => (
              <li key={p.coin} className={v.position}>
                <span>{say(words.play.position, { side: p.size > 0 ? 'long' : 'short', size: f.number(Math.abs(p.size), { maximumFractionDigits: 5 }), coin: p.coin, entry: f.number(p.entry, { maximumSignificantDigits: 6 }), pnl: signed(p.pnlUsd) })}</span>
                {done ? null : (
                  <button type="button" className={s.ghost} disabled={busy} aria-label={say(words.play.closeLabel, { coin: p.coin })} onClick={() => void order({ coin: p.coin, close: true })}>
                    {words.play.close}
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className={s.hint}>{words.play.none}</p>
        )
      ) : null}
      {done || ended ? null : (
        <form
          className={v.ticket}
          onSubmit={(e) => {
            e.preventDefault();
          }}
        >
          <fieldset className={v.coins}>
            <legend>{words.play.market}</legend>
            {markets.map((m) => (
              <label key={m} className={v.coin}>
                <input type="radio" name="versus-coin" value={m} checked={coin === m} onChange={() => setCoin(m)} />
                <span>{m}</span>
              </label>
            ))}
          </fieldset>
          <label className={v.amount}>
            <span>{words.play.amount}</span>
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} aria-describedby="versus-amounts" />
          </label>
          <div className={v.amounts} id="versus-amounts">
            {AMOUNTS.map((n) => (
              <button key={n} type="button" className={v.amountChip} aria-pressed={amount === String(n)} onClick={() => setAmount(String(n))}>
                {f.usd(n, { maximumFractionDigits: 0 })}
              </button>
            ))}
          </div>
          <div className={v.sides}>
            <button type="button" className={`${s.ghost} ${v.buy}`} disabled={busy || !(Number(amount) > 0)} onClick={() => void order({ coin, side: 'buy', usd: Number(amount) })} data-testid="versus-buy">
              {busy ? words.play.sending : words.play.buy}
            </button>
            <button type="button" className={`${s.ghost} ${v.sell}`} disabled={busy || !(Number(amount) > 0)} onClick={() => void order({ coin, side: 'sell', usd: Number(amount) })} data-testid="versus-sell">
              {busy ? words.play.sending : words.play.sell}
            </button>
          </div>
          <p className={s.fine}>{say(words.play.orders, { n: hour, max: perHour })}</p>
        </form>
      )}
      {said ? <p className={said.good ? s.ok : s.error} role="status">{said.text}</p> : null}
    </div>
  );
}
