'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocale } from '@/i18n/client';
import { isStale, staleRoomBps } from '@/engine/assistant';
import { isAiLocale, type AiLocale } from '@/lib/ai/config';
import { useAssistant } from '@/lib/ai/open';
import { fromPanel, HELLO, PANEL_PATH, type CardView, type FromPanel, type JournalRow, type PanelMessage, type PanelState, type PickView } from '@/lib/ai/protocol';
import { answersLeft, answersOf, DEEP_ESTIMATE, DEFAULT_DEEP_MODEL, QUICK_MODEL, reserveOf } from '@/lib/ai/rates';
import type { TicketCard } from '@/lib/ai/tools';
import { shownMarket, shownMarkets } from '@/lib/ai/names';
import { fill, nounOf, WORDS, type AiWords } from '@/lib/ai/words';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { usePracticeForm } from '@/lib/practice/form';
import { useSection } from '@/lib/section';
import { useTicket } from '@/lib/ticket';
import { useForm } from '@/lib/trading/form-store';
import { guardChoices, guardWanted } from '@/lib/trading/guards';
import { useWallet } from '@/lib/wallet/store';
import { useWindows } from '@/lib/window/store';
import { enterPractice } from '../practice/PracticeFrame';
import s from './assistant.module.css';

/**
 * RXN Assistant's host in the terminal: the panel's frame — sandboxed, no origin of its own — and
 * everything the panel cannot do itself. The host asks `/api/ai` (same origin, the session's cookie), keeps the
 * conversation as data (IndexedDB, 30 days), writes each ticket card from the engine's numbers, and hands the panel a
 * whole state to draw over a `MessageChannel` port. From the port it takes only `fromPanel`'s messages.
 *
 * A ticket opens in the person's own ticket — the same form a Telegram link fills — where they review it and sign
 * with their wallet; «Try in Demo» fills Demo's. Nothing here signs an order, holds a key or sends one.
 */

type Me = Readonly<{
  open: boolean;
  signedIn: boolean;
  address?: string;
  guestLeft?: number;
  balance?: Readonly<{ credits: number; answers: number; trialUntil: number | null; reserved: number; trialHad: boolean }>;
  deep?: Readonly<{ model: string; credits: number; reserve?: number; quickReserve?: number }>;
  error?: string;
}>;

type Msg = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  unverified?: string[];
  cards?: TicketCard[];
  pick?: Raw;
  note?: string;
  tone?: 'warn' | 'bad' | 'info';
  credits?: string;
};

type Raw = Readonly<Record<string, unknown>>;

const DB = 'rxn-ai';
const KEEP_MS = 30 * 86_400_000;
const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const money = (n: number | null | undefined) => (typeof n === 'number' && Number.isFinite(n) ? (n === 0 ? '$0' : `$${Math.abs(n) >= 100 ? n.toFixed(0) : Math.abs(n) >= 0.01 ? n.toFixed(2) : n.toFixed(4)}`) : '—');
const nid = () => Math.random().toString(36).slice(2, 10);

/* The conversation on this device, 30 days — as data, never as markup. */
function idb<T>(run: (store: IDBObjectStore) => IDBRequest<T>, mode: IDBTransactionMode = 'readonly'): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      const open = indexedDB.open(DB, 1);
      open.onupgradeneeded = () => open.result.createObjectStore('chat');
      open.onerror = () => resolve(null);
      open.onsuccess = () => {
        try {
          const req = run(open.result.transaction('chat', mode).objectStore('chat'));
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      };
    } catch {
      resolve(null);
    }
  });
}
/* A conversation 30 days without a word is deleted from the device, not only left unread. */
const loadChat = () =>
  idb<{ at: number; messages: Msg[] } | undefined>((st) => st.get('current')).then((v) => {
    if (v && Date.now() - v.at >= KEEP_MS) void idb((st) => st.delete('current'), 'readwrite');
    return v && Date.now() - v.at < KEEP_MS && Array.isArray(v.messages) ? v.messages.slice(-60) : [];
  });
const saveChat = (messages: Msg[]) => void idb((st) => st.put({ at: Date.now(), messages: messages.slice(-60) }, 'current'), 'readwrite');

/** Guard as this device has it for the card's market and wallet — on unless the person switched it off there; null: not read. */
function guardOn(card: TicketCard): boolean | null {
  try {
    return card.address ? guardWanted(guardChoices(card.address), card.market) : true;
  } catch {
    return null;
  }
}

function cardView(card: TicketCard, w: AiWords, mid: number | null): CardView {
  const price = (n: number | null) => (n === null || !Number.isFinite(n) ? '—' : formatPrice(n, card.szDecimals));
  const symbol = card.market.includes(':') ? card.market.slice(card.market.indexOf(':') + 1) : card.market;
  const lev = card.leverageFrom === 'person' ? `${card.leverage}×` : card.leverageFrom === 'position' ? fill(w.ticket.leveragePosition, { n: card.leverage }) : card.leverageFrom === 'venue-cap' ? fill(w.ticket.leverageCap, { n: card.leverage, said: card.leverageAsked ?? '?' }) : fill(w.ticket.leverageDefault, { n: card.leverage });
  const fee = money(card.hyperliquidFee + card.rxnFee);
  /* The numbers a decision stands on, in sight: what is bought, where it stops, what it risks and costs, what RXN earns. */
  const rows: [string, string][] = [
    [w.ticket.order, card.orderType === 'market' ? w.ticket.market : card.orderType === 'post-only' ? w.ticket.postOnly : w.ticket.limit],
    [w.ticket.size, `${card.size} ${symbol}`],
    [w.ticket.stop, price(card.stop)],
    ...(card.takeProfit ? ([[w.ticket.tp, price(card.takeProfit)]] as [string, string][]) : []),
    [w.ticket.leverage, `${lev} · ${card.marginMode === 'cross' ? w.ticket.cross : w.ticket.isolated}`],
    [w.ticket.liq, card.liquidationEstimate && card.liquidation !== null ? `≈ ${price(card.liquidation)}` : price(card.liquidation)],
    [card.onHolding === 'adds' || card.onHolding === 'flips' ? w.ticket.riskThis : w.ticket.risk, money(card.atRisk)],
    [w.ticket.fee, card.feeUpTo && !card.fillsNow ? fill(w.ticket.upTo, { fee }) : fee],
    [w.ticket.rxn, money(card.rxnFee)],
    ...(card.onHolding ? ([[w.ticket.holding, w.ticket[card.onHolding]]] as [string, string][]) : []),
  ];
  /* The rest of the engine's numbers, behind «Details»: every warning about them stays in sight below. */
  const more: [string, string][] = [
    [w.ticket.notional, money(card.notional)],
    [w.ticket.entry, price(card.entry)],
    [w.ticket.margin, money(card.margin)],
    ...(card.slippageBps !== null && card.slippageBps > 0.05 ? ([[w.ticket.slippage, `${card.slippageBps.toFixed(1)} ${w.ticket.bps}`]] as [string, string][]) : []),
    /* The stop's own walk through the book — in the risk above. */
    ...((card as { exitSlippageBps?: number | null }).exitSlippageBps ? ([[w.ticket.slippageOut, `≈ ${(card as { exitSlippageBps: number }).exitSlippageBps.toFixed(1)} ${w.ticket.bps}`]] as [string, string][]) : []),
    [w.ticket.total, money(card.total)],
    /* Guard (on) — as this device has it for this market; switched in the person's own ticket, never by the Assistant. */
    [w.ticket.guard, guardOn(card) === null ? w.ticket.guardUnread : guardOn(card) ? w.ticket.guardOn : w.ticket.guardOff],
    /* Funding over the horizon the person said, and what comes before it ends. */
    ...(card.fundingOverHorizon !== null && card.horizonHours ? ([[fill(w.ticket.funding, { h: card.horizonHours }), fill(card.fundingOverHorizon >= 0 ? w.ticket.pay : w.ticket.receive, { x: money(Math.abs(card.fundingOverHorizon)) })]] as [string, string][]) : []),
    ...((card.events ?? []).map((e) => [e.title, new Date(e.at).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' })] as [string, string])),
  ];
  const warns = [card.fillsNow ? w.ticket.fillsNow : null, guardOn(card) === null ? w.ticket.guardUnreadWarn : guardOn(card) ? null : w.ticket.guardWarn, (card.events ?? []).some((e) => e.kind === 'closed') ? w.ticket.closed : null, card.calendarUnknown ? w.ticket.noCalendar : null, card.calendarNone ? w.ticket.cryptoCalendar : null, card.horizonUnread ? w.ticket.horizonUnread : null, ...(card.stopsPastLiquidation ?? []).map((p) => fill(w.ticket.oldStop, { p: price(p) })), ...(card.crossMoves ?? []).map((x) => { const at = (n: number) => (Number.isFinite(n) ? (typeof x.szDecimals === 'number' ? formatPrice(n, x.szDecimals) : String(Number(n.toPrecision(6)))) : '—'); return fill(x.stopsPassed.length ? w.ticket.crossStop : w.ticket.crossMove, { coin: x.coin, from: at(x.from), to: at(x.to), p: x.stopsPassed.map(at).join(', ') }); })].filter(Boolean);
  return {
    id: card.id,
    /* The ticker as the site's lists show it; the dex is said on the venue line below. */
    title: shownMarket(card.market),
    side: card.side,
    sideWord: card.side === 'long' ? w.ticket.long : w.ticket.short,
    rows,
    more,
    venue: card.dex === '' ? `${w.ticket.venue}: ${w.ticket.hyperliquid}` : `${w.ticket.venue}: ${card.dex.toUpperCase()} · ${fill(w.ticket.deployer, { who: card.deployer ? shortAddress(card.deployer) : '?' })}`,
    rxnLine: fill(w.ticket.rxnLine, { entry: money(card.rxnFee).replace(/^\$/, ''), exit: money(card.rxnExit).replace(/^\$/, '') }),
    /* No price read now is no proof the ticket still holds: stale until one is. */
    stale: isStale(card, mid) ? fill(w.ticket.stale, { bps: staleRoomBps(card) }) : null,
    warn: warns.length ? warns.join(' ') : null,
  };
}

function pickView(raw: Raw, w: AiWords): PickView {
  const rows = (list: unknown, value: (r: Raw) => string) => (Array.isArray(list) ? (list as Raw[]).map((r) => [shownMarket(String(r.market)), value(r)] as const) : []);
  const pct = (v: unknown, d = 2) => (typeof v === 'number' ? `${v > 0 ? '+' : ''}${v.toFixed(d)}%` : '—');
  const compact = (v: unknown) => (typeof v === 'number' ? `$${Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(v)}` : '—');
  return {
    groups: [
      { title: w.pick.movers, rows: rows(raw.movers, (r) => pct(r.change24hPct)) },
      { title: w.pick.funding, rows: rows(raw.funding, (r) => pct(r.fundingPerHourPct, 4)) },
      { title: w.pick.oi, rows: rows(raw.oi, (r) => compact(r.openInterestUsd)) },
    ],
    calendar: Array.isArray(raw.calendar) ? (raw.calendar as Raw[]).map((e) => `${shownMarkets(String(e.title))} · ${new Date(String(e.at)).toUTCString().slice(5, 22)} UTC`) : [],
  };
}

const MODELS: Readonly<Record<string, string>> = { 'claude-sonnet-5-5': 'Sonnet 5.5', 'claude-opus-5-5': 'Opus 5.5' };

export default function AssistantHost() {
  const locale = useLocale();
  const open = useAssistant((st) => st.open);
  const desk = useWindows((st) => st.desk);
  const coin = useMarket((st) => st.coin);
  /* Live prices, so a card goes stale the moment its price runs past its room. */
  const mids = useMarket((st) => st.mids);
  const ctx = useMarket((st) => st.ctx);
  const lang: AiLocale = isAiLocale(locale) ? locale : 'en';
  const num = (n: number) => n.toLocaleString(lang === 'uk' ? 'uk-UA' : 'en-US', { maximumFractionDigits: 1 });
  const w = WORDS[lang];

  const [messages, setMessages] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [deep, setDeep] = useState(false);
  const [draft, setDraft] = useState<{ text: string; seq: number }>({ text: '', seq: 0 });
  const [view, setView] = useState<'chat' | 'journal'>('chat');
  const [journal, setJournal] = useState<JournalRow[] | null>(null);
  const [signing, setSigning] = useState(false);
  const pending = useRef<'ticket' | 'check' | null>(null);
  const abort = useRef<AbortController | null>(null);
  const port = useRef<MessagePort | null>(null);
  const frame = useRef<HTMLIFrameElement | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    void loadChat().then((m) => {
      loaded.current = true;
      if (m.length) setMessages(m);
    });
  }, []);
  useEffect(() => {
    if (loaded.current) saveChat(messages);
  }, [messages]);

  const readMe = useCallback(async () => {
    try {
      const res = await fetch('/api/ai/me', { cache: 'no-store' });
      const body = (await res.json().catch(() => ({}))) as Me;
      setMe(res.ok ? body : { open: false, signedIn: false, error: body.error ?? 'off' });
    } catch {
      setMe({ open: false, signedIn: false, error: 'busy' });
    }
  }, []);
  useEffect(() => {
    if (open && !me) void readMe();
  }, [open, me, readMe]);

  /* The key A, where nothing is being typed; «/» stays the docs' search. Read by its place, as the terminal's own keys are,
     so a Ukrainian layout opens it too; a key the person gave to a trading action (taken before it, in the capture phase)
     stays theirs. */
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.code !== 'KeyA' || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      useAssistant.getState().toggle();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const say = useCallback((note: string, tone: Msg['tone'] = 'info') => setMessages((m) => [...m, { id: nid(), role: 'assistant', text: '', note, tone }]), []);

  const ask = useCallback(
    async (text: string, kind: string) => {
      if (busy) return;
      const history = messages.filter((m) => m.text).slice(-12).map((m) => ({ role: m.role, text: m.text }));
      const reply: Msg = { id: nid(), role: 'assistant', text: '' };
      setMessages((m) => [...m, { id: nid(), role: 'user', text }, reply]);
      setBusy(true);
      setStatus(w.status.thinking);
      const update = (patch: (r: Msg) => Msg) => setMessages((m) => m.map((x) => (x.id === reply.id ? patch(x) : x)));
      const controller = new AbortController();
      abort.current = controller;
      try {
        const res = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, kind, deep, market: coin, locale: lang, history }), signal: controller.signal });
        if (!res.ok || !res.body) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          const code = body.error ?? 'busy';
          const words: Record<string, string> = { guestOut: w.guestOut, invite: w.invite, zero: w.zero, tooMany: w.tooMany, tooLong: w.tooLong, closedHere: w.closedHere, off: w.off, dayCap: w.dayCap };
          /* Every refusal before the model carries the fixed help line: words of distress the check missed never meet only «no». */
          update((r) => ({ ...r, note: `${words[code] ?? w.busy} ${w.helpLine}`, tone: code === 'zero' || code === 'guestOut' ? 'warn' : 'bad' }));
          if (code === 'zero' || code === 'guestOut') void readMe();
          return;
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let at: number;
          while ((at = buffer.indexOf('\n')) >= 0) {
            const line = buffer.slice(0, at);
            buffer = buffer.slice(at + 1);
            let e: Raw;
            try {
              e = JSON.parse(line) as Raw;
            } catch {
              continue;
            }
            if (e.t === 'status') {
              const k = String(e.key) as keyof AiWords['status'];
              setStatus(fill(w.status[k] ?? w.status.thinking, { market: shownMarket(String(e.market ?? '')) }));
            } else if (e.t === 'text') update((r) => ({ ...r, text: r.text + String(e.d ?? '') }));
            else if (e.t === 'ticket') update((r) => ({ ...r, cards: [...(r.cards ?? []), e.card as TicketCard] }));
            else if (e.t === 'pick') update((r) => ({ ...r, text: w.pick.lead, pick: e }));
            else if (e.t === 'distress') {
              /* Distress: earlier cards in this chat no longer open — the tickets are paused. */
              setMessages((all) => all.map((x) => (x.cards?.length ? { ...x, cards: x.cards.map((k) => ({ ...k, opened: true })) } : x)));
              update((r) => ({ ...r, text: e.harm ? w.harm : fill(w.distress, { time: new Date(Number(e.until)).toLocaleString(locale, { weekday: 'short', hour: '2-digit', minute: '2-digit' }) }) }));
            }
            else if (e.t === 'note') {
              const said: Record<string, string> = { guardUnknown: w.guardUnknown, ticketsOff: w.ticketsOff, freeAnswer: fill(w.guest, { n: Math.max(0, ((me as { freeLeft?: number } | null)?.freeLeft ?? 1) - 1) }), ticketsDay: w.ticketsDay, deepShort: w.deepShort, signInFirst: `${w.signInFirst} ${w.helpLine}`, recalcRefused: w.recalcRefused, paused: fill(w.paused, { time: new Date(Number(e.until)).toLocaleString(locale) }) };
              update((r) => ({ ...r, note: said[String(e.key)] ?? w.busy, tone: 'warn' }));
            }
            /* An answer that did not finish was never checked: its words go, only the note stays. */
            else if (e.t === 'error') update((r) => ({ ...r, text: '', cards: [], note: e.code === 'declined' ? w.declined : w.busy, tone: 'bad' }));
            else if (e.t === 'final') {
              const credits = typeof e.credits === 'number' && e.credits > 0 ? `−${e.credits} · ${MODELS[String(e.model)] ?? ''}` : undefined;
              update((r) => ({ ...r, text: e.withheld ? w.withheld : typeof e.text === 'string' ? e.text : r.text, cards: e.dropTickets ? [] : r.cards, /* The server replaced each number no data verified by the mark: only the mark is ever marked, never a number. */ unverified: typeof e.masked === 'number' && e.masked > 0 ? [w.hidden] : [], credits, ...(e.declined ? { note: w.declined, tone: 'warn' as const } : e.empty ? { note: w.busy, tone: 'warn' as const } : {}) }));
              if (e.balance && typeof e.balance === 'object') setMe((m) => (m ? { ...m, balance: e.balance as Me['balance'] } : m));
              else if (!me?.signedIn) void readMe();
            }
          }
        }
      } catch {
        /* Stopped before its final check: the unchecked words are not kept, on screen or in the saved chat. */
        update((r) => ({ ...r, text: '', note: controller.signal.aborted ? w.stopped : w.busy, tone: controller.signal.aborted ? 'info' : 'bad' }));
      } finally {
        abort.current = null;
        setBusy(false);
        setStatus(null);
      }
    },
    [busy, messages, w, deep, coin, lang, locale, readMe, me?.signedIn],
  );

  const signIn = useCallback(async () => {
    const { wallet, address } = useWallet.getState();
    if (!wallet || !address) return say(w.noWallet, 'warn');
    setSigning(true);
    try {
      const post = (body: unknown) => fetch('/api/ai/me', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const prep = (await (await post({ step: 'prepare', address })).json()) as { message?: string; nonce?: string; issuedAt?: string; address?: string };
      if (!prep.message) return say(w.signInFailed, 'bad');
      const hex = `0x${Array.from(new TextEncoder().encode(prep.message), (b) => b.toString(16).padStart(2, '0')).join('')}`;
      const signature = await wallet.provider.request({ method: 'personal_sign', params: [hex, address] });
      const done = await post({ step: 'sign', address, nonce: prep.nonce, issuedAt: prep.issuedAt, signature });
      const body = (await done.json().catch(() => ({}))) as { trial?: string; balance?: Me['balance'] };
      if (!done.ok) return say(w.signInFailed, 'bad');
      await readMe();
      const until = body.balance?.trialUntil ? new Date(body.balance.trialUntil).toLocaleDateString(locale) : '';
      const nextMonth = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 1)).toLocaleDateString(locale);
      const trialWords: Record<string, string> = { granted: fill(w.trialGranted, { credits: body.balance?.credits ?? 0, date: until }), had: w.trialHad, ip: w.trialIp, day: w.trialDay, month: fill(w.trialFull, { date: nextMonth }), balance: w.trialBalance, age: w.trialAge };
      say(trialWords[body.trial ?? 'had'] ?? w.signedIn, body.trial === 'granted' ? 'info' : 'warn');
    } catch {
      say(w.signInFailed, 'bad');
    } finally {
      setSigning(false);
    }
  }, [readMe, say, w, locale]);

  const openJournal = useCallback(async () => {
    setView('journal');
    try {
      const body = (await (await fetch('/api/ai/me?journal=1', { cache: 'no-store' })).json()) as { journal?: Raw[] };
      setJournal(
        (body.journal ?? []).map((e) => ({
          when: new Date(Number(e.at)).toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
          what: [w.journal[String(e.kind) as 'trial' | 'spend' | 'refund' | 'purchase'] ?? String(e.kind), e.action ? (w.journal.actions[String(e.action) as keyof AiWords['journal']['actions']] ?? '') : '', e.reason === 'lapsed' ? w.journal.lapsed : e.reason === 'withheld' ? w.journal.withheld : ''].filter(Boolean).join(' · '),
          model: MODELS[String(e.model)] ?? '',
          credits: e.kind === 'trial' || e.kind === 'purchase' ? `+${num(Number(e.tenths) / 10)}` : e.kind === 'refund' ? '0' : `−${num(Number(e.tenths) / 10)}`,
        })),
      );
    } catch {
      setJournal([]);
    }
  }, [locale, w]);

  const card = (id: string) => messages.flatMap((m) => m.cards ?? []).find((c) => c.id === id) ?? null;

  /* A card opens in the real ticket once: after that the position it was worked out on may be gone — recalculated first. */
  const opened = useRef(new Set<string>());
  const openTicket = useCallback(
    async (id: string, practice: boolean) => {
      const c = card(id);
      if (!c) return;
      if (!practice && (opened.current.has(c.id) || (c as { opened?: boolean }).opened)) return say(w.ticket.opened, 'warn');
      /* The operator switched the Assistant's tickets off: a card already on screen does not open in the real ticket either. */
      if (!practice && (me as { tickets?: boolean } | null)?.tickets !== true) return say(w.ticketsOff, 'warn');
      /* Worked out for one address — its position, its margin: only that wallet opens it, never another. */
      const wallet = useWallet.getState().address?.toLowerCase() ?? null;
      const owner = c.address?.toLowerCase() ?? null;
      if (!practice && (!owner || !wallet || wallet !== owner)) return say(owner && wallet ? fill(w.ticket.wrongWallet, { ticket: shortAddress(owner), wallet: shortAddress(wallet) }) : fill(w.ticket.connectSame, { ticket: owner ? shortAddress(owner) : '—' }), 'warn');
      /* A card from hours ago was worked out on that hour's position, margin and range: recalculated first. */
      if (Date.now() - c.at > 6 * 3_600_000) return say(w.ticket.old, 'warn');
      /* The price may have run since the panel drew the card: checked again here, not trusted from the panel. */
      if (isStale(c, useMarket.getState().mids[c.market] ?? useMarket.getState().ctx[c.market]?.markPx ?? null)) return say(fill(w.ticket.stale, { bps: staleRoomBps(c) }), 'warn');
      /* The server's own word before the real ticket: the operator's switch, a distress pause from any chat, two Guards today. */
      if (!practice) {
        const res = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'open', kind: 'open', market: c.market, locale: lang, card: { id: c.id } }) }).catch(() => null);
        if (!res || !res.ok) {
          const why = res ? ((await res.json().catch(() => ({}))) as { error?: string; until?: number }) : {};
          return say(why.error === 'ticketsOff' ? w.ticketsOff : why.error === 'guardUnknown' ? w.guardUnknown : why.error === 'old' ? w.ticket.tooOld : why.error === 'opened' ? w.ticket.opened : why.error === 'replaced' ? w.ticket.replaced : why.until ? fill(w.paused, { time: new Date(why.until).toLocaleString(locale) }) : w.busy, 'warn');
        }
      }
      const market = useMarket.getState();
      if (market.coin !== c.market) market.select(c.market);
      const limit = c.orderType !== 'market';
      if (practice) {
        usePracticeForm.getState().set({ kind: limit ? 'limit' : 'market', amount: (c.margin + c.hyperliquidFee + c.rxnFee).toFixed(2), price: limit ? String(c.entry) : '', leverage: c.leverage, margin: 'isolated', tpsl: true, sl: String(c.stop), tp: c.takeProfit ? String(c.takeProfit) : '' });
        enterPractice();
      } else {
        /* The engine's own size, in coins: the ticket quotes it again at its price, and never sizes it anew. */
        useForm.getState().set({ kind: limit ? 'limit' : 'market', tif: c.orderType === 'post-only' ? 'Alo' : 'Gtc', unit: 'coins', amount: c.size, price: limit ? String(c.entry) : '', tpsl: true, sl: String(c.stop), tp: c.takeProfit ? String(c.takeProfit) : '', reduceOnly: false, leverage: c.leverage, margin: c.marginMode === 'cross' ? 'cross' : 'isolated' });
        opened.current.add(c.id);
        /* Kept with the chat, so a reload does not open it again. */
        /* The other cards on this market were worked out on the position before it: they no longer open either. */
        setMessages((all) => all.map((x) => (x.cards?.some((k) => k.market === c.market) ? { ...x, cards: x.cards.map((k) => (k.market === c.market ? { ...k, opened: true } : k)) } : x)));
      }
      useSection.getState().go('trade');
      useTicket.getState().ask(c.side);
      /* The ticket is the person's to read in full: the panel steps aside (the conversation stays). */
      useAssistant.getState().set(false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [messages, me?.address],
  );

  /* The price moved past a card's room: the engine again on the same words (no model, no credit), old and new in sight. */
  const recalc = useCallback(
    async (id: string) => {
      const c = card(id);
      if (!c) return;
      /* An opened card is done: recalculated, it would add to the position it just opened. */
      if (opened.current.has(c.id) || (c as { opened?: boolean }).opened) return say(w.ticket.opened, 'warn');
      try {
        const res = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'recalc', kind: 'recalc', market: c.market, locale: lang, card: { id: c.id } }) });
        if (res.status === 409) {
          const why = (await res.json().catch(() => ({}))) as { error?: string; until?: number };
          return say(why.error === 'ticketsDay' ? w.ticketsDay : why.error === 'ticketsOff' ? w.ticketsOff : why.error === 'guardUnknown' ? w.guardUnknown : why.error === 'old' ? w.ticket.tooOld : why.error === 'opened' ? w.ticket.opened : why.error === 'replaced' ? w.ticket.replaced : why.until ? fill(w.paused, { time: new Date(why.until).toLocaleString(locale) }) : w.recalcPaused, 'warn');
        }
        const lines = res.ok ? (await res.text()).trim().split('\n').map((l) => JSON.parse(l) as Raw) : [];
        const next = lines.find((e) => e.t === 'ticket')?.card as TicketCard | undefined;
        if (!next) return say(w.recalcRefused, 'warn');
        /* Opened while the recalculation ran: the new card would add to the position just opened — not shown. */
        if (opened.current.has(c.id)) return say(w.ticket.opened, 'warn');
        setMessages((m) => m.map((x) => (x.cards?.some((k) => k.id === id) ? { ...x, cards: x.cards.map((k) => (k.id === id ? next : k)), note: fill(w.ticket.changed, { old: c.size, new: next.size, risk: money(next.atRisk) }), tone: 'info' } : x)));
      } catch {
        say(w.busy, 'bad');
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [messages, lang, w],
  );

  const quick = useCallback(
    (kind: string) => {
      const market = coin;
      if (kind === 'ticket' || kind === 'check-trade') {
        pending.current = kind === 'ticket' ? 'ticket' : 'check';
        setDraft((d) => ({ text: kind === 'ticket' ? fill(w.ask.ticket, { market }) : w.ask.checkTrade, seq: d.seq + 1 }));
        return;
      }
      const text = fill(w.ask[kind as 'moving' | 'calendar' | 'check' | 'explain'], { market });
      /* Another button pressed: the armed «Build a ticket» is let go — the next typed message is no ticket by itself. */
      pending.current = null;
      void ask(text, kind);
    },
    [ask, coin, w],
  );

  const onPanel = useCallback(
    (m: FromPanel) => {
      switch (m.type) {
        case 'ask': {
          /* The button's kind holds only while its words still open the message («Build a ticket on ETH: …»). */
          const armed = pending.current;
          pending.current = null;
          const opens = armed === 'ticket' ? /^\s*(?:build\s+a\s+ticket\s+on|склади\s+квиток\s+на)\s/i.test(m.text) : armed === 'check' ? /^\s*(?:check\s+my\s+trade|перевір\s+мою\s+угоду)/i.test(m.text) : false;
          const kind = armed && opens ? armed : 'free';
          setDraft((d) => ({ text: '', seq: d.seq }));
          return void ask(m.text.trim(), kind);
        }
        case 'quick':
          return quick(m.kind);
        case 'pick':
          return quick(m.kind === 'ticket' ? 'ticket' : 'check-trade');
        case 'deep':
          return setDeep(m.on);
        case 'draft':
          return;
        case 'open-ticket':
          return openTicket(m.id, false);
        case 'practice-ticket':
          return openTicket(m.id, true);
        case 'recalc':
          return void recalc(m.id);
        case 'sign-in':
          return void signIn();
        case 'sign-out':
          return void fetch('/api/ai/me', { method: 'DELETE' }).then(() => {
            /* Signed out: the conversation on this device goes too — the next person here starts clean. */
            setMessages([]);
            void idb((st) => st.delete('current'), 'readwrite');
            setView('chat');
            return readMe();
          });
        case 'view':
          return m.view === 'journal' ? (me?.signedIn ? void openJournal() : void signIn()) : setView('chat');
        case 'new-chat':
          setMessages([]);
          return setView('chat');
        case 'stop':
          return abort.current?.abort();
        case 'close':
          return useAssistant.getState().set(false);
        case 'ready':
          return;
      }
    },
    [ask, quick, openTicket, recalc, signIn, readMe, openJournal, me?.signedIn],
  );
  const onPanelRef = useRef(onPanel);
  onPanelRef.current = onPanel;

  /* The state the panel draws: everything written here, the cards from the engine's numbers. */
  const balance = me?.signedIn && me.balance ? me.balance : null;
  const credits = balance?.credits ?? 0;
  /* Answers left as the server counts them: none under what one answer holds, then one more for each answer's price past it. */
  const hold = me?.deep?.quickReserve ?? reserveOf(QUICK_MODEL, 'quick');
  const left = credits < hold ? 0 : answersLeft(credits - hold) + 1;
  /* No credits: the three free Quick answers a day still stand — said, not «used up». */
  const freeLeft = (me as { freeLeft?: number } | null)?.freeLeft ?? 0;
  const state: PanelState = {
    messages: [
      ...((me as { invited?: boolean } | null)?.invited === false ? [{ id: 'invite', role: 'assistant' as const, text: '', note: w.invite, tone: 'info' as const }] : []),
      ...(balance && left <= 0 && freeLeft <= 0 ? [{ id: 'zero', role: 'assistant' as const, text: '', note: credits > 0 ? fill(w.tooFew, { credits }) : w.zero, tone: 'warn' as const }] : []),
      ...(balance && left > 0 && credits <= 20 ? [{ id: 'low', role: 'assistant' as const, text: '', note: fill(w.low, { credits: num(credits), creditsWord: nounOf(lang, credits, 'credits') }), tone: 'warn' as const }] : []),
      ...(balance?.trialUntil && balance.trialUntil - Date.now() < 3 * 86_400_000 && balance.trialUntil > Date.now() ? [{ id: 'ends', role: 'assistant' as const, text: '', note: fill(w.trialEnds, { date: new Date(balance.trialUntil).toLocaleDateString(locale) }), tone: 'info' as const }] : []),
      ...(me && !me.open ? [{ id: 'off', role: 'assistant' as const, text: '', note: me.error === 'closedHere' ? w.closedHere : w.off, tone: 'warn' as const }] : []),
      ...messages.map(
        (m): PanelMessage => ({
          id: m.id,
          role: m.role,
          /* The answer as the site names markets (`CBRS`, not `xyz:CBRS`); the history sent back keeps the ids. */
          text: m.role === 'assistant' ? shownMarkets(m.text) : m.text,
          unverified: m.unverified,
          cards: m.cards?.map((c) => cardView(c, w, mids[c.market] ?? ctx[c.market]?.markPx ?? null)),
          pick: m.pick ? pickView(m.pick, w) : undefined,
          note: m.note,
          tone: m.tone,
          credits: m.credits,
        }),
      ),
    ],
    busy,
    status,
    balance: balance ? (left <= 0 && freeLeft > 0 ? fill(w.guest, { n: freeLeft, answers: nounOf(lang, freeLeft, 'answers') }) : fill(w.balance, { n: left, answers: nounOf(lang, left, 'answers') })) : me?.open ? fill(w.guest, { n: me.guestLeft ?? 0, answers: nounOf(lang, me.guestLeft ?? 0, 'answers') }) : null,
    balanceTone: balance ? (left <= 0 ? 'zero' : credits <= 20 ? 'low' : 'ok') : (me?.guestLeft ?? 1) > 0 ? 'ok' : 'zero',
    signedIn: Boolean(me?.signedIn),
    deepAllowed: Boolean(me?.signedIn) && (me?.deep as { on?: boolean } | undefined)?.on !== false,
    signing,
    deep,
    deepCost: fill(w.deepCost, { n: answersOf(me?.deep?.credits ?? DEEP_ESTIMATE[DEFAULT_DEEP_MODEL]), answers: nounOf(lang, answersOf(me?.deep?.credits ?? DEEP_ESTIMATE[DEFAULT_DEEP_MODEL]), 'answers'), max: Math.ceil(me?.deep?.reserve ?? reserveOf(DEFAULT_DEEP_MODEL, 'deep')) }),
    market: coin ? shownMarket(coin) : coin,
    draft: draft.text,
    draftSeq: draft.seq,
    view,
    journal,
    journalHead: balance ? [`${w.journal.available}: ${num(credits)} · ${fill(w.balance, { n: left, answers: nounOf(lang, left, 'answers') })}`, ...(balance.reserved ? [`${w.journal.reserved}: ${balance.reserved}`] : []), ...(balance.trialUntil ? [`${w.journal.trialUntil}: ${new Date(balance.trialUntil).toLocaleDateString(locale)}`] : []), me?.address ? shortAddress(me.address) : ''] : [],
  };
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    port.current?.postMessage({ type: 'state', state });
  });

  /* The frame loaded: a port of its own, the words, then the state. Its messages come through the port alone. */
  const [frameKey, setFrameKey] = useState(0);
  const handed = useRef(false);
  const onLoad = useCallback(() => {
    const win = frame.current?.contentWindow;
    if (!win) return;
    /* One port per frame: a frame that loads again (it navigated) is replaced, never handed a second port. */
    if (handed.current) {
      handed.current = false;
      port.current?.close();
      port.current = null;
      setFrameKey((k) => k + 1);
      return;
    }
    handed.current = true;
    port.current?.close();
    const channel = new MessageChannel();
    port.current = channel.port1;
    channel.port1.onmessage = (e) => {
      const m = fromPanel(e.data);
      if (!m) return;
      if (m.type === 'ready') {
        channel.port1.postMessage({ type: 'init', words: w, lang });
        channel.port1.postMessage({ type: 'state', state: stateRef.current });
        return;
      }
      onPanelRef.current(m);
    };
    /* The frame has no origin of its own (sandboxed): '*' is the only target a browser takes for it. */
    win.postMessage({ type: HELLO }, '*', [channel.port2]);
  }, [w, lang]);

  useEffect(() => {
    if (!open) {
      port.current?.close();
      port.current = null;
      handed.current = false;
    }
  }, [open]);

  if (!isAiLocale(locale) || !open) return null;
  /* On the body, over the site's bar and tabs: the terminal's own layers stack below them. */
  return createPortal(
    <>
      {!desk && <button type="button" className={s.scrim} aria-label={w.close} onClick={() => useAssistant.getState().set(false)} />}
      <div className={desk ? s.desk : s.sheet} role="dialog" aria-label={w.title} data-ai-panel="">
        <iframe key={frameKey} ref={frame} className={s.frame} src={PANEL_PATH} sandbox="allow-scripts" title={w.title} onLoad={onLoad} referrerPolicy="no-referrer" />
      </div>
    </>,
    document.body,
  );
}
