import { create } from 'zustand';

/** Whether RXN Assistant's panel is open: the desk's button, the phone's, and the key A open the same one. */
type State = { open: boolean; toggle: () => void; set: (open: boolean) => void };

export const useAssistant = create<State>((set) => ({
  open: false,
  toggle: () => set((st) => ({ open: !st.open })),
  set: (open) => set({ open }),
}));
