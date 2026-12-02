import { useMarket } from '../market/store.ts';
import { SCREENER } from '../network.ts';
import { windowsOfPage } from '../workspace/model.ts';
import { useDesk } from '../workspace/store.ts';
import { deskInstrumentOf, deskParamOf, deskWindowOf, DESK_MARKET_PARAM, isListedIn, isPerpName } from './desk.ts';

/** How long the desk waits for the venue's lists to name the market before it lets the address go. */
const WAIT_MS = 15_000;

/** The address without `?market=`: a reload of the desk never moves it again. */
function clearParam(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete(DESK_MARKET_PARAM);
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

/**
 * The desk, once it is this page's, takes the market its address names (`desk.ts`): when the venue's lists name
 * it, the first chart (else book) of the desk's page moves to it — the desk's own `instrument` change, as a pick in that
 * window's search — and the address lets it go; a value that is no market, one the lists never name, or a page with no
 * chart and no book changes nothing, and the address lets it go all the same. Returns the stop. Where the deployment does
 * not serve the screener (`RXN_SCREENER`), the desk reads nothing of its address at all.
 */
export function openAddressMarket(): () => void {
  if (!SCREENER) return () => undefined;
  const raw = deskParamOf(window.location.search);
  if (raw === null) return () => undefined;
  if (!isPerpName(raw)) {
    clearParam();
    return () => undefined;
  }
  let done = false;
  const tryOpen = () => {
    if (done || !isListedIn(useMarket.getState().known, raw)) return;
    done = true;
    clearParam();
    const desk = useDesk.getState();
    const ws = desk.ws;
    const page = ws?.pages.find((p) => p.id === ws.active);
    if (!ws || !page) return;
    const id = deskWindowOf(windowsOfPage(page), (w) => ws.windows[w]?.type);
    if (id) desk.dispatch({ t: 'instrument', id, instrument: deskInstrumentOf(raw) });
  };
  tryOpen();
  const stop = useMarket.subscribe(tryOpen);
  const timer = setTimeout(() => {
    if (!done) clearParam();
    done = true;
    stop();
  }, WAIT_MS);
  return () => {
    stop();
    clearTimeout(timer);
  };
}
