import { create } from 'zustand';
import { FORM_DEFAULT, type TicketForm } from './form.ts';

/**
 * The ticket as typed, shared: the ticket draws it, the chart draws its draft lines and moves its prices
 * (`onDraftMove`), a pick on the book fills its limit. Kept for the visit; a reload starts clean. The one thing kept in
 * the browser: that the person said once they understand liquidation above 20×.
 *
 * Filled from a link (`fill` — an agent's preview, the Telegram bot, a widget: `link.ts`), the ticket says so and its
 * first order is reviewed before it goes, however the person trades (`sendsAtOnce`); the order sent (`sent`), the next
 * goes as they chose. A field changed by hand keeps the mark: it is still the link's order until it is sent.
 */

/* v2 since the leverage rule changed: the word given under the old rule (above 5×, up to RXN's 20×) does not stand for 21× and up. */
const CONSENT_STORE = 'rxn.ticket.consent.v2';

function readConsent(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(CONSENT_STORE) === '1';
  } catch {
    return false;
  }
}

type State = {
  form: TicketForm;
  consent: boolean;
  /** Filled from a link and not sent since: its first order is reviewed. */
  fromLink: boolean;
  set: (patch: Partial<TicketForm>) => void;
  /** The ticket filled from a link: the fields, and the mark. */
  fill: (patch: Partial<TicketForm>) => void;
  /** An order of the ticket went through its review: the mark goes. */
  sent: () => void;
  agree: () => void;
};

export const useForm = create<State>((set, get) => ({
  form: FORM_DEFAULT,
  consent: readConsent(),
  fromLink: false,
  set: (patch) => set({ form: { ...get().form, ...patch } }),
  fill: (patch) => set({ form: { ...get().form, ...patch }, fromLink: true }),
  sent: () => set({ fromLink: false }),
  agree: () => {
    try {
      window.localStorage.setItem(CONSENT_STORE, '1');
    } catch {
      /* Said for this visit; the next asks again. */
    }
    set({ consent: true });
  },
}));
