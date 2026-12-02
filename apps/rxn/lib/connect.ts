/**
 * The page's ask for the wallet window: a page with a Connect of its own (rxn.gg/portfolio's card, the phone's
 * third first step) sends this event, and the bar's wallet — the terminal's, mounted on the page through the door —
 * opens its window in place. The wallet's code comes after the page, so an ask made before it stands waits
 * here and a press is never lost. Only a word between the two: nothing here reaches the wallet. Pure.
 */
export const CONNECT_EVENT = 'rxn:connect';

/** How long an ask waits for the wallet: a window opening by itself long after the press would be a surprise. */
export const ASK_WAITS_MS = 30_000;

/**
 * What the wallet is asked for: `deposit` — the bar's Deposit, pressed with no wallet: the window says the
 * wallet is for a deposit; null — a plain Connect.
 */
export type ConnectPurpose = 'deposit' | null;

let hearing = 0;
let askedAt: number | null = null;
let askedFor: ConnectPurpose = null;

const purposeOf = (event: Event): ConnectPurpose => ((event as CustomEvent<unknown>).detail === 'deposit' ? 'deposit' : null);

/** Opens the wallet window of the bar on this page: at once, or the moment the wallet comes. */
export const askConnect = (purpose?: unknown): void => {
  /* A page may hand this to a button as it is: its click event is no purpose. */
  const asked: ConnectPurpose = purpose === 'deposit' ? 'deposit' : null;
  if (hearing > 0) window.dispatchEvent(typeof CustomEvent === 'function' ? new CustomEvent(CONNECT_EVENT, { detail: asked }) : new Event(CONNECT_EVENT));
  else {
    askedAt = Date.now();
    askedFor = asked;
  }
};

/** The bar's wallet hears the asks and answers the one that waited for it. Gives back how to stop hearing. */
export const hearConnect = (answer: (purpose: ConnectPurpose) => void): (() => void) => {
  hearing += 1;
  const ask = (event: Event) => answer(purposeOf(event));
  window.addEventListener(CONNECT_EVENT, ask);
  const waited = askedAt !== null && Date.now() - askedAt <= ASK_WAITS_MS;
  const purpose = askedFor;
  askedAt = null;
  askedFor = null;
  if (waited) answer(purpose);
  return () => {
    hearing -= 1;
    window.removeEventListener(CONNECT_EVENT, ask);
  };
};
