/*
 * RXN desktop bridge — the one script the shell puts into every page of its windows, before the page's own scripts
 * (a Tauri initialization script: the webview runs it as the app's own, outside the page's CSP). The shell calls it as
 * `(<this file>)(config, window)`; `src-tauri/src/bridge.rs` writes the call.
 *
 * On rxn.gg — and nowhere else — it does five things, and nothing that moves money:
 *
 * 1. The scalper's keys for the whole window. The core's desk (`ScalpKeys` of `@ryntra/core/chart/scalp`, Scalp) hears its keys only while the focus is on the desk. In the desktop app a key pressed anywhere in a focused
 *    window — on the chart, the positions, the header — is handed to the desk as the same key, so the desk's own rules
 *    decide what happens: an order at the market is refused on a book older than a second, every order goes through
 *    the same Review unless the person turned one-click on in the ticket, a key never turns one-click on, Esc twice
 *    turns it off. The bridge adds its own: never in a field, a dialog, a menu or the reference book; never while a
 *    dialog, a menu or a list is open anywhere; never a key the page already took; never a held key's repeats; never a key the page did not get
 *    from the keyboard itself; and no order key in the first moments after the window comes to the front (an
 *    Alt-Tab with Shift held is not an order).
 * 2. Notifications through the system: the page's `Notification` and its service worker's `showNotification` say
 *    their note — the Guard fired, a position near liquidation, a price alert, funding against a position — through
 *    the shell's `rxn_notify`, which shows it as the system's own notification.
 * 3. A block out on another monitor is a window of the app: the page's Document Picture-in-Picture is hidden, so the
 *    desk's window engine opens the block on its own page (`/window?id=…`), which the shell makes a native window —
 *    free on any monitor, remembered where it stood. In such a window the page's `window.close()` closes it, the tab
 *    is marked as the desk's block and is never a signer.
 * 4. Ctrl+N (⌘N on a Mac) opens one more desk window.
 * 5. With the OS vault on (the build flag `os-vault`, on by default), `__RXN_DESKTOP__.vault` hands the page the
 *    system's key store (Windows Credential Manager, macOS Keychain) for the sealed RXN key record; off, the page keeps
 *    its key exactly as in a browser.
 * 6. The person's wallet, in their browser. The app's windows have no wallet extension, so a desk window is told of one
 *    more wallet the way wallets are found (EIP-6963), «Wallet in your browser». It knows the account the person gave
 *    it and its network without asking; connecting and every signature are asked on rxn.gg in the person's browser,
 *    where their wallet is (`src-tauri/src/wallet.rs`), and the answer comes back to the app. It never sends a
 *    transaction: a deposit goes from rxn.gg in the browser.
 * 7. The autopilot's one executor: `__RXN_DESKTOP__.pilot` asks the shell for an account's lease, which one
 *    desk window holds at a time and lets go when it closes (`src-tauri/src/pilot.rs`) — nothing of a key or an order.
 *    The bots with the terminal closed: `pilot.live(count, words)` tells the shell how many bots this window
 *    drives now, with the tray's words in the page's language; while one is driven, closing the terminal leaves the
 *    pages running off the screen, RXN in the tray (`src-tauri/src/tray.rs`). The tray's «Stop all bots» reaches the
 *    page as its own «Stop all» (`pilot.onStopAll`). A count and words — never a bot, a key or an order. `pilot.first`
 *    says whether this is the first desk: only closing it leaves the bots running; another desk window closes for real.
 *    Each count names its document (a random id drawn once per page): the shell takes none from a page that has ended.
 *
 * Plain ES2020 with no imports: `tests/bridge.test.mjs` runs this very file in a fake window.
 */
(function rxnDesktopBridge(config, root) {
  'use strict';

  /** The desk's keys, as the core has them since 0.13.0 (`dist/chart/scalp/keys.js`) — a test holds the two together. */
  const SCALP_KEYS = Object.freeze([
    Object.freeze({ action: 'buy', code: 'KeyB', shift: true, label: 'Shift B' }),
    Object.freeze({ action: 'sell', code: 'KeyS', shift: true, label: 'Shift S' }),
    Object.freeze({ action: 'close', code: 'KeyC', shift: true, label: 'Shift C' }),
    Object.freeze({ action: 'cancelAll', code: 'KeyX', shift: true, label: 'Shift X' }),
    Object.freeze({ action: 'arm', code: 'KeyA', shift: true, label: 'Shift A' }),
    Object.freeze({ action: 'sizeUp', code: 'ArrowUp', shift: true, label: 'Shift ↑' }),
    Object.freeze({ action: 'sizeDown', code: 'ArrowDown', shift: true, label: 'Shift ↓' }),
    Object.freeze({ action: 'escape', code: 'Escape', shift: false, label: 'Esc' }),
  ]);

  /** The keys that can open or close a position: they wait for the window to settle at the front. */
  const ORDER_ACTIONS = new Set(['buy', 'sell', 'close']);
  /** How long after the window comes to the front an order key is still not taken, ms. */
  const FOCUS_SETTLE_MS = 400;

  const FIELD =
    "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox'], [role='combobox'], [role='spinbutton'], [role='searchbox']";
  /** Anything open over the page that the keyboard belongs to: a dialog (Review), a menu, a list to pick from. */
  const DIALOG = "dialog[open], [role='dialog'], [role='alertdialog'], [aria-modal='true'], [role='menu'], [role='listbox']";
  const DESK = '.ryntra-scalp-keys';
  const REFERENCE = '[data-ryntra-reference]';

  /** The block window's mark in its own session (`OUT_MARK` of `apps/rxn/lib/window/detach.ts`). */
  const OUT_MARK = 'rxn.window.tab.v1';
  /** A block window's name starts so (`BLOCK_WINDOW_PREFIX` of `apps/rxn/lib/trading/key.ts`): such a window never signs. */
  const BLOCK_WINDOW_PREFIX = 'rxn-window-';

  /** The desk's action a key press asks for; null for any other key, a held key repeating, or a press in a field. The core's rule. */
  function actionOf(press) {
    if (press.inField || press.inReference || press.ctrlKey || press.altKey || press.metaKey) return null;
    const key = SCALP_KEYS.find((k) => k.code === press.code && k.shift === press.shiftKey);
    if (!key) return null;
    if (press.repeat && key.action !== 'sizeUp' && key.action !== 'sizeDown') return null;
    return key.action;
  }

  const closest = (el, selector) => Boolean(el && typeof el.closest === 'function' && el.closest(selector));

  /**
   * Whether a key press outside the desk is handed to it: `skip` leaves it to the page, `forward` gives the desk the
   * same key. Every reason to skip is checked before any reason to act.
   */
  function decide(input) {
    const { action, target, desk, trusted, taken, focused, visible, modal, sinceFront } = input;
    if (!action || !desk || !trusted || taken) return 'skip';
    if (target && typeof desk.contains === 'function' && desk.contains(target)) return 'skip';
    if (closest(target, FIELD) || closest(target, REFERENCE) || closest(target, DIALOG)) return 'skip';
    if (modal || !focused || !visible) return 'skip';
    if (ORDER_ACTIONS.has(action) && sinceFront < FOCUS_SETTLE_MS) return 'skip';
    return 'forward';
  }

  const drawn = (el) => typeof el.getClientRects !== 'function' || el.getClientRects().length > 0;

  /** The desk on screen: the first one drawn (a hidden block's desk is not one). */
  function deskOn(doc) {
    for (const el of doc.querySelectorAll(DESK)) if (drawn(el)) return el;
    return null;
  }

  /** Whether a dialog, a menu or a list is open on screen anywhere in the page. */
  function openOver(doc) {
    for (const el of doc.querySelectorAll(DIALOG)) if (drawn(el)) return true;
    return false;
  }

  /** A text a notification can carry: a string, no control characters, at most `limit` characters. */
  function line(value, limit) {
    const text = typeof value === 'string' ? value : value === undefined || value === null ? '' : String(value);
    // eslint-disable-next-line no-control-regex
    return Array.from(text.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()).slice(0, limit).join('');
  }

  /** The note the shell shows: what a page's `Notification(title, options)` says. */
  function noteOf(title, options) {
    const o = options && typeof options === 'object' ? options : {};
    return { title: line(title, 120), body: line(o.body, 300), tag: line(o.tag, 120), urgent: o.requireInteraction === true };
  }

  /** The wallet's name and mark in the page's wallet list. */
  const WALLET_INFO = Object.freeze({
    uuid: '7f1d3c52-5b0e-4a49-9d2c-1b6e0a3f8e21',
    rdns: 'gg.rxn.desktop.browser',
    name: 'Wallet in your browser',
    icon:
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Crect width='24' height='24' rx='6' fill='%23FF681C'/%3E%3Cpath d='M5 8.5h14v9H5z M5 8.5l2-3h10l2 3 M15 13h2' fill='none' stroke='%2306050C' stroke-width='1.6' stroke-linejoin='round'/%3E%3C/svg%3E",
  });
  /** What the page may ask the wallet in the browser; the rest it knows itself or refuses. */
  const ASKED = Object.freeze(['eth_requestAccounts', 'eth_signTypedData_v4', 'personal_sign']);
  /** The tray's «Stop all bots», as the shell says it to a page that drives (`STOP_ALL_EVENT` in `src-tauri/src/tray.rs`). */
  const STOP_ALL_EVENT = 'rxn-desktop-stop-all';
  /** Native Rust tunneled socket events dispatched from the shell (`WS_EVENT` in `src-tauri/src/ws_proxy.rs`). */
  const WS_EVENT = 'rxn-desktop-ws';
  /** Locale prefixes supported by rxn.gg so companion suite windows open in the page's active language. */
  const LOCALE_PREFIX = /^\/(uk|es|fr|id|ja|ko|pt|ru|tr|vi|zh)(?:\/|$)/;
  function localePrefix(pathname) {
    const m = typeof pathname === 'string' ? LOCALE_PREFIX.exec(pathname) : null;
    return m ? `/${m[1]}` : '';
  }
  /** The tray's words a page may give, and how long each may be (`Words` in `src-tauri/src/pilot.rs`). */
  const TRAY_WORDS = Object.freeze({ open: 48, stopAll: 48, quit: 48, running: 120, awayTitle: 120, awayBody: 300 });
  /** The most bots a window may say it drives. */
  const LIVE_MAX = 999;

  /** A document's id: 16 random hex digits (`doc_of` in `src-tauri/src/pilot.rs`), from the system's random source. */
  function docId(win) {
    const bytes = new Uint8Array(8);
    try {
      win.crypto.getRandomValues(bytes);
    } catch {
      for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  /** How many bots, as the shell takes it: a whole number from 0 to `LIVE_MAX`. */
  function liveOf(value) {
    const n = Math.floor(Number(value));
    return Number.isFinite(n) && n > 0 ? Math.min(n, LIVE_MAX) : 0;
  }

  /** The tray's words, each a line cut to size; none given — null, and the shell keeps what it had. */
  function trayWordsOf(words) {
    if (!words || typeof words !== 'object') return null;
    const out = {};
    for (const key of Object.keys(TRAY_WORDS)) out[key] = line(words[key], TRAY_WORDS[key]);
    return out;
  }

  /** Where the account and network the person gave are kept in this app's page storage: public facts, no key. */
  const WALLET_KEPT = 'rxn.desktop.wallet.v1';
  /** How often the page looks for the wallet's answer, ms. */
  const ANSWER_POLL_MS = 400;
  /** How long an ask waits for the browser before the page hears «did not answer», ms: a closed tab never locks it. */
  const ANSWER_WAIT_MS = 150_000;
  /** What the page may have the browser's wallet sign: the RXN key, the builder fee, perps ↔ spot. Money out of the
   * account — a withdrawal, a send — goes from rxn.gg in the browser. */
  const SIGNED = Object.freeze([
    'HyperliquidTransaction:ApproveAgent',
    'HyperliquidTransaction:ApproveBuilderFee',
    'HyperliquidTransaction:UsdClassTransfer',
  ]);

  const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
  const CHAIN = /^0x[0-9a-fA-F]{1,13}$/;
  /** A network as wallets name it — `0x` and lower-case hex, never zero — or null. */
  function chainOf(value) {
    if (typeof value !== 'string' || !CHAIN.test(value)) return null;
    const n = Number.parseInt(value, 16);
    return n > 0 && Number.isSafeInteger(n) ? `0x${n.toString(16)}` : null;
  }

  /** A wallet's refusal as EIP-1193 has it: an Error with a numeric code. */
  function refusal(code, message) {
    return Object.assign(new Error(message), { code });
  }

  /** The shell's answer to an ask, as the page's wallet call takes it: its result, or the refusal it says. */
  function answered(method, answer) {
    if (answer && answer.error) throw refusal(Number(answer.error.code) || 4001, line(answer.error.message, 200) || 'Declined.');
    return method === 'eth_requestAccounts' ? { accounts: answer.result, chain: chainOf(answer.chain) } : answer.result;
  }

  /** Whether typed data is one the browser's wallet may sign for the app. */
  function signable(json) {
    try {
      const typed = JSON.parse(json);
      return Boolean(typed && typed.domain && typed.domain.name === 'HyperliquidSignTransaction' && SIGNED.includes(typed.primaryType));
    } catch {
      return false;
    }
  }

  const api = { SCALP_KEYS, ORDER_ACTIONS, FOCUS_SETTLE_MS, WALLET_INFO, ASKED, SIGNED, STOP_ALL_EVENT, WS_EVENT, TRAY_WORDS, LIVE_MAX, actionOf, decide, noteOf, chainOf, answered, signable, liveOf, trayWordsOf, docId, localePrefix };

  if (!config || config.v !== 1 || !root || !root.location || root.location.origin !== config.origin) return api;
  if (root.__RXN_DESKTOP__) return api;

  const doc = root.document;
  const role = config.role === 'block' ? 'block' : 'desk';
  const now = () => (root.performance && typeof root.performance.now === 'function' ? root.performance.now() : Date.now());

  /** The shell, asked through Tauri's own IPC; a page with no IPC gets a refusal, never a hang. */
  function invoke(cmd, args) {
    const internals = root.__TAURI_INTERNALS__;
    if (!internals || typeof internals.invoke !== 'function') return Promise.reject(new Error('RXN desktop: no shell'));
    return internals.invoke(cmd, args || {});
  }

  // ---------- 5. What the page may know of the shell ----------

  const vault =
    config.vault === true && role === 'desk'
      ? Object.freeze({
          get: (id) => invoke('rxn_vault_get', { id }),
          put: (id, value) => invoke('rxn_vault_put', { id, value }),
          putIfAbsent: (id, value) => invoke('rxn_vault_put_if_absent', { id, value }),
          delete: (id) => invoke('rxn_vault_delete', { id }),
        })
      : undefined;
  /*
   * The autopilot's one executor an account: a desk window asks the shell for the account's lease; a block's never.
   * And how many bots it drives now: with one driven, the terminal closes off the screen and the bots go on; the
   * tray's «Stop all bots» comes back as the page's own «Stop all», to each listener once.
   */
  const stopAllListeners = [];
  /* This document's own id, drawn once as the bridge runs in it: the shell takes no count from a document that has ended. */
  const thisDoc = docId(root);
  const pilot =
    role === 'desk'
      ? Object.freeze({
          lease: (account) => invoke('rxn_pilot_lease', { account: String(account) }),
          release: (account) => invoke('rxn_pilot_release', { account: String(account) }),
          live: (count, words) => invoke('rxn_pilot_live', { live: liveOf(count), words: trayWordsOf(words), doc: thisDoc }),
          /* The first desk: closing it with a bot driven takes every window off the screen; another desk closes for real. */
          first: config.first === true,
          onStopAll: (listener) => {
            if (typeof listener !== 'function') return () => {};
            stopAllListeners.push(listener);
            return () => {
              const at = stopAllListeners.indexOf(listener);
              if (at >= 0) stopAllListeners.splice(at, 1);
            };
          },
        })
      : undefined;
  if (pilot) {
    root.addEventListener(STOP_ALL_EVENT, () => {
      for (const listener of stopAllListeners.slice()) {
        try {
          listener();
        } catch {
          // A listener's own failure is the page's.
        }
      }
    });
  }
  /*
   * Native Rust proxy & custom RPC router (HTTP /exchange, /info, and tunneled realtime sockets): desk windows only.
   */
  const wsListeners = [];
  const network =
    role === 'desk'
      ? Object.freeze({
          getConfig: () => invoke('rxn_net_get'),
          setConfig: (cfg) => invoke('rxn_net_set', { config: cfg }),
          ping: (cfg) => invoke('rxn_net_ping', { config: cfg || null }),
          exchange: (body) => invoke('rxn_net_exchange', { body: String(body) }),
          info: (body) => invoke('rxn_net_info', { body: String(body) }),
          wsOpen: (url) => invoke('rxn_net_ws_open', { url: String(url) }),
          wsSend: (id, data) => invoke('rxn_net_ws_send', { id: Number(id), data: String(data) }),
          wsClose: (id) => invoke('rxn_net_ws_close', { id: Number(id) }),
          onWsEvent: (listener) => {
            if (typeof listener !== 'function') return () => {};
            wsListeners.push(listener);
            return () => {
              const at = wsListeners.indexOf(listener);
              if (at >= 0) wsListeners.splice(at, 1);
            };
          },
        })
      : undefined;
  if (network) {
    root.addEventListener(WS_EVENT, (event) => {
      const detail = event && event.detail;
      if (!detail || typeof detail !== 'object') return;
      for (const listener of wsListeners.slice()) {
        try {
          listener(detail);
        } catch {
          // A listener's own failure is the page's.
        }
      }
    });
  }

  /*
   * Multi-monitor suite windows (Screener, Journal, extra Scalp Desks): desk windows only.
   */
  const windows =
    role === 'desk'
      ? Object.freeze({
          open: (path, reuse) =>
            invoke('rxn_new_desk', typeof path === 'string' && path.startsWith('/') ? { path, reuse: reuse === true } : {}),
          close: () => invoke('rxn_close_desk'),
        })
      : undefined;

  const desktop = Object.freeze({ v: 1, version: line(config.version, 32), platform: line(config.platform, 16), role, vault, pilot, network, windows });
  Object.defineProperty(root, '__RXN_DESKTOP__', { value: desktop, writable: false, enumerable: false, configurable: false });

  // ---------- 6. The person's wallet, in their browser ----------

  if (role === 'desk') {
    const listeners = new Map();
    const emit = (event, value) => {
      for (const listener of listeners.get(event) || []) {
        try {
          listener(value);
        } catch {
          // A listener's own failure is the page's.
        }
      }
    };
    const readKept = () => {
      try {
        const kept = JSON.parse(root.localStorage.getItem(WALLET_KEPT) || 'null');
        return {
          account: kept && typeof kept.account === 'string' && ADDRESS.test(kept.account) ? kept.account : null,
          chain: (kept && chainOf(kept.chain)) || null,
        };
      } catch {
        return { account: null, chain: null };
      }
    };
    let kept = readKept();
    // Arbitrum One until the browser's wallet says its own: Hyperliquid takes a signature made on any network.
    const chainNow = () => kept.chain || '0xa4b1';
    /** The account and network now, told to the page's listeners when they change. */
    const adopt = (next) => {
      const before = { account: kept.account, chain: chainNow() };
      kept = next;
      if (before.account !== kept.account) emit('accountsChanged', kept.account ? [kept.account] : []);
      if (before.chain !== chainNow()) emit('chainChanged', chainNow());
    };
    const keep = (next) => {
      const merged = { account: next.account === undefined ? kept.account : next.account, chain: next.chain === undefined ? kept.chain : next.chain };
      try {
        root.localStorage.setItem(WALLET_KEPT, JSON.stringify(merged));
      } catch {
        // Kept for this window only: the next start asks again.
      }
      adopt(merged);
    };
    // Another desk window connected: this one follows (the storage event never reaches the window that wrote).
    root.addEventListener('storage', (event) => {
      if (event && event.key === WALLET_KEPT) adopt(readKept());
    });

    /** The ask out now, let go when the page goes away. */
    let pending = null;
    root.addEventListener('pagehide', () => {
      if (pending) invoke('rxn_wallet_cancel', { id: pending }).catch(() => undefined);
      pending = null;
    });

    /** Ask the wallet in the browser and wait for its answer; the page's own wallet call waits the same way. */
    async function ask(method, params) {
      let id;
      try {
        // Connecting asks for whichever account the person picks there, never the one known here.
        const account = method === 'eth_requestAccounts' ? null : kept.account;
        id = await invoke('rxn_wallet_ask', { ask: { method, params, account, chain: chainNow() } });
      } catch (error) {
        // The shell's own reason, cut: the browser did not open, or the ask was not one it carries.
        throw refusal(-32603, line(error && error.message ? error.message : error, 120) || 'Your browser did not open.');
      }
      pending = id;
      const until = now() + ANSWER_WAIT_MS;
      try {
        for (;;) {
          await new Promise((done) => root.setTimeout(done, ANSWER_POLL_MS));
          let answer;
          try {
            answer = await invoke('rxn_wallet_answer', { id });
          } catch (error) {
            const why = String(error && error.message ? error.message : error);
            if (why.includes('replaced')) throw refusal(4001, 'A newer request in your browser took its place.');
            throw refusal(-32603, 'Your wallet in the browser did not answer.');
          }
          if (answer) return answered(method, answer);
          if (now() > until) {
            invoke('rxn_wallet_cancel', { id }).catch(() => undefined);
            throw refusal(-32603, 'Your wallet in the browser did not answer.');
          }
        }
      } finally {
        if (pending === id) pending = null;
      }
    }

    const provider = Object.freeze({
      isRxnDesktop: true,
      async request(args) {
        const method = args && typeof args.method === 'string' ? args.method : '';
        const params = args && Array.isArray(args.params) ? args.params : [];
        switch (method) {
          case 'eth_accounts':
            return kept.account ? [kept.account] : [];
          case 'eth_chainId':
            return chainNow();
          case 'net_version':
            return String(Number.parseInt(chainNow(), 16));
          case 'wallet_switchEthereumChain':
          case 'wallet_addEthereumChain':
          case 'eth_sendTransaction':
            // Only a deposit moves the wallet's network or sends a transaction: that goes from rxn.gg in the browser.
            throw refusal(4200, 'Deposit from rxn.gg in your browser.');
          case 'eth_requestAccounts': {
            const got = await ask(method, []);
            keep({ account: got.accounts[0], chain: got.chain || kept.chain });
            return [kept.account];
          }
          case 'eth_signTypedData_v4':
          case 'personal_sign': {
            const from = method === 'personal_sign' ? params[1] : params[0];
            if (!kept.account || typeof from !== 'string' || from.toLowerCase() !== kept.account.toLowerCase()) {
              throw refusal(4100, 'Connect this account first.');
            }
            if (method === 'eth_signTypedData_v4' && !signable(params[1])) throw refusal(4200, 'Deposit or withdraw from rxn.gg in your browser.');
            return ask(method, params);
          }
          default:
            throw refusal(4200, 'Not in RXN desktop.');
        }
      },
      on(event, listener) {
        if (typeof listener !== 'function') return;
        if (!listeners.has(event)) listeners.set(event, new Set());
        listeners.get(event).add(listener);
      },
      removeListener(event, listener) {
        const set = listeners.get(event);
        if (set) set.delete(listener);
      },
    });

    const announce = () => {
      const Custom = root.CustomEvent;
      root.dispatchEvent(new Custom('eip6963:announceProvider', { detail: Object.freeze({ info: WALLET_INFO, provider }) }));
    };
    root.addEventListener('eip6963:requestProvider', announce);
    announce();
  }

  // ---------- 2. Notifications through the system ----------

  const say = (title, options) => invoke('rxn_notify', { note: noteOf(title, options) });

  function DesktopNotification(title, options) {
    if (!(this instanceof DesktopNotification)) throw new TypeError("Failed to construct 'Notification': use 'new'.");
    const note = noteOf(title, options);
    this.title = note.title;
    this.body = note.body;
    this.tag = note.tag;
    this.data = options && typeof options === 'object' ? options.data : undefined;
    this.onclick = null;
    this.onshow = null;
    this.onerror = null;
    this.onclose = null;
    say(title, options).then(
      () => typeof this.onshow === 'function' && this.onshow(),
      () => typeof this.onerror === 'function' && this.onerror(),
    );
  }
  DesktopNotification.prototype.close = function close() {};
  DesktopNotification.prototype.addEventListener = function addEventListener() {};
  DesktopNotification.prototype.removeEventListener = function removeEventListener() {};
  // The app may notify: the system's own settings (Focus, Do Not Disturb) decide the rest. Whether RXN says anything
  // stays the person's choice in the page («Alerts»).
  Object.defineProperty(DesktopNotification, 'permission', { get: () => 'granted', enumerable: true });
  DesktopNotification.requestPermission = function requestPermission(done) {
    if (typeof done === 'function') done('granted');
    return Promise.resolve('granted');
  };
  DesktopNotification.maxActions = 0;
  Object.defineProperty(root, 'Notification', { value: DesktopNotification, writable: true, configurable: true });
  const Registration = root.ServiceWorkerRegistration;
  if (Registration && Registration.prototype) {
    Object.defineProperty(Registration.prototype, 'showNotification', {
      value: function showNotification(title, options) {
        return say(title, options).then(() => undefined);
      },
      writable: true,
      configurable: true,
    });
  }

  // ---------- 3. Blocks on other monitors are windows of the app ----------

  try {
    if (root.Window && root.Window.prototype) delete root.Window.prototype.documentPictureInPicture;
  } catch {
    // Not deletable here: the own property below hides it all the same.
  }
  Object.defineProperty(root, 'documentPictureInPicture', { value: undefined, writable: false, configurable: true });

  if (role === 'block') {
    try {
      if (!String(root.name || '').startsWith(BLOCK_WINDOW_PREFIX)) root.name = BLOCK_WINDOW_PREFIX + line(config.block, 32);
    } catch {
      // The name is the page's own guard; the shell's window label keeps the key away as well.
    }
    try {
      root.sessionStorage.setItem(OUT_MARK, '1');
    } catch {
      // No session storage: the page reads the opener.
    }
    Object.defineProperty(root, 'close', {
      value: function close() {
        invoke('rxn_close_block').catch(() => undefined);
      },
      writable: true,
      configurable: true,
    });
  } else if (role === 'desk' && config.first !== true && root.location && /\/desk\/popout$/.test(root.location.pathname || '')) {
    Object.defineProperty(root, 'close', {
      value: function close() {
        invoke('rxn_close_desk').catch(() => undefined);
      },
      writable: true,
      configurable: true,
    });
  }

  // ---------- 1 and 4. Keys ----------

  let frontAt = -Infinity;
  root.addEventListener('focus', (event) => {
    if (event.target === root || event.target === doc) frontAt = now();
  });

  const primaryMod = (event) => (config.platform === 'macos' ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey);
  const newDeskKey = (event) => event.code === 'KeyN' && !event.shiftKey && !event.altKey && primaryMod(event);
  const suiteKey = (event) => {
    if (!event.shiftKey || event.altKey || !primaryMod(event)) return null;
    if (event.code === 'KeyS') return '/screener';
    if (event.code === 'KeyJ') return '/journal';
    return null;
  };

  // Bubble phase on the window: the last to hear the key, so a key the page took (or stopped) is never handed on.
  root.addEventListener('keydown', (event) => {
    if (!event.isTrusted || event.defaultPrevented) return;
    if (role === 'desk' && newDeskKey(event) && !event.repeat) {
      event.preventDefault();
      invoke('rxn_new_desk').catch(() => undefined);
      return;
    }
    const companion = role === 'desk' && !event.repeat ? suiteKey(event) : null;
    if (companion) {
      event.preventDefault();
      const prefix = localePrefix(root.location && root.location.pathname);
      invoke('rxn_new_desk', { path: `${prefix}${companion}`, reuse: true }).catch(() => undefined);
      return;
    }
    const target = event.target;
    const action = actionOf({
      code: event.code,
      shiftKey: event.shiftKey,
      ctrlKey: event.ctrlKey,
      altKey: event.altKey,
      metaKey: event.metaKey,
      repeat: event.repeat,
      inField: closest(target, FIELD),
      inReference: closest(target, REFERENCE),
    });
    if (!action) return;
    const desk = deskOn(doc);
    const verdict = decide({
      action,
      target,
      desk,
      trusted: event.isTrusted,
      taken: event.defaultPrevented,
      focused: typeof doc.hasFocus === 'function' ? doc.hasFocus() : true,
      visible: doc.visibilityState === 'visible',
      modal: openOver(doc),
      sinceFront: now() - frontAt,
    });
    if (verdict !== 'forward') return;
    // Esc keeps its own meaning on the page (a menu closes); every other key is the desk's alone.
    if (action !== 'escape') event.preventDefault();
    const Key = root.KeyboardEvent;
    desk.dispatchEvent(new Key('keydown', { key: event.key, code: event.code, shiftKey: event.shiftKey, bubbles: true, cancelable: true, composed: true }));
  });

  return api;
});
