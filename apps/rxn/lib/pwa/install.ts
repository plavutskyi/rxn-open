import { create } from 'zustand';

/**
 * Installing RXN on this device: the browser's own prompt where it gives one (Chrome, Edge, Samsung Internet
 * on Android and on a computer), the way through Share on an iPhone or iPad, nothing where neither exists — and nothing
 * once RXN already runs as an app. The offer is quiet: a row in the account's menu, never a banner.
 */

/** Chrome's event before it would offer the app: kept, so the row can open the browser's own dialog later. */
export type InstallPrompt = Event & Readonly<{ prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }>;

/** What the row offers: the browser's dialog, the Share hint, or nothing. */
export type InstallWay = 'prompt' | 'share' | null;

/** An iPhone or iPad, whatever the browser: there, every one installs through Share → Add to Home Screen. */
export function isAppleMobile(agent: string, platform: string, touchPoints: number): boolean {
  if (/\b(iPhone|iPad|iPod)\b/.test(agent)) return true;
  // An iPad asks for the computer's pages and says it is a Mac — one with a touch screen.
  return platform === 'MacIntel' && touchPoints > 1;
}

/** The way this device installs RXN, if it is not installed already. */
export function installWay(state: Readonly<{ installed: boolean; prompt: InstallPrompt | null; apple: boolean }>): InstallWay {
  if (state.installed) return null;
  if (state.prompt) return 'prompt';
  return state.apple ? 'share' : null;
}

/** RXN already open as an app on its own: from the home screen, the dock or the app list. */
export function runsInstalled(win: Pick<Window, 'matchMedia'> & { navigator: Navigator & { standalone?: boolean } }): boolean {
  return win.matchMedia('(display-mode: standalone)').matches || win.matchMedia('(display-mode: window-controls-overlay)').matches || win.navigator.standalone === true;
}

type State = {
  installed: boolean;
  prompt: InstallPrompt | null;
  apple: boolean;
  /** Opens the browser's own dialog; the prompt is spent either way. */
  install: () => Promise<void>;
};

export const useInstall = create<State>((set, get) => ({
  installed: false,
  prompt: null,
  apple: false,
  install: async () => {
    const prompt = get().prompt;
    if (!prompt) return;
    set({ prompt: null });
    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === 'accepted') set({ installed: true });
    } catch {
      // The browser would not show its dialog now; it offers again on a later visit.
    }
  },
}));

/** Watches for the browser's offer and for the app being installed; returns how to stop. Browser only. */
export function startInstall(): () => void {
  const apple = isAppleMobile(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
  useInstall.setState({ apple, installed: runsInstalled(window) });
  const offered = (event: Event) => {
    // The browser's own mini-bar stays away: the offer is the account menu's quiet row.
    event.preventDefault();
    useInstall.setState({ prompt: event as InstallPrompt });
  };
  const done = () => useInstall.setState({ installed: true, prompt: null });
  window.addEventListener('beforeinstallprompt', offered);
  window.addEventListener('appinstalled', done);
  return () => {
    window.removeEventListener('beforeinstallprompt', offered);
    window.removeEventListener('appinstalled', done);
  };
}

/** The installed app's way: the row for this device, as the store has it now. */
export function useInstallWay(): InstallWay {
  const installed = useInstall((st) => st.installed);
  const prompt = useInstall((st) => st.prompt);
  const apple = useInstall((st) => st.apple);
  return installWay({ installed, prompt, apple });
}
