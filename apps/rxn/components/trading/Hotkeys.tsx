'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { SCALP_KEYS, scalpWords } from '@ryntra/core/chart/scalp';
import { useMarket } from '@/lib/market/store';
import { useTicket } from '@/lib/ticket';
import { defaultCap } from '@/lib/trading/algo/chase';
import { FLIP_WAIT_MS, useAlgos } from '@/lib/trading/algo/store';
import { requestOf, tradeLeverage, typed } from '@/lib/trading/form';
import { useForm } from '@/lib/trading/form-store';
import { useLocale } from '@/i18n/client';
import { DOM } from '@/lib/network';
import { bestFromKey } from '@/lib/trading/best-keys';
import { bindHotkey, isHotkeyCode, HOTKEY_ACTIONS, HOTKEYS_DEFAULT, hotkeyOf, isHelp, keyLabel, sanitizeHotkeys, type HotkeyAction, type Hotkeys } from '@/lib/trading/hotkeys';
import { useTrading } from '@/lib/trading/store';
import { heldTerms } from '@/lib/trading/tools/quote';
import { coinWord, say } from '@/lib/trading/words';
import { DomKeysSection } from '../scalp/DomKeys';
import { useTradeT } from './hooks';
import { planFlip, planLetsOrder, planSentOrder } from './ticket/plan-gate';
import s from './trading.module.css';

/**
 * The terminal's keys (`lib/trading/hotkeys.ts`): «?» lists them and changes them; the switch there turns them
 * on, on this device. A key acts on the market on screen and sends only with one-click on — otherwise it says so — and a
 * key that sends the ticket's amount never sends while the ticket stands filled from a link (`sendsAtOnce`). The
 * scalper's desk keys of the core are listed beside them, as they are: they live on the desk. With the desk of ladders
 * (`RXN_DOM`) its own keys stand here too, to change as on the desk (`../scalp/DomKeys.tsx`).
 */

const STORE = 'rxn.hotkeys.v1';

type Kept = Readonly<{ on: boolean; keys: Hotkeys }>;

function read(): Kept {
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORE) ?? 'null') as { on?: unknown; keys?: unknown } | null;
    return { on: raw?.on === true, keys: raw?.keys ? sanitizeHotkeys(raw.keys) : HOTKEYS_DEFAULT };
  } catch {
    return { on: false, keys: HOTKEYS_DEFAULT };
  }
}

function keep(kept: Kept): void {
  try {
    window.localStorage.setItem(STORE, JSON.stringify(kept));
  } catch {
    /* Kept for this visit only. */
  }
}

/** Whether a key press stands in a field, where it types rather than trades. */
const inField = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.closest('[role="dialog"], dialog') !== null);

/** A chase from a key: the ticket's amount and its worst price on the market on screen. */
function chaseFromKey(side: 'long' | 'short') {
  const trading = useTrading.getState();
  const coin = useMarket.getState().coin;
  const form = useForm.getState().form;
  const market = trading.markets?.find((m) => m.coin === coin);
  const mid = useMarket.getState().mids[coin] ?? null;
  if (!market || !mid) return trading.tell(say('problem.NO_PRICE'));
  /* A size by risk is the loss at a stop the chase does not place: the key never reads it as margin. */
  if (form.unit === 'risk') return trading.tell(say('hotkeys.chaseRisk'));
  const held = heldTerms(trading.account, coin);
  const request = requestOf({ ...form, kind: 'chase' }, coin, side, tradeLeverage(form, market, held), held?.margin ?? form.margin, mid);
  if (!request) return trading.tell(say('hotkeys.noAmount'));
  /* The ticket's «Up to» as typed — the chase rests at it while the price is past it; 1 % from the price when none is typed.
     One further than a tenth from the price is not this market's: said, never used. */
  /* «Up to» is typed for the ticket's side: a key for the other side takes 1 % from the price. */
  const typedCap = side === useTicket.getState().side ? typed(form.chaseCap) : null;
  if (typedCap !== null && Math.abs(typedCap - mid) / mid > 0.1) return trading.tell(say('hotkeys.capFar'));
  const cap = typedCap ?? defaultCap(side, mid, market.szDecimals);
  /* The person's own rules, as the ticket's button asks them: held, the key says why and nothing starts. */
  if (!planLetsOrder(request)) return;
  void useAlgos
    .getState()
    .start(request, { cap, takeAfterMs: form.chaseTake === null ? null : form.chaseTake * 1000 })
    .then((ok) => planSentOrder(request, ok));
}

/** What a key's order asks before it goes: the person's own rules, as the ticket's button asks them. */
const PLAN_ASK = { lets: planLetsOrder, sent: planSentOrder } as const;

/** The keys that send what the ticket holds — its amount, its leverage — not a way out of a position. */
const FROM_TICKET: ReadonlySet<HotkeyAction> = new Set(['chaseBuy', 'chaseSell', 'bidBuy', 'askSell']);

function act(action: HotkeyAction): void {
  const trading = useTrading.getState();
  const coin = useMarket.getState().coin;
  if (!trading.armed) return trading.tell(say('hotkeys.needsOneClick', { action: say(`hotkeys.action.${action}`) }));
  /* Filled from a link: its first order goes from the ticket's button, reviewed — never from a key. */
  if (FROM_TICKET.has(action) && useForm.getState().fromLink) return trading.tell(say('ticket.fromLinkFirst'));
  const held = trading.account?.positions.some((p) => p.coin === coin && p.size !== 0) === true;
  switch (action) {
    case 'chaseBuy':
      return chaseFromKey('long');
    case 'chaseSell':
      return chaseFromKey('short');
    case 'bidBuy':
      return bestFromKey('long', PLAN_ASK);
    case 'askSell':
      return bestFromKey('short', PLAN_ASK);
    case 'stopChase':
      return void useAlgos.getState().stopMarket(coin);
    case 'flatten':
      return void useAlgos.getState().flatten(coin);
    case 'cancelMarket':
      /* A chase there would place again: it stops first, its order with the rest. */
      return void useAlgos
        .getState()
        .stopMarket(coin)
        .then(() => useTrading.getState().cancelMarket(coin, true));
    default:
      if (!held) return trading.tell(say('hotkeys.noPosition', { coin: coinWord(coin) }));
      if (action === 'flip')
        /* The market's chase stops first — within a few seconds, else no flip; one-click is asked again when it goes. */
        return void useAlgos
          .getState()
          .stopMarket(coin, FLIP_WAIT_MS)
          .then((clear) => {
            if (!clear) return useTrading.getState().tell(say('positions.chaseStoppingFlip'));
            if (!useTrading.getState().armed) return useTrading.getState().tell(say('hotkeys.flipNeedsOneClick'));
            /* The side it turns to opens a trade: the person's own rules first. */
            const flipped = planFlip(coin);
            if (!flipped) return;
            return void useTrading
              .getState()
              .flip(coin)
              .then((outcome) => flipped(outcome?.ok === true));
          });
      if (action === 'breakeven') return void trading.breakeven(coin);
      /* A chase there would buy the position back: it stops first. */
      return void useAlgos
        .getState()
        .stopMarket(coin, FLIP_WAIT_MS)
        .then((clear) => {
          if (!clear) return useTrading.getState().tell(say('positions.chaseStoppingClose'));
          if (!useTrading.getState().armed) return useTrading.getState().tell(say('hotkeys.halfNeedsOneClick'));
          return void useTrading.getState().close(coin, 0.5);
        });
  }
}

/** The list of keys: the switch, each action with its key (a click, then a key, changes it), and the desk's own. */
function KeysDialog({ kept, onChange, onClose }: { kept: Kept; onChange: (kept: Kept) => void; onClose: () => void }) {
  const t = useTradeT();
  const locale = useLocale();
  const [binding, setBinding] = useState<HotkeyAction | null>(null);
  /* The desk's own keys are named by the core chart, in its languages. */
  const words = scalpWords(locale === 'uk' ? 'uk' : 'en').keys;
  useEffect(() => {
    if (!binding) return;
    const press = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.code === 'Escape') return setBinding(null);
      if (event.code === 'Backspace' || event.code === 'Delete') onChange({ ...kept, keys: bindHotkey(kept.keys, binding, null) });
      else if (isHotkeyCode(event.code) && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) onChange({ ...kept, keys: bindHotkey(kept.keys, binding, event.code) });
      else return;
      setBinding(null);
    };
    window.addEventListener('keydown', press, true);
    return () => window.removeEventListener('keydown', press, true);
  }, [binding, kept, onChange]);
  return (
    <div className={s.keysBody}>
      <label className={s.check}>
        <input type="checkbox" checked={kept.on} onChange={(e) => onChange({ ...kept, on: e.target.checked })} />
        <span>{t('hotkeys.on')}</span>
      </label>
      <p className={s.dim}>{t('hotkeys.help')}</p>
      <ul className={s.keysList}>
        {HOTKEY_ACTIONS.map((action) => (
          <li key={action}>
            <span>{t(`hotkeys.action.${action}`)}</span>
            <button type="button" className={s.keyCap} aria-pressed={binding === action} aria-label={t('hotkeys.change', { action: t(`hotkeys.action.${action}`), key: keyLabel(kept.keys[action]) })} onClick={() => setBinding(binding === action ? null : action)}>
              {binding === action ? t('hotkeys.press') : keyLabel(kept.keys[action])}
            </button>
          </li>
        ))}
        <li>
          <span>{t('hotkeys.theseKeys')}</span>
          <span className={s.keyCap}>?</span>
        </li>
      </ul>
      <p className={s.keysHead}>{t('hotkeys.scalpDesk')}</p>
      <ul className={s.keysList}>
        {SCALP_KEYS.map((key) => (
          <li key={`${key.action}:${key.code}`}>
            <span>{words.actions[key.action]}</span>
            <span className={s.keyCap}>{key.label}</span>
          </li>
        ))}
      </ul>
      {/* The desk of ladders' own keys (`RXN_DOM`): changed here as on the desk. */}
      {DOM ? <DomKeysSection headClass={s.keysHead} /> : null}
      <div className={s.dialogActions}>
        <button type="button" className={s.back} onClick={() => onChange({ ...kept, keys: HOTKEYS_DEFAULT })}>
          {t('hotkeys.defaults')}
        </button>
        <button type="button" className={s.act} onClick={onClose}>
          {t('hotkeys.done')}
        </button>
      </div>
    </div>
  );
}

/** «?» under the ticket, and the keys themselves while they are on. */
export function Hotkeys() {
  const t = useTradeT();
  const [kept, setKept] = useState<Kept>({ on: false, keys: HOTKEYS_DEFAULT });
  const [open, setOpen] = useState(false);
  useEffect(() => setKept(read()), []);
  const change = (next: Kept) => {
    setKept(next);
    keep(next);
  };
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (inField(event.target) || event.defaultPrevented) return;
      if (isHelp(event) && !event.ctrlKey && !event.altKey && !event.metaKey) {
        event.preventDefault();
        return setOpen(true);
      }
      if (!kept.on) return;
      const action = hotkeyOf(kept.keys, { code: event.code, ctrl: event.ctrlKey, alt: event.altKey, meta: event.metaKey, shift: event.shiftKey, repeat: event.repeat });
      if (!action) return;
      event.preventDefault();
      act(action);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [kept]);
  return (
    <>
      <button type="button" className={s.keysOpen} aria-label={t('hotkeys.title')} title={t('hotkeys.titleHelp')} onClick={() => setOpen(true)} data-testid="keys-open">
        ?{kept.on ? <span className={s.keysOn} aria-hidden="true" /> : null}
      </button>
      <KeysDialogFrame open={open} onClose={() => setOpen(false)}>
        <KeysDialog kept={kept} onChange={change} onClose={() => setOpen(false)} />
      </KeysDialogFrame>
    </>
  );
}

/** The dialog the keys stand in: modal, Escape closes it (while no key is being bound). */
function KeysDialogFrame({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const t = useTradeT();
  const [box, setBox] = useState<HTMLDialogElement | null>(null);
  useEffect(() => {
    if (!box) return;
    if (open && !box.open) box.showModal();
    if (!open && box.open) box.close();
  }, [open, box]);
  return (
    <dialog ref={setBox} className={s.dialog} aria-label={t('hotkeys.title')} onClose={onClose}>
      {open && (
        <div className={s.dialogBody}>
          <h2 className={s.dialogTitle}>{t('hotkeys.title')}</h2>
          {children}
        </div>
      )}
    </dialog>
  );
}
