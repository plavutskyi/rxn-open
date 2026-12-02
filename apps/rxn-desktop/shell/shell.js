// The app's first screen: rxn.gg opens as soon as it answers; until it does — «No connection», asked again every few
// seconds, when the system says the line is back, and on «Try again». The shell gives the address in `?start=`; its
// navigation guard lets the window go nowhere but rxn.gg (src-tauri/src/policy.rs).
(() => {
  'use strict';
  const PROBE_MS = 5000;
  const WAIT_MS = 8000;
  /** A navigation that has not landed by then (the line dropped meanwhile, a portal or proxy in the way) is «No connection». */
  const LEAVE_MS = 15000;
  const page = document.querySelector('.page');
  const start = new URLSearchParams(location.search).get('start');
  let busy = false;

  /** Whether rxn.gg answers at all: an opaque request, never read, never kept. */
  async function answers() {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), WAIT_MS);
    try {
      await fetch(start, { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: stop.signal });
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  async function go() {
    if (busy || !start) return;
    busy = true;
    if (await answers()) {
      location.replace(start);
      // Still here after a while: the page never came. This page goes away with its timer when it does.
      setTimeout(() => {
        page.dataset.state = 'offline';
        busy = false;
      }, LEAVE_MS);
      return;
    }
    page.dataset.state = 'offline';
    busy = false;
  }

  document.querySelector('.retry').addEventListener('click', () => {
    page.dataset.state = 'going';
    void go();
  });
  window.addEventListener('online', () => void go());
  setInterval(() => page.dataset.state === 'offline' && void go(), PROBE_MS);
  void go();
})();
