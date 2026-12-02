'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef } from 'react';
import { useMarket } from '@/lib/market/store';
import { setMe } from '@/lib/points/me';
import { markRef } from '@/lib/ref';
import { isGuardCloid } from '@/lib/trading/tools/guard';
import { firstStep, visitStep } from '../Visit';
import { refStepsWatch } from '@/lib/visits/ref-steps';
import { showProForLink } from '../simple/view';
import { rememberTrader } from '@/lib/route';
import { rememberLeverage } from '@/lib/share/leverage';
import { useSection } from '@/lib/section';
import { useTicket } from '@/lib/ticket';
import { useForm } from '@/lib/trading/form-store';
import { linkStep, tradeFromLink, withoutTrade, type LinkTrade } from '@/lib/trading/link';
import { accessOf, useTrading } from '@/lib/trading/store';
import { useWallet } from '@/lib/wallet/store';
import { takePick } from './book-pick';
import DepositWindow from './Deposit';
import { PlanKeeperDoor } from './door';
import WithdrawWindow from './Withdraw';
import { GuardFired } from './GuardFired';
import { useTradeT } from './hooks';
import { ConnectWindow } from './ConnectWindow';
import Notify from './Notify';
import { HlReferralCard } from './HlReferral';
import { PartnerJoin } from './PartnerJoin';
import { WalletAsk } from './WalletConnect';

/** The autopilot's executor and the shadows': only in a build that names `RXN_PILOT` or `RXN_SHADOW` — written out, so a build without either carries none of it. */
const PilotRunner = process.env.NEXT_PUBLIC_RXN_PILOT === 'on' || process.env.NEXT_PUBLIC_RXN_SHADOW === 'on' ? dynamic(() => import('../pilot/Runner'), { ssr: false }) : null;

/**
 * Sign in with a Seeker or any Solana wallet: only in a build that names `RXN_SEEKER_CONNECT` — written out, so
 * a build without it carries none of it: no package, no word, no relay.
 */
const SeekerRoot = process.env.NEXT_PUBLIC_RXN_SEEKER_CONNECT === 'on' ? dynamic(() => import('./seeker/SeekerRoot'), { ssr: false }) : null;

/**
 * Sign in with an email and pay by card: only in a build that names `RXN_PRIVY` — written out, so a build
 * without it carries none of it: no package, no word, no frame.
 */
const PrivyRoot = process.env.NEXT_PUBLIC_RXN_PRIVY === 'on' ? dynamic(() => import('./privy/PrivyRoot'), { ssr: false }) : null;

/** What the new ticket's switches set once an order fills: only in a build that names `RXN_TICKET2`. */
const AfterFillKeeper = process.env.NEXT_PUBLIC_RXN_TICKET2 === 'on' ? dynamic(() => import('./ticket2/Keeper').then((m) => m.AfterFillKeeper), { ssr: false }) : null;

/** How long a note of good news stays; a refusal stays until the next step or market. */
const GOOD_NOTE_MS = 8_000;
/** How long a trade's warning stays (the safety catch's): longer than good news — it is there to be read. */
const WARN_NOTE_MS = 20_000;

/** How long a trade from a link waits for the page to be on its market. */
const LINK_WAIT_MS = 60_000;

/**
 * The trade the link asked for, read once a page: React runs an effect twice in development, and the second run finds it
 * here — the address may already be clean. Null once it is filled, dropped or given up.
 */
let linkTrade: LinkTrade | null | undefined;

/**
 * A trade from a link (the Telegram bot; an agent's preview — `lib/trading/link.ts`): once the page is on
 * the market the link names, the ticket is filled — the bot's market order with its margin and leverage, or a whole
 * order — and asked for on its side, on the Trade section. Never on another market (one the venue does not list falls
 * back to BTC: then nothing is filled), and never placed: the ticket says it was filled from a link, and its first order
 * is reviewed before it goes, whatever one-click says (`fill`, `lib/trading/form-store.ts`). Then the address drops the
 * trade, so a reload or a copied link does not fill it again.
 */
function useTradeFromLink() {
  useEffect(() => {
    if (linkTrade === undefined) linkTrade = tradeFromLink(location.search);
    const trade = linkTrade;
    if (!trade) return;
    const done = () => {
      linkTrade = null;
      // Null state: the router takes the new address as its own and keeps it.
      history.replaceState(null, '', withoutTrade(location.href));
    };
    const settle = (st: ReturnType<typeof useMarket.getState>): boolean => {
      const step = linkStep(trade, st);
      if (step.kind === 'wait') return false;
      if (step.kind === 'fill') {
        useForm.getState().fill(step.patch);
        showProForLink();
        useSection.getState().go('trade');
        useTicket.getState().ask(step.side);
      }
      done();
      return true;
    };
    if (settle(useMarket.getState())) return;
    let off = () => {};
    const timer = setTimeout(() => {
      off();
      done();
    }, LINK_WAIT_MS);
    off = useMarket.subscribe((st) => {
      if (!settle(st)) return;
      off();
      clearTimeout(timer);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, []);
}

/**
 * The steps of the `ref` funnel this terminal sees (`lib/ref.ts`): a wallet connected, ready to trade (the key
 * and the builder's ceiling approved), a position opened — each counted once for the tag this browser came with, if any.
 * A position the account held when first read was opened elsewhere: only one that appears after it counts.
 *
 * And the newcomer's first steps (`lib/visits/first.ts`), each once a browser: a wallet connected, ready to
 * trade, money on the Hyperliquid account (its value above zero — the fact only, never the sum), the first order (an
 * open order, not a Guard, or a fill that was not there at the first read) and the first trade (such a fill, or a
 * position that appears).
 */
function useRefSteps(address: string | null) {
  useEffect(() => {
    if (!address) return;
    markRef('wallet');
    visitStep('wallet');
    firstStep('wallet');
  }, [address]);
  useEffect(() => {
    /* Each step once (`lib/visits/ref-steps.ts`); once all are said the store is no longer watched for them. */
    const watch = refStepsWatch(address, { ref: markRef, visit: visitStep, first: firstStep }, isGuardCloid);
    const look = (st: ReturnType<typeof useTrading.getState>) => watch.look({ owner: st.owner, access: accessOf(st), orders: st.orders, fills: st.fills, account: st.account });
    if (look(useTrading.getState())) return;
    const off = useTrading.subscribe((st) => {
      if (look(st)) off();
    });
    return off;
  }, [address]);
}

/**
 * The page's trading, started once: the wallets of this browser found, the connected account followed, the book's picks
 * taken, a trade from a link filled, the account's notifications watched — and the deposit window,
 * drawn only when opened, and the partner link's card, drawn only when there is one to confirm.
 */
export default function Root() {
  /* The page's language for what the trading code says (`lib/trading/words.ts`), from the first draw on. */
  useTradeT();
  useTradeFromLink();
  const address = useWallet((st) => st.address);
  useEffect(() => useWallet.getState().start(), []);
  useEffect(() => useTrading.getState().follow(address), [address]);
  // A wallet connected on the terminal makes this browser a trader's: rxn.gg opens the terminal for it from now on.
  useEffect(() => {
    if (address) rememberTrader();
  }, [address]);
  // The account beside the menu's places: its points and its partner link, for as long as it is connected.
  const connected = useWallet((st) => (st.status === 'connected' ? st.address : null));
  // Kept for the bar on every page: written as it connects, let go only when a connected wallet leaves — not
  // while the page still waits for the wallet to come back on its own.
  const wasConnected = useRef(false);
  useEffect(() => {
    if (connected) setMe(connected);
    else if (wasConnected.current) setMe(null);
    wasConnected.current = connected !== null;
  }, [connected]);
  useRefSteps(address);
  // Hyperliquid's fills carry no leverage: each read of the account notes it while a position is open — whatever tab or
  // screen is in front — for that trade's PnL card later, and a market seen flat ends its note.
  useEffect(
    () =>
      useTrading.subscribe((state, prev) => {
        if (state.account && state.account !== prev.account && state.owner) rememberLeverage(state.owner, state.account.positions);
      }),
    [],
  );
  useEffect(
    () =>
      useTicket.subscribe((state, prev) => {
        if (state.picked && state.picked !== prev.picked) takePick(state.picked.price, state.picked.row, state.picked.size);
      }),
    [],
  );
  // What was said and typed stays with its market: another market starts clean — a price, and a size in its coins, mean nothing on the next one — and good news does not linger.
  useEffect(
    () =>
      useMarket.subscribe((state, prev) => {
        if (state.coin === prev.coin) return;
        useTrading.setState({ note: null });
        const { form, set } = useForm.getState();
        /* An algorithm's prices too: a chase's worst price, a ladder's ends, a trail's start belong to their market. */
        set({ price: '', trigger: '', tp: '', sl: '', chaseCap: '', scaleFrom: '', scaleTo: '', trailFrom: '', ...(form.unit === 'coins' ? { amount: '' } : {}) });
      }),
    [],
  );
  // A refusal speaks of the order that was refused: once the fields change it no longer stands over the button.
  useEffect(
    () =>
      useForm.subscribe((now, before) => {
        if ((now.form !== before.form || now.consent !== before.consent) && useTrading.getState().note?.ok === false) useTrading.setState({ note: null });
      }),
    [],
  );
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = useTrading.subscribe((state, prev) => {
      if (state.note === prev.note) return;
      if (timer) clearTimeout(timer);
      timer = null;
      const said = state.note;
      if (said?.ok) timer = setTimeout(() => useTrading.getState().note === said && useTrading.setState({ note: null }), said.warn ? WARN_NOTE_MS : GOOD_NOTE_MS);
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, []);
  return (
    <>
      <DepositWindow />
      <Notify />
      <GuardFired />
      <PartnerJoin />
      <HlReferralCard />
      <WalletAsk />
      <ConnectWindow />
      <WithdrawWindow />
      {PilotRunner && <PilotRunner />}
      {SeekerRoot && <SeekerRoot />}
      {PrivyRoot && <PrivyRoot />}
      {PlanKeeperDoor && <PlanKeeperDoor />}
      {AfterFillKeeper && <AfterFillKeeper />}
    </>
  );
}
