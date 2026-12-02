//! The bots with the terminal closed. Closing the first desk closes the app — unless a window
//! drives a bot now (`pilot.rs`, `rxn_pilot_live`): then the app's windows go off the screen, their pages go on driving
//! with the same key, the same mandate and the same signer, and the system's tray holds RXN's icon:
//!
//! - **Open RXN** (or a click on the icon, or starting RXN again) brings every window back as it stood;
//! - **Stop all bots** asks the pages that drive for their own «Stop all» — the same one as on rxn.gg/autopilot, from
//!   Hyperliquid's list of orders;
//! - **Quit RXN** closes the app: the bots stop, their stops stay on Hyperliquid, and the next start finds them by
//!   their ids.
//!
//! Once no bot is driven for a while off the screen, the app closes by itself: nothing is left for it to do. Where the
//! system has no tray (a Linux without one), the windows are minimised instead of hidden, so the person still sees
//! RXN in the task bar. The shell knows no bot: only how many each window drives, and the words in the page's language.
//!
//! **One tray, built once** (`install`): its icon, its menu and its one handler for each event, built the first time the
//! terminal closes with a bot driven — never at the start, so it never shows before it is needed — and then kept: shown
//! (`set_visible`) with the page's words set on the same items (`set_text`) whenever the windows go off the screen, hidden
//! when they come back. Tauri keeps a tray's menu handler among the app's own listeners for good, so a tray built again
//! on every close would answer one click N times. (On Linux the indicator's library panics where it is missing instead of
//! failing; built only then, a system without it is never touched by a close with no bot.)
//!
//! **Back as it stood** (`back`): every window comes back on the screen, but one the person had minimised before the
//! terminal closed comes back minimised — only the first desk, which «Open RXN» opens, is always brought up.

use crate::pilot::{Leases, Words};
use crate::policy::{self, Role};
use crate::windows;
use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::menu::{IsMenuItem, Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_notification::NotificationExt;

/// The tray icon's id.
pub const ID: &str = "rxn-bots";
/// How long off the screen with no bot driven before the app closes by itself.
pub const IDLE_QUIT: Duration = Duration::from_secs(120);
/// How often the app looks, off the screen, whether a bot is still driven.
pub const WATCH: Duration = Duration::from_secs(15);
/// The page's own «Stop all», asked by the shell: the page listens through the bridge (`pilot.onStopAll`).
pub const STOP_ALL_EVENT: &str = "rxn-desktop-stop-all";

/// The tray menu's items.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Item {
    Open,
    StopAll,
    Quit,
}

impl Item {
    pub const ALL: [Item; 3] = [Item::Open, Item::StopAll, Item::Quit];

    pub fn id(self) -> &'static str {
        match self {
            Item::Open => "rxn-open",
            Item::StopAll => "rxn-stop-all",
            Item::Quit => "rxn-quit",
        }
    }

    pub fn of(id: &str) -> Option<Item> {
        Item::ALL.into_iter().find(|item| item.id() == id)
    }

    fn word(self, words: &Words) -> &str {
        match self {
            Item::Open => &words.open,
            Item::StopAll => &words.stop_all,
            Item::Quit => &words.quit,
        }
    }

    /// The item's words as a menu shows them: a `&` of the page's is a `&`, never a key's mark.
    fn text(self, words: &Words) -> String {
        self.word(words).replace('&', "&&")
    }
}

/// Off the screen with nothing driven this long: the app closes.
pub fn idle_quit(idle: Duration) -> bool {
    idle >= IDLE_QUIT
}

/// The script the shell runs in a page that drives, for «Stop all bots»: one fixed line, nothing of the page's.
pub fn stop_all_script() -> String {
    format!("window.dispatchEvent(new CustomEvent('{STOP_ALL_EVENT}'))")
}

/// Whether the app is off the screen now, which watch is the current one, and the windows the person had minimised.
#[derive(Default)]
pub struct Away {
    away: AtomicBool,
    watch: AtomicU64,
    minimised: Mutex<HashSet<String>>,
}

impl Away {
    pub fn is_away(&self) -> bool {
        self.away.load(Ordering::SeqCst)
    }

    /// The windows the person had minimised as the terminal closed: they come back minimised.
    fn keep_minimised(&self, labels: HashSet<String>) {
        *self.minimised.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = labels;
    }

    fn take_minimised(&self) -> HashSet<String> {
        std::mem::take(&mut *self.minimised.lock().unwrap_or_else(|poisoned| poisoned.into_inner()))
    }
}

/// Whether a window comes back up when the windows come back: the first desk always — «Open RXN» opens it — and any
/// other the person had not minimised before the terminal closed.
pub fn comes_up(label: &str, minimised: &HashSet<String>) -> bool {
    label == policy::MAIN || !minimised.contains(label)
}

/// The tray's menu items, kept so their words change in place: the same items, the same one handler.
struct TrayMenu<R: Runtime> {
    items: Vec<(Item, MenuItem<R>)>,
}

/// RXN's tray: its icon, its menu and its one handler for each event, built once, in the words given, the first time it
/// is needed. Built already — the same one.
pub fn install<R: Runtime>(app: &AppHandle<R>, words: &Words) -> tauri::Result<TrayIcon<R>> {
    if let Some(tray) = app.tray_by_id(ID) {
        return Ok(tray);
    }
    let items = Item::ALL
        .into_iter()
        .map(|item| MenuItem::with_id(app, item.id(), item.text(words), true, None::<&str>).map(|menu| (item, menu)))
        .collect::<tauri::Result<Vec<_>>>()?;
    let refs: Vec<&dyn IsMenuItem<R>> = items.iter().map(|(_, menu)| menu as &dyn IsMenuItem<R>).collect();
    let menu = Menu::with_items(app, &refs)?;
    let mut builder = TrayIconBuilder::with_id(ID)
        .tooltip(&words.running)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match Item::of(event.id().as_ref()) {
            Some(Item::Open) => back(app),
            Some(Item::StopAll) => stop_all(app),
            Some(Item::Quit) => quit(app),
            None => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                back(tray.app_handle());
            }
        });
    if let Some(image) = app.default_window_icon() {
        builder = builder.icon(image.clone());
    }
    let tray = builder.build(app)?;
    app.manage(TrayMenu { items });
    Ok(tray)
}

/// The tray in sight, in the words of the page that drives: false where the system has none to show.
fn show<R: Runtime>(app: &AppHandle<R>, words: &Words) -> bool {
    let tray = match install(app, words) {
        Ok(tray) => tray,
        Err(error) => {
            eprintln!("RXN: no tray on this system ({error}); the windows are minimised instead");
            return false;
        }
    };
    if let Some(menu) = app.try_state::<TrayMenu<R>>() {
        for (item, entry) in &menu.items {
            let _ = entry.set_text(item.text(words));
        }
    }
    let _ = tray.set_tooltip(Some(&words.running));
    match tray.set_visible(true) {
        Ok(()) => true,
        Err(error) => {
            eprintln!("RXN: the tray did not show ({error}); the windows are minimised instead");
            false
        }
    }
}

/// Every window off the screen: hidden behind the tray, or minimised where the system shows none.
fn off_screen<R: Runtime>(app: &AppHandle<R>, tray: bool) {
    for (_, window) in app.webview_windows() {
        let gone = if tray { window.hide() } else { window.minimize() };
        if let Err(error) = gone {
            eprintln!("RXN: a window stayed on the screen ({error})");
        }
    }
}

/// The terminal closed while a bot is driven: every window off the screen, the pages on, RXN in the tray.
pub fn away<R: Runtime>(app: &AppHandle<R>) {
    let state = app.state::<Away>();
    if state.away.swap(true, Ordering::SeqCst) {
        // Away already, and the first desk closed again: a window the person brought back by hand where there is no tray
        // to do it (a Linux without one) — off the screen again, so the close is never dead.
        off_screen(app, app.tray_by_id(ID).is_some());
        return;
    }
    // Where every window stood, kept now: a computer shut down off the screen opens them again at the next start.
    windows::keep(app);
    // The windows the person had minimised: they come back minimised.
    state.keep_minimised(
        app.webview_windows()
            .into_iter()
            .filter(|(_, w)| w.is_minimized().unwrap_or(false))
            .map(|(label, _)| label)
            .collect(),
    );
    let words = app.state::<Leases>().words(Instant::now());
    let tray = show(app, &words);
    off_screen(app, tray);
    if let Err(error) = app.notification().builder().title(&words.away_title).body(&words.away_body).show() {
        eprintln!("RXN: the note was not shown ({error})");
    }
    watch(app);
}

/// Every window back as it stood: from the tray, a click on its icon, RXN started again, or its icon in the Dock.
pub fn back<R: Runtime>(app: &AppHandle<R>) {
    let state = app.state::<Away>();
    if !state.away.swap(false, Ordering::SeqCst) {
        windows::to_front(app);
        return;
    }
    state.watch.fetch_add(1, Ordering::SeqCst);
    if let Some(tray) = app.tray_by_id(ID) {
        let _ = tray.set_visible(false);
    }
    let minimised = state.take_minimised();
    for (label, window) in app.webview_windows() {
        if !comes_up(&label, &minimised) {
            // Shown again as it was hidden: minimised, in the task bar (Windows keeps a hidden window's minimised state).
            let _ = window.show();
            if !window.is_minimized().unwrap_or(true) {
                let _ = window.minimize();
            }
            continue;
        }
        let _ = window.unminimize();
        let _ = window.show();
        if label == policy::MAIN {
            let _ = window.set_focus();
        }
    }
}

/// «Stop all bots»: each page that drives runs its own «Stop all»; with none said, the first desk.
pub fn stop_all<R: Runtime>(app: &AppHandle<R>) {
    let mut windows = app.state::<Leases>().driving_windows();
    if windows.is_empty() {
        windows.push(policy::MAIN.to_string());
    }
    for label in windows {
        if !Role::of(&label).is_some_and(|role| role.signs()) {
            continue;
        }
        if let Some(window) = app.get_webview_window(&label) {
            if let Err(error) = window.eval(stop_all_script()) {
                eprintln!("RXN: «Stop all» did not reach {label} ({error})");
            }
        }
    }
}

/// «Quit RXN»: the layout as it stands, then the app closes; the bots stop, their stops stay on Hyperliquid. On the main
/// thread, as every other close: the watch's own thread asks it there, so it never holds the layout's lock against it.
pub fn quit<R: Runtime>(app: &AppHandle<R>) {
    windows::closing(app);
    app.exit(0);
}

/// A window said how many bots it drives: off the screen, the tray's tooltip follows.
pub fn said<R: Runtime>(app: &AppHandle<R>) {
    if !app.state::<Away>().is_away() {
        return;
    }
    if let Some(tray) = app.tray_by_id(ID) {
        let _ = tray.set_tooltip(Some(&app.state::<Leases>().words(Instant::now()).running));
    }
}

/// Off the screen: once no bot has been driven for `IDLE_QUIT`, the app closes. A new away is a new watch.
fn watch<R: Runtime>(app: &AppHandle<R>) {
    let this = app.state::<Away>().watch.fetch_add(1, Ordering::SeqCst) + 1;
    let app = app.clone();
    std::thread::spawn(move || {
        let mut idle = Duration::ZERO;
        loop {
            std::thread::sleep(WATCH);
            let state = app.state::<Away>();
            if !state.is_away() || state.watch.load(Ordering::SeqCst) != this {
                return;
            }
            idle = if app.state::<Leases>().live_total(Instant::now()) == 0 { idle + WATCH } else { Duration::ZERO };
            if idle_quit(idle) {
                // On the main thread, where every window event closes the app: never from this one.
                let main = app.clone();
                if let Err(error) = app.run_on_main_thread(move || quit_if_idle(&main, this)) {
                    eprintln!("RXN: the app did not close by itself ({error})");
                }
                return;
            }
        }
    });
}

/// The watch's own close, on the main thread: still away, still this watch, still no bot — the app closes.
fn quit_if_idle<R: Runtime>(app: &AppHandle<R>, this: u64) {
    let state = app.state::<Away>();
    if state.is_away()
        && state.watch.load(Ordering::SeqCst) == this
        && app.state::<Leases>().live_total(Instant::now()) == 0
    {
        quit(app);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_menu_reads_its_own_ids_only() {
        for item in Item::ALL {
            assert_eq!(Item::of(item.id()), Some(item));
        }
        assert_eq!(Item::of("rxn-something-else"), None);
        assert_eq!(Item::of(""), None);
    }

    #[test]
    fn the_menu_speaks_the_pages_words() {
        let words = Words {
            open: "Відкрити RXN".into(),
            stop_all: "Зупинити всіх ботів".into(),
            quit: "Вийти з RXN".into(),
            ..Words::default()
        };
        assert_eq!(Item::Open.word(&words), "Відкрити RXN");
        assert_eq!(Item::StopAll.word(&words), "Зупинити всіх ботів");
        assert_eq!(Item::Quit.word(&words), "Вийти з RXN");
    }

    #[test]
    fn off_the_screen_with_no_bot_the_app_closes_after_a_while() {
        assert!(!idle_quit(Duration::ZERO));
        assert!(!idle_quit(IDLE_QUIT - WATCH));
        assert!(idle_quit(IDLE_QUIT));
        assert!(WATCH < IDLE_QUIT, "a bot that runs again in between keeps the app");
    }

    #[test]
    fn stop_all_is_one_fixed_line() {
        assert_eq!(stop_all_script(), "window.dispatchEvent(new CustomEvent('rxn-desktop-stop-all'))");
        let bridge = include_str!("../../bridge/bridge.js");
        assert!(bridge.contains(&format!("'{STOP_ALL_EVENT}'")), "the bridge listens for the same event");
    }

    #[test]
    fn a_fresh_app_is_on_the_screen() {
        assert!(!Away::default().is_away());
    }

    #[test]
    fn a_pages_ampersand_is_a_word_not_a_key() {
        let words = Words { stop_all: "Stop & close".into(), ..Words::default() };
        assert_eq!(Item::StopAll.text(&words), "Stop && close");
        assert_eq!(Item::Open.text(&words), "Open RXN");
    }

    /// The source of this file, without its tests: what the app runs.
    fn shell() -> &'static str {
        let source = include_str!("tray.rs");
        &source[..source.find("#[cfg(test)]").unwrap()]
    }

    /// Tauri keeps a tray's menu handler among the app's listeners for good: one tray, built in one place, never removed.
    #[test]
    fn the_tray_is_built_once_and_its_handlers_never_pile_up() {
        let shell = shell();
        assert_eq!(shell.matches("TrayIconBuilder::with_id(").count(), 1, "one place builds it");
        assert_eq!(shell.matches(".on_menu_event(").count(), 1, "one menu handler");
        assert_eq!(shell.matches(".on_tray_icon_event(").count(), 1, "one icon handler");
        assert!(!shell.contains("remove_tray_by_id"), "never taken down and built again");
        let install = &shell[shell.find("pub fn install").unwrap()..shell.find("fn show<").unwrap()];
        assert!(install.contains("if let Some(tray) = app.tray_by_id(ID)"), "built already: the same one");
        assert!(install.contains("TrayIconBuilder::with_id("), "built only here");
        let show = &shell[shell.find("fn show<").unwrap()..shell.find("fn off_screen<").unwrap()];
        assert!(show.contains("install(app, words)"), "built the first time it is shown, in the page's words");
        assert!(show.contains("tray.set_visible(true)"), "and shown again each time after");
        let away = &shell[shell.find("pub fn away").unwrap()..shell.find("pub fn back").unwrap()];
        assert!(!away.contains("TrayIconBuilder"), "closing the terminal shows the tray, never builds another");
        let back = &shell[shell.find("pub fn back").unwrap()..shell.find("pub fn stop_all<").unwrap()];
        assert!(back.contains("tray.set_visible(false)"), "the windows back: the tray out of sight, kept");
    }

    /// No tray at the start: a tray built and then hidden in `setup` shows for a moment on every start.
    #[test]
    fn no_tray_at_the_start() {
        let lib = include_str!("lib.rs");
        let lib = &lib[..lib.find("#[cfg(test)]").unwrap_or(lib.len())];
        assert!(!lib.contains("tray::install("), "never built in `setup`");
        let calls = shell().matches("install(app").count();
        assert_eq!(calls, 1, "built from one place: the first time the windows go off the screen");
    }

    /// The windows back as they stood: one the person minimised stays minimised; the first desk always comes up.
    #[test]
    fn a_window_the_person_minimised_comes_back_minimised() {
        let minimised: HashSet<String> =
            ["desk-2".to_string(), "block-book".to_string(), policy::MAIN.to_string()].into();
        assert!(!comes_up("desk-2", &minimised));
        assert!(!comes_up("block-book", &minimised));
        assert!(comes_up("desk-3", &minimised), "a window that was on the screen comes back on it");
        assert!(comes_up(policy::MAIN, &minimised), "«Open RXN» opens the first desk, minimised or not");
        assert!(comes_up("desk-2", &HashSet::new()));
        let away = Away::default();
        away.keep_minimised(minimised.clone());
        assert_eq!(away.take_minimised(), minimised);
        assert!(away.take_minimised().is_empty(), "taken once: the next time the windows go, it is read again");
    }

    /// The watch's thread never closes the app itself: it asks the main thread, as every window event does.
    #[test]
    fn the_watch_closes_the_app_on_the_main_thread() {
        let shell = shell();
        let watch = &shell[shell.find("fn watch").unwrap()..shell.find("fn quit_if_idle").unwrap()];
        assert!(watch.contains("run_on_main_thread"));
        assert!(!watch.contains("quit(&app)"), "never from the watch's own thread");
    }
}
