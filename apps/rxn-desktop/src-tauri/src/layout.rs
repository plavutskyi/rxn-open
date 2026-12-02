//! Which windows were open when the person last closed the app, so they come back: the desk windows after the first
//! and the blocks out on other monitors, each with the page it showed. Where each window stood — the monitor, the
//! place, the size, maximised or not — Tauri's window-state plugin keeps by the window's label; the page keeps its own
//! layout of blocks on the desk in its storage, as in a browser.
//!
//! The file is `layout.json` in the app's config folder. Anything in it that is not a window of the app on rxn.gg is
//! dropped when read.

use crate::config::Site;
use crate::policy::{block_of, Role, MAX_BLOCKS, MAX_DESKS};
use serde::{Deserialize, Serialize};
use std::path::Path;

pub const FILE: &str = "layout.json";
const VERSION: u32 = 1;
const RAW_LIMIT: usize = 16 * 1024;
const PATH_LIMIT: usize = 512;

/// A window to open again: its label and the page it showed (a path and query on the site).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Kept {
    pub label: String,
    pub path: String,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Layout {
    #[serde(default)]
    pub v: u32,
    #[serde(default)]
    pub desks: Vec<Kept>,
    #[serde(default)]
    pub blocks: Vec<Kept>,
}

/// A window's page as the file keeps it: the path and query on the site, or None for a page that is not one.
pub fn path_of(site: &Site, url: &url::Url) -> Option<String> {
    if !site.owns(url) {
        return None;
    }
    let mut path = url.path().to_string();
    if let Some(query) = url.query() {
        path.push('?');
        path.push_str(query);
    }
    (path.len() <= PATH_LIMIT).then_some(path)
}

impl Layout {
    /// The remembered windows, or none for anything that is not a layout of this app on this site.
    pub fn parse(raw: &str, site: &Site) -> Layout {
        if raw.len() > RAW_LIMIT {
            return Layout::default();
        }
        let Ok(read) = serde_json::from_str::<Layout>(raw) else {
            return Layout::default();
        };
        if read.v != VERSION {
            return Layout::default();
        }
        Layout::clean(read.desks, read.blocks, site)
    }

    /// Only desk windows after the first and blocks on their own pages, each once, each on the site, within the limits.
    pub fn clean(desks: Vec<Kept>, blocks: Vec<Kept>, site: &Site) -> Layout {
        let mut seen = std::collections::HashSet::new();
        let desks: Vec<Kept> = desks
            .into_iter()
            .filter(|kept| matches!(Role::of(&kept.label), Some(Role::Desk(_))))
            .filter(|kept| kept.path.len() <= PATH_LIMIT && site.at(&kept.path).is_some())
            .filter(|kept| seen.insert(kept.label.clone()))
            .take(MAX_DESKS - 1)
            .collect();
        let blocks: Vec<Kept> = blocks
            .into_iter()
            .filter(|kept| {
                let Some(Role::Block(id)) = Role::of(&kept.label) else { return false };
                kept.path.len() <= PATH_LIMIT
                    && site.at(&kept.path).and_then(|url| block_of(site, &url)).as_deref() == Some(id.as_str())
            })
            .filter(|kept| seen.insert(kept.label.clone()))
            .take(MAX_BLOCKS)
            .collect();
        Layout { v: VERSION, desks, blocks }
    }

    pub fn to_json(&self) -> String {
        serde_json::to_string(&Layout { v: VERSION, desks: self.desks.clone(), blocks: self.blocks.clone() })
            .unwrap_or_default()
    }

    /// The layout in the file, or none.
    pub fn read(path: &Path, site: &Site) -> Layout {
        std::fs::read_to_string(path).map(|raw| Layout::parse(&raw, site)).unwrap_or_default()
    }

    /// Written whole beside the old one and moved over it, so a crash never leaves half a file.
    pub fn write(&self, path: &Path) -> std::io::Result<()> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir)?;
        }
        let next = path.with_extension("json.next");
        std::fs::write(&next, self.to_json())?;
        std::fs::rename(&next, path)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::RELEASE_START;

    fn site() -> Site {
        Site::parse(RELEASE_START, false).unwrap()
    }
    fn kept(label: &str, path: &str) -> Kept {
        Kept { label: label.into(), path: path.into() }
    }

    #[test]
    fn keeps_desks_and_blocks_on_the_site() {
        let layout = Layout {
            v: 1,
            desks: vec![kept("desk-2", "/trade?market=ETH")],
            blocks: vec![
                kept("rxn-window-book", "/window?id=book&market=BTC"),
                kept("rxn-window-chart", "/window?id=chart&market=xyz:TSLA"),
            ],
        };
        assert_eq!(Layout::parse(&layout.to_json(), &site()), layout);
    }

    #[test]
    fn drops_what_is_not_a_window_of_the_app() {
        let raw = serde_json::json!({
            "v": 1,
            "desks": [
                { "label": "main", "path": "/trade" },
                { "label": "desk-2", "path": "//evil.com/x" },
                { "label": "desk-3", "path": "https://evil.com/x" },
                { "label": "desk-9", "path": "/trade" },
                { "label": "desk-2", "path": "/trade" },
                { "label": "desk-2", "path": "/trade?again" }
            ],
            "blocks": [
                { "label": "rxn-window-book", "path": "/window?id=chart&market=BTC" },
                { "label": "rxn-window-book", "path": "/window?id=book" },
                { "label": "rxn-window-chart", "path": "/trade" },
                { "label": "rxn-window-book", "path": "/window?id=book&market=BTC" }
            ]
        })
        .to_string();
        let layout = Layout::parse(&raw, &site());
        assert_eq!(layout.desks, vec![kept("desk-2", "/trade")]);
        assert_eq!(layout.blocks, vec![kept("rxn-window-book", "/window?id=book&market=BTC")]);
    }

    #[test]
    fn anything_else_is_no_layout() {
        for raw in ["", "null", "[]", "{\"v\":2,\"desks\":[{\"label\":\"desk-2\",\"path\":\"/trade\"}]}", "{not json"] {
            assert_eq!(Layout::parse(raw, &site()).desks.len(), 0, "{raw}");
        }
        assert_eq!(Layout::parse(&"x".repeat(RAW_LIMIT + 1), &site()), Layout::default());
    }

    #[test]
    fn limits_hold() {
        let desks = (2..=9).map(|n| kept(&format!("desk-{n}"), "/trade")).collect();
        let layout = Layout::clean(desks, vec![], &site());
        assert_eq!(layout.desks.len(), MAX_DESKS - 1);
    }

    #[test]
    fn a_page_is_kept_by_its_path() {
        let s = site();
        assert_eq!(
            path_of(&s, &url::Url::parse("https://rxn.gg/window?id=book&market=BTC").unwrap()).as_deref(),
            Some("/window?id=book&market=BTC")
        );
        assert_eq!(path_of(&s, &url::Url::parse("https://evil.com/window").unwrap()), None);
        assert_eq!(path_of(&s, &url::Url::parse("tauri://localhost/index.html").unwrap()), None);
    }

    #[test]
    fn written_and_read_back() {
        let dir = std::env::temp_dir().join(format!("rxn-layout-{}", std::process::id()));
        let path = dir.join(FILE);
        let layout = Layout { v: 1, desks: vec![kept("desk-2", "/trade")], blocks: vec![] };
        layout.write(&path).unwrap();
        assert_eq!(Layout::read(&path, &site()), layout);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
