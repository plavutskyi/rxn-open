import { create } from 'zustand';
import { AMOUNT_UNITS, SWITCHES_DEFAULT, type AmountUnit, type Switches } from './form-switches.ts';

/**
 * The new ticket's switches as typed, beside the professional ticket's own form (`form-store.ts`), which keeps
 * the side's prices, the leverage, the margin mode and reduce-only: kept for the visit, a reload starts with every
 * switch off. The order type and the size are the shared form's own: the new ticket writes its amount there in coins — the
 * size the chart, the book, one-click and the keys send — and takes in what a plan, the assistant or a link wrote there
 * (`wrote`: the size it last wrote, so its own write is never taken for another's). The amount's unit the person picked
 * is kept on this device (`rememberUnit`): their own money until they pick another.
 */
type State = {
  switches: Switches;
  /** The size this ticket last wrote in the shared form, as it wrote it; null before it wrote one. */
  wrote: Readonly<{ amount: string; unit: string }> | null;
  set: (patch: Partial<Switches>) => void;
  setWrote: (wrote: Readonly<{ amount: string; unit: string }> | null) => void;
};

export const useSwitches = create<State>((set, get) => ({
  switches: SWITCHES_DEFAULT,
  wrote: null,
  set: (patch) => set({ switches: { ...get().switches, ...patch } }),
  setWrote: (wrote) => set({ wrote }),
}));

/** Where this device keeps the amount's unit the person picked last. */
export const UNIT_KEY = 'rxn.ticket.unit.v1';

type Keeps = Pick<Storage, 'getItem' | 'setItem'>;
const storageOf = (): Keeps | null | undefined => globalThis.localStorage;

/** The amount's unit picked last on this device; null when none was, or the browser keeps nothing (private mode, storage off). */
export function rememberedUnit(storage: () => Keeps | null | undefined = storageOf): AmountUnit | null {
  try {
    const unit = storage()?.getItem(UNIT_KEY) ?? '';
    return (AMOUNT_UNITS as readonly string[]).includes(unit) ? (unit as AmountUnit) : null;
  } catch {
    return null;
  }
}

/** Keeps the unit picked for the next visit; a browser that keeps nothing is no problem: the unit holds for this visit. */
export function rememberUnit(unit: AmountUnit, storage: () => Keeps | null | undefined = storageOf): void {
  try {
    storage()?.setItem(UNIT_KEY, unit);
  } catch {
    /* Private mode or storage off: nothing to keep. */
  }
}
