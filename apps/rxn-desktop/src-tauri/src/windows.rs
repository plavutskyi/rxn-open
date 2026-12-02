//! The app's windows: the first desk, more desks on other monitors, and the desk's blocks out in windows of their own.
//!
//! Every window is the same frame: the system's own title bar in its dark theme, no browser around the page, the ink
//! behind it before the page draws, the bridge before the page's own scripts, rxn.gg and nothing else inside.
//! Where each window stood is kept by Tauri's window-state plugin under its label; which windows were open is kept in
//! `layout.json` and opened again at the next start.

use crate::bridge;
use crate::config::Site;
use crate::layout::{path_of, Kept, Layout};
use crate::pilot::Leases;
use crate::policy::{self, Opened, Role, MAX_BLOCKS, MAX_DESKS};
use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::utils::config::BackgroundThrottlingPolicy;
use tauri::webview::{NewWindowFeatures, NewWindowResponse, PageLoadEvent};
use tauri::window::Color;
use tauri::{AppHandle, Manager, Runtime, Theme, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_window_state::{AppHandleExt, StateFlags};
use url::Url;

/// What the window-state plugin keeps of each window: where it stood, its size, maximised, full screen.
pub const WINDOW_STATE: StateFlags =
    StateFlags::SIZE.union(StateFlags::POSITION).union(StateFlags::MAXIMIZED).union(StateFlags::FULLSCREEN);

/// The page's ground before it draws: RXN's deepest ink, so a window never flashes white.
const INK: Color = Color(6, 5, 12, 255);
const DESK_SIZE: (f64, f64) = (1440.0, 900.0);
const DESK_MIN: (f64, f64) = (960.0, 600.0);
/// A block's window, as the desk's engine sizes it out there (`OUT_DEFAULT`, `OUT_MIN` of `detach.ts`).
const BLOCK_SIZE: (f64, f64) = (720.0, 560.0);
const BLOCK_MIN: (f64, f64) = (360.0, 300.0);
/// Another site opens in the browser at most this often: a page cannot flood the person's browser.
const EXTERNAL_GAP: Duration = Duration::from_secs(1);

/// WebView2's switches that keep a page off the screen on its clock (Windows only; the other systems take none). wry's own
/// defaults are kept — a switch given here replaces them — and Chromium no longer slows the timers of a hidden or covered
/// page, down to one wake a minute after a while: the pages of a terminal closed with a bot driven step their bots, and say
/// they still drive them, on those timers (`LIVE_TTL` in `pilot.rs`).
pub const AWAY_BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,CalculateNativeWinOcclusion,IntensiveWakeUpThrottling --disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-renderer-backgrounding";

/// The switches every window takes: those above only in a build with the bots with the terminal closed (the `bots-away`
/// feature, or `RXN_BOTS_AWAY=on` when it is built — `build.rs`). A build without them gives none, so wry's defaults stay
/// and a hidden or minimised window is slowed as any browser slows it: no timers kept awake, no battery spent, for bots
/// that never run off the screen there. Every window takes the same: WebView2 shares one browser among windows whose
/// switches and data folder are the same.
pub const BROWSER_ARGS: Option<&str> = if cfg!(rxn_bots_away) { Some(AWAY_BROWSER_ARGS) } else { None };
const TITLE_LIMIT: usize = 80;

/// What the shell knows while it runs.
pub struct Shell {
    pub site: Site,
    pub vault_ready: bool,
    layout_path: Option<PathBuf>,
    quitting: AtomicBool,
    last_external: Mutex<Option<Instant>>,
    /// Blocks' windows on their way out: their page has been let go and the window closes next.
    leaving: Mutex<HashSet<String>>,
    /// Windows on their way in: a label taken the moment a window is asked for, before Tauri knows it, so two asks at
    /// once never make two windows of one label.
    opening: Mutex<HashSet<String>>,
    /// One writer of `layout.json` at a time, whichever thread remembers.
    writing: Mutex<()>,
}

impl Shell {
    pub fn new(site: Site, vault_ready: bool, layout_path: Option<PathBuf>) -> Shell {
        Shell {
            site,
            vault_ready,
            layout_path,
            quitting: AtomicBool::new(false),
            last_external: Mutex::new(None),
            leaving: Mutex::new(HashSet::new()),
            opening: Mutex::new(HashSet::new()),
            writing: Mutex::new(()),
        }
    }

    /// Takes `label` for a window about to open: false when it is open, opening or leaving already.
    fn reserve<R: Runtime>(&self, app: &AppHandle<R>, label: &str) -> bool {
        let mut opening = self.opening.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        let leaving = self.leaving.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        if opening.contains(label) || leaving.contains(label) || app.get_webview_window(label).is_some() {
            return false;
        }
        opening.insert(label.to_string())
    }

    fn release(&self, label: &str) {
        self.opening.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).remove(label);
    }

    /// The first desk label free now, taken.
    fn reserve_desk<R: Runtime>(&self, app: &AppHandle<R>) -> Option<Role> {
        (2..=MAX_DESKS as u8).map(Role::Desk).find(|role| self.reserve(app, &role.label()))
    }

    fn opening_blocks(&self) -> usize {
        let opening = self.opening.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        opening.iter().filter(|label| matches!(Role::of(label), Some(Role::Block(_)))).count()
    }

    pub fn quitting(&self) -> bool {
        self.quitting.load(Ordering::SeqCst)
    }

    /// The layout the app opens with.
    pub fn kept_layout(&self) -> Layout {
        self.layout_path.as_deref().map(|path| Layout::read(path, &self.site)).unwrap_or_default()
    }

    fn write(&self, layout: &Layout) {
        if let Some(path) = &self.layout_path {
            if let Err(error) = layout.write(path) {
                eprintln!("RXN: the layout was not kept ({error})");
            }
        }
    }
}

/// Opens another site in the person's browser — never more often than once a second.
pub fn open_external<R: Runtime>(app: &AppHandle<R>, url: &Url) {
    let shell = app.state::<Shell>();
    let mut last = shell.last_external.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    let now = Instant::now();
    if last.is_some_and(|at| now.duration_since(at) < EXTERNAL_GAP) {
        return;
    }
    *last = Some(now);
    if let Err(error) = app.opener().open_url(url.as_str(), None::<&str>) {
        eprintln!("RXN: the browser did not open ({error})");
    }
}

/// The page's title as the window's: one line, short; RXN when the page has none.
pub fn title_of(title: &str) -> String {
    let line = crate::notify::line(title, TITLE_LIMIT);
    if line.is_empty() {
        "RXN".into()
    } else {
        line
    }
}

/// The app's first screen, which opens `start` as soon as rxn.gg answers.
fn shell_page(start: &Url) -> WebviewUrl {
    let start: String = url::form_urlencoded::byte_serialize(start.as_str().as_bytes()).collect();
    WebviewUrl::App(format!("index.html?start={start}").into())
}

fn frame<'a, R: Runtime>(
    app: &'a AppHandle<R>,
    role: &Role,
    url: WebviewUrl,
) -> WebviewWindowBuilder<'a, R, AppHandle<R>> {
    let shell = app.state::<Shell>();
    let site = shell.site.clone();
    let (size, min) = if role.signs() { (DESK_SIZE, DESK_MIN) } else { (BLOCK_SIZE, BLOCK_MIN) };
    let nav_app = app.clone();
    let new_app = app.clone();
    let from = role.clone();
    let window = WebviewWindowBuilder::new(app, role.label(), url)
        .title("RXN")
        .theme(Some(Theme::Dark))
        .background_color(INK)
        .inner_size(size.0, size.1)
        .min_inner_size(min.0, min.1)
        .initialization_script(bridge::script(&site, role, shell.vault_ready))
        .zoom_hotkeys_enabled(true)
        // The page's own drag and drop (blocks, levels on the chart) stays the page's: the app takes no dropped files.
        .disable_drag_drop_handler()
        // A minimised or hidden desk keeps its clock: the page watches the account for its notifications, and steps the
        // bots it drives, while hidden. The policy reaches macOS; on Windows the browser's own switches do it, in a build
        // with the bots with the terminal closed (`BROWSER_ARGS`).
        .background_throttling(BackgroundThrottlingPolicy::Disabled);
    let window = match BROWSER_ARGS {
        Some(args) => window.additional_browser_args(args),
        None => window,
    };
    window
        .on_navigation(move |url| {
            let site = &nav_app.state::<Shell>().site;
            if policy::may_load(site, url) {
                return true;
            }
            if let Some(out) = policy::external(site, url) {
                open_external(&nav_app, &out);
            }
            false
        })
        .on_new_window(move |url, features| new_window(&new_app, &from, &url, features))
        .on_document_title_changed(|window, title| {
            let _ = window.set_title(&title_of(&title));
        })
        .on_page_load(|window, load| {
            // A page loaded anew is a new document: what the one before said of its bots goes (`pilot.rs`),
            // and any native tunneled WebSockets opened by the previous document are torn down cleanly.
            if load.event() == PageLoadEvent::Started {
                let app = window.app_handle();
                app.state::<crate::ws_proxy::WsHub>().close_window(window.label());
                if app.state::<Leases>().page_started(window.label()) {
                    crate::tray::said(app);
                }
            }
            // Debug builds say in the console which page each window loads; a release build says nothing.
            #[cfg(debug_assertions)]
            eprintln!("RXN {}: {:?} {}", window.label(), load.event(), load.url());
        })
}

/// The first desk: closing it closes the app.
pub fn open_main<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<WebviewWindow<R>> {
    let start = app.state::<Shell>().site.start.clone();
    frame(app, &Role::Main, shell_page(&start)).focused(true).build()
}

/// Whether a URL is a Pro Desk multi-monitor popout page (`/desk/popout` or `/<locale>/desk/popout`).
pub fn is_desk_popout(url: &Url) -> bool {
    let path = url.path();
    path == "/desk/popout"
        || (path.ends_with("/desk/popout") && path.len() == "/uk/desk/popout".len() && path.as_bytes()[0] == b'/')
}

/// One more desk, on the page given (the terminal otherwise), under the first free label — or the label it had before.
pub fn open_desk<R: Runtime>(
    app: &AppHandle<R>,
    label: Option<&str>,
    page: Option<Url>,
    place: Place,
) -> Option<WebviewWindow<R>> {
    open_desk_mode(app, label, page, place, false)
}

fn open_desk_mode<R: Runtime>(
    app: &AppHandle<R>,
    label: Option<&str>,
    page: Option<Url>,
    place: Place,
    instant: bool,
) -> Option<WebviewWindow<R>> {
    let shell = app.state::<Shell>();
    let role = match label.and_then(Role::of) {
        Some(role @ Role::Desk(_)) if shell.reserve(app, &role.label()) => role,
        _ => shell.reserve_desk(app)?,
    };
    let page = page.filter(|url| shell.site.owns(url)).unwrap_or_else(|| shell.site.start.clone());
    // Popout monitors and companion windows opened from an already-live desk load directly without the splash screen.
    let target = if instant || is_desk_popout(&page) { WebviewUrl::External(page) } else { shell_page(&page) };
    let mut builder = frame(app, &role, target).focused(true);
    if let Some((width, height)) = place.size {
        builder = builder.inner_size(width.max(BLOCK_MIN.0), height.max(BLOCK_MIN.1));
    }
    if let Some((x, y)) = place.position {
        builder = builder.position(x, y);
    }
    let window = builder.build();
    shell.release(&role.label());
    match window {
        Ok(window) => {
            remember(app, None);
            Some(window)
        }
        Err(error) => {
            eprintln!("RXN: a desk window did not open ({error})");
            None
        }
    }
}

/// A block of the desk in a window of its own, on its own address — never the page's popup. A popup would share its
/// opener's scripts and, on Linux and macOS, its opener's IPC identity (WebKit gives a related view the opener's
/// content manager), so the block's window could not be told from the desk's. Opened on its own it runs the bridge as
/// a block, closes itself through the shell, and says `here` to the desk, which takes its frame off the desk screen —
/// the window engine's own way for a block already out (`apps/rxn/lib/window/out.ts`). `place` is where the page
/// asked for it (`window.open` features); the window-state plugin puts it where it stood last time, if it did.
pub fn open_block<R: Runtime>(
    app: &AppHandle<R>,
    id: &str,
    page: Url,
    place: Place,
    focused: bool,
) -> tauri::Result<WebviewWindow<R>> {
    let role = Role::Block(id.to_string());
    let mut builder = frame(app, &role, WebviewUrl::External(page)).focused(focused);
    if let Some((width, height)) = place.size {
        builder = builder.inner_size(width.max(BLOCK_MIN.0), height.max(BLOCK_MIN.1));
    }
    if let Some((x, y)) = place.position {
        builder = builder.position(x, y);
    }
    let window = builder.build();
    app.state::<Shell>().release(&role.label());
    let window = window?;
    remember(app, None);
    Ok(window)
}

/// Where a page asked for a block's window (`window.open` features), kept as plain numbers to open it later.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Place {
    pub size: Option<(f64, f64)>,
    pub position: Option<(f64, f64)>,
}

impl Place {
    fn of(features: &NewWindowFeatures) -> Place {
        Place { size: features.size().map(|s| (s.width, s.height)), position: features.position().map(|p| (p.x, p.y)) }
    }
}

/// Opens windows away from the window that asked. A page's `window.open` reaches the shell inside WebView2's own
/// callback on the main thread, and a window built right there can hang the whole app (Windows: a block taken out a
/// second time, its old place restored while the new view is made, never came up and the app stopped answering).
/// Built from another thread, the window is made by the event loop in its own turn.
fn later<R: Runtime>(app: &AppHandle<R>, open: impl FnOnce(&AppHandle<R>) + Send + 'static) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move { open(&app) });
}

fn blocks_open<R: Runtime>(app: &AppHandle<R>) -> usize {
    let open = app.webview_windows().keys().filter(|label| matches!(Role::of(label), Some(Role::Block(_)))).count();
    open + app.state::<Shell>().opening_blocks()
}

/// What a page's `window.open` gets (`policy::on_new_window`).
fn new_window<R: Runtime>(
    app: &AppHandle<R>,
    from: &Role,
    url: &Url,
    features: NewWindowFeatures,
) -> NewWindowResponse<R> {
    let site = app.state::<Shell>().site.clone();
    match policy::on_new_window(&site, from, url) {
        Opened::Block { id, url } => {
            let label = Role::Block(id.clone()).label();
            let shell = app.state::<Shell>();
            let leaving = shell.leaving.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).contains(&label);
            if app.get_webview_window(&label).is_some() && !leaving {
                // Already out (a desk reloaded meanwhile): that window shows it again and says it is there, and the
                // desk takes the frame off its own screen (`here` in `apps/rxn/lib/window/out.ts`).
                later(app, move |app| {
                    if let Some(open) = app.get_webview_window(&label) {
                        let _ = open.navigate(url);
                        let _ = open.set_focus();
                    }
                });
                return NewWindowResponse::Deny;
            }
            // Out a moment ago and still closing, or asked twice: the desk keeps it, and a press after opens it.
            if blocks_open(app) >= MAX_BLOCKS || !shell.reserve(app, &label) {
                return NewWindowResponse::Deny;
            }
            // The page's `window.open` gets no handle: the block's window is its own, and tells the desk it is out.
            let place = Place::of(&features);
            later(app, move |app| {
                if let Err(error) = open_block(app, &id, url, place, true) {
                    eprintln!("RXN: a block's window did not open ({error})");
                }
            });
            NewWindowResponse::Deny
        }
        Opened::Desk { url } => {
            if let Some(role) = app.state::<Shell>().reserve_desk(app) {
                let place = Place::of(&features);
                later(app, move |app| {
                    let label = role.label();
                    app.state::<Shell>().release(&label);
                    open_desk(app, Some(&label), Some(url), place);
                });
            }
            NewWindowResponse::Deny
        }
        Opened::External(url) => {
            open_external(app, &url);
            NewWindowResponse::Deny
        }
        Opened::Deny => NewWindowResponse::Deny,
    }
}

/// The windows open now, but `except` (one being destroyed), as the layout keeps them.
pub fn snapshot<R: Runtime>(app: &AppHandle<R>, except: Option<&str>) -> Layout {
    let shell = app.state::<Shell>();
    let mut desks = Vec::new();
    let mut blocks = Vec::new();
    let leaving = shell.leaving.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).clone();
    let mut windows: Vec<_> = app
        .webview_windows()
        .into_iter()
        .filter(|(label, _)| Some(label.as_str()) != except && !leaving.contains(label))
        .collect();
    windows.sort_by(|a, b| a.0.cmp(&b.0));
    for (label, window) in windows {
        let page = window.url().ok().and_then(|url| path_of(&shell.site, &url));
        match Role::of(&label) {
            Some(Role::Desk(_)) => {
                desks.push(Kept { label, path: page.unwrap_or_else(|| shell.site.start.path().to_string()) })
            }
            Some(Role::Block(_)) => {
                if let Some(path) = page {
                    blocks.push(Kept { label, path });
                }
            }
            _ => {}
        }
    }
    Layout::clean(desks, blocks, &shell.site)
}

/// Keeps the windows open now — unless the app is closing, when the layout it closed with stays.
pub fn remember<R: Runtime>(app: &AppHandle<R>, except: Option<&str>) {
    let shell = app.state::<Shell>();
    let _one = shell.writing.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    if shell.quitting() {
        return;
    }
    shell.write(&snapshot(app, except));
}

/// The app is closing: the windows open now are the layout of the next start, and where each stands is kept now —
/// while every window is still there (the plugin's own save at exit comes after the windows are gone).
pub fn closing<R: Runtime>(app: &AppHandle<R>) {
    let shell = app.state::<Shell>();
    let _one = shell.writing.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    if shell.quitting.swap(true, Ordering::SeqCst) {
        return;
    }
    shell.write(&snapshot(app, None));
    if let Err(error) = app.save_window_state(WINDOW_STATE) {
        eprintln!("RXN: where the windows stood was not kept ({error})");
    }
}

/// The terminal goes off the screen with its bots running (`tray.rs`): the layout and where each window stands are kept
/// now, as when the app closes — a computer shut down off the screen opens them again at the next start — while the app
/// goes on and keeps what it remembers from here.
pub fn keep<R: Runtime>(app: &AppHandle<R>) {
    let shell = app.state::<Shell>();
    let _one = shell.writing.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    if shell.quitting() {
        return;
    }
    shell.write(&snapshot(app, None));
    if let Err(error) = app.save_window_state(WINDOW_STATE) {
        eprintln!("RXN: where the windows stood was not kept ({error})");
    }
}

/// The windows the app closed with, opened again behind the first desk.
pub fn restore<R: Runtime>(app: &AppHandle<R>) {
    let shell = app.state::<Shell>();
    let layout = shell.kept_layout();
    let site = shell.site.clone();
    for desk in &layout.desks {
        open_desk(app, Some(&desk.label), site.at(&desk.path), Place::default());
    }
    for block in &layout.blocks {
        let (Some(Role::Block(id)), Some(page)) = (Role::of(&block.label), site.at(&block.path)) else { continue };
        if let Err(error) = open_block(app, &id, page, Place::default(), false) {
            eprintln!("RXN: a block's window did not open again ({error})");
        }
    }
    if let Some(main) = app.get_webview_window(policy::MAIN) {
        let _ = main.set_focus();
    }
}

/// How long a block's page has to tell the desk it is gone before its window closes.
const LET_GO: Duration = Duration::from_millis(300);

/// A block's window the person closes: WebView2 tears a page down without its `pagehide`, the one moment the block's
/// page tells the desk it is gone (`apps/rxn/components/window/OutPage.tsx`), so the desk would keep an empty place.
/// The page hears its `pagehide` first, as in a browser, and the window closes a moment later. True when the close
/// is held for that; false for any other window, for a block already leaving, and while the app quits.
pub fn let_go<R: Runtime>(app: &AppHandle<R>, label: &str) -> bool {
    let shell = app.state::<Shell>();
    if shell.quitting() {
        return false;
    }
    let Some(window) = app.get_webview_window(label) else { return false };
    let is_block = matches!(Role::of(label), Some(Role::Block(_)));
    let is_popout =
        matches!(Role::of(label), Some(Role::Desk(_))) && window.url().ok().is_some_and(|u| is_desk_popout(&u));
    if !is_block && !is_popout {
        return false;
    }
    if !shell.leaving.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).insert(label.to_string()) {
        return false;
    }
    // The page's own leaving, as when a browser closes its tab: it tells the desk it is gone.
    let _ = window.eval("window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }))");
    let (app, label) = (app.clone(), label.to_string());
    std::thread::spawn(move || {
        std::thread::sleep(LET_GO);
        if let Some(window) = app.get_webview_window(&label) {
            let _ = window.destroy();
        }
        app.state::<Shell>().leaving.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).remove(&label);
    });
    true
}

/// The first desk to the front: a second start of the app, or the system asking.
pub fn to_front<R: Runtime>(app: &AppHandle<R>) {
    if let Some(main) = app.get_webview_window(policy::MAIN) {
        let _ = main.unminimize();
        let _ = main.show();
        let _ = main.set_focus();
    }
}

/// Validates an optional same-origin companion window path (`/uk/screener`, `/journal`, `/desk?desktop=1`).
pub fn resolve_companion_path(site: &Site, path: Option<&str>) -> Result<Option<Url>, String> {
    let Some(raw) = path.map(str::trim).filter(|p| !p.is_empty()) else {
        return Ok(None);
    };
    site.at(raw).map(Some).ok_or_else(|| "companion window path must stay on rxn.gg".into())
}

/// Async: a command that is not runs on the main thread, where a window built in it can hang the app on Windows.
/// With `path`, opens a multi-monitor companion window (Screener, Journal, Terminal, or another Desk) on that rxn.gg
/// route; with `reuse = true`, brings an already-open companion window on that path to the front instead of duplicating.
#[tauri::command]
pub async fn rxn_new_desk<R: Runtime>(
    app: AppHandle<R>,
    webview: tauri::Webview<R>,
    path: Option<String>,
    reuse: Option<bool>,
) -> Result<(), String> {
    match Role::of(webview.window().label()) {
        Some(role) if role.signs() => {
            let site = app.state::<Shell>().site.clone();
            let target = resolve_companion_path(&site, path.as_deref())?;
            if reuse == Some(true) {
                if let Some(ref wanted) = target {
                    for (label, win) in app.webview_windows() {
                        if matches!(Role::of(&label), Some(Role::Desk(_)))
                            && win.url().ok().is_some_and(|u| site.owns(&u) && u.path() == wanted.path())
                        {
                            let _ = win.unminimize();
                            let _ = win.show();
                            let _ = win.set_focus();
                            return Ok(());
                        }
                    }
                }
            }
            let instant = target.is_some();
            open_desk_mode(&app, None, target, Place::default(), instant)
                .map(|_| ())
                .ok_or_else(|| "no more desk windows".into())
        }
        _ => Err("only a desk opens a desk".into()),
    }
}

/// Closes a secondary desk / popped-out monitor window (`desk-2` …), never the first desk (`main`).
#[tauri::command]
pub fn rxn_close_desk<R: Runtime>(app: AppHandle<R>, webview: tauri::Webview<R>) -> Result<(), String> {
    let label = webview.window().label().to_string();
    if !matches!(Role::of(&label), Some(Role::Desk(_))) {
        return Err("only a secondary desk window closes itself".into());
    }
    app.state::<Shell>().leaving.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).insert(label.clone());
    std::thread::spawn(move || {
        if let Some(window) = app.get_webview_window(&label) {
            let _ = window.destroy();
        }
        app.state::<Shell>().leaving.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).remove(&label);
    });
    Ok(())
}

/// «Back to the desk» on a block's page: the page has told the desk itself, so its window closes at once, away from the
/// page's own call.
#[tauri::command]
pub fn rxn_close_block<R: Runtime>(app: AppHandle<R>, webview: tauri::Webview<R>) -> Result<(), String> {
    let label = webview.window().label().to_string();
    if !matches!(Role::of(&label), Some(Role::Block(_))) {
        return Err("only a block's window closes itself".into());
    }
    app.state::<Shell>().leaving.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).insert(label.clone());
    std::thread::spawn(move || {
        if let Some(window) = app.get_webview_window(&label) {
            let _ = window.destroy();
        }
        app.state::<Shell>().leaving.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).remove(&label);
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn window_titles_follow_the_page() {
        assert_eq!(title_of("BTC 61,240 · RXN"), "BTC 61,240 · RXN");
        assert_eq!(title_of("  "), "RXN");
        assert_eq!(title_of(&"x".repeat(300)).chars().count(), TITLE_LIMIT);
        assert_eq!(title_of("a\nb"), "a b");
    }

    /// A hidden page's timers are never slowed on Windows, and wry's own defaults stay: one set of switches for all.
    #[test]
    fn a_hidden_window_keeps_its_clock_on_windows() {
        let args: Vec<&str> = AWAY_BROWSER_ARGS.split(' ').collect();
        assert!(args.contains(&"--disable-background-timer-throttling"));
        assert!(args.contains(&"--disable-backgrounding-occluded-windows"));
        assert!(args.contains(&"--disable-renderer-backgrounding"));
        let features: Vec<&str> = args
            .iter()
            .find_map(|a| a.strip_prefix("--disable-features="))
            .expect("the features off")
            .split(',')
            .collect();
        for feature in ["msWebOOUI", "msPdfOOUI", "msSmartScreenProtection"] {
            assert!(features.contains(&feature), "wry's default kept: {feature}");
        }
        assert!(features.contains(&"CalculateNativeWinOcclusion"), "a window covered or hidden is not «occluded»");
        assert!(features.contains(&"IntensiveWakeUpThrottling"), "no one wake a minute after five minutes hidden");
        assert_eq!(
            args.iter().filter(|a| a.starts_with("--disable-features=")).count(),
            1,
            "one list: a second would replace it"
        );
        let source = include_str!("windows.rs");
        let shell = &source[..source.find("#[cfg(test)]").unwrap()];
        let frame = &shell[shell.find("fn frame<").unwrap()..shell.find("pub fn open_main").unwrap()];
        assert!(
            frame.contains("match BROWSER_ARGS {")
                && frame.contains("Some(args) => window.additional_browser_args(args),"),
            "every window, from the one place they are built"
        );
        assert_eq!(shell.matches("additional_browser_args(").count(), 1);
        assert_eq!(shell.matches("WebviewWindowBuilder::new(").count(), 1);
    }

    /// The switches come only with the bots with the terminal closed — the feature, or the variable when it is built;
    /// without them a hidden window is slowed as before, and wry's own defaults are all it takes.
    #[test]
    fn a_build_without_the_bots_away_keeps_the_system_s_own_throttling() {
        let away = cfg!(feature = "bots-away") || option_env!("RXN_BOTS_AWAY") == Some("on");
        assert_eq!(BROWSER_ARGS, if away { Some(AWAY_BROWSER_ARGS) } else { None });
    }

    #[test]
    fn the_first_screen_carries_the_start() {
        let WebviewUrl::App(path) = shell_page(&Url::parse("https://rxn.gg/trade?market=BTC").unwrap()) else {
            panic!("an app page")
        };
        assert_eq!(path.to_string_lossy(), "index.html?start=https%3A%2F%2Frxn.gg%2Ftrade%3Fmarket%3DBTC");
    }

    #[test]
    fn recognizes_pro_desk_popouts_in_english_and_locales() {
        assert!(is_desk_popout(&Url::parse("https://rxn.gg/desk/popout?p=o1").unwrap()));
        assert!(is_desk_popout(&Url::parse("https://rxn.gg/uk/desk/popout?p=o2").unwrap()));
        assert!(!is_desk_popout(&Url::parse("https://rxn.gg/desk?desktop=1").unwrap()));
        assert!(!is_desk_popout(&Url::parse("https://rxn.gg/evil/desk/popout?p=o1").unwrap()));
    }

    #[test]
    fn resolves_only_same_origin_companion_paths() {
        let site = Site::parse(crate::config::RELEASE_START, false).unwrap();
        assert_eq!(resolve_companion_path(&site, None).unwrap(), None);
        assert_eq!(resolve_companion_path(&site, Some("  ")).unwrap(), None);
        assert_eq!(
            resolve_companion_path(&site, Some("/uk/screener")).unwrap().unwrap().as_str(),
            "https://rxn.gg/uk/screener"
        );
        assert_eq!(
            resolve_companion_path(&site, Some("/journal?tab=stats")).unwrap().unwrap().as_str(),
            "https://rxn.gg/journal?tab=stats"
        );
        assert!(resolve_companion_path(&site, Some("https://evil.com/screener")).is_err());
        assert!(resolve_companion_path(&site, Some("//evil.com/screener")).is_err());
    }
}
