# RXN Desktop

rxn.gg/trade in windows of its own, on [Tauri 2](https://tauri.app). A shell, not a second terminal: every price, order
and signature is rxn.gg's page, with the same engine and the same rules for the key as in a browser. The shell adds what
a browser does not: windows on several screens that come back where they stood, the scalper's keys across the whole
window, the system's notifications, the RXN key in the system's key store, and bots that keep running with the terminal
closed.

## What it holds to

- **rxn.gg only.** The address is fixed in a release build (`src-tauri/src/config.rs`). A window shows rxn.gg, its own
  first screen and nothing else; a link to another site opens in the person's browser (`src-tauri/src/policy.rs`).
- **The least access.** rxn.gg's page reaches only the app's own commands — a notification, a new desk, a block's
  window, the key store, the bots' lease — each with its own permission, given to `https://rxn.gg/*` alone
  (`src-tauri/capabilities/`). No file, process or shell API.
- **rxn.gg's CSP as it is.** The bridge (`bridge/bridge.js`, one file with no imports) is injected before the page's own
  scripts and does nothing on any other page.
- **No key made, read or sent by the shell.** The wallet signs in the person's own browser (rxn.gg/desktop), and the
  answer comes back to the app.

## Build and check

Rust 1.88 or later and Node.js; packages from crates.io and npm at exact versions, from lock files.

```bash
npm ci
npm test              # the bridge: keys, notifications, windows, the key store, bots with the terminal closed
npm run test:rust     # the shell: addresses, windows, layout, notifications, permissions — with each feature and without
npm run check         # cargo check, with each feature and without
npm run dev           # a window of its own
npm run release:check # before a release: versions, the address, the CSP, permissions, icons
```

Windows needs Visual Studio Build Tools (C++) and WebView2. The installers are not signed yet; updates stay off
(the `updater` feature) until they are.

## What is where

| Path | What |
| --- | --- |
| `bridge/bridge.js` | the bridge in every window: the scalper's keys, notifications, blocks' windows, the key store |
| `shell/` | the app's first screen: the mark while rxn.gg answers, «No connection» and «Try again» |
| `src-tauri/src/config.rs`, `policy.rs` | the address of a build; where a window may go |
| `src-tauri/src/windows.rs`, `layout.rs` | the windows and the layout that brings them back |
| `src-tauri/src/notify.rs`, `vault.rs`, `wallet.rs` | notifications; the RXN key in the system's store; the wallet in the browser |
| `src-tauri/src/pilot.rs`, `tray.rs` | one desk leads the bots of an account; bots with the terminal closed, in the tray |
| `src-tauri/capabilities/`, `tauri.conf.json` | what rxn.gg may do in each window; the build's settings |
| `scripts/icon.mjs`, `scripts/release-check.mjs` | the icon from RXN's mark; the check before a release |
| `tests/` | the bridge's and the config's tests (`node --test`) |
