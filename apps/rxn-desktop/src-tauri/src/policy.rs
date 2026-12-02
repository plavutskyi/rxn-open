//! Where the shell's windows may go, and what a page asking for a new window gets.
//!
//! A window of the app shows rxn.gg and nothing else: the app's own first screen, rxn.gg itself, and `about:blank`
//! while a new window opens. A link to any other https site opens in the person's browser; every other address is
//! refused. A page's `window.open` of a block of the desk (`/window?id=book&market=BTC` — the desk's window engine,
//! `apps/rxn/lib/window/detach.ts`) becomes a native window of the app; of another page of rxn.gg, one more desk.

use crate::config::Site;
use url::Url;

/// The label of a block's window starts so — the same prefix the page gives the window's name
/// (`BLOCK_WINDOW_PREFIX` in `apps/rxn/lib/trading/key.ts`), so the page never keeps the key there.
pub const BLOCK_PREFIX: &str = "rxn-window-";
/// The label of a desk window after the first.
pub const DESK_PREFIX: &str = "desk-";
/// The first desk window.
pub const MAIN: &str = "main";
/// The desk path of a block on its own page.
pub const BLOCK_PATH: &str = "/window";

/// Desk windows at most, the first included: a scalper's monitors, not a tab bar.
pub const MAX_DESKS: usize = 4;
/// Block windows at most: the desk has seven blocks.
pub const MAX_BLOCKS: usize = 8;

/// What a window of the app is.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Role {
    /// The first desk window: closing it closes the app.
    Main,
    /// One more desk window (`desk-2` …).
    Desk(u8),
    /// A block of the desk on another monitor (`rxn-window-book`).
    Block(String),
}

impl Role {
    pub fn of(label: &str) -> Option<Role> {
        if label == MAIN {
            return Some(Role::Main);
        }
        if let Some(n) = label.strip_prefix(DESK_PREFIX) {
            let n: u8 = n.parse().ok()?;
            return (2..=MAX_DESKS as u8).contains(&n).then_some(Role::Desk(n));
        }
        let id = label.strip_prefix(BLOCK_PREFIX)?;
        block_id_ok(id).then(|| Role::Block(id.to_string()))
    }

    pub fn label(&self) -> String {
        match self {
            Role::Main => MAIN.to_string(),
            Role::Desk(n) => format!("{DESK_PREFIX}{n}"),
            Role::Block(id) => format!("{BLOCK_PREFIX}{id}"),
        }
    }

    /// A window where the page may keep and use the RXN key: a desk, never a block.
    pub fn signs(&self) -> bool {
        matches!(self, Role::Main | Role::Desk(_))
    }
}

/// A block's id as the desk names its blocks (`chart`, `book`, `ticket` …): short, lower case, a window label's letters.
pub fn block_id_ok(id: &str) -> bool {
    let mut chars = id.chars();
    matches!(chars.next(), Some(c) if c.is_ascii_lowercase())
        && id.len() <= 32
        && chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
}

/// A market's symbol as the desk's route carries it (`PARAM_VALUE` of `detach.ts`): `BTC`, `xyz:TSLA`.
pub fn market_ok(market: &str) -> bool {
    (1..=64).contains(&market.len())
        && market.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | ':' | '-'))
}

/// The app's own first screen (`shell/index.html`), however the system serves it.
pub fn is_shell_page(url: &Url) -> bool {
    match (url.scheme(), url.host_str()) {
        ("tauri", Some("localhost")) => true,
        ("http" | "https", Some("tauri.localhost")) => url.port().is_none(),
        _ => false,
    }
}

/// Whether a window of the app may show this address. The app's first screen only with a `start` on the site — it
/// opens that address as soon as it answers, so no page can send a window there to open somewhere else.
pub fn may_load(site: &Site, url: &Url) -> bool {
    site.owns(url) || (is_shell_page(url) && shell_start_ok(site, url)) || url.as_str() == "about:blank"
}

/// The first screen's `start`: exactly one, and on the site.
fn shell_start_ok(site: &Site, url: &Url) -> bool {
    let mut starts = url.query_pairs().filter(|(key, _)| key == "start");
    match (starts.next(), starts.next()) {
        (Some((_, start)), None) => Url::parse(&start).is_ok_and(|start| site.owns(&start)),
        _ => false,
    }
}

/// An address for the person's own browser: https on another site, no credentials. None for anything else.
pub fn external(site: &Site, url: &Url) -> Option<Url> {
    (url.scheme() == "https"
        && url.host_str().is_some()
        && !site.owns(url)
        && url.username().is_empty()
        && url.password().is_none())
    .then(|| url.clone())
}

/// The block a `/window` address asks for, if it is one: a known shape of id and a market.
pub fn block_of(site: &Site, url: &Url) -> Option<String> {
    if !site.owns(url) || url.path() != BLOCK_PATH {
        return None;
    }
    let mut id = None;
    let mut market = None;
    for (key, value) in url.query_pairs() {
        match key.as_ref() {
            "id" if id.is_none() => id = Some(value.into_owned()),
            "market" if market.is_none() => market = Some(value.into_owned()),
            _ => {}
        }
    }
    let id = id?;
    (block_id_ok(&id) && market.as_deref().is_some_and(market_ok)).then_some(id)
}

/// What a page's request for a new window gets.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Opened {
    /// A block of the desk, in a native window of its own.
    Block {
        id: String,
        url: Url,
    },
    /// Another page of rxn.gg: one more desk window.
    Desk {
        url: Url,
    },
    /// Another https site: the person's browser.
    External(Url),
    Deny,
}

/// The answer to `window.open(url)` from a window of `from`'s role. A block's window opens nothing of the app's.
pub fn on_new_window(site: &Site, from: &Role, url: &Url) -> Opened {
    if site.owns(url) {
        if !from.signs() {
            return Opened::Deny;
        }
        if url.path() == BLOCK_PATH {
            return match block_of(site, url) {
                Some(id) => Opened::Block { id, url: url.clone() },
                None => Opened::Deny,
            };
        }
        return Opened::Desk { url: url.clone() };
    }
    match external(site, url) {
        Some(url) => Opened::External(url),
        None => Opened::Deny,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::{Site, RELEASE_START};

    fn site() -> Site {
        Site::parse(RELEASE_START, false).unwrap()
    }
    fn url(raw: &str) -> Url {
        Url::parse(raw).unwrap()
    }

    #[test]
    fn roles_from_labels() {
        assert_eq!(Role::of("main"), Some(Role::Main));
        assert_eq!(Role::of("desk-2"), Some(Role::Desk(2)));
        assert_eq!(Role::of("desk-4"), Some(Role::Desk(4)));
        assert_eq!(Role::of("desk-1"), None);
        assert_eq!(Role::of("desk-5"), None);
        assert_eq!(Role::of("rxn-window-book"), Some(Role::Block("book".into())));
        assert_eq!(Role::of("rxn-window-Book"), None);
        assert_eq!(Role::of("rxn-window-"), None);
        assert_eq!(Role::of("other"), None);
        assert!(Role::Main.signs() && Role::Desk(3).signs());
        assert!(!Role::Block("chart".into()).signs(), "a block's window never keeps the key");
        for role in [Role::Main, Role::Desk(2), Role::Block("chart".into())] {
            assert_eq!(Role::of(&role.label()), Some(role));
        }
    }

    #[test]
    fn windows_show_rxn_gg_and_the_shell_page_only() {
        let s = site();
        assert!(may_load(&s, &url("https://rxn.gg/trade?market=BTC")));
        assert!(may_load(&s, &url("https://rxn.gg/window?id=book&market=BTC")));
        assert!(may_load(&s, &url("tauri://localhost/index.html?start=https%3A%2F%2Frxn.gg%2Ftrade")));
        assert!(may_load(
            &s,
            &url("http://tauri.localhost/index.html?start=https%3A%2F%2Frxn.gg%2Ftrade%3Fmarket%3DETH")
        ));
        assert!(
            !may_load(&s, &url("tauri://localhost/index.html?start=https%3A%2F%2Fevil.com%2F")),
            "the first screen opens rxn.gg only"
        );
        assert!(!may_load(&s, &url("tauri://localhost/index.html")));
        assert!(!may_load(
            &s,
            &url("tauri://localhost/index.html?start=https%3A%2F%2Frxn.gg%2F&start=https%3A%2F%2Fevil.com%2F")
        ));
        assert!(may_load(&s, &url("about:blank")));
        assert!(!may_load(&s, &url("https://app.hyperliquid.xyz/trade")));
        assert!(!may_load(&s, &url("https://rxn.gg.evil.com/trade")));
        assert!(!may_load(&s, &url("http://tauri.localhost:8080/")));
        assert!(!may_load(&s, &url("data:text/html,<script>1</script>")));
        assert!(!may_load(&s, &url("file:///C:/Windows/win.ini")));
    }

    #[test]
    fn other_sites_open_in_the_browser_https_only() {
        let s = site();
        assert!(external(&s, &url("https://app.hyperliquid.xyz/portfolio")).is_some());
        assert!(external(&s, &url("http://example.com/")).is_none());
        assert!(external(&s, &url("https://rxn.gg/trade")).is_none(), "rxn.gg stays in the app");
        assert!(external(&s, &url("https://a:b@example.com/")).is_none());
        assert!(external(&s, &url("mailto:hi@rxn.gg")).is_none());
        assert!(external(&s, &url("file:///etc/passwd")).is_none());
    }

    #[test]
    fn a_block_of_the_desk_becomes_a_native_window() {
        let s = site();
        let book = url("https://rxn.gg/window?id=book&market=BTC");
        assert_eq!(on_new_window(&s, &Role::Main, &book), Opened::Block { id: "book".into(), url: book.clone() });
        assert_eq!(
            on_new_window(&s, &Role::Desk(2), &url("https://rxn.gg/window?id=chart&market=xyz:TSLA")),
            Opened::Block { id: "chart".into(), url: url("https://rxn.gg/window?id=chart&market=xyz:TSLA") }
        );
        assert_eq!(
            on_new_window(&s, &Role::Main, &url("https://rxn.gg/window?id=book")),
            Opened::Deny,
            "no market, no block"
        );
        assert_eq!(on_new_window(&s, &Role::Main, &url("https://rxn.gg/window?id=../x&market=BTC")), Opened::Deny);
        assert_eq!(
            on_new_window(&s, &Role::Main, &url("https://rxn.gg/window?id=book&market=%3Cscript%3E")),
            Opened::Deny
        );
        assert_eq!(
            on_new_window(&s, &Role::Block("book".into()), &book),
            Opened::Deny,
            "a block opens no window of the app"
        );
    }

    #[test]
    fn other_pages_and_sites() {
        let s = site();
        assert_eq!(
            on_new_window(&s, &Role::Main, &url("https://rxn.gg/trade?market=ETH")),
            Opened::Desk { url: url("https://rxn.gg/trade?market=ETH") }
        );
        assert_eq!(
            on_new_window(&s, &Role::Main, &url("https://app.hyperliquid.xyz/")),
            Opened::External(url("https://app.hyperliquid.xyz/"))
        );
        assert_eq!(
            on_new_window(&s, &Role::Block("book".into()), &url("https://app.hyperliquid.xyz/")),
            Opened::External(url("https://app.hyperliquid.xyz/"))
        );
        assert_eq!(on_new_window(&s, &Role::Main, &url("javascript:alert(1)")), Opened::Deny);
        assert_eq!(on_new_window(&s, &Role::Main, &url("http://example.com/")), Opened::Deny);
    }
}
