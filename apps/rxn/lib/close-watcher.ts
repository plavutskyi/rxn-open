/**
 * What is on top closes on the platform's own «close»: Android's Back — the button or the gesture — and Escape. Chrome's
 * `CloseWatcher` hears both and takes no step of the history, so the router's addresses stay as they were. Without it
 * Back on a phone leaves the page — in RXN for Android, the app — with a sheet still open and what was typed in it gone.
 *
 * A `<dialog>` shown with `showModal()` has this from the browser already; this is for a sheet that is not one
 * (`components/window/WindowSheet.tsx`). A browser without `CloseWatcher` (Safari, Firefox) keeps its own way: nothing
 * is added, nothing breaks.
 *
 * Pure but for the window it is given: tested with a made-up one.
 */

type Watcher = { onclose: (() => void) | null; destroy: () => void };
type WithWatcher = Readonly<{ CloseWatcher?: new () => Watcher }>;

/** Hears one «close» and runs `close`; the answer takes the watcher away again (the sheet closed another way). */
export function watchClose(close: () => void, win: WithWatcher | undefined = typeof window === 'undefined' ? undefined : (window as unknown as WithWatcher)): () => void {
  const Make = win?.CloseWatcher;
  if (typeof Make !== 'function') return () => {};
  let watcher: Watcher | null;
  try {
    watcher = new Make();
  } catch {
    // The browser refused one more watcher: Back stays the browser's own.
    return () => {};
  }
  watcher.onclose = () => {
    watcher = null;
    close();
  };
  return () => {
    try {
      watcher?.destroy();
    } catch {
      /* Already gone. */
    }
    watcher = null;
  };
}
