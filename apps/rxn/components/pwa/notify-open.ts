import { create } from 'zustand';

/** Whether the notifications screen is open: the bell, the gear and the screen itself share it. */
export const useNotifyOpen = create<{ open: boolean }>(() => ({ open: false }));

export const openNotify = (): void => useNotifyOpen.setState({ open: true });
export const closeNotify = (): void => useNotifyOpen.setState({ open: false });
