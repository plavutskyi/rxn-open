//! One executor of the autopilot an account: the page that runs the person's bots asks the shell
//! for the account's lease (`__RXN_DESKTOP__.pilot`, `apps/rxn/lib/pilot/lease.ts`), and the shell grants it to one desk
//! window at a time. The page also holds a Web Lock; the shell's lease holds where the windows' web storage does not
//! share one. A window that closes lets go of every lease it held, so the next desk window takes over.
//!
//! The shell knows nothing of the bots: no key, no order, no mandate — only which window drives which account. The
//! token grows with every grant, so a page can tell a lease it got again from one it kept.
//!
//! The bots with the terminal closed: a desk window also says how many bots it drives now —
//! the autopilot's runs, the copies, the grids, the chases (`rxn_pilot_live`) — with the words of the tray in the page's
//! own language. While any window drives one, closing the terminal does not close the app: its windows go off the
//! screen and their pages go on driving, the tray says so (`tray.rs`). A count, never what the bots are.
//!
//! A count belongs to the document that said it: every report names its document (`doc`, a random id the bridge draws
//! once per page it runs in); a window that starts loading a page again counts from nothing (`page_started`,
//! `PageLoadEvent::Started` in `windows.rs`) and takes no further report from the document that ended — one late on its
//! way does not hold the app — and a count the page does not renew within `LIVE_TTL` — a renderer that went down, a page
//! that stopped — no longer keeps the app. A page that drives says it every 15 s
//! (`PULSE_MS` in `apps/rxn/lib/pilot/desktop-wire.ts`) on the same clock as its bots' own steps: a page that cannot say
//! it cannot step its bots either.

use crate::notify::line;
use crate::policy::Role;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Runtime, State, Webview};

/// An account as Hyperliquid names it: 0x and 40 hex digits, kept lower case.
pub fn account(raw: &str) -> Option<String> {
    let lower = raw.trim().to_ascii_lowercase();
    let hex = lower.strip_prefix("0x")?;
    (hex.len() == 40 && hex.chars().all(|c| c.is_ascii_hexdigit())).then_some(lower)
}

#[derive(Clone, Debug, PartialEq)]
struct Lease {
    window: String,
    token: u64,
}

/// Which desk window drives each account's bots, and how many bots each window drives now.
#[derive(Default)]
pub struct Leases {
    held: Mutex<HashMap<String, Lease>>,
    next: Mutex<u64>,
    live: Mutex<HashMap<String, Live>>,
    /// The documents each window has ended, the newest last: a report from one of them comes too late.
    ended: Mutex<HashMap<String, Vec<String>>>,
}

/// How many ended documents a window remembers: a report is late by moments, never by many pages.
pub const ENDED_KEPT: usize = 8;

/// A document's id as the bridge draws it: 16 hex digits; anything else names no document.
pub fn doc_of(raw: Option<String>) -> Option<String> {
    raw.filter(|d| d.len() == 16 && d.chars().all(|c| c.is_ascii_digit() || ('a'..='f').contains(&c)))
}

/// The most bots a window may say it drives: a page gone wrong cannot make the tray say more.
pub const LIVE_MAX: u32 = 999;
/// How long a window's count holds without the page saying it again: four of its pulses.
pub const LIVE_TTL: Duration = Duration::from_secs(60);
/// A word of the tray's menu, at most; its tooltip and the note when the terminal closes, at most.
pub const WORD_LIMIT: usize = 48;
pub const TIP_LIMIT: usize = 120;

/// The tray's words, in the language of the page that drives (`trayWords` in `apps/rxn/lib/pilot/desktop.ts`). The
/// shell has no languages of its own: until a page says them, English.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Words {
    #[serde(default)]
    pub open: String,
    #[serde(default)]
    pub stop_all: String,
    #[serde(default)]
    pub quit: String,
    /// The tooltip: how many bots run, in words.
    #[serde(default)]
    pub running: String,
    /// The note when the terminal closes and the bots go on.
    #[serde(default)]
    pub away_title: String,
    #[serde(default)]
    pub away_body: String,
}

impl Default for Words {
    fn default() -> Words {
        Words {
            open: "Open RXN".into(),
            stop_all: "Stop all bots".into(),
            quit: "Quit RXN".into(),
            running: "RXN · your bots are running".into(),
            away_title: "Your bots keep running".into(),
            away_body: "RXN runs them while your computer is on. Open or quit RXN from its icon.".into(),
        }
    }
}

impl Words {
    /// The page's words cleaned and cut; a word it left empty is the English one.
    pub fn clean(self) -> Words {
        let base = Words::default();
        let pick = |said: &str, limit: usize, or: String| {
            let said = line(said, limit);
            if said.is_empty() {
                or
            } else {
                said
            }
        };
        Words {
            open: pick(&self.open, WORD_LIMIT, base.open),
            stop_all: pick(&self.stop_all, WORD_LIMIT, base.stop_all),
            quit: pick(&self.quit, WORD_LIMIT, base.quit),
            running: pick(&self.running, TIP_LIMIT, base.running),
            away_title: pick(&self.away_title, TIP_LIMIT, base.away_title),
            away_body: pick(&self.away_body, crate::notify::BODY_LIMIT, base.away_body),
        }
    }
}

/// What a window last said of its bots, when, and from which document.
#[derive(Clone, Debug, PartialEq)]
struct Live {
    bots: u32,
    words: Words,
    at: Instant,
    doc: Option<String>,
}

impl Live {
    /// The bots this report still stands for: none once the page has not said it again for `LIVE_TTL`.
    fn bots_at(&self, now: Instant) -> u32 {
        if now.saturating_duration_since(self.at) < LIVE_TTL {
            self.bots
        } else {
            0
        }
    }
}

/// What closing the terminal does: the app closes — or, while a window drives a bot, its windows go off the screen and
/// the bots go on.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum OnClose {
    Quit,
    Away,
}

/// Closing the first desk: away while any bot is driven, unless the app is quitting anyway.
pub fn on_close(live: u32, quitting: bool) -> OnClose {
    if live > 0 && !quitting {
        OnClose::Away
    } else {
        OnClose::Quit
    }
}

/// What the page is told: whether this window drives the account, and the lease's token.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Answer {
    pub held: bool,
    pub token: u64,
}

impl Leases {
    /// The account's lease for a window: granted when no other window holds it; the same token to the window that does.
    pub fn claim(&self, account: &str, window: &str) -> Answer {
        let mut held = self.held.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        if let Some(lease) = held.get(account) {
            return if lease.window == window {
                Answer { held: true, token: lease.token }
            } else {
                Answer { held: false, token: 0 }
            };
        }
        let mut next = self.next.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        *next += 1;
        held.insert(account.to_string(), Lease { window: window.to_string(), token: *next });
        Answer { held: true, token: *next }
    }

    /// A window lets go of an account it holds; another's lease is never touched.
    pub fn release(&self, account: &str, window: &str) -> bool {
        let mut held = self.held.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        if held.get(account).is_some_and(|lease| lease.window == window) {
            held.remove(account);
            return true;
        }
        false
    }

    /// A window closed: every lease it held is let go, and what it said of its bots. How many leases.
    pub fn release_window(&self, window: &str) -> usize {
        self.live.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).remove(window);
        self.ended.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).remove(window);
        let mut held = self.held.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        let before = held.len();
        held.retain(|_, lease| lease.window != window);
        before - held.len()
    }

    /// A window says how many bots it drives now, and the tray's words, from its document. A count, never what they are.
    /// False — and nothing kept — when that document has ended in this window: a report late on its way.
    pub fn report(&self, window: &str, bots: u32, words: Option<Words>, doc: Option<String>, now: Instant) -> bool {
        let ended = self.ended.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        if doc.as_ref().is_some_and(|d| ended.get(window).is_some_and(|gone| gone.contains(d))) {
            return false;
        }
        drop(ended);
        let mut live = self.live.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        let words = words.map(Words::clean).or_else(|| live.get(window).map(|l| l.words.clone())).unwrap_or_default();
        live.insert(window.to_string(), Live { bots: bots.min(LIVE_MAX), words, at: now, doc });
        true
    }

    /// A window starts loading a page: a new document, which drives nothing yet — what the one before said goes with it.
    /// The account's lease stays the window's, so the new page takes its bots again as the same executor.
    /// The document that said it is ended in this window: a report from it that comes after is not taken.
    pub fn page_started(&self, window: &str) -> bool {
        let gone = self.live.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).remove(window);
        if let Some(doc) = gone.as_ref().and_then(|l| l.doc.clone()) {
            let mut ended = self.ended.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
            let docs = ended.entry(window.to_string()).or_default();
            docs.push(doc);
            if docs.len() > ENDED_KEPT {
                docs.remove(0);
            }
        }
        gone.is_some()
    }

    /// The bots every window of the app drives now: the counts their pages renewed within `LIVE_TTL`.
    pub fn live_total(&self, now: Instant) -> u32 {
        self.live
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .values()
            .map(|l| l.bots_at(now))
            .sum::<u32>()
            .min(LIVE_MAX)
    }

    /// The windows that said they drive a bot, the first desk first: «Stop all» goes to them — a late report too, since
    /// asking a page that is gone costs nothing.
    pub fn driving_windows(&self) -> Vec<String> {
        let live = self.live.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        let mut out: Vec<String> = live.iter().filter(|(_, l)| l.bots > 0).map(|(w, _)| w.clone()).collect();
        out.sort_by_key(|w| (w != crate::policy::MAIN, w.clone()));
        out
    }

    /// The tray's words: those of the window that drives now — the first desk first — or of any that said them.
    pub fn words(&self, now: Instant) -> Words {
        let live = self.live.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        let mut said: Vec<(&String, &Live)> = live.iter().collect();
        said.sort_by_key(|(w, l)| (l.bots_at(now) == 0, *w != crate::policy::MAIN, (*w).clone()));
        said.first().map(|(_, l)| l.words.clone()).unwrap_or_default()
    }

    /// The window that drives an account's bots now (the tests ask it; the page is told by its own lease).
    #[cfg(test)]
    pub fn holder(&self, account: &str) -> Option<String> {
        self.held.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).get(account).map(|lease| lease.window.clone())
    }
}

/// Only a desk window drives bots: a block's window never holds the key, so it never holds a lease.
fn desk_of<R: Runtime>(webview: &Webview<R>) -> Result<String, String> {
    let label = webview.window().label().to_string();
    match Role::of(&label) {
        Some(role) if role.signs() => Ok(label),
        _ => Err("not a desk window of RXN".into()),
    }
}

#[tauri::command]
pub fn rxn_pilot_lease<R: Runtime>(
    webview: Webview<R>,
    leases: State<'_, Leases>,
    account: String,
) -> Result<Answer, String> {
    let window = desk_of(&webview)?;
    let account = self::account(&account).ok_or("not an account")?;
    Ok(leases.claim(&account, &window))
}

#[tauri::command]
pub fn rxn_pilot_release<R: Runtime>(
    webview: Webview<R>,
    leases: State<'_, Leases>,
    account: String,
) -> Result<(), String> {
    let window = desk_of(&webview)?;
    let account = self::account(&account).ok_or("not an account")?;
    leases.release(&account, &window);
    Ok(())
}

/// A desk window says how many bots it drives now — the tray's words with it, and the document that says it. While the
/// terminal is closed, the tray's tooltip follows (`tray.rs`); a report from a document that has ended changes nothing.
#[tauri::command]
pub fn rxn_pilot_live<R: Runtime>(
    app: AppHandle<R>,
    webview: Webview<R>,
    leases: State<'_, Leases>,
    live: u32,
    words: Option<Words>,
    doc: Option<String>,
) -> Result<(), String> {
    let window = desk_of(&webview)?;
    if leases.report(&window, live, words, doc_of(doc), Instant::now()) {
        crate::tray::said(&app);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const A: &str = "0x1111111111111111111111111111111111111111";
    const B: &str = "0x2222222222222222222222222222222222222222";

    #[test]
    fn an_account_is_an_address() {
        assert_eq!(
            account(" 0xABCDEFabcdef0123456789abcdef0123456789AB ").as_deref(),
            Some("0xabcdefabcdef0123456789abcdef0123456789ab")
        );
        assert_eq!(account("0x123"), None);
        assert_eq!(account("1111111111111111111111111111111111111111"), None);
        assert_eq!(account("0xg111111111111111111111111111111111111111"), None);
    }

    #[test]
    fn one_window_drives_an_account() {
        let leases = Leases::default();
        let first = leases.claim(A, "main");
        assert!(first.held);
        assert_eq!(leases.claim(A, "main"), first, "the same window keeps its lease");
        assert_eq!(
            leases.claim(A, "desk-2"),
            Answer { held: false, token: 0 },
            "a second window shows and stops, never drives"
        );
        assert!(leases.claim(B, "desk-2").held, "another account is another lease");
        assert_eq!(leases.holder(A).as_deref(), Some("main"));
    }

    #[test]
    fn a_lease_goes_only_by_its_window() {
        let leases = Leases::default();
        let first = leases.claim(A, "main");
        assert!(!leases.release(A, "desk-2"), "another window cannot let it go");
        assert!(!leases.claim(A, "desk-2").held);
        assert!(leases.release(A, "main"));
        let next = leases.claim(A, "desk-2");
        assert!(next.held);
        assert!(next.token > first.token, "a new grant, a new token");
    }

    #[test]
    fn a_closed_window_lets_go_of_all_it_held() {
        let leases = Leases::default();
        leases.claim(A, "desk-3");
        leases.claim(B, "desk-3");
        leases.claim("0x3333333333333333333333333333333333333333", "main");
        assert_eq!(leases.release_window("desk-3"), 2);
        assert_eq!(leases.holder(A), None);
        assert!(leases.claim(A, "main").held, "the next window takes over");
        assert_eq!(leases.release_window("desk-3"), 0);
    }

    #[test]
    fn the_terminal_closes_away_while_a_bot_is_driven() {
        let leases = Leases::default();
        let now = Instant::now();
        assert_eq!(on_close(leases.live_total(now), false), OnClose::Quit, "no bot: closing closes the app, as before");
        leases.report("main", 2, None, None, now);
        leases.report("desk-2", 1, None, None, now);
        assert_eq!(leases.live_total(now), 3);
        assert_eq!(on_close(leases.live_total(now), false), OnClose::Away);
        assert_eq!(on_close(leases.live_total(now), true), OnClose::Quit, "a quit from the tray quits");
        leases.report("main", 0, None, None, now);
        assert_eq!(leases.driving_windows(), vec!["desk-2".to_string()]);
        assert_eq!(leases.release_window("desk-2"), 0, "a window gone: what it said goes with it");
        assert_eq!(leases.live_total(now), 0);
        assert_eq!(on_close(leases.live_total(now), false), OnClose::Quit);
    }

    #[test]
    fn a_page_loaded_again_counts_from_nothing() {
        let leases = Leases::default();
        let now = Instant::now();
        let held = leases.claim(A, "main");
        leases.report("main", 2, None, None, now);
        assert_eq!(on_close(leases.live_total(now), false), OnClose::Away);
        // The window loads a page anew (a full navigation, a reload): the old document and its bots are gone.
        assert!(leases.page_started("main"));
        assert_eq!(leases.live_total(now), 0, "the count of a document that is gone");
        assert_eq!(on_close(leases.live_total(now), false), OnClose::Quit, "closing now closes the app: nothing runs");
        assert_eq!(leases.claim(A, "main"), held, "the lease stays the window's: the new page takes its bots again");
        assert!(!leases.page_started("main"), "nothing left to forget");
        leases.report("desk-2", 1, None, None, now);
        assert!(!leases.page_started("desk-3"), "another window's page never touches this one's");
        assert_eq!(leases.live_total(now), 1);
    }

    const DOC_A: &str = "00112233aabbccdd";
    const DOC_B: &str = "ffeeddcc44556677";

    #[test]
    fn a_report_names_its_document_and_one_from_an_ended_document_is_not_taken() {
        let leases = Leases::default();
        let now = Instant::now();
        assert!(leases.report("main", 2, None, Some(DOC_A.into()), now));
        assert_eq!(leases.live_total(now), 2);
        // The window loads a page anew: document A has ended, and its pulse late on its way arrives after.
        assert!(leases.page_started("main"));
        assert!(!leases.report("main", 2, None, Some(DOC_A.into()), now), "the ended document's report is not taken");
        assert_eq!(leases.live_total(now), 0, "it does not hold the app for a minute");
        assert_eq!(on_close(leases.live_total(now), false), OnClose::Quit);
        // The new document says its own.
        assert!(leases.report("main", 1, None, Some(DOC_B.into()), now));
        assert_eq!(leases.live_total(now), 1);
        assert!(!leases.report("main", 3, None, Some(DOC_A.into()), now), "still not: B's count stands");
        assert_eq!(leases.live_total(now), 1);
        assert!(leases.report("desk-2", 1, None, Some(DOC_A.into()), now), "ended in its own window only");
        // A window gone forgets the documents it ended.
        leases.release_window("main");
        assert!(leases.report("main", 1, None, Some(DOC_A.into()), now));
    }

    #[test]
    fn a_window_remembers_a_few_ended_documents_and_a_doc_is_sixteen_hex_digits() {
        let leases = Leases::default();
        let now = Instant::now();
        for n in 0..(ENDED_KEPT + 2) {
            assert!(leases.report("main", 1, None, Some(format!("{n:016x}")), now));
            assert!(leases.page_started("main"));
        }
        assert!(!leases.report("main", 1, None, Some(format!("{:016x}", ENDED_KEPT + 1)), now));
        assert!(
            leases.report("main", 1, None, Some(format!("{:016x}", 0)), now),
            "the oldest is let go: never a late one"
        );
        assert_eq!(doc_of(Some(DOC_A.into())).as_deref(), Some(DOC_A));
        assert_eq!(doc_of(Some("00112233AABBCCDD".into())), None, "the bridge draws lower case");
        assert_eq!(doc_of(Some("0011".into())), None);
        assert_eq!(doc_of(Some("0011223344556677x".into())), None);
        assert_eq!(doc_of(None), None);
        // A report that names no document is taken: it is a count still.
        assert!(leases.report("desk-2", 1, None, None, now));
    }

    #[test]
    fn a_count_the_page_does_not_renew_runs_out() {
        let leases = Leases::default();
        let then = Instant::now();
        leases.report("main", 3, Some(Words { open: "Відкрити RXN".into(), ..Words::default() }), None, then);
        assert_eq!(leases.live_total(then + LIVE_TTL - Duration::from_secs(1)), 3, "renewed within its time: it holds");
        // A renderer gone: no page load, no close, no report — and after its time, no bot keeps the app.
        assert_eq!(leases.live_total(then + LIVE_TTL), 0);
        assert_eq!(on_close(leases.live_total(then + LIVE_TTL), false), OnClose::Quit);
        assert_eq!(
            leases.driving_windows(),
            vec!["main".to_string()],
            "«Stop all» still asks it: a page gone costs nothing"
        );
        leases.report("main", 3, None, None, then + LIVE_TTL);
        assert_eq!(leases.live_total(then + LIVE_TTL), 3, "the page's pulse: it holds again");
        assert_eq!(leases.words(then + LIVE_TTL).open, "Відкрити RXN");
    }

    #[test]
    fn a_page_cannot_make_the_tray_say_more() {
        let leases = Leases::default();
        let now = Instant::now();
        leases.report("main", u32::MAX, None, None, now);
        leases.report("desk-2", u32::MAX, None, None, now);
        assert_eq!(leases.live_total(now), LIVE_MAX);
    }

    #[test]
    fn the_trays_words_are_the_pages_cleaned_or_english() {
        let leases = Leases::default();
        let now = Instant::now();
        assert_eq!(leases.words(now), Words::default(), "before any page: English");
        let ukrainian = Words {
            open: "Відкрити RXN".into(),
            stop_all: "Зупинити всіх\nботів".into(),
            quit: "".into(),
            running: "x".repeat(400),
            away_title: "Боти працюють далі".into(),
            away_body: "".into(),
        };
        leases.report("desk-2", 0, Some(ukrainian), None, now);
        let words = leases.words(now);
        assert_eq!(words.open, "Відкрити RXN");
        assert_eq!(words.stop_all, "Зупинити всіх ботів", "one line");
        assert_eq!(words.quit, "Quit RXN", "a word left empty is the English one");
        assert_eq!(words.running.chars().count(), TIP_LIMIT);
        leases.report("main", 1, Some(Words { open: "Open RXN".into(), ..Words::default() }), None, now);
        assert_eq!(leases.words(now).open, "Open RXN", "the window that drives speaks first");
        leases.report("main", 1, None, None, now);
        assert_eq!(leases.words(now).open, "Open RXN", "a report without words keeps the window's last ones");
    }

    #[test]
    fn the_bridges_words_read() {
        let words: Words = serde_json::from_str(r#"{"open":"Open RXN","stopAll":"Stop all bots","quit":"Quit RXN","running":"RXN · 2 bots running","awayTitle":"Your bots keep running","awayBody":"…"}"#).unwrap();
        assert_eq!(words.stop_all, "Stop all bots");
        assert_eq!(words.away_title, "Your bots keep running");
        let bare: Words = serde_json::from_str("{}").unwrap();
        assert_eq!(bare.clean(), Words::default());
    }

    #[test]
    fn the_answer_reads_as_the_page_expects() {
        assert_eq!(
            serde_json::to_value(Answer { held: true, token: 7 }).unwrap(),
            serde_json::json!({ "held": true, "token": 7 })
        );
    }
}
