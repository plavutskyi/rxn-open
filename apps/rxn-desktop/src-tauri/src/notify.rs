//! The page's notifications as the system's own: the Guard fired, a position near liquidation, a price alert, funding
//! against a position (`apps/rxn/lib/pwa/notes.ts` writes them). The page decides what and when; the shell only shows
//! a title and one line, cut to size, at most a few a minute.

use crate::policy::Role;
use serde::Deserialize;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Runtime, State, Webview};
use tauri_plugin_notification::NotificationExt;

pub const TITLE_LIMIT: usize = 120;
pub const BODY_LIMIT: usize = 300;
/// Notifications a minute at most: the page says one per event, so more is a page gone wrong.
pub const PER_MINUTE: usize = 12;

/// A note as the bridge sends it (`noteOf` in `bridge/bridge.js`).
#[derive(Clone, Debug, Deserialize, PartialEq)]
pub struct Note {
    pub title: String,
    #[serde(default)]
    pub body: String,
    #[serde(default)]
    pub tag: String,
    #[serde(default)]
    pub urgent: bool,
}

/// A text a notification can carry: no control characters, trimmed, at most `limit` characters.
pub fn line(text: &str, limit: usize) -> String {
    let mut out = String::new();
    let mut space = false;
    for c in text.chars() {
        if c.is_control() {
            space = true;
            continue;
        }
        if space && !out.is_empty() {
            out.push(' ');
        }
        space = false;
        out.push(c);
    }
    out.trim().chars().take(limit).collect()
}

/// The note to show, or None for one with nothing to say.
pub fn shown(note: &Note) -> Option<(String, String)> {
    let title = line(&note.title, TITLE_LIMIT);
    (!title.is_empty()).then(|| (title, line(&note.body, BODY_LIMIT)))
}

/// The last minute's notifications, to keep a page from flooding the screen.
#[derive(Default)]
pub struct Pace(Mutex<Vec<Instant>>);

impl Pace {
    pub fn allow(&self, now: Instant) -> bool {
        let mut said = self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        said.retain(|at| now.duration_since(*at) < Duration::from_secs(60));
        if said.len() >= PER_MINUTE {
            return false;
        }
        said.push(now);
        true
    }
}

#[tauri::command]
pub fn rxn_notify<R: Runtime>(
    app: AppHandle<R>,
    webview: Webview<R>,
    pace: State<'_, Pace>,
    note: Note,
) -> Result<(), String> {
    if Role::of(webview.window().label()).is_none() {
        return Err("not a window of RXN".into());
    }
    let Some((title, body)) = shown(&note) else { return Err("an empty note".into()) };
    if !pace.allow(Instant::now()) {
        return Err("too many notifications".into());
    }
    let mut builder = app.notification().builder().title(title);
    if !body.is_empty() {
        builder = builder.body(body);
    }
    builder.show().map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lines_are_cut_and_cleaned() {
        assert_eq!(line("  Guard fired · BTC  ", 120), "Guard fired · BTC");
        assert_eq!(line("a\u{0}\u{7}b\nc", 120), "a b c");
        assert_eq!(line(&"x".repeat(500), BODY_LIMIT).chars().count(), BODY_LIMIT);
        assert_eq!(line("ціна ₴", 4), "ціна");
    }

    #[test]
    fn a_note_needs_a_title() {
        let note = |title: &str| Note {
            title: title.into(),
            body: "Your long closed near 61,240.5, before liquidation.".into(),
            tag: "guard:1".into(),
            urgent: true,
        };
        assert_eq!(shown(&note("Guard fired · BTC")).unwrap().0, "Guard fired · BTC");
        assert!(shown(&note(" \n ")).is_none());
    }

    #[test]
    fn at_most_a_dozen_a_minute() {
        let pace = Pace::default();
        let start = Instant::now();
        for _ in 0..PER_MINUTE {
            assert!(pace.allow(start));
        }
        assert!(!pace.allow(start + Duration::from_secs(30)));
        assert!(pace.allow(start + Duration::from_secs(61)));
    }

    #[test]
    fn the_bridge_note_reads() {
        let note: Note = serde_json::from_str(
            r#"{"title":"Liquidation near · ETH","body":"Mark 2,400","tag":"liq:ETH:long","urgent":true}"#,
        )
        .unwrap();
        assert!(note.urgent);
        let bare: Note = serde_json::from_str(r#"{"title":"Price · BTC"}"#).unwrap();
        assert_eq!(bare.body, "");
    }
}
